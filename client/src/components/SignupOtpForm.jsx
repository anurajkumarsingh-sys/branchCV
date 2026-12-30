import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';

export default function SignupOtpForm({ signup, onBack, submitting, setSubmitting }) {
  const { verifySignupOtp, resendSignupOtp } = useAuth();
  const [otp, setOtp] = useState('');
  const [error, setError] = useState('');
  const [resent, setResent] = useState(false);
  const [seconds, setSeconds] = useState(signup.resendCooldownSeconds);
  const [resendAt, setResendAt] = useState(() => Date.now() + seconds * 1000);

  useEffect(() => {
    const timer = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((resendAt - Date.now()) / 1000));
      setSeconds(remaining);
      if (!remaining) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
  }, [resendAt]);

  const startCountdown = (delay) => {
    setSeconds(delay);
    setResendAt(Date.now() + delay * 1000);
  };

  const handleVerify = async (event) => {
    event.preventDefault();
    if (submitting || otp.length !== 6) return;
    setSubmitting(true);
    setError('');
    try {
      await verifySignupOtp(signup.email, otp);
      // Login redirects once AuthContext has a verified session.
    } catch (err) {
      setError(err.response?.data?.error || 'Could not verify your code. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    if (submitting || seconds > 0) return;
    setSubmitting(true);
    setError('');
    try {
      const result = await resendSignupOtp(signup.email);
      startCountdown(result.resendCooldownSeconds);
      setOtp('');
      setResent(true);
    } catch (err) {
      const data = err.response?.data;
      if (data?.resendCooldownSeconds) startCountdown(data.resendCooldownSeconds);
      setError(data?.error || 'Could not resend your code. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleVerify} className="p-4 sm:p-6 space-y-4">
      <div className="space-y-1">
        <h1 className="font-display text-[1.55rem] sm:text-[1.7rem] font-bold tracking-tight text-zinc-950 dark:text-white">
          Verify your email
        </h1>
        <p role="status" className="text-[13px] text-zinc-600 dark:text-zinc-400 break-words">
          We sent {resent ? 'a new' : 'a'} code to <strong>{signup.email}</strong>. It expires in 10 minutes.
        </p>
      </div>
      <div>
        <label htmlFor="signup-otp" className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
          6-digit verification code
        </label>
        <input
          id="signup-otp"
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          autoFocus
          required
          pattern="[0-9]{6}"
          maxLength={6}
          value={otp}
          readOnly={submitting}
          onChange={(e) => {
            setOtp(e.target.value.replace(/\D/g, ''));
            setError('');
          }}
          className="w-full rounded-lg border border-zinc-200 dark:border-white/[0.12] bg-white dark:bg-[#060608] px-3.5 py-2.5 text-center font-mono text-xl tracking-[0.35em] text-zinc-950 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-zinc-900/20 dark:focus:ring-white/20"
        />
      </div>
      {error && <p role="alert" className="text-xs text-rose-700 dark:text-rose-300">{error}</p>}
      <button
        type="submit"
        disabled={submitting || otp.length !== 6}
        className="w-full h-10 rounded-full bg-zinc-950 text-white dark:bg-white dark:text-black text-sm font-medium hover:opacity-90 disabled:opacity-60"
      >
        {submitting ? 'Please wait...' : 'Verify and create account'}
      </button>
      <div className="flex justify-between gap-2 text-xs font-medium text-zinc-600 dark:text-zinc-300">
        <button type="button" disabled={submitting} onClick={onBack} className="hover:underline">
          Change email
        </button>
        <button
          type="button"
          disabled={submitting || seconds > 0}
          onClick={handleResend}
          className="enabled:hover:underline disabled:opacity-60"
        >
          {seconds > 0 ? `Resend OTP in ${seconds}s` : 'Resend OTP'}
        </button>
      </div>
    </form>
  );
}
