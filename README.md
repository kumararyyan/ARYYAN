# Northbridge Attendance

A full-stack, role-based Attendance Management web application built with React, TypeScript, Tailwind CSS, and a Node.js + Express REST API.

## Architecture & Folder Structure

```text
├── server.ts                  # Express + Vite server entry point (port 3000)
├── server/
│   ├── auth.ts                # scrypt password hashing, HMAC-SHA256 Bearer tokens, RBAC middleware
│   ├── db.ts                  # Atomic file-backed JSON datastore (data/attendance-db.json) & seed data
│   └── routes.ts              # REST API routes (/api/auth, /students, /teachers, /classes, /subjects, /attendance, /reports)
├── src/
│   ├── types.ts               # Shared TypeScript interfaces for entities & API responses
│   ├── lib/
│   │   ├── api.ts             # Typed REST client (keeps Bearer token in memory only)
│   │   └── export.ts          # RFC-4180 CSV export & jsPDF report generator
│   ├── context/
│   │   ├── ThemeContext.tsx   # Light / Dark mode provider
│   │   └── ToastContext.tsx   # Toast notification stack
│   └── components/
│       ├── AppShell.tsx       # Responsive sidebar + top bar layout
│       ├── LoginView.tsx      # First-run password activation + role-based login
│       ├── OverviewDashboard.tsx # Admin/Teacher KPIs, charts, and low-attendance watchlist
│       ├── MarkAttendanceView.tsx # Mark All Present, exception toggles, same-day edit guard
│       ├── ReportsView.tsx    # Multi-filter reports & CSV/PDF download
│       ├── ManagementViews.tsx # Admin CRUD for students, teachers, classes & subjects
│       ├── StudentDashboard.tsx # Student overview, <75% alert, subject breakdown & history
│       ├── AttendanceCalendar.tsx # Color-coded & labeled monthly calendar view
│       └── Charts.tsx         # SVG monthly trend line chart & subject-wise bar chart
```

## Features by Role

- **Admin**: Create, edit, and delete teachers, students, classes, and subjects; view institution-wide KPIs and charts; inspect any student's attendance calendar; generate filtered reports and export as CSV or PDF.
- **Teacher**: View only assigned classes; mark attendance (`Present`, `Absent`, `Late`, `Leave`) with a one-click **Mark All Present** action; edit attendance for the **same day only** (enforced in both UI and Express middleware); duplicate submissions for the same class + subject + date are prevented (`409 Conflict`).
- **Student**: View personal attendance summary, interactive monthly calendar, searchable attendance history, and subject-wise percentages with an explicit warning whenever overall or subject attendance falls below 75%.

## Running Locally

1. Install dependencies:
   ```bash
   npm install
   ```
2. Optional environment configuration (see `.env.example`):
   - `PORT` (defaults to `3000`)
   - `ADMIN_PASSCODE` (optional server-side passcode override for the seeded admin account)
3. Start development server (Express API + Vite frontend on port 3000):
   ```bash
   npm run dev
   ```
4. Build and run in production mode:
   ```bash
   npm run build
   NODE_ENV=production npm start
   ```

## Seeded Test Data

On first start, `data/attendance-db.json` is automatically seeded with:
- **1 Admin**: `admin@northbridge.edu`
- **2 Teachers**: `elena.vance@northbridge.edu`, `marcus.chen@northbridge.edu`
- **2 Classes**: `Grade 10 Science (A)` and `Grade 10 Engineering (B)`
- **3 Subjects**: `MATH-101`, `PHYS-102`, `CS-103`
- **20 Students** with 16+ days of historical attendance (including students below 75% to demonstrate threshold alerts).

On the first visit to the login screen, enter an initial workspace password (minimum 8 characters) to activate all seeded accounts, then click any account in the directory on the right to test each role.

## REST API Endpoints

All API routes are available under `/api/*` (and accept JSON requests directly at `/auth/*`, `/students`, `/teachers`, `/classes`, `/subjects`, `/attendance`, `/reports`):

- `GET /api/auth/status` & `POST /api/auth/setup` — First-run status and password activation
- `POST /api/auth/login` & `GET /api/auth/me` — Authenticate and inspect current session
- `GET /api/dashboard` — Scoped KPIs and chart series
- `GET/POST/PUT/DELETE /api/students` — Student CRUD
- `GET/POST/PUT/DELETE /api/teachers` — Teacher CRUD
- `GET/POST/PUT/DELETE /api/classes` — Class CRUD (teacher-scoped on `GET`)
- `GET/POST/PUT/DELETE /api/subjects` — Subject CRUD
- `POST /api/attendance` — Mark attendance (duplicate `(classId, subjectId, date)` blocked)
- `PUT /api/attendance/:id` — Edit attendance (teachers restricted to same-day records)
- `GET /api/attendance?classId=&subjectId=&date=` — Query class sessions
- `GET /api/attendance/student/:id` — Student overall, subject-wise, and calendar history
- `GET /api/reports?classId=&studentId=&subjectId=&from=&to=` — Filtered attendance reports
