import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useGoogleLogin } from '@react-oauth/google';
import { ChevronLeft, Eye, EyeOff, GitBranch, Moon, Sun } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import SignupOtpForm from '../components/SignupOtpForm';

const HAS_GOOGLE_CLIENT = Boolean(import.meta.env.VITE_GOOGLE_CLIENT_ID);

function GoogleMark() {
  return (
    <svg className="h-[18px] w-[18px] shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

function GoogleAuthButton({ label, disabled, onAccessToken, onError }) {
  const triggerGoogle = useGoogleLogin({
    scope: 'openid email profile',
    onSuccess: (tokenResponse) => {
      if (!tokenResponse?.access_token) {
        onError('Google sign-in did not return an access token.');
        return;
      }
      onAccessToken(tokenResponse.access_token);
    },
    onError: () => onError('Google sign-in popup was closed or failed.'),
  });

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => triggerGoogle()}
      className="relative w-full h-10 inline-flex items-center justify-center rounded-full border border-[#dadce0] dark:border-[#5f6368] bg-white dark:bg-[#202124] hover:bg-[#f8f9fa] dark:hover:bg-[#292a2d] px-10 text-[14px] font-medium tracking-[0.01em] text-[#1f1f1f] dark:text-[#e3e3e3] disabled:opacity-60 transition-colors"
    >
      <span
        aria-hidden="true"
        className="absolute left-[5px] top-1/2 -translate-y-1/2 inline-flex h-7 w-7 items-center justify-center rounded-full bg-white"
      >
        <GoogleMark />
      </span>
      <span className="truncate">{label}</span>
    </button>
  );
}

