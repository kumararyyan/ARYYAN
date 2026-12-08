import React, { useEffect, useMemo, useState } from 'react';
import { Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { api, ApiError } from '../lib/api.ts';
import { useToast } from '../context/ToastContext.tsx';
import type { ClassGroup, Student, Subject, User } from '../types.ts';

// -----------------------------------------------------------------------------
// STUDENTS MANAGER (ADMIN)
// -----------------------------------------------------------------------------
export function StudentsManager() {
  const { addToast } = useToast();
  const [students, setStudents] = useState<Student[]>([]);
  const [classes, setClasses] = useState<ClassGroup[]>([]);
  const [loading, setLoading] = useState(true);

  const [classFilter, setClassFilter] = useState('all');
  const [search, setSearch] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Student | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Student | null>(null);

  const [name, setName] = useState('');
  const [rollNo, setRollNo] = useState('');
  const [classId, setClassId] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [saving, setSaving] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [stuList, clsList] = await Promise.all([api.getStudents(), api.getClasses()]);
      setStudents(stuList);
      setClasses(clsList);
    } catch (err) {
      addToast(err instanceof ApiError ? err.message : 'Failed to load students.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const classMap = useMemo(() => new Map(classes.map((c) => [c.id, c])), [classes]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((s) => {
      if (classFilter !== 'all' && s.classId !== classFilter) return false;
      if (
        q &&
        !s.name.toLowerCase().includes(q) &&
        !s.rollNo.toLowerCase().includes(q) &&
        !s.email.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [students, classFilter, search]);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setRollNo('');
    setClassId(classes[0]?.id ?? '');
    setEmail('');
    setPassword('');
    setModalOpen(true);
  };

  const openEdit = (stu: Student) => {
    setEditing(stu);
    setName(stu.name);
    setRollNo(stu.rollNo);
    setClassId(stu.classId);
    setEmail(stu.email);
    setPassword('');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await api.updateStudent(editing.id, { name, rollNo, classId, email });
        addToast(`Updated student ${name}.`, 'success');
      } else {
        await api.createStudent({ name, rollNo, classId, email, password });
        addToast(`Added student ${name}.`, 'success');
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      addToast(err instanceof ApiError ? err.message : 'Failed to save student.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await api.deleteStudent(deleteTarget.id);
      addToast(`Removed ${deleteTarget.name}.`, 'success');
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      addToast(err instanceof ApiError ? err.message : 'Failed to delete student.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Student Directory
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Manage student enrollments, roll numbers, and class assignments.
            </p>
          </div>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-4 py-2 text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Add Student</span>
          </button>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 mb-5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name, roll number, or email…"
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
            />
          </div>
          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            aria-label="Filter students by class"
            className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
          >
            <option value="all">All Classes</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.section})
              </option>
            ))}
          </select>
        </div>

        {loading ? (
          <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
            Loading students…
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
            No students match your current filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pr-4">Roll No</th>
                  <th className="py-2.5 px-4">Name</th>
                  <th className="py-2.5 px-4">Class</th>
                  <th className="py-2.5 px-4">Email</th>
                  <th className="py-2.5 pl-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {filtered.map((stu) => {
                  const cls = classMap.get(stu.classId);
                  return (
                    <tr key={stu.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 pr-4 font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
                        {stu.rollNo}
                      </td>
                      <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-slate-100">
                        {stu.name}
                      </td>
                      <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300">
                        {cls ? `${cls.name} (${cls.section})` : 'Unassigned'}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-xs text-slate-500 dark:text-slate-400">
                        {stu.email}
                      </td>
                      <td className="py-2.5 pl-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openEdit(stu)}
                          aria-label={`Edit ${stu.name}`}
                          className="p-1.5 rounded text-slate-500 hover:text-indigo-600 dark:hover:text-indigo-400"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(stu)}
                          aria-label={`Delete ${stu.name}`}
                          className="p-1.5 rounded text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 ml-1"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add/Edit Student Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                {editing ? 'Edit Student' : 'Add Student'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Full Name
                </label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Roll No
                  </label>
                  <input
                    required
                    value={rollNo}
                    onChange={(e) => setRollNo(e.target.value)}
                    placeholder="10A-11"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Class
                  </label>
                  <select
                    required
                    value={classId}
                    onChange={(e) => setClassId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
                  >
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.section})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Email
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
              </div>
              {!editing && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Initial Password (min 8 chars)
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
                  />
                </div>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-xs font-medium text-white"
                >
                  {saving ? 'Saving…' : 'Save Student'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirm Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Remove Student?
            </h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              Remove {deleteTarget.name} ({deleteTarget.rollNo}) and their attendance entries?
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleDelete}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-xs font-medium text-white"
              >
                {saving ? 'Removing…' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// -----------------------------------------------------------------------------
// TEACHERS MANAGER (ADMIN)
// -----------------------------------------------------------------------------
export function TeachersManager() {
  const { addToast } = useToast();
  const [teachers, setTeachers] = useState<User[]>([]);
  const [classes, setClasses] = useState<ClassGroup[]>([]);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<User | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<User | null>(null);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [saving, setSaving] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [tList, clsList] = await Promise.all([api.getTeachers(), api.getClasses()]);
      setTeachers(tList);
      setClasses(clsList);
    } catch (err) {
      addToast(err instanceof ApiError ? err.message : 'Failed to load teachers.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setEmail('');
    setPassword('');
    setModalOpen(true);
  };

  const openEdit = (t: User) => {
    setEditing(t);
    setName(t.name);
    setEmail(t.email);
    setPassword('');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await api.updateTeacher(editing.id, {
          name,
          email,
          password: password || undefined,
        });
        addToast(`Updated ${name}.`, 'success');
      } else {
        await api.createTeacher({ name, email, password });
        addToast(`Added teacher ${name}.`, 'success');
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      addToast(err instanceof ApiError ? err.message : 'Failed to save teacher.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await api.deleteTeacher(deleteTarget.id);
      addToast(`Removed ${deleteTarget.name}.`, 'success');
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      addToast(err instanceof ApiError ? err.message : 'Failed to delete teacher.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Faculty Teachers
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Manage teacher accounts and view assigned classes.
            </p>
          </div>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-4 py-2 text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Add Teacher</span>
          </button>
        </div>

        {loading ? (
          <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
            Loading faculty…
          </div>
        ) : teachers.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
            No teachers added yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pr-4">Name</th>
                  <th className="py-2.5 px-4">Email</th>
                  <th className="py-2.5 px-4">Assigned Classes</th>
                  <th className="py-2.5 pl-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {teachers.map((t) => {
                  const assigned = classes
                    .filter((c) => c.teacherIds.includes(t.id))
                    .map((c) => `${c.name} (${c.section})`);
                  return (
                    <tr key={t.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-3 pr-4 font-medium text-slate-900 dark:text-slate-100">
                        {t.name}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-500 dark:text-slate-400">
                        {t.email}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300">
                        {assigned.length > 0 ? assigned.join(' · ') : 'No classes assigned'}
                      </td>
                      <td className="py-3 pl-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openEdit(t)}
                          aria-label={`Edit ${t.name}`}
                          className="p-1.5 rounded text-slate-500 hover:text-indigo-600 dark:hover:text-indigo-400"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(t)}
                          aria-label={`Delete ${t.name}`}
                          className="p-1.5 rounded text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 ml-1"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                {editing ? 'Edit Teacher' : 'Add Teacher'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Full Name
                </label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Institutional Email
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  {editing ? 'Reset Password (optional, min 8 chars)' : 'Initial Password (min 8 chars)'}
                </label>
                <input
                  type="password"
                  required={!editing}
                  minLength={editing && !password ? undefined : 8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-xs font-medium text-white"
                >
                  {saving ? 'Saving…' : 'Save Teacher'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Remove Teacher?
            </h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              Remove {deleteTarget.name} from faculty and unassign them from all classes?
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleDelete}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-xs font-medium text-white"
              >
                {saving ? 'Removing…' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// -----------------------------------------------------------------------------
// CLASSES & SUBJECTS MANAGER (ADMIN)
// -----------------------------------------------------------------------------
export function ClassesSubjectsManager() {
  const { addToast } = useToast();
  const [classes, setClasses] = useState<ClassGroup[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [teachers, setTeachers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);

  // Class modal state
  const [classModal, setClassModal] = useState(false);
  const [editingClass, setEditingClass] = useState<ClassGroup | null>(null);
  const [clsName, setClsName] = useState('');
  const [clsSection, setClsSection] = useState('');
  const [clsTeachers, setClsTeachers] = useState<string[]>([]);
  const [clsSubjects, setClsSubjects] = useState<string[]>([]);

  // Subject modal state
  const [subModal, setSubModal] = useState(false);
  const [editingSub, setEditingSub] = useState<Subject | null>(null);
  const [subName, setSubName] = useState('');
  const [subCode, setSubCode] = useState('');

  const [saving, setSaving] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [cList, sList, tList] = await Promise.all([
        api.getClasses(),
        api.getSubjects(),
        api.getTeachers(),
      ]);
      setClasses(cList);
      setSubjects(sList);
      setTeachers(tList);
    } catch (err) {
      addToast(err instanceof ApiError ? err.message : 'Failed to load data.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const teacherMap = useMemo(() => new Map(teachers.map((t) => [t.id, t])), [teachers]);
  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);

  const openCreateClass = () => {
    setEditingClass(null);
    setClsName('');
    setClsSection('');
    setClsTeachers([]);
    setClsSubjects(subjects.map((s) => s.id));
    setClassModal(true);
  };

  const openEditClass = (cls: ClassGroup) => {
    setEditingClass(cls);
    setClsName(cls.name);
    setClsSection(cls.section);
    setClsTeachers(cls.teacherIds);
    setClsSubjects(cls.subjectIds);
    setClassModal(true);
  };

  const handleSaveClass = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingClass) {
        await api.updateClass(editingClass.id, {
          name: clsName,
          section: clsSection,
          teacherIds: clsTeachers,
          subjectIds: clsSubjects,
        });
        addToast('Class updated.', 'success');
      } else {
        await api.createClass({
          name: clsName,
          section: clsSection,
          teacherIds: clsTeachers,
          subjectIds: clsSubjects,
        });
        addToast('Class created.', 'success');
      }
      setClassModal(false);
      await loadData();
    } catch (err) {
      addToast(err instanceof ApiError ? err.message : 'Failed to save class.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteClass = async (cls: ClassGroup) => {
    try {
      await api.deleteClass(cls.id);
      addToast(`Deleted ${cls.name} (${cls.section}).`, 'success');
      await loadData();
    } catch (err) {
      addToast(err instanceof ApiError ? err.message : 'Cannot delete class.', 'error');
    }
  };

  const openCreateSub = () => {
    setEditingSub(null);
    setSubName('');
    setSubCode('');
    setSubModal(true);
  };

  const openEditSub = (sub: Subject) => {
    setEditingSub(sub);
    setSubName(sub.name);
    setSubCode(sub.code);
    setSubModal(true);
  };

  const handleSaveSub = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingSub) {
        await api.updateSubject(editingSub.id, { name: subName, code: subCode });
        addToast('Subject updated.', 'success');
      } else {
        await api.createSubject({ name: subName, code: subCode });
        addToast('Subject created.', 'success');
      }
      setSubModal(false);
      await loadData();
    } catch (err) {
      addToast(err instanceof ApiError ? err.message : 'Failed to save subject.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSub = async (sub: Subject) => {
    try {
      await api.deleteSubject(sub.id);
      addToast(`Deleted subject ${sub.code}.`, 'success');
      await loadData();
    } catch (err) {
      addToast(err instanceof ApiError ? err.message : 'Failed to delete subject.', 'error');
    }
  };

  const toggleSelection = (list: string[], id: string, setter: (next: string[]) => void) => {
    setter(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Classes Section */}
      <section className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <div className="flex items-center justify-between gap-4 mb-5">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Classes & Sections
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Assign teachers and subjects to each class section.
            </p>
          </div>
          <button
            type="button"
            onClick={openCreateClass}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-3.5 py-2 text-xs font-medium text-white whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Add Class</span>
          </button>
        </div>

        {loading ? (
          <div className="py-10 text-center text-sm text-slate-500">Loading classes…</div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {classes.map((cls) => (
              <div key={cls.id} className="py-4 first:pt-0 last:pb-0 flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="font-medium text-slate-900 dark:text-white">
                    {cls.name} · Section {cls.section}
                  </div>
                  <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Teachers:{' '}
                    {cls.teacherIds.length > 0
                      ? cls.teacherIds.map((id) => teacherMap.get(id)?.name ?? id).join(', ')
                      : 'None'}
                  </div>
                  <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Subjects:{' '}
                    {cls.subjectIds.length > 0
                      ? cls.subjectIds.map((id) => subjectMap.get(id)?.code ?? id).join(' · ')
                      : 'None'}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEditClass(cls)}
                    aria-label={`Edit ${cls.name}`}
                    className="p-1.5 rounded text-slate-500 hover:text-indigo-600 dark:hover:text-indigo-400"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteClass(cls)}
                    aria-label={`Delete ${cls.name}`}
                    className="p-1.5 rounded text-slate-500 hover:text-rose-600 dark:hover:text-rose-400"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Subjects Section */}
      <section className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <div className="flex items-center justify-between gap-4 mb-5">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Subjects
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Course codes and subject catalog.
            </p>
          </div>
          <button
            type="button"
            onClick={openCreateSub}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-3.5 py-2 text-xs font-medium text-white whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Add Subject</span>
          </button>
        </div>

        <div className="divide-y divide-slate-200 dark:divide-slate-800">
          {subjects.map((sub) => (
            <div key={sub.id} className="py-3.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-medium text-slate-900 dark:text-white truncate">
                  {sub.name}
                </div>
                <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                  {sub.code}
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => openEditSub(sub)}
                  aria-label={`Edit ${sub.name}`}
                  className="p-1.5 rounded text-slate-500 hover:text-indigo-600 dark:hover:text-indigo-400"
                >
                  <Pencil className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteSub(sub)}
                  aria-label={`Delete ${sub.name}`}
                  className="p-1.5 rounded text-slate-500 hover:text-rose-600 dark:hover:text-rose-400"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Class Modal */}
      {classModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                {editingClass ? 'Edit Class' : 'Add Class'}
              </h3>
              <button
                type="button"
                onClick={() => setClassModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveClass} className="space-y-4">
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Class Name
                  </label>
                  <input
                    required
                    value={clsName}
                    onChange={(e) => setClsName(e.target.value)}
                    placeholder="Grade 11 Science"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Section
                  </label>
                  <input
                    required
                    value={clsSection}
                    onChange={(e) => setClsSection(e.target.value)}
                    placeholder="A"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <div className="text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  Assigned Teachers
                </div>
                <div className="space-y-1.5 max-h-32 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded-lg p-2.5">
                  {teachers.map((t) => (
                    <label key={t.id} className="flex items-center gap-2 text-xs cursor-pointer">
                      <input
                        type="checkbox"
                        checked={clsTeachers.includes(t.id)}
                        onChange={() => toggleSelection(clsTeachers, t.id, setClsTeachers)}
                        className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                      />
                      <span className="text-slate-800 dark:text-slate-200">{t.name}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  Assigned Subjects
                </div>
                <div className="space-y-1.5 max-h-32 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded-lg p-2.5">
                  {subjects.map((s) => (
                    <label key={s.id} className="flex items-center gap-2 text-xs cursor-pointer">
                      <input
                        type="checkbox"
                        checked={clsSubjects.includes(s.id)}
                        onChange={() => toggleSelection(clsSubjects, s.id, setClsSubjects)}
                        className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                      />
                      <span className="text-slate-800 dark:text-slate-200">
                        {s.code} · {s.name}
                      </span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setClassModal(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-xs font-medium text-white"
                >
                  {saving ? 'Saving…' : 'Save Class'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Subject Modal */}
      {subModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                {editingSub ? 'Edit Subject' : 'Add Subject'}
              </h3>
              <button
                type="button"
                onClick={() => setSubModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveSub} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Subject Name
                </label>
                <input
                  required
                  value={subName}
                  onChange={(e) => setSubName(e.target.value)}
                  placeholder="Organic Chemistry"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Course Code
                </label>
                <input
                  required
                  value={subCode}
                  onChange={(e) => setSubCode(e.target.value)}
                  placeholder="CHEM-104"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono text-slate-900 dark:text-white"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSubModal(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-xs font-medium text-white"
                >
                  {saving ? 'Saving…' : 'Save Subject'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
