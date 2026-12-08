import fs from 'node:fs';
import path from 'node:path';
import type {
  AttendanceEntryRecord,
  AttendanceRecord,
  AttendanceStatus,
  ClassGroup,
  Student,
  Subject,
  User,
} from '../src/types.ts';

export interface StoredUser extends User {
  passwordHash: string | null;
}

export interface DatabaseSchema {
  users: StoredUser[];
  students: Student[];
  classes: ClassGroup[];
  subjects: Subject[];
  attendance: AttendanceRecord[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'attendance-db.json');

export function getTodayDateString(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getRecentWeekdayStrings(count: number): string[] {
  const dates: string[] = [];
  const cursor = new Date();
  // Start from yesterday and move backwards so today remains open for live marking (except 1 sample session)
  cursor.setDate(cursor.getDate() - 1);
  while (dates.length < count) {
    const dayOfWeek = cursor.getDay();
    if (dayOfWeek !== 0 && dayOfWeek !== 6) {
      const year = cursor.getFullYear();
      const month = String(cursor.getMonth() + 1).padStart(2, '0');
      const day = String(cursor.getDate()).padStart(2, '0');
      dates.push(`${year}-${month}-${day}`);
    }
    cursor.setDate(cursor.getDate() - 1);
  }
  return dates.reverse();
}

function createSeedDatabase(): DatabaseSchema {
  const createdAt = new Date().toISOString();

  // 1 Admin + 2 Teachers + 20 Student User Accounts
  const adminUser: StoredUser = {
    id: 'usr-admin-1',
    name: 'Dr. Evelyn Harper',
    email: 'admin@northbridge.edu',
    role: 'admin',
    createdAt,
    passwordHash: null,
  };

  const teacherUsers: StoredUser[] = [
    {
      id: 'usr-teacher-1',
      name: 'Prof. Elena Vance',
      email: 'elena.vance@northbridge.edu',
      role: 'teacher',
      createdAt,
      passwordHash: null,
    },
    {
      id: 'usr-teacher-2',
      name: 'Prof. Marcus Chen',
      email: 'marcus.chen@northbridge.edu',
      role: 'teacher',
      createdAt,
      passwordHash: null,
    },
  ];

  // 3 Subjects
  const subjects: Subject[] = [
    { id: 'sub-math', name: 'Applied Mathematics', code: 'MATH-101' },
    { id: 'sub-phys', name: 'Classical Physics', code: 'PHYS-102' },
    { id: 'sub-cs', name: 'Computer Science', code: 'CS-103' },
  ];

  // 2 Classes (Teacher 1 teaches Grade 10-A; Teacher 2 teaches Grade 10-B, plus shared CS in 10-A)
  const classes: ClassGroup[] = [
    {
      id: 'cls-10a',
      name: 'Grade 10 Science',
      section: 'A',
      teacherIds: ['usr-teacher-1'],
      subjectIds: ['sub-math', 'sub-phys', 'sub-cs'],
    },
    {
      id: 'cls-10b',
      name: 'Grade 10 Engineering',
      section: 'B',
      teacherIds: ['usr-teacher-2'],
      subjectIds: ['sub-math', 'sub-phys', 'sub-cs'],
    },
  ];

  const sectionANames = [
    'Aarav Mehta',
    'Clara Jensen',
    'Devon Brooks',
    'Hannah Kowalski',
    'Ibrahim Al-Mansoor',
    'Maya Lin',
    'Noah Sterling',
    'Priya Nair',
    'Samuel Okafor',
    'Zoe Papadopoulos',
  ];

  const sectionBNames = [
    'Amara Diallo',
    'Benjamin Carter',
    'Chloe Moreau',
    'Daniel Park',
    'Elena Rostova',
    'Farhan Siddiqui',
    'Grace Gallagher',
    'Lucas Fernandez',
    'Nadia Petrov',
    'Owen Takahashi',
  ];

  const students: Student[] = [];
  const studentUsers: StoredUser[] = [];

  sectionANames.forEach((fullName, idx) => {
    const num = String(idx + 1).padStart(2, '0');
    const slug = fullName.toLowerCase().replace(/[^a-z]+/g, '.');
    const studentId = `stu-10a-${num}`;
    const userId = `usr-stu-10a-${num}`;
    const email = `${slug}@student.northbridge.edu`;
    students.push({
      id: studentId,
      name: fullName,
      rollNo: `10A-${num}`,
      classId: 'cls-10a',
      email,
      userId,
    });
    studentUsers.push({
      id: userId,
      name: fullName,
      email,
      role: 'student',
      createdAt,
      passwordHash: null,
    });
  });

  sectionBNames.forEach((fullName, idx) => {
    const num = String(idx + 1).padStart(2, '0');
    const slug = fullName.toLowerCase().replace(/[^a-z]+/g, '.');
    const studentId = `stu-10b-${num}`;
    const userId = `usr-stu-10b-${num}`;
    const email = `${slug}@student.northbridge.edu`;
    students.push({
      id: studentId,
      name: fullName,
      rollNo: `10B-${num}`,
      classId: 'cls-10b',
      email,
      userId,
    });
    studentUsers.push({
      id: userId,
      name: fullName,
      email,
      role: 'student',
      createdAt,
      passwordHash: null,
    });
  });

  // Deterministic realistic attendance across 16 recent weekdays + 1 session today
  // Intentionally place stu-10a-04 (Hannah Kowalski), stu-10a-09 (Samuel Okafor), and stu-10b-07 (Grace Gallagher) below 75%
  const lowAttendanceIds = new Set(['stu-10a-04', 'stu-10a-09', 'stu-10b-07']);
  const attendance: AttendanceRecord[] = [];
  const pastDates = getRecentWeekdayStrings(16);

  const pickStatus = (studentId: string, dayIdx: number, subIdx: number): AttendanceStatus => {
    const seed =
      studentId.charCodeAt(studentId.length - 1) * 7 +
      studentId.charCodeAt(studentId.length - 2) * 13 +
      dayIdx * 5 +
      subIdx * 11;
    if (lowAttendanceIds.has(studentId)) {
      const mod = seed % 10;
      if (mod < 3) return 'Absent';
      if (mod === 3) return 'Leave';
      if (mod === 4) return 'Late';
      return 'Present';
    }
    const mod = seed % 20;
    if (mod === 0) return 'Absent';
    if (mod === 1) return 'Leave';
    if (mod === 2 || mod === 3) return 'Late';
    return 'Present';
  };

  pastDates.forEach((date, dayIdx) => {
    // Rotate 2 subjects per day per class to build realistic trend & subject breakdowns
    const daySubjects = [subjects[dayIdx % 3], subjects[(dayIdx + 1) % 3]];
    classes.forEach((cls) => {
      const classStudents = students.filter((s) => s.classId === cls.id);
      const markedBy = cls.teacherIds[0] || adminUser.id;
      daySubjects.forEach((sub, subIdx) => {
        const records: AttendanceEntryRecord[] = classStudents.map((stu) => ({
          studentId: stu.id,
          status: pickStatus(stu.id, dayIdx, subIdx),
        }));
        attendance.push({
          id: `att-${cls.id}-${sub.id}-${date}`,
          classId: cls.id,
          subjectId: sub.id,
          date,
          markedBy,
          updatedAt: `${date}T09:15:00.000Z`,
          records,
        });
      });
    });
  });

  // Seed 1 session for Today on Class 10-A Mathematics so today's KPI cards show live metrics immediately,
  // while leaving Physics, CS, and Class 10-B open for immediate marking today!
  const today = getTodayDateString();
  const classAStudents = students.filter((s) => s.classId === 'cls-10a');
  attendance.push({
    id: `att-cls-10a-sub-math-${today}`,
    classId: 'cls-10a',
    subjectId: 'sub-math',
    date: today,
    markedBy: 'usr-teacher-1',
    updatedAt: new Date().toISOString(),
    records: classAStudents.map((stu, idx) => ({
      studentId: stu.id,
      status: idx === 3 ? 'Absent' : idx === 8 ? 'Late' : 'Present',
    })),
  });

  return {
    users: [adminUser, ...teacherUsers, ...studentUsers],
    students,
    classes,
    subjects,
    attendance,
  };
}

let dbCache: DatabaseSchema | null = null;
let writeQueue: Promise<void> = Promise.resolve();

export function loadDatabase(): DatabaseSchema {
  if (dbCache) return dbCache;

  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  if (fs.existsSync(DB_FILE)) {
    try {
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      const parsed = JSON.parse(raw) as DatabaseSchema;
      if (
        Array.isArray(parsed.users) &&
        Array.isArray(parsed.students) &&
        Array.isArray(parsed.classes) &&
        Array.isArray(parsed.subjects) &&
        Array.isArray(parsed.attendance)
      ) {
        dbCache = parsed;
        return dbCache;
      }
    } catch {
      // Fallback to fresh seed if corrupted
    }
  }

  dbCache = createSeedDatabase();
  fs.writeFileSync(DB_FILE, JSON.stringify(dbCache, null, 2), 'utf8');
  return dbCache;
}

export async function saveDatabase(nextDb: DatabaseSchema): Promise<void> {
  dbCache = nextDb;
  const serialized = JSON.stringify(nextDb, null, 2);
  writeQueue = writeQueue.then(async () => {
    if (!fs.existsSync(DATA_DIR)) {
      await fs.promises.mkdir(DATA_DIR, { recursive: true });
    }
    const tmpFile = `${DB_FILE}.${process.pid}.${Date.now()}.tmp`;
    await fs.promises.writeFile(tmpFile, serialized, 'utf8');
    await fs.promises.rename(tmpFile, DB_FILE);
  });
  return writeQueue;
}

export function sanitizeUser(user: StoredUser): User {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt,
  };
}

export function isWorkspaceSetupRequired(db: DatabaseSchema): boolean {
  // Setup is required when no user in the database has a claimed password hash yet
  return db.users.every((u) => !u.passwordHash);
}
