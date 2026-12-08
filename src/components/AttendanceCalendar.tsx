import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { AttendanceStatus, StudentHistoryDay } from '../types.ts';

interface AttendanceCalendarProps {
  history: StudentHistoryDay[];
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const STATUS_STYLE: Record<
  AttendanceStatus,
  { cell: string; label: string; short: string }
> = {
  Present: {
    cell: 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800/80 text-emerald-900 dark:text-emerald-200',
    label: 'Present',
    short: 'P',
  },
  Late: {
    cell: 'bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800/80 text-amber-900 dark:text-amber-200',
    label: 'Late',
    short: 'L',
  },
  Absent: {
    cell: 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800/80 text-rose-900 dark:text-rose-200',
    label: 'Absent',
    short: 'A',
  },
  Leave: {
    cell: 'bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200',
    label: 'Leave',
    short: 'LV',
  },
};

function summarizeDayStatus(entries: StudentHistoryDay[]): AttendanceStatus {
  if (entries.some((e) => e.status === 'Absent')) return 'Absent';
  if (entries.some((e) => e.status === 'Late')) return 'Late';
  if (entries.some((e) => e.status === 'Leave')) return 'Leave';
  return 'Present';
}

export function AttendanceCalendar({ history }: AttendanceCalendarProps) {
  const initialMonth = useMemo(() => {
    if (history.length > 0) {
      const [y, m] = history[0].date.split('-').map(Number);
      return new Date(y, m - 1, 1);
    }
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  }, [history]);

  const [viewDate, setViewDate] = useState<Date>(initialMonth);
  const [selectedDate, setSelectedDate] = useState<string | null>(
    history[0]?.date ?? null,
  );

  const byDate = useMemo(() => {
    const map = new Map<string, StudentHistoryDay[]>();
    for (const item of history) {
      if (!map.has(item.date)) map.set(item.date, []);
      map.get(item.date)!.push(item);
    }
    return map;
  }, [history]);

  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();
  const firstDayOffset = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const monthLabel = viewDate.toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  const cells: Array<{ day: number | null; dateStr: string | null }> = [];
  for (let i = 0; i < firstDayOffset; i += 1) {
    cells.push({ day: null, dateStr: null });
  }
  for (let d = 1; d <= daysInMonth; d += 1) {
    const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    cells.push({ day: d, dateStr });
  }

  const selectedEntries = selectedDate ? byDate.get(selectedDate) ?? [] : [];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div className="lg:col-span-2">
        <div className="flex items-center justify-between mb-4">
          <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {monthLabel}
          </h4>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setViewDate(new Date(year, month - 1, 1))}
              aria-label="Previous month"
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewDate(new Date(year, month + 1, 1))}
              aria-label="Next month"
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-1.5 mb-2">
          {WEEKDAYS.map((wd) => (
            <div
              key={wd}
              className="text-center text-xs font-medium text-slate-500 dark:text-slate-400 py-1"
            >
              {wd}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1.5">
          {cells.map((cell, idx) => {
            if (!cell.day || !cell.dateStr) {
              return <div key={`empty-${idx}`} className="h-14 sm:h-16 rounded-lg" />;
            }

            const entries = byDate.get(cell.dateStr) ?? [];
            const hasEntries = entries.length > 0;
            const summaryStatus = hasEntries ? summarizeDayStatus(entries) : null;
            const style = summaryStatus ? STATUS_STYLE[summaryStatus] : null;
            const isSelected = selectedDate === cell.dateStr;

            return (
              <button
                key={cell.dateStr}
                type="button"
                onClick={() => setSelectedDate(cell.dateStr)}
                className={`h-14 sm:h-16 rounded-lg border p-1.5 flex flex-col justify-between text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                  style
                    ? style.cell
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                } ${isSelected ? 'ring-2 ring-indigo-600 dark:ring-indigo-400' : ''}`}
              >
                <span className="text-xs font-mono tabular-nums font-medium">
                  {cell.day}
                </span>
                {hasEntries && style && (
                  <span className="text-[10px] font-mono font-semibold tracking-tight truncate">
                    {style.short} · {entries.length}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-400 pt-3 border-t border-slate-200 dark:border-slate-800">
          <span className="font-medium text-slate-700 dark:text-slate-300">Key:</span>
          <span>P = All Present</span>
          <span aria-hidden="true">·</span>
          <span>L = Late Recorded</span>
          <span aria-hidden="true">·</span>
          <span>A = Absent Recorded</span>
          <span aria-hidden="true">·</span>
          <span>LV = Approved Leave</span>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-4">
        <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
          Selected Date
        </div>
        <div className="text-base font-display font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums mb-4">
          {selectedDate ?? 'Pick a calendar day'}
        </div>

        {selectedDate && selectedEntries.length === 0 && (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            No classes were recorded on this date.
          </p>
        )}

        {selectedEntries.length > 0 && (
          <div className="space-y-2.5">
            {selectedEntries.map((entry, idx) => {
              const st = STATUS_STYLE[entry.status];
              return (
                <div
                  key={`${entry.subjectId}-${idx}`}
                  className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                      {entry.subjectName}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                      {entry.subjectCode}
                    </div>
                  </div>
                  <span
                    className={`text-xs font-medium px-2 py-1 rounded border shrink-0 ${st.cell}`}
                  >
                    {entry.status}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
