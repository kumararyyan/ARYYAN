import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { ReportSummaryResponse } from '../types.ts';

function sanitizeCsvCell(value: string | number): string {
  const str = String(value);
  // Prevent CSV formula injection when opened in spreadsheet software
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function exportReportCsv(report: ReportSummaryResponse, filenamePrefix = 'attendance-report'): void {
  const headers = [
    'Roll No',
    'Student Name',
    'Class',
    'Present',
    'Late',
    'Absent',
    'Leave',
    'Total Sessions',
    'Attendance %',
    'Status',
  ];

  const rows = report.rows.map((r) => [
    sanitizeCsvCell(r.rollNo),
    sanitizeCsvCell(r.studentName),
    sanitizeCsvCell(r.className),
    sanitizeCsvCell(r.present),
    sanitizeCsvCell(r.late),
    sanitizeCsvCell(r.absent),
    sanitizeCsvCell(r.leave),
    sanitizeCsvCell(r.total),
    sanitizeCsvCell(`${r.percentage.toFixed(1)}%`),
    sanitizeCsvCell(r.belowThreshold ? 'Below 75% Warning' : 'Satisfactory'),
  ]);

  const sessionHeaders = [
    'Date',
    'Class',
    'Subject Code',
    'Subject Name',
    'Present',
    'Late',
    'Absent',
    'Leave',
    'Session %',
    'Marked By',
  ];

  const sessionRows = report.records.map((rec) => [
    sanitizeCsvCell(rec.date),
    sanitizeCsvCell(rec.className),
    sanitizeCsvCell(rec.subjectCode),
    sanitizeCsvCell(rec.subjectName),
    sanitizeCsvCell(rec.presentCount),
    sanitizeCsvCell(rec.lateCount),
    sanitizeCsvCell(rec.absentCount),
    sanitizeCsvCell(rec.leaveCount),
    sanitizeCsvCell(`${rec.percentage.toFixed(1)}%`),
    sanitizeCsvCell(rec.markedByName),
  ]);

  const csvContent = [
    headers.join(','),
    ...rows.map((row) => row.join(',')),
    '',
    'Session Breakdown',
    sessionHeaders.join(','),
    ...sessionRows.map((row) => row.join(',')),
  ].join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const stamp = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.setAttribute('download', `${filenamePrefix}-${stamp}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportReportPdf(report: ReportSummaryResponse, filenamePrefix = 'attendance-report'): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const stamp = new Date().toISOString().slice(0, 10);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(15, 23, 42);
  doc.text('Northbridge Attendance Report', 40, 44);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(71, 85, 105);
  const rangeText =
    report.filters.from || report.filters.to
      ? `Date Range: ${report.filters.from ?? 'Start'} to ${report.filters.to ?? 'Present'}`
      : 'Date Range: All Recorded Sessions';
  doc.text(
    `Generated: ${stamp}  |  ${rangeText}  |  Overall Attendance: ${report.overallPercentage.toFixed(1)}%  |  Sessions: ${report.totalSessions}`,
    40,
    62,
  );

  autoTable(doc, {
    startY: 82,
    head: [['Roll No', 'Student', 'Class', 'Present', 'Late', 'Absent', 'Leave', 'Total', '%', 'Standing']],
    body: report.rows.map((r) => [
      r.rollNo,
      r.studentName,
      r.className,
      String(r.present),
      String(r.late),
      String(r.absent),
      String(r.leave),
      String(r.total),
      `${r.percentage.toFixed(1)}%`,
      r.belowThreshold ? 'Below 75%' : 'On Track',
    ]),
    styles: { fontSize: 8.5, cellPadding: 5 },
    headStyles: { fillColor: [30, 41, 59], textColor: 255 },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 9 && data.cell.raw === 'Below 75%') {
        data.cell.styles.textColor = [185, 28, 28];
        data.cell.styles.fontStyle = 'bold';
      }
    },
  });

  const finalY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 120;

  if (report.records.length > 0) {
    autoTable(doc, {
      startY: finalY + 24,
      head: [['Date', 'Class', 'Subject', 'Present', 'Late', 'Absent', 'Leave', '%', 'Marked By']],
      body: report.records.slice(0, 40).map((rec) => [
        rec.date,
        rec.className,
        `${rec.subjectCode} · ${rec.subjectName}`,
        String(rec.presentCount),
        String(rec.lateCount),
        String(rec.absentCount),
        String(rec.leaveCount),
        `${rec.percentage.toFixed(1)}%`,
        rec.markedByName,
      ]),
      styles: { fontSize: 8, cellPadding: 4 },
      headStyles: { fillColor: [79, 70, 229], textColor: 255 },
    });
  }

  doc.save(`${filenamePrefix}-${stamp}.pdf`);
}
