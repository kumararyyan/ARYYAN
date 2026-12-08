import React, { useEffect, useState } from 'react';
import { AlertTriangle, CalendarDays, CheckSquare, X } from 'lucide-react';
import { api, ApiError } from '../lib/api.ts';
import type { DashboardMetrics, StudentAttendanceReport, User } from '../types.ts';
import { AttendanceCalendar } from './AttendanceCalendar.tsx';
import { MonthlyTrendLineChart, SubjectAttendanceBarChart } from './Charts.tsx';

interface OverviewDashboardProps {
  user: User;
  onNavigateMarkAttendance: () => void;
}

export function OverviewDashboard({
  user,
  onNavigateMarkAttendance,
}: OverviewDashboardProps) {
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [inspectedReport, setInspectedReport] = useState<StudentAttendanceReport | null>(null);
  const [loadingInspector, setLoadingInspector] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    api
      .getDashboard()
      .then((res) => {
        if (!cancelled) setMetrics(res);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof ApiError ? err.message : 'Failed to load dashboard metrics.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const handleInspectStudent = async (studentId: string) => {
    setLoadingInspector(true);
    try {
      const rep = await api.getStudentAttendance(studentId);
      setInspectedReport(rep);
    } catch {
      // Handled silently if closed
    } finally {
      setLoadingInspector(false);
    }
  };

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
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="h-72 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900" />
          <div className="h-72 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900" />
        </div>
      </div>
    );
  }

  if (error || !metrics) {
    return (
      <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 p-6 text-sm text-rose-800 dark:text-rose-200">
        {error ?? 'Dashboard data unavailable.'}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white tracking-tight">
            {user.role === 'admin' ? 'Institution Overview' : 'Assigned Classes Overview'}
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Real-time attendance summary, subject benchmarks, and low-attendance alerts.
          </p>
        </div>

        <button
          type="button"
          onClick={onNavigateMarkAttendance}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-4 py-2.5 text-sm font-medium text-white transition-colors whitespace-nowrap shrink-0"
        >
          <CheckSquare className="w-4 h-4" />
          <span>Mark Today&apos;s Attendance</span>
        </button>
      </div>

      {/* 4 Required KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Total Students
          </div>
          <div className="mt-2 font-mono text-3xl font-semibold tabular-nums text-slate-900 dark:text-white">
            {metrics.totalStudents}
          </div>
          <div className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            {user.role === 'admin' ? 'Enrolled across all classes' : 'In your assigned classes'}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Today&apos;s Attendance
          </div>
          <div className="mt-2 font-mono text-3xl font-semibold tabular-nums text-indigo-600 dark:text-indigo-400">
            {metrics.classesTakenToday > 0
              ? `${metrics.todayAttendancePercentage.toFixed(1)}%`
              : '—'}
          </div>
          <div className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            {metrics.classesTakenToday > 0
              ? 'Present & late across today’s sessions'
              : 'No sessions recorded yet today'}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Classes Taken Today
          </div>
          <div className="mt-2 font-mono text-3xl font-semibold tabular-nums text-slate-900 dark:text-white">
            {metrics.classesTakenToday}
          </div>
          <div className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            Submitted subject sessions today
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Low-Attendance Students
          </div>
          <div
            className={`mt-2 font-mono text-3xl font-semibold tabular-nums ${
              metrics.lowAttendanceStudentsCount > 0
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {metrics.lowAttendanceStudentsCount}
          </div>
          <div className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            Students below 75.0% threshold
          </div>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Monthly Attendance Trend
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Daily attendance rate across recent recorded sessions (75% benchmark dashed)
              </p>
            </div>
          </div>
          <MonthlyTrendLineChart data={metrics.monthlyTrend} />
        </section>

        <section className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="mb-4">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Subject-wise Percentage
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Aggregate attendance rate by subject
            </p>
          </div>
          <SubjectAttendanceBarChart data={metrics.subjectPercentages} />
        </section>
      </div>

      {/* Low Attendance Watchlist */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <div className="flex items-center justify-between gap-4 mb-4">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400" />
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Low-Attendance Watchlist (&lt; 75%)
            </h3>
          </div>
          <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
            {metrics.lowAttendanceStudents.length} flagged
          </span>
        </div>

        {metrics.lowAttendanceStudents.length === 0 ? (
          <div className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
            All students in scope currently meet or exceed the 75% attendance requirement.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pr-4">Roll No</th>
                  <th className="py-2.5 px-4">Student</th>
                  <th className="py-2.5 px-4">Class</th>
                  <th className="py-2.5 px-4 text-right">Sessions</th>
                  <th className="py-2.5 px-4 text-right">Attendance %</th>
                  <th className="py-2.5 pl-4 text-right">Calendar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {metrics.lowAttendanceStudents.map((stu) => (
                  <tr
                    key={stu.studentId}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40"
                  >
                    <td className="py-2.5 pr-4 font-mono text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                      {stu.rollNo}
                    </td>
                    <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-slate-100">
                      {stu.name}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300">
                      {stu.className}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      {stu.totalSessions}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono font-semibold tabular-nums text-rose-600 dark:text-rose-400">
                      {stu.percentage.toFixed(1)}%
                    </td>
                    <td className="py-2.5 pl-4 text-right">
                      <button
                        type="button"
                        onClick={() => handleInspectStudent(stu.studentId)}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
                      >
                        <CalendarDays className="w-3.5 h-3.5" />
                        <span>Inspect</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Student Calendar Inspector Modal */}
      {(inspectedReport || loadingInspector) && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label="Student attendance calendar"
        >
          <div className="w-full max-w-4xl rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800 mb-5">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  {loadingInspector
                    ? 'Loading student calendar…'
                    : `${inspectedReport?.student.name} · ${inspectedReport?.student.rollNo}`}
                </h3>
                {inspectedReport && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Overall: {inspectedReport.overallPercentage.toFixed(1)}% ·{' '}
                    {inspectedReport.attendedCount}/{inspectedReport.totalSessions} sessions
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setInspectedReport(null)}
                aria-label="Close modal"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {inspectedReport && <AttendanceCalendar history={inspectedReport.history} />}
          </div>
        </div>
      )}
    </div>
  );
}
