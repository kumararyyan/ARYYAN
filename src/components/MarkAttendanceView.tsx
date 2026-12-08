import React, { useEffect, useMemo, useState } from 'react';
import { CheckCheck, Lock, Save, Search } from 'lucide-react';
import { api, ApiError } from '../lib/api.ts';
import { useToast } from '../context/ToastContext.tsx';
import type {
  AttendanceRecord,
  AttendanceStatus,
  ClassGroup,
  Student,
  Subject,
  User,
} from '../types.ts';

interface MarkAttendanceViewProps {
  user: User;
}

const STATUS_OPTIONS: AttendanceStatus[] = ['Present', 'Absent', 'Late', 'Leave'];

function getLocalToday(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function MarkAttendanceView({ user }: MarkAttendanceViewProps) {
  const { addToast } = useToast();
  const todayStr = useMemo(() => getLocalToday(), []);

  const [classes, setClasses] = useState<ClassGroup[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [loadingInit, setLoadingInit] = useState(true);

  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('');
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [existingRecord, setExistingRecord] = useState<AttendanceRecord | null>(null);
  const [loadingSession, setLoadingSession] = useState(false);
  const [saving, setSaving] = useState(false);
  const [statusMap, setStatusMap] = useState<Record<string, AttendanceStatus>>({});

  useEffect(() => {
    let cancelled = false;
    setLoadingInit(true);

    Promise.all([api.getClasses(), api.getSubjects(), api.getStudents()])
      .then(([clsList, subList, stuList]) => {
        if (cancelled) return;
        setClasses(clsList);
        setSubjects(subList);
        setStudents(stuList);
        if (clsList.length > 0) {
          setSelectedClassId(clsList[0].id);
          const firstSub = clsList[0].subjectIds[0] ?? subList[0]?.id ?? '';
          setSelectedSubjectId(firstSub);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          addToast(err instanceof ApiError ? err.message : 'Failed to load class roster.', 'error');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingInit(false);
      });

    return () => {
      cancelled = true;
    };
  }, [addToast]);

  const activeClass = useMemo(
    () => classes.find((c) => c.id === selectedClassId) ?? null,
    [classes, selectedClassId],
  );

  const classSubjects = useMemo(() => {
    if (!activeClass) return subjects;
    const assigned = subjects.filter((s) => activeClass.subjectIds.includes(s.id));
    return assigned.length > 0 ? assigned : subjects;
  }, [activeClass, subjects]);

  useEffect(() => {
    if (classSubjects.length > 0 && !classSubjects.some((s) => s.id === selectedSubjectId)) {
      setSelectedSubjectId(classSubjects[0].id);
    }
  }, [classSubjects, selectedSubjectId]);

  const classStudents = useMemo(
    () =>
      students
        .filter((s) => s.classId === selectedClassId)
        .sort((a, b) => a.rollNo.localeCompare(b.rollNo)),
    [students, selectedClassId],
  );

  // Check if attendance already exists for (classId, subjectId, date)
  useEffect(() => {
    if (!selectedClassId || !selectedSubjectId || !selectedDate) return;

    let cancelled = false;
    setLoadingSession(true);

    api
      .getAttendance({
        classId: selectedClassId,
        subjectId: selectedSubjectId,
        date: selectedDate,
      })
      .then((list) => {
        if (cancelled) return;
        const found = list[0] ?? null;
        setExistingRecord(found);

        const nextMap: Record<string, AttendanceStatus> = {};
        for (const stu of classStudents) {
          const entry = found?.records.find((r) => r.studentId === stu.id);
          nextMap[stu.id] = entry?.status ?? 'Present';
        }
        setStatusMap(nextMap);
      })
      .catch((err) => {
        if (!cancelled) {
          addToast(
            err instanceof ApiError ? err.message : 'Failed to check existing attendance.',
            'error',
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingSession(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedClassId, selectedSubjectId, selectedDate, classStudents, addToast]);

  const isTeacherPastLocked =
    user.role === 'teacher' && existingRecord !== null && selectedDate !== todayStr;

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return classStudents;
    return classStudents.filter(
      (s) => s.name.toLowerCase().includes(q) || s.rollNo.toLowerCase().includes(q),
    );
  }, [classStudents, searchQuery]);

  const counts = useMemo(() => {
    const summary = { Present: 0, Absent: 0, Late: 0, Leave: 0 };
    for (const stu of classStudents) {
      const st = statusMap[stu.id] ?? 'Present';
      summary[st] += 1;
    }
    return summary;
  }, [classStudents, statusMap]);

  const handleMarkAllPresent = () => {
    if (isTeacherPastLocked) return;
    const next: Record<string, AttendanceStatus> = {};
    for (const stu of classStudents) {
      next[stu.id] = 'Present';
    }
    setStatusMap(next);
    addToast('All students set to Present. Toggle any exceptions before saving.', 'info');
  };

  const handleStatusChange = (studentId: string, status: AttendanceStatus) => {
    if (isTeacherPastLocked) return;
    setStatusMap((prev) => ({ ...prev, [studentId]: status }));
  };

  const handleSubmit = async () => {
    if (!selectedClassId || !selectedSubjectId || !selectedDate || classStudents.length === 0) {
      return;
    }
    if (isTeacherPastLocked) {
      addToast('Teachers can only edit attendance on the same day it was recorded.', 'error');
      return;
    }

    const records = classStudents.map((stu) => ({
      studentId: stu.id,
      status: statusMap[stu.id] ?? 'Present',
    }));

    setSaving(true);
    try {
      if (existingRecord) {
        const updated = await api.updateAttendance(existingRecord.id, records);
        setExistingRecord(updated);
        addToast('Attendance session updated successfully.', 'success');
      } else {
        const created = await api.markAttendance({
          classId: selectedClassId,
          subjectId: selectedSubjectId,
          date: selectedDate,
          records,
        });
        setExistingRecord(created);
        addToast('Attendance saved successfully.', 'success');
      }
    } catch (err) {
      addToast(err instanceof ApiError ? err.message : 'Unable to save attendance.', 'error');
    } finally {
      setSaving(false);
    }
  };

  if (loadingInit) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 animate-pulse space-y-4">
        <div className="h-6 w-56 bg-slate-200 dark:bg-slate-800 rounded" />
        <div className="h-10 w-full bg-slate-200 dark:bg-slate-800 rounded" />
        <div className="h-64 w-full bg-slate-200 dark:bg-slate-800 rounded" />
      </div>
    );
  }

  if (classes.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center">
        <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
          No classes assigned
        </h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Ask an administrator to assign you to a class before marking attendance.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 flex-1">
            <div>
              <label
                htmlFor="att-class"
                className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5"
              >
                Class
              </label>
              <select
                id="att-class"
                value={selectedClassId}
                onChange={(e) => setSelectedClassId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.section})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="att-subject"
                className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5"
              >
                Subject
              </label>
              <select
                id="att-subject"
                value={selectedSubjectId}
                onChange={(e) => setSelectedSubjectId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                {classSubjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code} · {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="att-date"
                className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5"
              >
                Session Date
              </label>
              <input
                id="att-date"
                type="date"
                value={selectedDate}
                max={todayStr}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleMarkAllPresent}
              disabled={isTeacherPastLocked || classStudents.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
            >
              <CheckCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>Mark All Present</span>
            </button>

            <button
              type="button"
              onClick={handleSubmit}
              disabled={saving || loadingSession || isTeacherPastLocked || classStudents.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 px-4 py-2 text-xs font-medium text-white transition-colors whitespace-nowrap"
            >
              <Save className="w-4 h-4" />
              <span>
                {saving
                  ? 'Saving…'
                  : existingRecord
                    ? 'Update Attendance'
                    : 'Submit Attendance'}
              </span>
            </button>
          </div>
        </div>

        {/* Session State Banner */}
        {existingRecord && (
          <div
            className={`mt-4 rounded-lg border px-4 py-2.5 text-xs flex items-center justify-between gap-3 ${
              isTeacherPastLocked
                ? 'border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200'
                : 'border-indigo-200 dark:border-indigo-900 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-900 dark:text-indigo-200'
            }`}
          >
            <div className="flex items-center gap-2">
              {isTeacherPastLocked && <Lock className="w-4 h-4 shrink-0" />}
              <span>
                {isTeacherPastLocked
                  ? `Attendance for ${selectedDate} is locked. Teachers can only edit attendance on the same day it was recorded.`
                  : `Existing attendance loaded for ${selectedDate}. Duplicate entries are blocked—saving will update this session.`}
              </span>
            </div>
            <span className="font-mono shrink-0">
              {existingRecord.updatedAt ? existingRecord.updatedAt.slice(0, 10) : selectedDate}
            </span>
          </div>
        )}
      </div>

      {/* Roster Table */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
          <div className="flex flex-wrap items-center gap-4 text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
            <span>Total: {classStudents.length}</span>
            <span aria-hidden="true">·</span>
            <span className="text-emerald-600 dark:text-emerald-400">
              Present: {counts.Present}
            </span>
            <span aria-hidden="true">·</span>
            <span className="text-amber-600 dark:text-amber-400">Late: {counts.Late}</span>
            <span aria-hidden="true">·</span>
            <span className="text-rose-600 dark:text-rose-400">Absent: {counts.Absent}</span>
            <span aria-hidden="true">·</span>
            <span>Leave: {counts.Leave}</span>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter student or roll no…"
              className="pl-9 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
        </div>

        {loadingSession ? (
          <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
            Loading session records…
          </div>
        ) : filteredStudents.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
            No students found in this class.
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {filteredStudents.map((stu) => {
              const currentStatus = statusMap[stu.id] ?? 'Present';
              return (
                <div
                  key={stu.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums w-16 shrink-0">
                        {stu.rollNo}
                      </span>
                      <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {stu.name}
                      </span>
                    </div>
                  </div>

                  <div
                    role="group"
                    aria-label={`Attendance status for ${stu.name}`}
                    className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 self-start sm:self-auto"
                  >
                    {STATUS_OPTIONS.map((opt) => {
                      const active = currentStatus === opt;
                      let activeClass =
                        'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm';
                      if (active && opt === 'Present') {
                        activeClass = 'bg-emerald-600 text-white';
                      } else if (active && opt === 'Absent') {
                        activeClass = 'bg-rose-600 text-white';
                      } else if (active && opt === 'Late') {
                        activeClass = 'bg-amber-600 text-white';
                      } else if (active && opt === 'Leave') {
                        activeClass = 'bg-slate-700 text-white';
                      }

                      return (
                        <button
                          key={opt}
                          type="button"
                          disabled={isTeacherPastLocked}
                          onClick={() => handleStatusChange(stu.id, opt)}
                          className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap disabled:opacity-60 ${
                            active
                              ? activeClass
                              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