export default function Login() {
  const { isAuthenticated, login, register, loginWithGoogle, apiStatus } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = location.state?.from?.pathname || '/dashboard';

  const [mode, setMode] = useState(location.state?.mode === 'register' ? 'register' : 'login');
  const [pendingSignup, setPendingSignup] = useState(null);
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
    if (submitting || nextMode === mode) return;
    setPendingSignup(null);
    setMode(nextMode);
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setError('');
    setSubmitting(true);
    try {
      if (mode === 'register') {
        const result = await register(name.trim(), email.trim(), password);
        if (result.requiresOtp) {
          setPendingSignup(result);
          setPassword('');
          setShowPassword(false);
        } else {
          setError('Could not start email verification. Please try again.');
        }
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

  const handleGoogleAccessToken = async (accessToken) => {
    setError('');
    setSubmitting(true);
    try {
      await loginWithGoogle({ accessToken });
      navigate(mode === 'register' ? '/dashboard' : redirectTo, { replace: true });
    } catch (err) {
      setError(err.response?.data?.error || 'Google sign-in failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[100dvh] relative overflow-x-clip bg-surface dark:bg-black text-ink dark:text-zinc-100 flex flex-col">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-0 opacity-0 dark:opacity-100 obsidian-glow"
      />

      <header className="sticky top-0 z-20 border-b border-zinc-200/80 dark:border-white/[0.08] bg-white/80 dark:bg-black/75 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-3.5 sm:px-6 h-14 flex items-center justify-between gap-2 sm:gap-4">
          <Link to="/" className="inline-flex items-center gap-2 font-semibold text-sm tracking-tight shrink-0">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-zinc-950 text-white dark:bg-white dark:text-black">
              <GitBranch className="h-3.5 w-3.5" />
            </span>
            <span>BranchCV</span>
          </Link>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <Link
              to="/"
              className="inline-flex items-center gap-1 px-2 sm:px-3 py-1.5 text-xs sm:text-sm font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white transition-colors whitespace-nowrap"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Home
            </Link>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-zinc-200 dark:border-white/[0.12] text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-white/[0.06] transition-colors"
            >
              {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
      </header>

      <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-4 sm:py-6">
        <div className="w-full max-w-[420px]">
          <div className="relative rounded-2xl border border-zinc-200 dark:border-white/[0.12] bg-white dark:bg-[#0A0A0D] overflow-hidden shadow-[0_24px_80px_-20px_rgba(0,0,0,0.12)] dark:shadow-[0_32px_90px_-20px_rgba(0,0,0,0.9)]">
            <div
              aria-hidden="true"
              className="pointer-events-none h-px w-full light-specular-top dark:specular-top"
            />

            <div className="flex items-center justify-between gap-2 px-3 sm:px-4 border-b border-zinc-200 dark:border-white/[0.08] bg-zinc-50/80 dark:bg-[#0D0D11]">
              <div className="flex items-center gap-1 min-w-0">
                {[
                  { key: 'login', text: 'Log in' },
                  { key: 'register', text: 'Sign up' },
                ].map((tab) => {
                  const active = mode === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      disabled={submitting}
                      onClick={() => switchMode(tab.key)}
                      className={`relative px-2.5 py-2.5 font-mono text-xs transition-colors whitespace-nowrap ${
                        active
                          ? 'text-zinc-950 dark:text-white font-medium'
                          : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-300'
                      }`}
                    >
                      {tab.text}
                      {active && (
                        <span className="absolute inset-x-1 bottom-0 h-[1.5px] bg-zinc-950 dark:bg-white rounded-full" />
                      )}
                    </button>
                  );
                })}
              </div>

              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-zinc-400 dark:text-zinc-500 pr-1">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                {mode === 'login' ? 'sign-in' : 'new-user'}
              </span>
            </div>

            {pendingSignup && (
              <SignupOtpForm
                signup={pendingSignup}
                onBack={() => setPendingSignup(null)}
                submitting={submitting}
                setSubmitting={setSubmitting}
              />
            )}
            <div hidden={Boolean(pendingSignup)} className="p-4 sm:p-6 space-y-3.5">
              <div className="space-y-1">
                <h1 className="font-display text-[1.55rem] sm:text-[1.7rem] font-bold tracking-[-0.035em] leading-[1.12] text-zinc-950 dark:text-white">
                  {mode === 'login' ? 'Log in to BranchCV' : 'Create an account'}
                </h1>
                <p className="text-xs sm:text-[13px] text-zinc-600 dark:text-zinc-400">
                  {mode === 'login'
                    ? 'Access your resume branches, diffs, and peer reviews.'
                    : 'Start version controlling your resume like code.'}
                </p>
              </div>

              <div>
                {HAS_GOOGLE_CLIENT ? (
                  <GoogleAuthButton
                    label={mode === 'login' ? 'Continue with Google' : 'Sign up with Google'}
                    disabled={submitting}
                    onAccessToken={handleGoogleAccessToken}
                    onError={setError}
                  />
                ) : (
                  <p className="text-xs text-zinc-500 text-center">
                    Google Sign-In is disabled until <code className="font-mono">VITE_GOOGLE_CLIENT_ID</code> is configured.
                  </p>
                )}
              </div>

              <div className="flex items-center gap-3 text-xs text-zinc-400 dark:text-zinc-600">
                <div className="h-px flex-1 bg-zinc-200 dark:bg-white/[0.08]" />
                <span className="font-mono text-[11px]">or</span>
                <div className="h-px flex-1 bg-zinc-200 dark:bg-white/[0.08]" />
              </div>

              {error && (
                <div
                  role="alert"
                  className="rounded-lg border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 px-3.5 py-2 text-xs text-rose-700 dark:text-rose-300"
                >
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-3">
                {mode === 'register' && (
                  <div>
                    <label htmlFor="name" className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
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
                      placeholder="Enter your full name"
                      className="w-full rounded-lg border border-zinc-200 dark:border-white/[0.12] bg-white dark:bg-[#060608] px-3.5 py-2 text-base sm:text-sm text-zinc-950 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:outline-none focus:border-zinc-500 dark:focus:border-white/40 focus:ring-2 focus:ring-zinc-900/10 dark:focus:ring-white/10 transition-colors"
                    />
                  </div>
                )}

                <div>
                  <label htmlFor="email" className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                    Email
                  </label>
                  <input
                    id="email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Enter your email"
                    className="w-full rounded-lg border border-zinc-200 dark:border-white/[0.12] bg-white dark:bg-[#060608] px-3.5 py-2 text-base sm:text-sm text-zinc-950 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:outline-none focus:border-zinc-500 dark:focus:border-white/40 focus:ring-2 focus:ring-zinc-900/10 dark:focus:ring-white/10 transition-colors"
                  />
                </div>

                <div>
                  <label htmlFor="password" className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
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
                      className="w-full rounded-lg border border-zinc-200 dark:border-white/[0.12] bg-white dark:bg-[#060608] px-3.5 py-2 pr-10 text-base sm:text-sm text-zinc-950 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:outline-none focus:border-zinc-500 dark:focus:border-white/40 focus:ring-2 focus:ring-zinc-900/10 dark:focus:ring-white/10 transition-colors"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute inset-y-0 right-0 flex items-center pr-3 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full h-10 rounded-full bg-zinc-950 text-white dark:bg-white dark:text-black text-sm font-medium hover:opacity-90 disabled:opacity-60 transition-opacity"
                >
                  {submitting
                    ? mode === 'login'
                      ? 'Logging in...'
                      : 'Sending code...'
                    : mode === 'login'
                    ? 'Log in'
                    : 'Create account'}
                </button>
              </form>

              {apiStatus === 'offline' && (
                <p className="text-center text-xs text-amber-600 dark:text-amber-400">
                  API server is waking up or unreachable. Make sure the backend is running.
                </p>
              )}
            </div>
          </div>
        </div>
      </main>

      <footer className="relative z-10 border-t border-zinc-200/80 dark:border-white/[0.08] bg-white dark:bg-black">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-2 text-xs text-zinc-500">
          <span className="inline-flex items-center gap-2 font-medium text-zinc-900 dark:text-zinc-200">
            <GitBranch className="h-3.5 w-3.5" />
            BranchCV
          </span>
        </div>
      </footer>
    </div>
  );
}
