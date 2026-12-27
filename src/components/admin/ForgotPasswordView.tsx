import React, { useState, useEffect } from 'react';
import { Eye, EyeOff } from 'lucide-react';

interface ForgotPasswordViewProps {
  apiBaseUrl: string;
  initialEmail?: string;
  onBack: () => void;
  onResetComplete: (email: string) => void;
}

const getPasswordStrength = (pw: string): { label: string; score: number; color: string } => {
  if (!pw) return { label: '', score: 0, color: 'bg-zinc-800' };
  let score = 0;
  if (pw.length >= 8) score += 1;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score += 1;
  if (/\d/.test(pw)) score += 1;
  if (/[^A-Za-z0-9]/.test(pw)) score += 1;
  if (score <= 1) return { label: 'Weak', score: 1, color: 'bg-red-500' };
  if (score <= 3) return { label: 'Fair', score: 2, color: 'bg-amber-500' };
  return { label: 'Strong', score: 3, color: 'bg-emerald-500' };
};

const formatTimer = (sec: number): string => {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
};

export const ForgotPasswordView: React.FC<ForgotPasswordViewProps> = ({
  apiBaseUrl,
  initialEmail = '',
  onBack,
  onResetComplete,
}) => {
  const [step, setStep] = useState<'email' | 'verify'>('email');
  const [email, setEmail] = useState(initialEmail.includes('@') ? initialEmail : '');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [expirySec, setExpirySec] = useState(0);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  useEffect(() => {
    if (step !== 'verify' || expirySec <= 0) return;
    const timer = setTimeout(() => setExpirySec((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [step, expirySec]);

  const sendCode = async () => {
    setError('');
    setInfo('');
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setError('Enter your registered admin email address.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(`${apiBaseUrl}/api/admin/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail }),
      });
      const data = await res.json().catch(() => ({}));
      setLoading(false);
      if (!res.ok) {
        setError(data?.error || 'Could not send reset code.');
        return;
      }
      setInfo(data?.message || 'If that email is registered, a 6-digit code has been sent.');
      setStep('verify');
      setCode('');
      setCooldown(60);
      setExpirySec(600);
    } catch {
      setLoading(false);
      setError('Connection error reaching authentication server.');
    }
  };

  const handleRequestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await sendCode();
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    const cleanCode = code.replace(/\D/g, '');
    if (cleanCode.length !== 6) {
      setError('Enter the 6-digit code from your email.');
      return;
    }
    if (expirySec <= 0) {
      setError('This code has expired. Tap Resend Code for a new one.');
      return;
    }
    if (newPassword.trim().length < 8) {
      setError('New password must be at least 8 characters.');
      return;
    }
    if (newPassword.trim() !== confirmPassword.trim()) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(`${apiBaseUrl}/api/admin/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          code: cleanCode,
          newPassword: newPassword.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      setLoading(false);
      if (!res.ok) {
        setError(data?.error || 'Invalid or expired reset code.');
        return;
      }
      onResetComplete(email.trim().toLowerCase());
    } catch {
      setLoading(false);
      setError('Connection error reaching authentication server.');
    }
  };

  const strength = getPasswordStrength(newPassword);

  return step === 'email' ? (
    <form onSubmit={handleRequestSubmit} className="space-y-4 text-left">
      <div className="text-center pb-1">
        <h4 className="text-lg font-bold text-white">Reset Manager Password</h4>
        <p className="text-[11px] text-zinc-400">
          We&apos;ll email a 6-digit verification code to the registered admin address.
        </p>
      </div>

      <div className="space-y-1">
        <label className="text-xs text-zinc-400 font-semibold">Registered Admin Email:</label>
        <input
          type="email"
          autoFocus
          autoComplete="email"
          placeholder="manager@yourdomain.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-amber-500"
        />
      </div>

      {error && <p className="text-xs text-red-400 font-semibold text-center">{error}</p>}

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={onBack}
          className="w-full bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 font-bold py-3 rounded-xl text-xs transition"
        >
          ← Back
        </button>
        <button
          type="submit"
          disabled={loading}
          className="w-full bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-black font-bold py-3 rounded-xl text-xs transition"
        >
          {loading ? 'Sending...' : 'Send 6-Digit Code'}
        </button>
      </div>
    </form>
  ) : (
    <form onSubmit={handleResetSubmit} className="space-y-3.5 text-left">
      <div className="text-center pb-1 space-y-1">
        <h4 className="text-lg font-bold text-white">Enter 6-Digit Code</h4>
        <div className="flex items-center justify-center gap-2 text-[11px] text-zinc-400">
          <span className="truncate max-w-[200px]">{email.trim().toLowerCase()}</span>
          <button
            type="button"
            onClick={() => {
              setStep('email');
              setError('');
              setInfo('');
            }}
            className="text-amber-400 hover:text-amber-300 font-semibold shrink-0"
          >
            Edit email
          </button>
        </div>
        <p
          className={`text-[11px] font-mono font-bold ${
            expirySec > 60 ? 'text-amber-400' : 'text-red-400'
          }`}
        >
          {expirySec > 0 ? `Code expires in ${formatTimer(expirySec)}` : 'Code expired — resend below'}
        </p>
      </div>

      {info && <p className="text-[11px] text-emerald-400 font-semibold text-center">{info}</p>}

      <input
        type="text"
        autoFocus
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        placeholder="123456"
        value={code}
        onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
        onPaste={(e) => {
          const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
          if (pasted) {
            e.preventDefault();
            setCode(pasted);
          }
        }}
        className="w-full text-center tracking-[0.35em] text-xl font-mono bg-zinc-950 border border-amber-500/50 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-amber-500"
      />

      <div className="space-y-1.5">
        <label className="text-xs text-zinc-400 font-semibold">New Manager Password:</label>
        <div className="relative flex items-center">
          <input
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            placeholder="Minimum 8 characters..."
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="w-full bg-zinc-950 border border-zinc-800 rounded-xl pl-4 pr-10 py-2.5 text-xs text-white focus:outline-none focus:border-amber-500"
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            className="absolute right-3 text-zinc-400 hover:text-amber-400 transition"
          >
            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>
        {newPassword && (
          <div className="flex items-center gap-2 pt-0.5">
            <div className="flex-1 grid grid-cols-3 gap-1">
              {[1, 2, 3].map((bar) => (
                <div
                  key={bar}
                  className={`h-1 rounded-full transition-colors ${
                    strength.score >= bar ? strength.color : 'bg-zinc-800'
                  }`}
                />
              ))}
            </div>
            <span className="text-[10px] font-mono text-zinc-400">{strength.label}</span>
          </div>
        )}
      </div>

      <div className="space-y-1">
        <label className="text-xs text-zinc-400 font-semibold">Confirm New Password:</label>
        <input
          type={showPassword ? 'text' : 'password'}
          autoComplete="new-password"
          placeholder="Re-enter new password..."
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-amber-500"
        />
      </div>

      {error && <p className="text-xs text-red-400 font-semibold text-center">{error}</p>}

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={sendCode}
          disabled={loading || cooldown > 0}
          className="w-full bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 disabled:opacity-50 text-zinc-200 font-bold py-3 rounded-xl text-xs transition"
        >
          {cooldown > 0 ? `Resend (${cooldown}s)` : 'Resend Code'}
        </button>
        <button
          type="submit"
          disabled={loading}
          className="w-full bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-black font-bold py-3 rounded-xl text-xs transition"
        >
          {loading ? 'Updating...' : 'Update Password'}
        </button>
      </div>

      <button
        type="button"
        onClick={onBack}
        className="w-full text-[11px] text-zinc-400 hover:text-amber-400 transition text-center"
      >
        ← Back to Login
      </button>
    </form>
  );
};