import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { GoogleLogin } from '@react-oauth/google';
import { Eye, EyeOff, GitBranch, Moon, Sun } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';

const HAS_GOOGLE_CLIENT = Boolean(import.meta.env.VITE_GOOGLE_CLIENT_ID);

export default function Login() {
  const { isAuthenticated, login, register, loginWithGoogle, apiStatus } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = location.state?.from?.pathname || '/dashboard';

  const [mode, setMode] = useState(location.state?.mode === 'register' ? 'register' : 'login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (isAuthenticated) {
    return <Navigate to={mode === 'register' ? '/dashboard' : redirectTo} replace />;
  }

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (mode === 'register') {
        await register(name.trim(), email.trim(), password);
        navigate('/dashboard', { replace: true });
      } else {
        await login(email.trim(), password);
        navigate(redirectTo, { replace: true });
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Could not reach the server. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSuccess = async (credentialResponse) => {
    if (!credentialResponse?.credential) {
      setError('Google sign-in did not return a credential token.');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      await loginWithGoogle(credentialResponse.credential);
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setError(err.response?.data?.error || 'Google sign-in failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-canvas dark:bg-canvas-dark text-ink dark:text-ink-dark flex flex-col">
      <header className="flex items-center justify-between px-6 py-4 border-b border-subtle dark:border-subtle-dark bg-surface dark:bg-surface-dark">
        <Link to="/" className="inline-flex items-center gap-2 font-semibold text-sm tracking-tight">
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-ink text-white dark:bg-ink-dark dark:text-canvas-dark">
            <GitBranch className="h-4 w-4" />
          </span>
          <span>BranchCV</span>
        </Link>

        <button
          type="button"
          onClick={toggleTheme}
          aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-subtle dark:border-subtle-dark text-ink-muted dark:text-ink-dark-muted hover:bg-canvas dark:hover:bg-canvas-dark transition-colors"
        >
          {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-4xl grid grid-cols-1 md:grid-cols-2 rounded-xl border border-subtle dark:border-subtle-dark bg-surface dark:bg-surface-dark overflow-hidden">
          <aside className="hidden md:flex flex-col justify-between p-8 bg-canvas dark:bg-canvas-dark border-r border-subtle dark:border-subtle-dark">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-branch-border dark:border-branch-dark-border bg-branch-bg dark:bg-branch-dark-bg px-2.5 py-0.5 text-xs font-mono font-medium text-branch-text dark:text-branch-dark-text">
                <GitBranch className="h-3 w-3" />
                sde-backend
              </div>
              <h2 className="mt-4 text-xl font-semibold tracking-tight leading-snug">
                Keep one clean master resume. Branch per role.
              </h2>
              <p className="mt-2 text-sm text-ink-muted dark:text-ink-dark-muted leading-relaxed">
                Track every bullet revision as a commit, inspect line-and-word diffs before applying,
                and share expiring links with seniors for anchored feedback.
              </p>
            </div>

            <div className="mt-8 rounded-lg border border-subtle dark:border-subtle-dark bg-surface dark:bg-surface-dark p-3.5 font-mono text-xs space-y-2">
              <div className="flex items-center justify-between text-ink-muted dark:text-ink-dark-muted">
                <span>main → sde-backend</span>
                <span className="text-[11px]">a4f91c2</span>
              </div>
              <div className="diff-del-row px-2 py-1 rounded text-rose-800 dark:text-rose-300">
                - Improved API performance using caching
              </div>
              <div className="diff-add-row px-2 py-1 rounded text-emerald-800 dark:text-emerald-300">
                + Cut p95 latency 420ms → 140ms via Redis
              </div>
              <div className="pt-1 border-t border-subtle dark:border-subtle-dark text-[11px] text-ink-muted dark:text-ink-dark-muted font-sans">
                Aman (Senior): &ldquo;Good metric. Keep this on the backend branch.&rdquo;
              </div>
            </div>
          </aside>

          <section className="p-6 sm:p-8 flex flex-col justify-center">
            <div className="mb-6">
              <h1 className="text-xl font-semibold tracking-tight">
                {mode === 'login' ? 'Sign in to BranchCV' : 'Create your account'}
              </h1>
              <p className="mt-1 text-sm text-ink-muted dark:text-ink-dark-muted">
                {mode === 'login'
                  ? 'Continue managing your resume branches and reviews.'
                  : 'Start tracking resume versions like source code.'}
              </p>
            </div>

            <div className="grid grid-cols-2 p-1 rounded-lg bg-canvas dark:bg-canvas-dark border border-subtle dark:border-subtle-dark mb-5 text-sm font-medium">
              <button
                type="button"
                onClick={() => switchMode('login')}
                className={`py-1.5 rounded-md transition-colors ${
                  mode === 'login'
                    ? 'bg-surface dark:bg-surface-dark text-ink dark:text-ink-dark shadow-sm'
                    : 'text-ink-muted dark:text-ink-dark-muted hover:text-ink dark:hover:text-ink-dark'
                }`}
              >
                Sign in
              </button>
              <button
                type="button"
                onClick={() => switchMode('register')}
                className={`py-1.5 rounded-md transition-colors ${
                  mode === 'register'
                    ? 'bg-surface dark:bg-surface-dark text-ink dark:text-ink-dark shadow-sm'
                    : 'text-ink-muted dark:text-ink-dark-muted hover:text-ink dark:hover:text-ink-dark'
                }`}
              >
                Sign up
              </button>
            </div>

            {error && (
              <div
                role="alert"
                className="mb-4 rounded-md border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 px-3 py-2 text-sm text-rose-700 dark:text-rose-300"
              >
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'register' && (
                <div>
                  <label htmlFor="name" className="block text-xs font-medium text-ink-muted dark:text-ink-dark-muted mb-1.5">
                    Full name
                  </label>
                  <input
                    id="name"
                    type="text"
                    required
                    minLength={2}
                    maxLength={100}
                    autoComplete="name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Rohan Sharma"
                    className="w-full rounded-md border border-subtle dark:border-subtle-dark bg-surface dark:bg-canvas-dark px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500"
                  />
                </div>
              )}

              <div>
                <label htmlFor="email" className="block text-xs font-medium text-ink-muted dark:text-ink-dark-muted mb-1.5">
                  Email address
                </label>
                <input
                  id="email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="rohan@college.edu"
                  className="w-full rounded-md border border-subtle dark:border-subtle-dark bg-surface dark:bg-canvas-dark px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500"
                />
              </div>

              <div>
                <label htmlFor="password" className="block text-xs font-medium text-ink-muted dark:text-ink-dark-muted mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={mode === 'register' ? 8 : 1}
                    autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={mode === 'register' ? 'At least 8 characters' : 'Enter your password'}
                    className="w-full rounded-md border border-subtle dark:border-subtle-dark bg-surface dark:bg-canvas-dark px-3 py-2 pr-10 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute inset-y-0 right-0 flex items-center pr-3 text-ink-muted dark:text-ink-dark-muted hover:text-ink dark:hover:text-ink-dark"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-md bg-ink text-white dark:bg-ink-dark dark:text-canvas-dark py-2 text-sm font-medium hover:opacity-90 disabled:opacity-60 transition-opacity"
              >
                {submitting
                  ? mode === 'login'
                    ? 'Signing in...'
                    : 'Creating account...'
                  : mode === 'login'
                  ? 'Sign in'
                  : 'Create account'}
              </button>
            </form>

            <div className="my-5 flex items-center gap-3 text-xs text-ink-muted dark:text-ink-dark-muted">
              <div className="h-px flex-1 bg-subtle dark:bg-subtle-dark" />
              <span>or</span>
              <div className="h-px flex-1 bg-subtle dark:bg-subtle-dark" />
            </div>

            <div className="flex justify-center">
              {HAS_GOOGLE_CLIENT ? (
                <GoogleLogin
                  onSuccess={handleGoogleSuccess}
                  onError={() => setError('Google sign-in popup was closed or failed.')}
                  theme={isDark ? 'filled_black' : 'outline'}
                  size="large"
                  text={mode === 'login' ? 'signin_with' : 'signup_with'}
                  shape="rectangular"
                  width="320"
                />
              ) : (
                <p className="text-xs text-ink-muted dark:text-ink-dark-muted text-center">
                  Google Sign-In is disabled until <code className="font-mono">VITE_GOOGLE_CLIENT_ID</code> is configured.
                </p>
              )}
            </div>

            {apiStatus === 'offline' && (
              <p className="mt-4 text-center text-xs text-amber-700 dark:text-amber-400">
                API server is waking up or unreachable. Make sure the backend is running.
              </p>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
