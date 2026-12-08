import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CalendarDays, Search } from 'lucide-react';
import { api, ApiError } from '../lib/api.ts';
import type { AttendanceStatus, Student, StudentAttendanceReport } from '../types.ts';
import { AttendanceCalendar } from './AttendanceCalendar.tsx';
import { SubjectAttendanceBarChart } from './Charts.tsx';

interface StudentDashboardProps {
  student: Student | null;
  activeTab: string;
}

export function StudentDashboard({ student, activeTab }: StudentDashboardProps) {
  const [report, setReport] = useState<StudentAttendanceReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [subjectFilter, setSubjectFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | AttendanceStatus>('all');
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    if (!student) {
      setLoading(false);
      setError('No student profile is linked to this account.');
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    api
      .getStudentAttendance(student.id)
      .then((res) => {
        if (!cancelled) setReport(res);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof ApiError ? err.message : 'Failed to load attendance.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [student]);

  const filteredHistory = useMemo(() => {
    if (!report) return [];
    return report.history.filter((row) => {
      if (subjectFilter !== 'all' && row.subjectId !== subjectFilter) return false;
      if (statusFilter !== 'all' && row.status !== statusFilter) return false;
      if (searchTerm.trim()) {
        const q = searchTerm.trim().toLowerCase();
        return (
          row.subjectName.toLowerCase().includes(q) ||
          row.subjectCode.toLowerCase().includes(q) ||
          row.date.includes(q)
        );
      }
      return true;
    });
  }, [report, subjectFilter, statusFilter, searchTerm]);

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-28 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
            />
          ))}
        </div>
        <div className="h-80 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900" />
      </div>
    );
  }

  if (error || !report) {
    return (
      <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 p-6 text-sm text-rose-800 dark:text-rose-200">
        {error ?? 'Attendance data unavailable.'}
      </div>
    );
  }

  const belowSubjects = report.subjectBreakdown.filter((s) => s.belowThreshold);

  return (
    <div className="space-y-6">
      {/* Low Attendance Alert Banner */}
      {(report.belowThreshold || belowSubjects.length > 0) && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 dark:border-rose-900/80 bg-rose-50 dark:bg-rose-950/40 p-4 flex items-start gap-3"
        >
          <AlertTriangle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
          <div className="text-sm text-rose-900 dark:text-rose-100">
            <div className="font-semibold">
              Attendance Warning: Below 75% Requirement
            </div>
            <p className="mt-1 text-rose-800 dark:text-rose-200/90">
              {report.belowThreshold
                ? `Your overall attendance is ${report.overallPercentage.toFixed(1)}%, which is below the mandatory 75.0% academic threshold.`
                : `You are below 75.0% in ${belowSubjects.map((s) => `${s.subjectName} (${s.percentage.toFixed(1)}%)`).join(', ')}.`}
            </p>
          </div>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Overall Attendance
          </div>
          <div
            className={`mt-2 font-mono text-3xl font-semibold tabular-nums ${
              report.belowThreshold
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {report.overallPercentage.toFixed(1)}%
          </div>
          <div className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            {report.belowThreshold ? 'Below 75% minimum' : 'Satisfactory standing'}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Sessions Attended
          </div>
          <div className="mt-2 font-mono text-3xl font-semibold tabular-nums text-slate-900 dark:text-white">
            {report.attendedCount}
            <span className="text-base font-normal text-slate-400"> / {report.totalSessions}</span>
          </div>
          <div className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            {report.presentCount} Present · {report.lateCount} Late
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Absences & Leaves
          </div>
          <div className="mt-2 font-mono text-3xl font-semibold tabular-nums text-slate-900 dark:text-white">
            {report.absentCount + report.leaveCount}
          </div>
          <div className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            {report.absentCount} Absent · {report.leaveCount} Leave
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Class & Roll Number
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
            {report.student.rollNo}
          </div>
          <div className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 truncate">
            {report.classGroup
              ? `${report.classGroup.name} · Section ${report.classGroup.section}`
              : 'Unassigned'}
          </div>
        </div>
      </div>

      {/* Subject-wise Breakdown & Chart */}
      {(activeTab === 'dashboard' || activeTab === 'subjects') && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white mb-1">
              Subject-wise Percentage
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
              Dashed threshold marks the 75% minimum requirement.
            </p>
            <SubjectAttendanceBarChart data={report.subjectBreakdown} />
          </section>

          <section className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white mb-4">
              Subject Standing
            </h2>
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {report.subjectBreakdown.map((sub) => (
                <div key={sub.subjectId} className="py-3.5 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {sub.subjectName}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                        {sub.subjectCode} · {sub.attendedCount}/{sub.totalSessions} sessions
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div
                        className={`font-mono text-sm font-semibold tabular-nums ${
                          sub.belowThreshold
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        {sub.percentage.toFixed(1)}%
                      </div>
                      {sub.belowThreshold && (
                        <div className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                          <AlertTriangle className="w-3 h-3" />
                          <span>Below 75%</span>
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="mt-2 h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        sub.belowThreshold
                          ? 'bg-rose-600 dark:bg-rose-500'
                          : 'bg-indigo-600 dark:bg-indigo-500'
                      }`}
                      style={{ width: `${Math.min(100, sub.percentage)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* Calendar View */}
      {(activeTab === 'dashboard' || activeTab === 'calendar') && (
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="flex items-center gap-2 mb-4">
            <CalendarDays className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Monthly Attendance Calendar
            </h2>
          </div>
          <AttendanceCalendar history={report.history} />
        </section>
      )}

      {/* Attendance History Table */}
      {(activeTab === 'dashboard' || activeTab === 'history') && (
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Attendance History
            </h2>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search subject or date…"
                  className="pl-9 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <select
                value={subjectFilter}
                onChange={(e) => setSubjectFilter(e.target.value)}
                aria-label="Filter by subject"
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="all">All Subjects</option>
                {report.subjectBreakdown.map((s) => (
                  <option key={s.subjectId} value={s.subjectId}>
                    {s.subjectName}
                  </option>
                ))}
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'all' | AttendanceStatus)}
                aria-label="Filter by status"
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="all">All Statuses</option>
                <option value="Present">Present</option>
                <option value="Late">Late</option>
                <option value="Absent">Absent</option>
                <option value="Leave">Leave</option>
              </select>
            </div>
          </div>

          {filteredHistory.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
              No attendance records match your filters.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 pr-4">Date</th>
                    <th className="py-2.5 px-4">Subject</th>
                    <th className="py-2.5 px-4">Code</th>
                    <th className="py-2.5 pl-4 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {filteredHistory.map((item, idx) => (
                    <tr
                      key={`${item.date}-${item.subjectId}-${idx}`}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/40"
                    >
                      <td className="py-2.5 pr-4 font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {item.date}
                      </td>
                      <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-slate-100">
                        {item.subjectName}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-xs text-slate-500 dark:text-slate-400">
                        {item.subjectCode}
                      </td>
                      <td className="py-2.5 pl-4 text-right font-medium">
                        <span
                          className={
                            item.status === 'Present'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : item.status === 'Late'
                                ? 'text-amber-600 dark:text-amber-400'
                                : item.status === 'Absent'
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : 'text-slate-600 dark:text-slate-400'
                          }
                        >
                          {item.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
