export type UserRole = 'admin' | 'teacher' | 'student';

export type AttendanceStatus = 'Present' | 'Absent' | 'Late' | 'Leave';

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  createdAt: string;
}

export interface Student {
  id: string;
  name: string;
  rollNo: string;
  classId: string;
  email: string;
  userId?: string;
}

export interface ClassGroup {
  id: string;
  name: string;
  section: string;
  teacherIds: string[];
  subjectIds: string[];
}

export interface Subject {
  id: string;
  name: string;
  code: string;
}

export interface AttendanceEntryRecord {
  studentId: string;
  status: AttendanceStatus;
}

export interface AttendanceRecord {
  id: string;
  classId: string;
  subjectId: string;
  date: string; // YYYY-MM-DD
  markedBy: string; // teacher/admin user ID
  updatedAt?: string;
  records: AttendanceEntryRecord[];
}

export interface SubjectAttendanceSummary {
  subjectId: string;
  subjectName: string;
  subjectCode: string;
  totalSessions: number;
  presentCount: number;
  lateCount: number;
  absentCount: number;
  leaveCount: number;
  attendedCount: number; // Present + Late
  percentage: number;
  belowThreshold: boolean;
}

export interface StudentHistoryDay {
  date: string;
  subjectId: string;
  subjectName: string;
  subjectCode: string;
  status: AttendanceStatus;
  classId: string;
  className: string;
}

export interface StudentAttendanceReport {
  student: Student;
  classGroup: ClassGroup | null;
  totalSessions: number;
  attendedCount: number;
  presentCount: number;
  lateCount: number;
  absentCount: number;
  leaveCount: number;
  overallPercentage: number;
  belowThreshold: boolean;
  subjectBreakdown: SubjectAttendanceSummary[];
  history: StudentHistoryDay[];
}

export interface DashboardMetrics {
  totalStudents: number;
  todayAttendancePercentage: number;
  classesTakenToday: number;
  lowAttendanceStudentsCount: number;
  lowAttendanceStudents: Array<{
    studentId: string;
    name: string;
    rollNo: string;
    className: string;
    percentage: number;
    totalSessions: number;
  }>;
  monthlyTrend: Array<{
    date: string;
    label: string;
    percentage: number;
    sessions: number;
  }>;
  subjectPercentages: Array<{
    subjectId: string;
    subjectName: string;
    subjectCode: string;
    percentage: number;
    sessions: number;
  }>;
}

export interface ReportSummaryResponse {
  filters: {
    classId: string | null;
    studentId: string | null;
    subjectId: string | null;
    from: string | null;
    to: string | null;
  };
  overallPercentage: number;
  totalSessions: number;
  totalStudentRecords: number;
  rows: Array<{
    studentId: string;
    rollNo: string;
    studentName: string;
    className: string;
    present: number;
    late: number;
    absent: number;
    leave: number;
    total: number;
    percentage: number;
    belowThreshold: boolean;
  }>;
  records: Array<{
    id: string;
    date: string;
    classId: string;
    className: string;
    subjectId: string;
    subjectName: string;
    subjectCode: string;
    markedByName: string;
    presentCount: number;
    lateCount: number;
    absentCount: number;
    leaveCount: number;
    totalCount: number;
    percentage: number;
  }>;
}
