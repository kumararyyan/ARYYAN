import type {
  AttendanceEntryRecord,
  AttendanceRecord,
  ClassGroup,
  DashboardMetrics,
  ReportSummaryResponse,
  Student,
  StudentAttendanceReport,
  Subject,
  User,
  UserRole,
} from '../types.ts';

// Keep auth token strictly in JS memory (never localStorage or sessionStorage)
let memoryToken: string | null = null;

export function setAuthToken(token: string | null): void {
  memoryToken = token;
}

export function getAuthToken(): string | null {
  return memoryToken;
}

export class ApiError extends Error {
  status: number;
  data?: unknown;

  constructor(message: string, status: number, data?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set('Accept', 'application/json');
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (memoryToken) {
    headers.set('Authorization', `Bearer ${memoryToken}`);
  }

  const res = await fetch(`/api${path}`, {
    ...options,
    headers,
  });

  const text = await res.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = { error: text };
    }
  }

  if (!res.ok) {
    const parsedError =
      parsed && typeof parsed === 'object' && 'error' in parsed && typeof (parsed as { error: unknown }).error === 'string'
        ? (parsed as { error: string }).error
        : null;

    // Ignore raw HTML bodies (e.g., if a static server responded instead of Express)
    const isHtmlOrEmpty = !parsedError || parsedError.trim().startsWith('<');
    const errMsg = !isHtmlOrEmpty
      ? parsedError
      : res.status === 404
        ? 'API endpoint not found (404). Ensure the backend server is running and refresh the page.'
        : `Request failed with status ${res.status}`;
    throw new ApiError(errMsg, res.status, parsed);
  }

  return parsed as T;
}

export interface AuthStatusResponse {
  setupRequired: boolean;
  hasEnvAdminPasscode: boolean;
  demoAccounts: Array<{ name: string; email: string; role: UserRole }>;
}

export interface LoginResponse {
  token: string;
  user: User;
  student: Student | null;
}

export const api = {
  getAuthStatus: () => request<AuthStatusResponse>('/auth/status'),

  setupWorkspacePassword: (password: string) =>
    request<{ message: string }>('/auth/setup', {
      method: 'POST',
      body: JSON.stringify({ password }),
    }),

  login: (email: string, password: string) =>
    request<LoginResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  getMe: () => request<{ user: User; student: Student | null }>('/auth/me'),

  getDashboard: () => request<DashboardMetrics>('/dashboard'),

  // Students
  getStudents: (params?: { classId?: string; search?: string }) => {
    const qs = new URLSearchParams();
    if (params?.classId) qs.set('classId', params.classId);
    if (params?.search) qs.set('search', params.search);
    const query = qs.toString();
    return request<Student[]>(`/students${query ? `?${query}` : ''}`);
  },
  createStudent: (payload: {
    name: string;
    rollNo: string;
    classId: string;
    email: string;
    password: string;
  }) =>
    request<Student>('/students', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateStudent: (
    id: string,
    payload: { name: string; rollNo: string; classId: string; email: string },
  ) =>
    request<Student>(`/students/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteStudent: (id: string) =>
    request<{ deletedId: string }>(`/students/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  // Teachers
  getTeachers: () => request<User[]>('/teachers'),
  createTeacher: (payload: { name: string; email: string; password: string }) =>
    request<User>('/teachers', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateTeacher: (
    id: string,
    payload: { name: string; email: string; password?: string },
  ) =>
    request<User>(`/teachers/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteTeacher: (id: string) =>
    request<{ deletedId: string }>(`/teachers/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  // Classes
  getClasses: () => request<ClassGroup[]>('/classes'),
  createClass: (payload: {
    name: string;
    section: string;
    teacherIds: string[];
    subjectIds: string[];
  }) =>
    request<ClassGroup>('/classes', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateClass: (
    id: string,
    payload: {
      name: string;
      section: string;
      teacherIds: string[];
      subjectIds: string[];
    },
  ) =>
    request<ClassGroup>(`/classes/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteClass: (id: string) =>
    request<{ deletedId: string }>(`/classes/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  // Subjects
  getSubjects: () => request<Subject[]>('/subjects'),
  createSubject: (payload: { name: string; code: string }) =>
    request<Subject>('/subjects', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateSubject: (id: string, payload: { name: string; code: string }) =>
    request<Subject>(`/subjects/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteSubject: (id: string) =>
    request<{ deletedId: string }>(`/subjects/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  // Attendance
  getAttendance: (params?: { classId?: string; subjectId?: string; date?: string }) => {
    const qs = new URLSearchParams();
    if (params?.classId) qs.set('classId', params.classId);
    if (params?.subjectId) qs.set('subjectId', params.subjectId);
    if (params?.date) qs.set('date', params.date);
    const query = qs.toString();
    return request<AttendanceRecord[]>(`/attendance${query ? `?${query}` : ''}`);
  },
  markAttendance: (payload: {
    classId: string;
    subjectId: string;
    date: string;
    records: AttendanceEntryRecord[];
  }) =>
    request<AttendanceRecord>('/attendance', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateAttendance: (id: string, records: AttendanceEntryRecord[]) =>
    request<AttendanceRecord>(`/attendance/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify({ records }),
    }),
  getStudentAttendance: (studentId: string) =>
    request<StudentAttendanceReport>(`/attendance/student/${encodeURIComponent(studentId)}`),

  // Reports
  getReports: (params?: {
    classId?: string;
    studentId?: string;
    subjectId?: string;
    from?: string;
    to?: string;
  }) => {
    const qs = new URLSearchParams();
    if (params?.classId) qs.set('classId', params.classId);
    if (params?.studentId) qs.set('studentId', params.studentId);
    if (params?.subjectId) qs.set('subjectId', params.subjectId);
    if (params?.from) qs.set('from', params.from);
    if (params?.to) qs.set('to', params.to);
    const query = qs.toString();
    return request<ReportSummaryResponse>(`/reports${query ? `?${query}` : ''}`);
  },
};
