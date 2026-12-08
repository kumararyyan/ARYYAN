import React, { useMemo, useState } from 'react';
import { AppShell, type NavItem } from './components/AppShell.tsx';
import { LoginView } from './components/LoginView.tsx';
import {
  ClassesSubjectsManager,
  StudentsManager,
  TeachersManager,
} from './components/ManagementViews.tsx';
import { MarkAttendanceView } from './components/MarkAttendanceView.tsx';
import { OverviewDashboard } from './components/OverviewDashboard.tsx';
import { ReportsView } from './components/ReportsView.tsx';
import { StudentDashboard } from './components/StudentDashboard.tsx';
import { ThemeProvider } from './context/ThemeContext.tsx';
import { ToastProvider, useToast } from './context/ToastContext.tsx';
import { setAuthToken, type LoginResponse } from './lib/api.ts';
import type { Student, User } from './types.ts';

function getNavForRole(role: User['role']): NavItem[] {
  if (role === 'admin') {
    return [
      { id: 'dashboard', label: 'Dashboard', icon: 'dashboard' },
      { id: 'mark', label: 'Mark Attendance', icon: 'mark' },
      { id: 'reports', label: 'Reports & Export', icon: 'reports' },
      { id: 'students', label: 'Students', icon: 'students' },
      { id: 'teachers', label: 'Teachers', icon: 'teachers' },
      { id: 'classes', label: 'Classes & Subjects', icon: 'classes' },
    ];
  }
  if (role === 'teacher') {
    return [
      { id: 'dashboard', label: 'Dashboard', icon: 'dashboard' },
      { id: 'mark', label: 'Mark Attendance', icon: 'mark' },
      { id: 'reports', label: 'Class Reports', icon: 'reports' },
    ];
  }
  return [
    { id: 'dashboard', label: 'My Attendance', icon: 'dashboard' },
    { id: 'calendar', label: 'Calendar View', icon: 'calendar' },
    { id: 'subjects', label: 'Subject Standing', icon: 'classes' },
  ];
}

function AttendanceAppContent() {
  const { addToast } = useToast();
  const [user, setUser] = useState<User | null>(null);
  const [studentProfile, setStudentProfile] = useState<Student | null>(null);
  const [activeTab, setActiveTab] = useState<string>('dashboard');

  const handleLoginSuccess = (data: LoginResponse) => {
    setAuthToken(data.token);
    setUser(data.user);
    setStudentProfile(data.student);
    // Role-based redirect to the right default dashboard view
    setActiveTab('dashboard');
  };

  const handleLogout = () => {
    setAuthToken(null);
    setUser(null);
    setStudentProfile(null);
    setActiveTab('dashboard');
    addToast('Signed out.', 'info');
  };

  const navItems = useMemo(() => (user ? getNavForRole(user.role) : []), [user]);

  if (!user) {
    return <LoginView onLoginSuccess={handleLoginSuccess} />;
  }

  return (
    <AppShell
      user={user}
      navItems={navItems}
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      onLogout={handleLogout}
    >
      {user.role === 'student' ? (
        <StudentDashboard student={studentProfile} activeTab={activeTab} />
      ) : (
        <>
          {activeTab === 'dashboard' && (
            <OverviewDashboard
              user={user}
              onNavigateMarkAttendance={() => setActiveTab('mark')}
            />
          )}
          {activeTab === 'mark' && <MarkAttendanceView user={user} />}
          {activeTab === 'reports' && <ReportsView />}
          {user.role === 'admin' && activeTab === 'students' && <StudentsManager />}
          {user.role === 'admin' && activeTab === 'teachers' && <TeachersManager />}
          {user.role === 'admin' && activeTab === 'classes' && <ClassesSubjectsManager />}
        </>
      )}
    </AppShell>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AttendanceAppContent />
      </ToastProvider>
    </ThemeProvider>
  );
}
