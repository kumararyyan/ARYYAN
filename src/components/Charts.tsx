import React, { useState } from 'react';

interface TrendPoint {
  date: string;
  label: string;
  percentage: number;
  sessions: number;
}

export function MonthlyTrendLineChart({ data }: { data: TrendPoint[] }) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (data.length === 0) {
    return (
      <div className="h-64 flex items-center justify-center text-sm text-slate-500 dark:text-slate-400">
        No attendance sessions recorded yet.
      </div>
    );
  }

  const width = 640;
  const height = 240;
  const padLeft = 42;
  const padRight = 18;
  const padTop = 18;
  const padBottom = 34;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const points = data.map((d, idx) => {
    const x =
      data.length === 1 ? padLeft + plotW / 2 : padLeft + (idx / (data.length - 1)) * plotW;
    const clamped = Math.max(0, Math.min(100, d.percentage));
    const y = padTop + plotH - (clamped / 100) * plotH;
    return { ...d, x, y };
  });

  const linePath = points
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(' ');

  const areaPath =
    points.length > 1
      ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} L ${points[0].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`
      : '';

  const thresholdY = padTop + plotH - (75 / 100) * plotH;
  const yTicks = [0, 25, 50, 75, 100];
  const labelStep = Math.max(1, Math.ceil(points.length / 7));

  const activePoint = hoveredIdx !== null ? points[hoveredIdx] : null;

  return (
    <div className="relative w-full">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-60 overflow-visible select-none"
        role="img"
        aria-label="Monthly attendance trend line chart"
      >
        <defs>
          <linearGradient id="nbTrendFill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="#4f46e5" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#4f46e5" stopOpacity="0.0" />
          </linearGradient>
        </defs>

        {yTicks.map((tick) => {
          const y = padTop + plotH - (tick / 100) * plotH;
          return (
            <g key={tick}>
              <line
                x1={padLeft}
                x2={width - padRight}
                y1={y}
                y2={y}
                className="stroke-slate-200 dark:stroke-slate-800"
                strokeWidth="1"
              />
              <text
                x={padLeft - 8}
                y={y + 4}
                textAnchor="end"
                className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono tabular-nums"
              >
                {tick}%
              </text>
            </g>
          );
        })}

        {/* 75% Minimum Threshold Line */}
        <line
          x1={padLeft}
          x2={width - padRight}
          y1={thresholdY}
          y2={thresholdY}
          className="stroke-amber-500/70 dark:stroke-amber-400/60"
          strokeWidth="1"
          strokeDasharray="4 4"
        />

        {areaPath && <path d={areaPath} fill="url(#nbTrendFill)" />}

        <path
          d={linePath}
          fill="none"
          className="stroke-indigo-600 dark:stroke-indigo-400"
          strokeWidth="2.25"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {points.map((pt, idx) => {
          const isHovered = hoveredIdx === idx;
          const showXLabel = idx % labelStep === 0 || idx === points.length - 1;
          return (
            <g key={pt.date}>
              {showXLabel && (
                <text
                  x={pt.x}
                  y={height - 10}
                  textAnchor="middle"
                  className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono tabular-nums"
                >
                  {pt.label}
                </text>
              )}

              <circle
                cx={pt.x}
                cy={pt.y}
                r={isHovered ? 5 : 3}
                className={`transition-transform duration-150 ${
                  pt.percentage < 75
                    ? 'fill-rose-600 dark:fill-rose-400'
                    : 'fill-indigo-600 dark:fill-indigo-400'
                } stroke-white dark:stroke-slate-900`}
                strokeWidth="1.75"
              />

              <rect
                x={pt.x - 14}
                y={padTop}
                width={28}
                height={plotH}
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
              />
            </g>
          );
        })}
      </svg>

      {activePoint && (
        <div
          className="pointer-events-none absolute top-2 right-2 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs shadow-sm"
        >
          <div className="font-mono text-slate-500 dark:text-slate-400">{activePoint.date}</div>
          <div className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
            {activePoint.percentage.toFixed(1)}% · {activePoint.sessions}{' '}
            {activePoint.sessions === 1 ? 'session' : 'sessions'}
          </div>
        </div>
      )}
    </div>
  );
}

interface SubjectBarPoint {
  subjectId: string;
  subjectName: string;
  subjectCode: string;
  percentage: number;
  sessions?: number;
}

export function SubjectAttendanceBarChart({ data }: { data: SubjectBarPoint[] }) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  if (data.length === 0) {
    return (
      <div className="h-64 flex items-center justify-center text-sm text-slate-500 dark:text-slate-400">
        No subject data available yet.
      </div>
    );
  }

  const width = 520;
  const height = 240;
  const padLeft = 42;
  const padRight = 18;
  const padTop = 20;
  const padBottom = 42;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const yTicks = [0, 25, 50, 75, 100];
  const thresholdY = padTop + plotH - (75 / 100) * plotH;
  const slotW = plotW / data.length;
  const barW = Math.min(54, Math.max(24, slotW * 0.48));

  return (
    <div className="relative w-full">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-60 overflow-visible select-none"
        role="img"
        aria-label="Subject-wise attendance percentage bar chart"
      >
        {yTicks.map((tick) => {
          const y = padTop + plotH - (tick / 100) * plotH;
          return (
            <g key={tick}>
              <line
                x1={padLeft}
                x2={width - padRight}
                y1={y}
                y2={y}
                className="stroke-slate-200 dark:stroke-slate-800"
                strokeWidth="1"
              />
              <text
                x={padLeft - 8}
                y={y + 4}
                textAnchor="end"
                className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono tabular-nums"
              >
                {tick}%
              </text>
            </g>
          );
        })}

        <line
          x1={padLeft}
          x2={width - padRight}
          y1={thresholdY}
          y2={thresholdY}
          className="stroke-amber-500/80 dark:stroke-amber-400/70"
          strokeWidth="1.25"
          strokeDasharray="4 4"
        />

        {data.map((item, idx) => {
          const clamped = Math.max(0, Math.min(100, item.percentage));
          const barH = (clamped / 100) * plotH;
          const x = padLeft + idx * slotW + (slotW - barW) / 2;
          const y = padTop + plotH - barH;
          const isLow = item.percentage < 75;
          const isHovered = hoveredId === item.subjectId;

          return (
            <g
              key={item.subjectId}
              className="cursor-pointer"
              onMouseEnter={() => setHoveredId(item.subjectId)}
              onMouseLeave={() => setHoveredId(null)}
            >
              <rect
                x={x}
                y={y}
                width={barW}
                height={Math.max(2, barH)}
                rx={4}
                className={`transition-opacity duration-150 ${
                  isLow
                    ? 'fill-rose-600 dark:fill-rose-500'
                    : 'fill-indigo-600 dark:fill-indigo-500'
                } ${isHovered ? 'opacity-100' : 'opacity-90'}`}
              />

              <text
                x={x + barW / 2}
                y={y - 6}
                textAnchor="middle"
                className={`text-[11px] font-mono font-semibold tabular-nums ${
                  isLow
                    ? 'fill-rose-700 dark:fill-rose-400'
                    : 'fill-slate-800 dark:fill-slate-200'
                }`}
              >
                {item.percentage.toFixed(1)}%
              </text>

              <text
                x={x + barW / 2}
                y={height - 18}
                textAnchor="middle"
                className="fill-slate-700 dark:fill-slate-300 text-[11px] font-medium"
              >
                {item.subjectCode}
              </text>
              <text
                x={x + barW / 2}
                y={height - 5}
                textAnchor="middle"
                className="fill-slate-400 dark:fill-slate-500 text-[9.5px]"
              >
                {item.subjectName.length > 14
                  ? `${item.subjectName.slice(0, 13)}…`
                  : item.subjectName}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
