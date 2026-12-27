import React, { useState, useEffect } from 'react';
import { ErrorPage } from '../ui/ErrorPage';
import { ForgotPasswordView } from './ForgotPasswordView';

interface AdminGuardProps {
  children: React.ReactNode;
}

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000').replace(/\/$/, '');

export const AdminGuard: React.FC<AdminGuardProps> = ({ children }) => {
  const [checkingSession, setCheckingSession] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [identifier, setIdentifier] = useState('admin');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [totpCode, setTotpCode] = useState('');
  const [needsTotp, setNeedsTotp] = useState(false);
  const [forgotMode, setForgotMode] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorPageCode, setErrorPageCode] = useState<'403' | '429' | null>(null);

  useEffect(() => {
    let active = true;
    fetch(`${API_BASE_URL}/api/admin/me`, { credentials: 'include' })
      .then((res) => {
        if (active) setAuthenticated(res.ok);
      })
      .catch(() => {
        if (active) setAuthenticated(false);
      })
      .finally(() => {
        if (active) setCheckingSession(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    setErrorPageCode(null);

    if (!identifier.trim() || !password.trim()) {
      setErrorMsg('Please enter both username/email and password.');
      return;
    }

    if (needsTotp && totpCode.replace(/\D/g, '').length !== 6) {
      setErrorMsg('Enter the 6-digit code from your authenticator app.');
      return;
    }

    setLoading(true);
    try {
      const response = await fetch(`${API_BASE_URL}/api/admin/login`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: identifier.trim(),
          password: password.trim(),
          ...(needsTotp || totpCode ? { totpCode: totpCode.replace(/\D/g, '') } : {}),
        }),
      });

      const data = await response.json().catch(() => ({}));
      setLoading(false);

      if (response.status === 429) {
        setErrorMsg(data?.error || 'Too many failed attempts. Please wait.');
        setErrorPageCode('429');
        return;
      }

      if (data?.requireTotp) {
        setNeedsTotp(true);
        setTotpCode('');
        setErrorMsg(data?.error || 'Enter the 6-digit code from your authenticator app.');
        return;
      }

      if (!response.ok) {
        setPassword('');
        setShowPassword(false);
        setTotpCode('');
        setErrorMsg(data?.error || 'Invalid admin credentials. Access Denied.');
        if (response.status === 403) {
          setErrorPageCode('403');
        }
        return;
      }

      sessionStorage.removeItem('rl_admin_token');
      setAuthenticated(true);
      setPassword('');
      setShowPassword(false);
      setTotpCode('');
      setNeedsTotp(false);
      setForgotMode(false);
    } catch {
      setLoading(false);
      setErrorMsg('Could not reach authentication server. Try again.');
    }
  };

  const handleLogout = async () => {
    await fetch(`${API_BASE_URL}/api/admin/logout`, {
      method: 'POST',
      credentials: 'include',
    }).catch(() => {});
    sessionStorage.removeItem('rl_admin_token');
    setAuthenticated(false);
    setPassword('');
    setShowPassword(false);
    setTotpCode('');
    setNeedsTotp(false);
    setForgotMode(false);
    setSuccessMsg('');
    setErrorMsg('');
    setErrorPageCode(null);
  };

  const handleGoHome = () => {
    window.location.hash = '';
    window.location.href = '/';
  };

  if (checkingSession) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center p-4 text-xs text-zinc-400 font-mono">
        Verifying admin session...
      </div>
    );
  }

  if (errorPageCode && !authenticated) {
    return (
      <div className="min-h-[85vh] flex items-center justify-center p-4">
        <ErrorPage
          code={errorPageCode}
          onPrimary={() => setErrorPageCode(null)}
          onSecondary={handleGoHome}
        />
      </div>
    );
  }

  if (!authenticated) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center p-4">
        <div className="bg-zinc-950 border border-zinc-800 rounded-3xl p-8 max-w-sm w-full space-y-6 shadow-2xl text-center">
          <div className="w-16 h-16 bg-amber-500/10 border border-amber-500/30 rounded-2xl flex items-center justify-center mx-auto text-amber-500 text-3xl font-bold">
            🔒
          </div>

          {forgotMode ? (
            <ForgotPasswordView
              apiBaseUrl={API_BASE_URL}
              initialEmail={identifier}
              onBack={() => {
                setForgotMode(false);
                setErrorMsg('');
              }}
              onResetComplete={(resetEmail) => {
                setForgotMode(false);
                setIdentifier(resetEmail);
                setPassword('');
                setShowPassword(false);
                setTotpCode('');
                setNeedsTotp(false);
                setErrorMsg('');
                setSuccessMsg('Password updated! Sign in with your new password.');
              }}
            />
          ) : (
            <>
              <div className="space-y-1">
                <h3 className="text-xl font-bold text-white">Admin Command Center</h3>
                <p className="text-xs text-zinc-400">
                  {needsTotp
                    ? 'Enter your 6-digit authenticator code to finish signing in.'
                    : 'Sign in with your verified manager credentials to unlock controls.'}
                </p>
              </div>

              {successMsg && (
                <p className="text-xs text-emerald-400 font-semibold text-center">{successMsg}</p>
              )}

              <form onSubmit={handleUnlock} className="space-y-4 text-left">
                <div className="space-y-1">
                  <label className="text-[11px] text-zinc-400 font-semibold">Username or Email</label>
                  <input
                    type="text"
                    autoComplete="username"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] text-zinc-400 font-semibold">Password</label>
                    <button
                      type="button"
                      onClick={() => {
                        setForgotMode(true);
                        setErrorMsg('');
                        setSuccessMsg('');
                      }}
                      className="text-[11px] text-amber-400 hover:text-amber-300 font-semibold transition"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      placeholder="Enter admin password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full bg-zinc-900 border border-zinc-800 rounded-xl pl-4 pr-14 py-2.5 text-xs text-white focus:outline-none focus:border-amber-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-semibold text-zinc-400 hover:text-amber-400 px-1.5 py-1 transition"
                    >
                      {showPassword ? 'Hide' : 'Show'}
                    </button>
                  </div>
                </div>

                {needsTotp && (
                  <div className="space-y-1">
                    <label className="text-[11px] text-amber-400 font-semibold">
                      2FA Authenticator Code
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      autoComplete="one-time-code"
                      placeholder="000000"
                      value={totpCode}
                      onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ''))}
                      className="w-full bg-zinc-900 border border-amber-500/50 rounded-xl px-4 py-2.5 text-center text-base font-mono tracking-[0.4em] text-white focus:outline-none focus:border-amber-500"
                    />
                  </div>
                )}

                {errorMsg && <p className="text-xs text-red-400 font-semibold text-center">{errorMsg}</p>}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-black font-bold py-3 rounded-xl text-xs transition shadow-lg shadow-amber-500/10"
                >
                  {loading ? 'Verifying...' : needsTotp ? 'Verify 2FA & Unlock' : 'Unlock Dashboard'}
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <button
          onClick={handleLogout}
          className="bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-400 hover:text-white text-[10px] px-3 py-1.5 rounded-lg transition font-mono"
        >
          🔒 Lock Dashboard Session
        </button>
      </div>
      {children}
    </div>
  );
};