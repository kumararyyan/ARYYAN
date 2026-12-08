import crypto from 'node:crypto';
import express from 'express';
import type { Request, Response } from 'express';
import type {
  AttendanceEntryRecord,
  AttendanceRecord,
  AttendanceStatus,
  ClassGroup,
  DashboardMetrics,
  ReportSummaryResponse,
  Student,
  StudentAttendanceReport,
  StudentHistoryDay,
  Subject,
  SubjectAttendanceSummary,
  User,
} from '../src/types.ts';
import {
  createRequireAuth,
  hashPassword,
  requireRole,
  signToken,
  verifyPassword,
  type AuthenticatedRequest,
} from './auth.ts';
import {
  getTodayDateString,
  isWorkspaceSetupRequired,
  loadDatabase,
  sanitizeUser,
  saveDatabase,
  type DatabaseSchema,
  type StoredUser,
} from './db.ts';

const VALID_STATUSES: ReadonlySet<AttendanceStatus> = new Set([
  'Present',
  'Absent',
  'Late',
  'Leave',
]);

function isNonEmptyString(val: unknown, maxLen = 120): val is string {
  return typeof val === 'string' && val.trim().length > 0 && val.trim().length <= maxLen;
}

function isValidEmail(val: unknown): val is string {
  return (
    typeof val === 'string' &&
    val.trim().length <= 160 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val.trim())
  );
}

