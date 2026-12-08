import React, { useEffect, useState } from 'react';
import { ArrowRight, KeyRound, Lock, Moon, Sun } from 'lucide-react';
import { api, ApiError, type AuthStatusResponse, type LoginResponse } from '../lib/api.ts';
import { useTheme } from '../context/ThemeContext.tsx';
import { useToast } from '../context/ToastContext.tsx';

interface LoginViewProps {
  onLoginSuccess: (data: LoginResponse) => void;
}

export function LoginView({ onLoginSuccess }: LoginViewProps) {
  const { theme, toggleTheme } = useTheme();
  const { addToast } = useToast();

  const [status, setStatus] = useState<AuthStatusResponse | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);

  const [setupPassword, setSetupPassword] = useState('');
  const [setupConfirm, setSetupConfirm] = useState('');
  const [settingUp, setSettingUp] = useState(false);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchStatus = async (attempt = 0) => {
    setLoadingStatus(true);
    setErrorMsg(null);
    try {
      const res = await api.getAuthStatus();
      setStatus(res);
      if (res.demoAccounts[0] && !email) {
        setEmail(res.demoAccounts[0].email);
      }
    } catch (err) {
      if (attempt < 1) {
        await new Promise((r) => window.setTimeout(r, 600));
        return fetchStatus(attempt + 1);
      }
      setErrorMsg(err instanceof Error ? err.message : 'Unable to reach authentication server.');
    } finally {
      setLoadingStatus(false);
    }
  };

  useEffect(() => {
    void fetchStatus();
  }, []);

  const handleSetupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (setupPassword.length < 8) {
      setErrorMsg('Workspace password must be at least 8 characters.');
      return;
    }
    if (setupPassword !== setupConfirm) {
      setErrorMsg('Passwords do not match.');
      return;
    }

    setSettingUp(true);
    try {
      await api.setupWorkspacePassword(setupPassword);
      addToast('Demo accounts activated. You can now sign in.', 'success');
      setPassword(setupPassword);
      setSetupPassword('');
      setSetupConfirm('');
      await fetchStatus();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Failed to configure password.');
    } finally {
      setSettingUp(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const res = await api.login(email, password);
      addToast(`Signed in as ${res.user.name}`, 'success');
      onLoginSuccess(res);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Sign-in failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      <header className="h-16 px-6 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between">
        <span className="font-display font-bold text-lg tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
          Northbridge Attendance
        </span>
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
        >
          {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Panel: Auth Form */}
          <section className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8">
            {loadingStatus ? (
              <div className="space-y-4 animate-pulse">
                <div className="h-7 w-48 bg-slate-200 dark:bg-slate-800 rounded" />
                <div className="h-4 w-72 bg-slate-200 dark:bg-slate-800 rounded" />
                <div className="h-10 w-full bg-slate-200 dark:bg-slate-800 rounded mt-6" />
                <div className="h-10 w-full bg-slate-200 dark:bg-slate-800 rounded" />
              </div>
            ) : !status ? (
              <div className="space-y-4">
                <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                  Unable to connect to server
                </h1>
                <p className="text-sm text-rose-700 dark:text-rose-300">
                  {errorMsg ?? 'Could not reach the backend API.'}
                </p>
                <button
                  type="button"
                  onClick={() => void fetchStatus()}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-4 py-2 text-sm font-medium text-white transition-colors"
                >
                  Retry Connection
                </button>
              </div>
            ) : status.setupRequired ? (
              <div>
                <div className="inline-flex items-center gap-2 text-xs font-medium text-indigo-600 dark:text-indigo-400 mb-2">
                  <KeyRound className="w-4 h-4" />
                  <span>Initial Workspace Activation</span>
                </div>
                <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white tracking-tight text-balance">
                  Set your workspace access password
                </h1>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  Choose a password (minimum 8 characters) to secure and activate the seeded Admin,
                  Faculty Teacher, and Student accounts for immediate testing.
                </p>

                {errorMsg && (
                  <div
                    role="alert"
                    className="mt-4 rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/50 px-4 py-3 text-sm text-rose-800 dark:text-rose-200"
                  >
                    {errorMsg}
                  </div>
                )}

                <form onSubmit={handleSetupSubmit} className="mt-6 space-y-4">
                  <div>
                    <label
                      htmlFor="setup-password"
                      className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      New Workspace Password
                    </label>
                    <input
                      id="setup-password"
                      type="password"
                      required
                      minLength={8}
                      value={setupPassword}
                      onChange={(e) => setSetupPassword(e.target.value)}
                      placeholder="At least 8 characters"
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="setup-confirm"
                      className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      Confirm Password
                    </label>
                    <input
                      id="setup-confirm"
                      type="password"
                      required
                      minLength={8}
                      value={setupConfirm}
                      onChange={(e) => setSetupConfirm(e.target.value)}
                      placeholder="Repeat password"
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={settingUp}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 px-4 py-2.5 text-sm font-medium text-white transition-colors"
                  >
                    <span>{settingUp ? 'Activating Accounts…' : 'Activate Accounts & Continue'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>
              </div>
            ) : (
              <div>
                <div className="inline-flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
                  <Lock className="w-3.5 h-3.5" />
                  <span>Role-Based Sign In</span>
                </div>
                <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white tracking-tight text-balance">
                  Sign in to your academic portal
                </h1>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                  Enter your institutional email and password to open your dashboard.
                </p>

                {errorMsg && (
                  <div
                    role="alert"
                    className="mt-4 rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/50 px-4 py-3 text-sm text-rose-800 dark:text-rose-200"
                  >
                    {errorMsg}
                  </div>
                )}

                <form onSubmit={handleLoginSubmit} className="mt-6 space-y-4">
                  <div>
                    <label
                      htmlFor="login-email"
                      className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      Institutional Email
                    </label>
                    <input
                      id="login-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@northbridge.edu"
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="login-password"
                      className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      Password
                    </label>
                    <input
                      id="login-password"
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 px-4 py-2.5 text-sm font-medium text-white transition-colors"
                  >
                    <span>{submitting ? 'Signing In…' : 'Sign In'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>
              </div>
            )}
          </section>

          {/* Right Panel: Seeded Account Directory */}
          <aside className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Seeded Workspace Directory
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Select any seeded account below to populate the email field and test each role.
            </p>

            <div className="mt-4 divide-y divide-slate-200 dark:divide-slate-800 border-t border-b border-slate-200 dark:border-slate-800">
              {status?.demoAccounts.map((acct) => (
                <button
                  key={acct.email}
                  type="button"
                  onClick={() => setEmail(acct.email)}
                  className="w-full py-3 px-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors flex items-center justify-between gap-3 rounded"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                      {acct.name}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 font-mono truncate">
                      {acct.email}
                    </div>
                  </div>
                  <span className="text-xs font-medium text-indigo-600 dark:text-indigo-400 capitalize shrink-0">
                    {acct.role}
                  </span>
                </button>
              ))}

              <button
                type="button"
                onClick={() => setEmail('hannah.kowalski@student.northbridge.edu')}
                className="w-full py-3 px-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors flex items-center justify-between gap-3 rounded"
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                    Hannah Kowalski
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 font-mono truncate">
                    hannah.kowalski@student.northbridge.edu
                  </div>
                </div>
                <span className="text-xs font-medium text-rose-600 dark:text-rose-400 shrink-0">
                  Student (&lt;75%)
                </span>
              </button>
            </div>

            <div className="mt-4 text-xs text-slate-500 dark:text-slate-400 space-y-1">
              <div>2 Classes · 20 Students · 3 Subjects</div>
              <div>1 Admin · 2 Faculty Teachers · 16+ Days History</div>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}
