import React, { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { TOTP_STORAGE_KEY } from '../../utils/totp';
import { ForgotPasswordView } from './ForgotPasswordView';

interface ManagerLoginProps {
  onLoginSuccess: (userProfile: any) => void;
}

export const ManagerLogin: React.FC<ManagerLoginProps> = ({ onLoginSuccess }) => {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [totpCode, setTotpCode] = useState('');
  const [mfaStep, setMfaStep] = useState(false);
  const [forgotMode, setForgotMode] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000').replace(/\/$/, '');

  const submitLogin = async (codeOverride?: string) => {
    setError('');
    setSuccessMsg('');
    const queryTerm = identifier.trim();
    const passTerm = password.trim();
    const cleanCode = (codeOverride ?? totpCode).replace(/\D/g, '');

    if (!queryTerm || !passTerm) {
      setError('Please enter both username/email and password.');
      return;
    }

    if (mfaStep && cleanCode.length !== 6) {
      setError('Enter the 6-digit code from your authenticator app.');
      return;
    }

    setLoading(true);
    try {
      const response = await fetch(`${API_BASE_URL}/api/admin/login`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: queryTerm,
          password: passTerm,
          ...(mfaStep || cleanCode ? { totpCode: cleanCode } : {}),
        }),
      });
      const data = await response.json().catch(() => ({}));
      setLoading(false);

      if (data?.requireTotp) {
        setMfaStep(true);
        setTotpCode('');
        setError(data?.error || 'Enter the 6-digit code from your authenticator app.');
        return;
      }

      if (!response.ok) {
        if (!mfaStep) setPassword('');
        setTotpCode('');
        setError(data?.error || 'Invalid admin credentials.');
        return;
      }

      try {
        sessionStorage.removeItem('rl_admin_session_token');
        sessionStorage.removeItem('rl_admin_token');
        localStorage.removeItem(TOTP_STORAGE_KEY);
      } catch {
        // Ignore storage errors
      }

      setShowPassword(false);
      onLoginSuccess(data);
    } catch {
      setLoading(false);
      setError('Connection error reaching authentication server.');
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitLogin('');
  };

  const handleVerifyMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitLogin(totpCode);
  };

  const handleTotpChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const next = e.target.value.replace(/\D/g, '').slice(0, 6);
    setTotpCode(next);
    if (next.length === 6 && !loading) {
      submitLogin(next);
    }
  };

  return (
    <div className="p-8 max-w-md mx-auto my-auto w-full text-center space-y-6">
      <div className="w-16 h-16 bg-amber-500/10 border border-amber-500/30 rounded-2xl flex items-center justify-center mx-auto text-amber-500 text-2xl font-bold">
        🛡️
      </div>

      {forgotMode ? (
        <ForgotPasswordView
          apiBaseUrl={API_BASE_URL}
          initialEmail={identifier}
          onBack={() => {
            setForgotMode(false);
            setError('');
          }}
          onResetComplete={(resetEmail) => {
            setForgotMode(false);
            setIdentifier(resetEmail);
            setPassword('');
            setError('');
            setSuccessMsg('Password updated! Sign in with your new password.');
          }}
        />
      ) : !mfaStep ? (
        <form onSubmit={handlePasswordSubmit} className="space-y-4 text-left">
          <div className="text-center pb-1">
            <h4 className="text-lg font-bold text-white">Manager Command Login</h4>
            <p className="text-[11px] text-zinc-400">
              Sign in to manage bar, waiters, events, and revenue.
            </p>
          </div>

          {successMsg && (
            <p className="text-xs text-emerald-400 font-semibold text-center">{successMsg}</p>
          )}

          <div className="space-y-1">
            <label className="text-xs text-zinc-400 font-semibold">Username or Email:</label>
            <input
              type="text"
              autoComplete="username"
              placeholder="e.g. admin or manager@rapidlounge.co.ke"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-amber-500"
            />
          </div>

          <div className="space-y-1 relative">
            <div className="flex items-center justify-between">
              <label className="text-xs text-zinc-400 font-semibold">Manager Password:</label>
              <button
                type="button"
                onClick={() => {
                  setForgotMode(true);
                  setError('');
                  setSuccessMsg('');
                }}
                className="text-[11px] text-amber-400 hover:text-amber-300 font-semibold transition"
              >
                Forgot password?
              </button>
            </div>
            <div className="relative flex items-center">
              <input
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                placeholder="Enter password..."
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full bg-zinc-950 border border-zinc-800 rounded-xl pl-4 pr-10 py-2.5 text-xs text-white focus:outline-none focus:border-amber-500"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-3 text-zinc-400 hover:text-amber-400 transition"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {error && <p className="text-xs text-red-400 font-semibold text-center">{error}</p>}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-black font-bold py-3.5 rounded-xl text-xs transition"
          >
            {loading ? 'Authenticating...' : 'Authenticate & Unlock Portal'}
          </button>
        </form>
      ) : (
        <form onSubmit={handleVerifyMfa} className="space-y-4">
          <div className="space-y-1">
            <h4 className="text-lg font-bold text-white">Two-Factor Authentication (2FA)</h4>
            <p className="text-xs text-zinc-400">
              Open Google Authenticator / Authy and enter the 6-digit code (auto-verifies).
            </p>
          </div>

          <input
            type="text"
            autoFocus
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            placeholder="123456"
            value={totpCode}
            onChange={handleTotpChange}
            className="w-full text-center tracking-[0.35em] text-xl font-mono bg-zinc-950 border border-amber-500/50 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-amber-500"
          />

          {error && <p className="text-xs text-red-400 font-semibold">{error}</p>}

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setMfaStep(false);
                setTotpCode('');
                setError('');
              }}
              className="w-full bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 font-bold py-3.5 rounded-xl text-xs transition"
            >
              ← Cancel &amp; Back
            </button>
            <button
              type="submit"
              disabled={loading}
              className="w-full bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-black font-bold py-3.5 rounded-xl text-xs transition"
            >
              {loading ? 'Verifying...' : 'Verify 6-Digit Code'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
};