function isValidDateString(val: unknown): val is string {
  if (typeof val !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(val)) return false;
  const parsed = new Date(`${val}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === val;
}

function isTeacherAssignedToClass(user: User, classGroup: ClassGroup): boolean {
  return classGroup.teacherIds.includes(user.id);
}

function getAccessibleClassIds(db: DatabaseSchema, user: User): Set<string> {
  if (user.role === 'admin') {
    return new Set(db.classes.map((c) => c.id));
  }
  if (user.role === 'teacher') {
    return new Set(
      db.classes.filter((c) => c.teacherIds.includes(user.id)).map((c) => c.id),
    );
  }
  const student = db.students.find((s) => s.userId === user.id || s.email === user.email);
  return student ? new Set([student.classId]) : new Set();
}

function computeStudentReport(db: DatabaseSchema, student: Student): StudentAttendanceReport {
  const classGroup = db.classes.find((c) => c.id === student.classId) ?? null;
  const subjectMap = new Map(db.subjects.map((s) => [s.id, s]));

  const history: StudentHistoryDay[] = [];
  const perSubject = new Map<
    string,
    { present: number; late: number; absent: number; leave: number; total: number }
  >();

  // Pre-seed class subjects so even subjects with 0 sessions appear cleanly
  if (classGroup) {
    for (const subId of classGroup.subjectIds) {
      perSubject.set(subId, { present: 0, late: 0, absent: 0, leave: 0, total: 0 });
    }
  }

  let presentCount = 0;
  let lateCount = 0;
  let absentCount = 0;
  let leaveCount = 0;

  for (const att of db.attendance) {
    const entry = att.records.find((r) => r.studentId === student.id);
    if (!entry) continue;

    const subject = subjectMap.get(att.subjectId);
    const cls = db.classes.find((c) => c.id === att.classId);

    history.push({
      date: att.date,
      subjectId: att.subjectId,
      subjectName: subject?.name ?? 'Unknown Subject',
      subjectCode: subject?.code ?? 'SUB',
      status: entry.status,
      classId: att.classId,
      className: cls ? `${cls.name} (${cls.section})` : 'Unknown Class',
    });

    if (!perSubject.has(att.subjectId)) {
      perSubject.set(att.subjectId, { present: 0, late: 0, absent: 0, leave: 0, total: 0 });
    }
    const bucket = perSubject.get(att.subjectId)!;
    bucket.total += 1;

    if (entry.status === 'Present') {
      presentCount += 1;
      bucket.present += 1;
    } else if (entry.status === 'Late') {
      lateCount += 1;
      bucket.late += 1;
    } else if (entry.status === 'Absent') {
      absentCount += 1;
      bucket.absent += 1;
    } else if (entry.status === 'Leave') {
      leaveCount += 1;
      bucket.leave += 1;
    }
  }

  history.sort((a, b) => b.date.localeCompare(a.date));

  const totalSessions = presentCount + lateCount + absentCount + leaveCount;
  const attendedCount = presentCount + lateCount;
  const overallPercentage =
    totalSessions > 0 ? Math.round((attendedCount / totalSessions) * 1000) / 10 : 100;

  const subjectBreakdown: SubjectAttendanceSummary[] = Array.from(perSubject.entries()).map(
    ([subjectId, stats]) => {
      const subject = subjectMap.get(subjectId);
      const attended = stats.present + stats.late;
      const pct = stats.total > 0 ? Math.round((attended / stats.total) * 1000) / 10 : 100;
      return {
        subjectId,
        subjectName: subject?.name ?? 'Unknown Subject',
        subjectCode: subject?.code ?? 'SUB',
        totalSessions: stats.total,
        presentCount: stats.present,
        lateCount: stats.late,
        absentCount: stats.absent,
        leaveCount: stats.leave,
        attendedCount: attended,
        percentage: pct,
        belowThreshold: stats.total > 0 && pct < 75,
      };
    },
  );

  return {
    student,
    classGroup,
    totalSessions,
    attendedCount,
    presentCount,
    lateCount,
    absentCount,
    leaveCount,
    overallPercentage,
    belowThreshold: totalSessions > 0 && overallPercentage < 75,
    subjectBreakdown,
    history,
  };
}

function computeDashboardMetrics(db: DatabaseSchema, user: User): DashboardMetrics {
  const accessibleClassIds = getAccessibleClassIds(db, user);
  const scopedStudents = db.students.filter((s) => accessibleClassIds.has(s.classId));
  const scopedAttendance = db.attendance.filter((a) => accessibleClassIds.has(a.classId));

  const today = getTodayDateString();
  const todaySessions = scopedAttendance.filter((a) => a.date === today);

  let todayAttended = 0;
  let todayTotal = 0;
  for (const session of todaySessions) {
    for (const rec of session.records) {
      todayTotal += 1;
      if (rec.status === 'Present' || rec.status === 'Late') {
        todayAttended += 1;
      }
    }
  }
  const todayAttendancePercentage =
    todayTotal > 0 ? Math.round((todayAttended / todayTotal) * 1000) / 10 : 0;

  const classMap = new Map(db.classes.map((c) => [c.id, c]));
  const lowAttendanceStudents = scopedStudents
    .map((stu) => {
      const rep = computeStudentReport(db, stu);
      const cls = classMap.get(stu.classId);
      return {
        studentId: stu.id,
        name: stu.name,
        rollNo: stu.rollNo,
        className: cls ? `${cls.name} (${cls.section})` : 'Unassigned',
        percentage: rep.overallPercentage,
        totalSessions: rep.totalSessions,
        belowThreshold: rep.belowThreshold,
      };
    })
    .filter((item) => item.belowThreshold)
    .sort((a, b) => a.percentage - b.percentage)
    .map(({ belowThreshold: _ignored, ...rest }) => rest);

  // Monthly / recent trend grouped by date (chronological)
  const dateAgg = new Map<string, { attended: number; total: number; sessions: number }>();
  for (const att of scopedAttendance) {
    if (!dateAgg.has(att.date)) {
      dateAgg.set(att.date, { attended: 0, total: 0, sessions: 0 });
    }
    const bucket = dateAgg.get(att.date)!;
    bucket.sessions += 1;
    for (const rec of att.records) {
      bucket.total += 1;
      if (rec.status === 'Present' || rec.status === 'Late') {
        bucket.attended += 1;
      }
    }
  }

  const monthlyTrend = Array.from(dateAgg.entries())
    .sort(([dA], [dB]) => dA.localeCompare(dB))
    .slice(-30)
    .map(([date, agg]) => {
      const [, m, d] = date.split('-');
      return {
        date,
        label: `${m}/${d}`,
        percentage: agg.total > 0 ? Math.round((agg.attended / agg.total) * 1000) / 10 : 0,
        sessions: agg.sessions,
      };
    });

  // Subject-wise percentages across scoped sessions
  const subAgg = new Map<string, { attended: number; total: number; sessions: number }>();
  for (const sub of db.subjects) {
    subAgg.set(sub.id, { attended: 0, total: 0, sessions: 0 });
  }
  for (const att of scopedAttendance) {
    if (!subAgg.has(att.subjectId)) {
      subAgg.set(att.subjectId, { attended: 0, total: 0, sessions: 0 });
    }
    const bucket = subAgg.get(att.subjectId)!;
    bucket.sessions += 1;
    for (const rec of att.records) {
      bucket.total += 1;
      if (rec.status === 'Present' || rec.status === 'Late') {
        bucket.attended += 1;
      }
    }
  }

  const subjectPercentages = db.subjects.map((sub) => {
    const agg = subAgg.get(sub.id) ?? { attended: 0, total: 0, sessions: 0 };
    return {
      subjectId: sub.id,
      subjectName: sub.name,
      subjectCode: sub.code,
      percentage: agg.total > 0 ? Math.round((agg.attended / agg.total) * 1000) / 10 : 0,
      sessions: agg.sessions,
    };
  });

  return {
    totalStudents: scopedStudents.length,
    todayAttendancePercentage,
    classesTakenToday: todaySessions.length,
    lowAttendanceStudentsCount: lowAttendanceStudents.length,
    lowAttendanceStudents,
    monthlyTrend,
    subjectPercentages,
  };
}

export function createApiRouter(): express.Router {
  const router = express.Router();

  const requireAuth = createRequireAuth((userId) => {
    const db = loadDatabase();
    const user = db.users.find((u) => u.id === userId);
    return user ? sanitizeUser(user) : undefined;
  });

  // ---------------------------------------------------------------------------
  // AUTH & INITIAL SETUP
  // ---------------------------------------------------------------------------
  router.get('/auth/status', (_req: Request, res: Response) => {
    const db = loadDatabase();
    const setupRequired = isWorkspaceSetupRequired(db);
    const admin = db.users.find((u) => u.role === 'admin');
    const teachers = db.users.filter((u) => u.role === 'teacher');
    const sampleStudent = db.users.find((u) => u.role === 'student');

    res.json({
      setupRequired,
      hasEnvAdminPasscode: Boolean(process.env.ADMIN_PASSCODE?.trim()),
      demoAccounts: [
        admin ? { name: admin.name, email: admin.email, role: admin.role } : null,
        ...teachers.map((t) => ({ name: t.name, email: t.email, role: t.role })),
        sampleStudent
          ? { name: sampleStudent.name, email: sampleStudent.email, role: sampleStudent.role }
          : null,
      ].filter(Boolean),
    });
  });

  router.post('/auth/setup', async (req: Request, res: Response) => {
    const db = loadDatabase();
    if (!isWorkspaceSetupRequired(db)) {
      res.status(409).json({
        error: 'Workspace accounts are already initialized. Sign in with your credentials.',
      });
      return;
    }

    const { password } = req.body as { password?: unknown };
    if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
      res.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
      return;
    }

    const hashed = await hashPassword(password);
    const updatedUsers = db.users.map((u) => ({
      ...u,
      passwordHash: u.passwordHash ?? hashed,
    }));

    await saveDatabase({ ...db, users: updatedUsers });
    res.status(201).json({ message: 'Workspace passwords configured successfully.' });
  });

  router.post('/auth/login', async (req: Request, res: Response) => {
    const { email, password } = req.body as { email?: unknown; password?: unknown };

    if (!isValidEmail(email) || typeof password !== 'string' || password.length === 0) {
      res.status(400).json({ error: 'Please provide a valid email and password.' });
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();
    const db = loadDatabase();
    const user = db.users.find((u) => u.email.toLowerCase() === normalizedEmail);
    if (!user) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    // Check explicit environment ADMIN_PASSCODE override for admin if configured
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    let authenticated = false;

    if (user.role === 'admin' && envPasscode && envPasscode.length > 0) {
      const providedBuf = Buffer.from(password, 'utf8');
      const expectedBuf = Buffer.from(envPasscode, 'utf8');
      if (
        providedBuf.length === expectedBuf.length &&
        crypto.timingSafeEqual(providedBuf, expectedBuf)
      ) {
        authenticated = true;
      }
    }

    if (!authenticated) {
      if (!user.passwordHash) {
        res.status(409).json({
          error: 'First-time password setup is required before signing in.',
          setupRequired: true,
        });
        return;
      }
      authenticated = await verifyPassword(password, user.passwordHash);
    }

    if (!authenticated) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const safeUser = sanitizeUser(user);
    const token = signToken(safeUser);
    const linkedStudent =
      safeUser.role === 'student'
        ? db.students.find(
            (s) => s.userId === safeUser.id || s.email.toLowerCase() === normalizedEmail,
          ) ?? null
        : null;

    res.json({
      token,
      user: safeUser,
      student: linkedStudent,
    });
  });

  router.get('/auth/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = loadDatabase();
    const user = req.authUser!;
    const linkedStudent =
      user.role === 'student'
        ? db.students.find(
            (s) => s.userId === user.id || s.email.toLowerCase() === user.email.toLowerCase(),
          ) ?? null
        : null;
    res.json({ user, student: linkedStudent });
  });

  // ---------------------------------------------------------------------------
  // DASHBOARD METRICS
  // ---------------------------------------------------------------------------
  router.get(
    '/dashboard',
    requireAuth,
    requireRole('admin', 'teacher'),
    (req: AuthenticatedRequest, res: Response) => {
      const db = loadDatabase();
      res.json(computeDashboardMetrics(db, req.authUser!));
    },
  );

  // ---------------------------------------------------------------------------
  // STUDENTS CRUD
  // ---------------------------------------------------------------------------
  router.get('/students', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = loadDatabase();
    const user = req.authUser!;
    const { classId, search } = req.query as { classId?: string; search?: string };

    let list = db.students;
    if (user.role === 'student') {
      list = list.filter(
        (s) => s.userId === user.id || s.email.toLowerCase() === user.email.toLowerCase(),
      );
    } else if (user.role === 'teacher') {
      const accessible = getAccessibleClassIds(db, user);
      list = list.filter((s) => accessible.has(s.classId));
    }

    if (classId && classId !== 'all') {
      list = list.filter((s) => s.classId === classId);
    }
    if (search && search.trim().length > 0) {
      const q = search.trim().toLowerCase();
      list = list.filter(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          s.rollNo.toLowerCase().includes(q) ||
          s.email.toLowerCase().includes(q),
      );
    }

    res.json(list);
  });

  router.post(
    '/students',
    requireAuth,
    requireRole('admin'),
    async (req: AuthenticatedRequest, res: Response) => {
      const { name, rollNo, classId, email, password } = req.body as {
        name?: unknown;
        rollNo?: unknown;
        classId?: unknown;
        email?: unknown;
        password?: unknown;
      };

      if (!isNonEmptyString(name, 100)) {
        res.status(400).json({ error: 'Student name is required (max 100 chars).' });
        return;
      }
      if (!isNonEmptyString(rollNo, 30)) {
        res.status(400).json({ error: 'Roll number is required (max 30 chars).' });
        return;
      }
      if (!isNonEmptyString(classId, 80)) {
        res.status(400).json({ error: 'Class selection is required.' });
        return;
      }
      if (!isValidEmail(email)) {
        res.status(400).json({ error: 'A valid student email is required.' });
        return;
      }
      if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
        res.status(400).json({ error: 'Initial password must be 8 to 128 characters.' });
        return;
      }

      const db = loadDatabase();
      if (!db.classes.some((c) => c.id === classId)) {
        res.status(404).json({ error: 'Selected class does not exist.' });
        return;
      }

      const normalizedEmail = email.trim().toLowerCase();
      const normalizedRoll = rollNo.trim();
      if (db.users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
        res.status(409).json({ error: 'A user with this email already exists.' });
        return;
      }
      if (
        db.students.some(
          (s) => s.classId === classId && s.rollNo.toLowerCase() === normalizedRoll.toLowerCase(),
        )
      ) {
        res.status(409).json({ error: 'A student with this roll number already exists in the class.' });
        return;
      }

      const userId = `usr-stu-${crypto.randomUUID().slice(0, 8)}`;
      const studentId = `stu-${crypto.randomUUID().slice(0, 8)}`;
      const passwordHash = await hashPassword(password);

      const newUser: StoredUser = {
        id: userId,
        name: name.trim(),
        email: normalizedEmail,
        role: 'student',
        createdAt: new Date().toISOString(),
        passwordHash,
      };
      const newStudent: Student = {
        id: studentId,
        name: name.trim(),
        rollNo: normalizedRoll,
        classId,
        email: normalizedEmail,
        userId,
      };

      await saveDatabase({
        ...db,
        users: [...db.users, newUser],
        students: [...db.students, newStudent],
      });

      res.status(201).json(newStudent);
    },
  );

  router.put(
    '/students/:id',
    requireAuth,
    requireRole('admin'),
    async (req: AuthenticatedRequest, res: Response) => {
      const { id } = req.params;
      const { name, rollNo, classId, email } = req.body as {
        name?: unknown;
        rollNo?: unknown;
        classId?: unknown;
        email?: unknown;
      };

      const db = loadDatabase();
      const existing = db.students.find((s) => s.id === id);
      if (!existing) {
        res.status(404).json({ error: 'Student not found.' });
        return;
      }

      if (!isNonEmptyString(name, 100) || !isNonEmptyString(rollNo, 30) || !isValidEmail(email)) {
        res.status(400).json({ error: 'Name, roll number, and valid email are required.' });
        return;
      }
      if (!isNonEmptyString(classId, 80) || !db.classes.some((c) => c.id === classId)) {
        res.status(400).json({ error: 'A valid classId is required.' });
        return;
      }

      const normalizedEmail = email.trim().toLowerCase();
      const normalizedRoll = rollNo.trim();

      if (
        db.users.some(
          (u) => u.id !== existing.userId && u.email.toLowerCase() === normalizedEmail,
        )
      ) {
        res.status(409).json({ error: 'Another user already uses this email.' });
        return;
      }
      if (
        db.students.some(
          (s) =>
            s.id !== id &&
            s.classId === classId &&
            s.rollNo.toLowerCase() === normalizedRoll.toLowerCase(),
        )
      ) {
        res.status(409).json({ error: 'Roll number already exists in the selected class.' });
        return;
      }

      const updatedStudent: Student = {
        ...existing,
        name: name.trim(),
        rollNo: normalizedRoll,
        classId,
        email: normalizedEmail,
      };

      const updatedUsers = db.users.map((u) =>
        u.id === existing.userId
          ? { ...u, name: name.trim(), email: normalizedEmail }
          : u,
      );

      await saveDatabase({
        ...db,
        users: updatedUsers,
        students: db.students.map((s) => (s.id === id ? updatedStudent : s)),
      });

      res.json(updatedStudent);
    },
  );

  router.delete(
    '/students/:id',
    requireAuth,
    requireRole('admin'),
    async (req: AuthenticatedRequest, res: Response) => {
      const { id } = req.params;
      const db = loadDatabase();
      const existing = db.students.find((s) => s.id === id);
      if (!existing) {
        res.status(404).json({ error: 'Student not found.' });
        return;
      }

      const updatedStudents = db.students.filter((s) => s.id !== id);
      const updatedUsers = existing.userId
        ? db.users.filter((u) => u.id !== existing.userId)
        : db.users;
      const updatedAttendance = db.attendance.map((att) => ({
        ...att,
        records: att.records.filter((r) => r.studentId !== id),
      }));

      await saveDatabase({
        ...db,
        users: updatedUsers,
        students: updatedStudents,
        attendance: updatedAttendance,
      });

      res.json({ deletedId: id });
    },
  );

  // ---------------------------------------------------------------------------
  // TEACHERS CRUD
  // ---------------------------------------------------------------------------
  router.get(
    '/teachers',
    requireAuth,
    requireRole('admin', 'teacher'),
    (_req: AuthenticatedRequest, res: Response) => {
      const db = loadDatabase();
      const teachers = db.users.filter((u) => u.role === 'teacher').map(sanitizeUser);
      res.json(teachers);
    },
  );

  router.post(
    '/teachers',
    requireAuth,
    requireRole('admin'),
    async (req: AuthenticatedRequest, res: Response) => {
      const { name, email, password } = req.body as {
        name?: unknown;
        email?: unknown;
        password?: unknown;
      };

      if (!isNonEmptyString(name, 100)) {
        res.status(400).json({ error: 'Teacher name is required.' });
        return;
      }
      if (!isValidEmail(email)) {
        res.status(400).json({ error: 'A valid teacher email is required.' });
        return;
      }
      if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
        res.status(400).json({ error: 'Password must be 8 to 128 characters.' });
        return;
      }

      const db = loadDatabase();
      const normalizedEmail = email.trim().toLowerCase();
      if (db.users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
        res.status(409).json({ error: 'A user with this email already exists.' });
        return;
      }

      const passwordHash = await hashPassword(password);
      const newTeacher: StoredUser = {
        id: `usr-teacher-${crypto.randomUUID().slice(0, 8)}`,
        name: name.trim(),
        email: normalizedEmail,
        role: 'teacher',
        createdAt: new Date().toISOString(),
        passwordHash,
      };

      await saveDatabase({
        ...db,
        users: [...db.users, newTeacher],
      });

      res.status(201).json(sanitizeUser(newTeacher));
    },
  );

  router.put(
    '/teachers/:id',
    requireAuth,
    requireRole('admin'),
    async (req: AuthenticatedRequest, res: Response) => {
      const { id } = req.params;
      const { name, email, password } = req.body as {
        name?: unknown;
        email?: unknown;
        password?: unknown;
      };

      const db = loadDatabase();
      const existing = db.users.find((u) => u.id === id && u.role === 'teacher');
      if (!existing) {
        res.status(404).json({ error: 'Teacher not found.' });
        return;
      }

      if (!isNonEmptyString(name, 100) || !isValidEmail(email)) {
        res.status(400).json({ error: 'Valid name and email are required.' });
        return;
      }

      const normalizedEmail = email.trim().toLowerCase();
      if (db.users.some((u) => u.id !== id && u.email.toLowerCase() === normalizedEmail)) {
        res.status(409).json({ error: 'Another account already uses this email.' });
        return;
      }

      let nextPasswordHash = existing.passwordHash;
      if (typeof password === 'string' && password.length > 0) {
        if (password.length < 8 || password.length > 128) {
          res.status(400).json({ error: 'Password must be 8 to 128 characters.' });
          return;
        }
        nextPasswordHash = await hashPassword(password);
      }

      const updated: StoredUser = {
        ...existing,
        name: name.trim(),
        email: normalizedEmail,
        passwordHash: nextPasswordHash,
      };

      await saveDatabase({
        ...db,
        users: db.users.map((u) => (u.id === id ? updated : u)),
      });

      res.json(sanitizeUser(updated));
    },
  );

  router.delete(
    '/teachers/:id',
    requireAuth,
    requireRole('admin'),
    async (req: AuthenticatedRequest, res: Response) => {
      const { id } = req.params;
      const db = loadDatabase();
      const existing = db.users.find((u) => u.id === id && u.role === 'teacher');
      if (!existing) {
        res.status(404).json({ error: 'Teacher not found.' });
        return;
      }

      await saveDatabase({
        ...db,
        users: db.users.filter((u) => u.id !== id),
        classes: db.classes.map((c) => ({
          ...c,
          teacherIds: c.teacherIds.filter((tid) => tid !== id),
        })),
      });

      res.json({ deletedId: id });
    },
  );

  // ---------------------------------------------------------------------------
  // CLASSES CRUD
  // ---------------------------------------------------------------------------
  router.get('/classes', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = loadDatabase();
    const user = req.authUser!;
    if (user.role === 'admin') {
      res.json(db.classes);
      return;
    }
    if (user.role === 'teacher') {
      res.json(db.classes.filter((c) => c.teacherIds.includes(user.id)));
      return;
    }
    const accessible = getAccessibleClassIds(db, user);
    res.json(db.classes.filter((c) => accessible.has(c.id)));
  });

  router.post(
    '/classes',
    requireAuth,
    requireRole('admin'),
    async (req: AuthenticatedRequest, res: Response) => {
      const { name, section, teacherIds, subjectIds } = req.body as {
        name?: unknown;
        section?: unknown;
        teacherIds?: unknown;
        subjectIds?: unknown;
      };

      if (!isNonEmptyString(name, 80) || !isNonEmptyString(section, 20)) {
        res.status(400).json({ error: 'Class name and section are required.' });
        return;
      }
      if (!Array.isArray(teacherIds) || !Array.isArray(subjectIds)) {
        res.status(400).json({ error: 'teacherIds and subjectIds must be arrays.' });
        return;
      }

      const db = loadDatabase();
      const validTeacherIds = teacherIds.filter(
        (id): id is string =>
          typeof id === 'string' && db.users.some((u) => u.id === id && u.role === 'teacher'),
      );
      const validSubjectIds = subjectIds.filter(
        (id): id is string => typeof id === 'string' && db.subjects.some((s) => s.id === id),
      );

      if (
        db.classes.some(
          (c) =>
            c.name.toLowerCase() === name.trim().toLowerCase() &&
            c.section.toLowerCase() === section.trim().toLowerCase(),
        )
      ) {
        res.status(409).json({ error: 'This class and section already exists.' });
        return;
      }

      const newClass: ClassGroup = {
        id: `cls-${crypto.randomUUID().slice(0, 8)}`,
        name: name.trim(),
        section: section.trim(),
        teacherIds: Array.from(new Set(validTeacherIds)),
        subjectIds: Array.from(new Set(validSubjectIds)),
      };

      await saveDatabase({
        ...db,
        classes: [...db.classes, newClass],
      });

      res.status(201).json(newClass);
    },
  );

  router.put(
    '/classes/:id',
    requireAuth,
    requireRole('admin'),
    async (req: AuthenticatedRequest, res: Response) => {
      const { id } = req.params;
      const { name, section, teacherIds, subjectIds } = req.body as {
        name?: unknown;
        section?: unknown;
        teacherIds?: unknown;
        subjectIds?: unknown;
      };

      const db = loadDatabase();
      const existing = db.classes.find((c) => c.id === id);
      if (!existing) {
        res.status(404).json({ error: 'Class not found.' });
        return;
      }

      if (!isNonEmptyString(name, 80) || !isNonEmptyString(section, 20)) {
        res.status(400).json({ error: 'Class name and section are required.' });
        return;
      }
      if (!Array.isArray(teacherIds) || !Array.isArray(subjectIds)) {
        res.status(400).json({ error: 'teacherIds and subjectIds must be arrays.' });
        return;
      }

      const validTeacherIds = teacherIds.filter(
        (tid): tid is string =>
          typeof tid === 'string' && db.users.some((u) => u.id === tid && u.role === 'teacher'),
      );
      const validSubjectIds = subjectIds.filter(
        (sid): sid is string => typeof sid === 'string' && db.subjects.some((s) => s.id === sid),
      );

      const updated: ClassGroup = {
        ...existing,
        name: name.trim(),
        section: section.trim(),
        teacherIds: Array.from(new Set(validTeacherIds)),
        subjectIds: Array.from(new Set(validSubjectIds)),
      };

      await saveDatabase({
        ...db,
        classes: db.classes.map((c) => (c.id === id ? updated : c)),
      });

      res.json(updated);
    },
  );

  router.delete(
    '/classes/:id',
    requireAuth,
    requireRole('admin'),
    async (req: AuthenticatedRequest, res: Response) => {
      const { id } = req.params;
      const db = loadDatabase();
      if (!db.classes.some((c) => c.id === id)) {
        res.status(404).json({ error: 'Class not found.' });
        return;
      }

      if (db.students.some((s) => s.classId === id)) {
        res.status(409).json({
          error: 'Cannot delete class with enrolled students. Reassign or remove students first.',
        });
        return;
      }

      await saveDatabase({
        ...db,
        classes: db.classes.filter((c) => c.id !== id),
        attendance: db.attendance.filter((a) => a.classId !== id),
      });

      res.json({ deletedId: id });
    },
  );

  // ---------------------------------------------------------------------------
  // SUBJECTS CRUD
  // ---------------------------------------------------------------------------
  router.get('/subjects', requireAuth, (_req: AuthenticatedRequest, res: Response) => {
    const db = loadDatabase();
    res.json(db.subjects);
  });

  router.post(
    '/subjects',
    requireAuth,
    requireRole('admin'),
    async (req: AuthenticatedRequest, res: Response) => {
      const { name, code } = req.body as { name?: unknown; code?: unknown };
      if (!isNonEmptyString(name, 80) || !isNonEmptyString(code, 20)) {
        res.status(400).json({ error: 'Subject name and code are required.' });
        return;
      }

      const db = loadDatabase();
      const normalizedCode = code.trim().toUpperCase();
      if (db.subjects.some((s) => s.code.toUpperCase() === normalizedCode)) {
        res.status(409).json({ error: 'A subject with this code already exists.' });
        return;
      }

      const newSubject: Subject = {
        id: `sub-${crypto.randomUUID().slice(0, 8)}`,
        name: name.trim(),
        code: normalizedCode,
      };

      await saveDatabase({
        ...db,
        subjects: [...db.subjects, newSubject],
      });

      res.status(201).json(newSubject);
    },
  );

  router.put(
    '/subjects/:id',
    requireAuth,
    requireRole('admin'),
    async (req: AuthenticatedRequest, res: Response) => {
      const { id } = req.params;
      const { name, code } = req.body as { name?: unknown; code?: unknown };

      const db = loadDatabase();
      const existing = db.subjects.find((s) => s.id === id);
      if (!existing) {
        res.status(404).json({ error: 'Subject not found.' });
        return;
      }
      if (!isNonEmptyString(name, 80) || !isNonEmptyString(code, 20)) {
        res.status(400).json({ error: 'Subject name and code are required.' });
        return;
      }

      const normalizedCode = code.trim().toUpperCase();
      if (db.subjects.some((s) => s.id !== id && s.code.toUpperCase() === normalizedCode)) {
        res.status(409).json({ error: 'Another subject already uses this code.' });
        return;
      }

      const updated: Subject = {
        ...existing,
        name: name.trim(),
        code: normalizedCode,
      };

      await saveDatabase({
        ...db,
        subjects: db.subjects.map((s) => (s.id === id ? updated : s)),
      });

      res.json(updated);
    },
  );

  router.delete(
    '/subjects/:id',
    requireAuth,
    requireRole('admin'),
    async (req: AuthenticatedRequest, res: Response) => {
      const { id } = req.params;
      const db = loadDatabase();
      if (!db.subjects.some((s) => s.id === id)) {
        res.status(404).json({ error: 'Subject not found.' });
        return;
      }

      await saveDatabase({
        ...db,
        subjects: db.subjects.filter((s) => s.id !== id),
        classes: db.classes.map((c) => ({
          ...c,
          subjectIds: c.subjectIds.filter((sid) => sid !== id),
        })),
        attendance: db.attendance.filter((a) => a.subjectId !== id),
      });

      res.json({ deletedId: id });
    },
  );

  // ---------------------------------------------------------------------------
  // ATTENDANCE MARKING, EDITING, QUERYING, AND STUDENT REPORTS
  // ---------------------------------------------------------------------------
  router.get(
    '/attendance',
    requireAuth,
    requireRole('admin', 'teacher'),
    (req: AuthenticatedRequest, res: Response) => {
      const db = loadDatabase();
      const user = req.authUser!;
      const { classId, subjectId, date } = req.query as {
        classId?: string;
        subjectId?: string;
        date?: string;
      };

      if (date && !isValidDateString(date)) {
        res.status(400).json({ error: 'Invalid date format. Use YYYY-MM-DD.' });
        return;
      }

      const accessible = getAccessibleClassIds(db, user);
      if (classId && classId !== 'all' && !accessible.has(classId)) {
        res.status(403).json({ error: 'You are not assigned to this class.' });
        return;
      }

      let records = db.attendance.filter((a) => accessible.has(a.classId));
      if (classId && classId !== 'all') {
        records = records.filter((a) => a.classId === classId);
      }
      if (subjectId && subjectId !== 'all') {
        records = records.filter((a) => a.subjectId === subjectId);
      }
      if (date) {
        records = records.filter((a) => a.date === date);
      }

      records.sort((a, b) => b.date.localeCompare(a.date));
      res.json(records);
    },
  );

  router.post(
    '/attendance',
    requireAuth,
    requireRole('admin', 'teacher'),
    async (req: AuthenticatedRequest, res: Response) => {
      const user = req.authUser!;
      const { classId, subjectId, date, records } = req.body as {
        classId?: unknown;
        subjectId?: unknown;
        date?: unknown;
        records?: unknown;
      };

      if (!isNonEmptyString(classId, 80)) {
        res.status(400).json({ error: 'classId is required.' });
        return;
      }
      if (!isNonEmptyString(subjectId, 80)) {
        res.status(400).json({ error: 'subjectId is required.' });
        return;
      }
      if (!isValidDateString(date)) {
        res.status(400).json({ error: 'Valid date (YYYY-MM-DD) is required.' });
        return;
      }
      if (!Array.isArray(records) || records.length === 0) {
        res.status(400).json({ error: 'At least one student attendance record is required.' });
        return;
      }

      const db = loadDatabase();
      const classGroup = db.classes.find((c) => c.id === classId);
      if (!classGroup) {
        res.status(404).json({ error: 'Class not found.' });
        return;
      }

      if (user.role === 'teacher' && !isTeacherAssignedToClass(user, classGroup)) {
        res.status(403).json({ error: 'You can only mark attendance for your assigned classes.' });
        return;
      }

      if (!db.subjects.some((s) => s.id === subjectId)) {
        res.status(404).json({ error: 'Subject not found.' });
        return;
      }

      // Enforce duplicate prevention for the same class + subject + date
      const duplicate = db.attendance.find(
        (a) => a.classId === classId && a.subjectId === subjectId && a.date === date,
      );
      if (duplicate) {
        res.status(409).json({
          error:
            'Attendance has already been marked for this class, subject, and date. Use edit instead.',
          existingId: duplicate.id,
        });
        return;
      }

      const classStudentIds = new Set(
        db.students.filter((s) => s.classId === classId).map((s) => s.id),
      );
      const seenStudents = new Set<string>();
      const sanitizedRecords: AttendanceEntryRecord[] = [];

      for (const item of records) {
        if (!item || typeof item !== 'object') {
          res.status(400).json({ error: 'Invalid attendance record entry.' });
          return;
        }
        const { studentId, status } = item as { studentId?: unknown; status?: unknown };
        if (typeof studentId !== 'string' || !classStudentIds.has(studentId)) {
          res.status(400).json({ error: `Student ${String(studentId)} does not belong to this class.` });
          return;
        }
        if (seenStudents.has(studentId)) {
          res.status(400).json({ error: `Duplicate student entry for ${studentId}.` });
          return;
        }
        if (typeof status !== 'string' || !VALID_STATUSES.has(status as AttendanceStatus)) {
          res.status(400).json({
            error: 'Status must be one of Present, Absent, Late, or Leave.',
          });
          return;
        }
        seenStudents.add(studentId);
        sanitizedRecords.push({ studentId, status: status as AttendanceStatus });
      }

      const created: AttendanceRecord = {
        id: `att-${crypto.randomUUID().slice(0, 10)}`,
        classId,
        subjectId,
        date,
        markedBy: user.id,
        updatedAt: new Date().toISOString(),
        records: sanitizedRecords,
      };

      await saveDatabase({
        ...db,
        attendance: [...db.attendance, created],
      });

      res.status(201).json(created);
    },
  );

  router.put(
    '/attendance/:id',
    requireAuth,
    requireRole('admin', 'teacher'),
    async (req: AuthenticatedRequest, res: Response) => {
      const { id } = req.params;
      const user = req.authUser!;
      const { records } = req.body as { records?: unknown };

      const db = loadDatabase();
      const existing = db.attendance.find((a) => a.id === id);
      if (!existing) {
        res.status(404).json({ error: 'Attendance session not found.' });
        return;
      }

      const classGroup = db.classes.find((c) => c.id === existing.classId);
      if (user.role === 'teacher') {
        if (!classGroup || !isTeacherAssignedToClass(user, classGroup)) {
          res.status(403).json({ error: 'You are not assigned to this class.' });
          return;
        }
        if (existing.date !== getTodayDateString()) {
          res.status(403).json({
            error: 'Teachers can only edit attendance for the same day it was recorded.',
          });
          return;
        }
      }

      if (!Array.isArray(records) || records.length === 0) {
        res.status(400).json({ error: 'Attendance records array is required.' });
        return;
      }

      const classStudentIds = new Set(
        db.students.filter((s) => s.classId === existing.classId).map((s) => s.id),
      );
      const seenStudents = new Set<string>();
      const sanitizedRecords: AttendanceEntryRecord[] = [];

      for (const item of records) {
        if (!item || typeof item !== 'object') {
          res.status(400).json({ error: 'Invalid attendance record entry.' });
          return;
        }
        const { studentId, status } = item as { studentId?: unknown; status?: unknown };
        if (typeof studentId !== 'string' || !classStudentIds.has(studentId)) {
          res.status(400).json({ error: `Student ${String(studentId)} does not belong to this class.` });
          return;
        }
        if (seenStudents.has(studentId)) {
          res.status(400).json({ error: `Duplicate student entry for ${studentId}.` });
          return;
        }
        if (typeof status !== 'string' || !VALID_STATUSES.has(status as AttendanceStatus)) {
          res.status(400).json({ error: 'Invalid attendance status.' });
          return;
        }
        seenStudents.add(studentId);
        sanitizedRecords.push({ studentId, status: status as AttendanceStatus });
      }

      const updated: AttendanceRecord = {
        ...existing,
        markedBy: user.id,
        updatedAt: new Date().toISOString(),
        records: sanitizedRecords,
      };

      await saveDatabase({
        ...db,
        attendance: db.attendance.map((a) => (a.id === id ? updated : a)),
      });

      res.json(updated);
    },
  );

  router.get('/attendance/student/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const { id } = req.params;
    const user = req.authUser!;
    const db = loadDatabase();

    const student = db.students.find((s) => s.id === id);
    if (!student) {
      res.status(404).json({ error: 'Student not found.' });
      return;
    }

    if (user.role === 'student') {
      const isSelf =
        student.userId === user.id || student.email.toLowerCase() === user.email.toLowerCase();
      if (!isSelf) {
        res.status(403).json({ error: 'Students can only view their own attendance.' });
        return;
      }
    } else if (user.role === 'teacher') {
      const accessible = getAccessibleClassIds(db, user);
      if (!accessible.has(student.classId)) {
        res.status(403).json({ error: 'You are not assigned to this student’s class.' });
        return;
      }
    }

    res.json(computeStudentReport(db, student));
  });

  // ---------------------------------------------------------------------------
  // REPORTS ENDPOINT (ADMIN & TEACHER SCOPED)
  // ---------------------------------------------------------------------------
  router.get(
    '/reports',
    requireAuth,
    requireRole('admin', 'teacher'),
    (req: AuthenticatedRequest, res: Response) => {
      const db = loadDatabase();
      const user = req.authUser!;
      const { classId, studentId, subjectId, from, to } = req.query as {
        classId?: string;
        studentId?: string;
        subjectId?: string;
        from?: string;
        to?: string;
      };

      if (from && !isValidDateString(from)) {
        res.status(400).json({ error: 'Invalid "from" date format. Use YYYY-MM-DD.' });
        return;
      }
      if (to && !isValidDateString(to)) {
        res.status(400).json({ error: 'Invalid "to" date format. Use YYYY-MM-DD.' });
        return;
      }

      const accessible = getAccessibleClassIds(db, user);
      if (classId && classId !== 'all' && !accessible.has(classId)) {
        res.status(403).json({ error: 'Access denied for this class.' });
        return;
      }

      let sessions = db.attendance.filter((a) => accessible.has(a.classId));
      if (classId && classId !== 'all') {
        sessions = sessions.filter((a) => a.classId === classId);
      }
      if (subjectId && subjectId !== 'all') {
        sessions = sessions.filter((a) => a.subjectId === subjectId);
      }
      if (from) {
        sessions = sessions.filter((a) => a.date >= from);
      }
      if (to) {
        sessions = sessions.filter((a) => a.date <= to);
      }

      const classMap = new Map(db.classes.map((c) => [c.id, c]));
      const subjectMap = new Map(db.subjects.map((s) => [s.id, s]));
      const userMap = new Map(db.users.map((u) => [u.id, u]));

      let targetStudents = db.students.filter((s) => accessible.has(s.classId));
      if (classId && classId !== 'all') {
        targetStudents = targetStudents.filter((s) => s.classId === classId);
      }
      if (studentId && studentId !== 'all') {
        targetStudents = targetStudents.filter((s) => s.id === studentId);
      }

      const studentAgg = new Map<
        string,
        { present: number; late: number; absent: number; leave: number }
      >();
      for (const stu of targetStudents) {
        studentAgg.set(stu.id, { present: 0, late: 0, absent: 0, leave: 0 });
      }

      let globalAttended = 0;
      let globalTotal = 0;

      const formattedSessions = sessions
        .slice()
        .sort((a, b) => b.date.localeCompare(a.date))
        .map((session) => {
          let presentCount = 0;
          let lateCount = 0;
          let absentCount = 0;
          let leaveCount = 0;

          const relevantRecords =
            studentId && studentId !== 'all'
              ? session.records.filter((r) => r.studentId === studentId)
              : session.records;

          for (const rec of relevantRecords) {
            const agg = studentAgg.get(rec.studentId);
            if (rec.status === 'Present') {
              presentCount += 1;
              if (agg) agg.present += 1;
            } else if (rec.status === 'Late') {
              lateCount += 1;
              if (agg) agg.late += 1;
            } else if (rec.status === 'Absent') {
              absentCount += 1;
              if (agg) agg.absent += 1;
            } else if (rec.status === 'Leave') {
              leaveCount += 1;
              if (agg) agg.leave += 1;
            }
          }

          const totalCount = presentCount + lateCount + absentCount + leaveCount;
          const attended = presentCount + lateCount;
          globalAttended += attended;
          globalTotal += totalCount;

          const cls = classMap.get(session.classId);
          const sub = subjectMap.get(session.subjectId);
          const marker = userMap.get(session.markedBy);

          return {
            id: session.id,
            date: session.date,
            classId: session.classId,
            className: cls ? `${cls.name} (${cls.section})` : 'Unknown Class',
            subjectId: session.subjectId,
            subjectName: sub?.name ?? 'Unknown Subject',
            subjectCode: sub?.code ?? 'SUB',
            markedByName: marker?.name ?? 'Staff',
            presentCount,
            lateCount,
            absentCount,
            leaveCount,
            totalCount,
            percentage: totalCount > 0 ? Math.round((attended / totalCount) * 1000) / 10 : 0,
          };
        });

      const rows = targetStudents.map((stu) => {
        const agg = studentAgg.get(stu.id) ?? { present: 0, late: 0, absent: 0, leave: 0 };
        const total = agg.present + agg.late + agg.absent + agg.leave;
        const attended = agg.present + agg.late;
        const percentage = total > 0 ? Math.round((attended / total) * 1000) / 10 : 100;
        const cls = classMap.get(stu.classId);

        return {
          studentId: stu.id,
          rollNo: stu.rollNo,
          studentName: stu.name,
          className: cls ? `${cls.name} (${cls.section})` : 'Unassigned',
          present: agg.present,
          late: agg.late,
          absent: agg.absent,
          leave: agg.leave,
          total,
          percentage,
          belowThreshold: total > 0 && percentage < 75,
        };
      });

      const payload: ReportSummaryResponse = {
        filters: {
          classId: classId && classId !== 'all' ? classId : null,
          studentId: studentId && studentId !== 'all' ? studentId : null,
          subjectId: subjectId && subjectId !== 'all' ? subjectId : null,
          from: from || null,
          to: to || null,
        },
        overallPercentage:
          globalTotal > 0 ? Math.round((globalAttended / globalTotal) * 1000) / 10 : 0,
        totalSessions: formattedSessions.length,
        totalStudentRecords: globalTotal,
        rows,
        records: formattedSessions,
      };

      res.json(payload);
    },
  );

  return router;
}
