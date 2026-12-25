import React, { useState } from 'react';
import { supabase } from '../../supabaseClient';
import { Eye, EyeOff } from 'lucide-react';
import { verifyTotpCode, TOTP_STORAGE_KEY } from '../../utils/totp';

interface ManagerLoginProps {
  onLoginSuccess: (userProfile: any) => void;
}

interface StoredTotpConfig {
  enabled: boolean;
  secret: string;
  recoveryCodes: string[];
}

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MS = 5 * 60 * 1000;
const LOCK_KEY = 'rl_admin_login_lock';

const readLock = () => {
  try {
    const raw = localStorage.getItem(LOCK_KEY);
    if (!raw) return { attempts: 0, lockedUntil: 0 };
    const parsed = JSON.parse(raw);
    return {
      attempts: Number(parsed.attempts) || 0,
      lockedUntil: Number(parsed.lockedUntil) || 0,
    };
  } catch {
    return { attempts: 0, lockedUntil: 0 };
  }
};

const writeLock = (attempts: number, lockedUntil: number) => {
  try {
    localStorage.setItem(LOCK_KEY, JSON.stringify({ attempts, lockedUntil }));
  } catch {
    // Ignore storage errors
  }
};

const clearLock = () => {
  try {
    localStorage.removeItem(LOCK_KEY);
  } catch {
    // Ignore storage errors
  }
};

const getStoredTotpConfig = (): StoredTotpConfig | null => {
  try {
    const raw = localStorage.getItem(TOTP_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

export const ManagerLogin: React.FC<ManagerLoginProps> = ({ onLoginSuccess }) => {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [totpCode, setTotpCode] = useState('');
  const [mfaStep, setMfaStep] = useState(false);
  const [useRecoveryMode, setUseRecoveryMode] = useState(false);
  const [userProfile, setUserProfile] = useState<any>(null);
  const [error, setError] = useState('');
  const [verifying, setVerifying] = useState(false);

  const proceedAfterPassword = (profile: any) => {
    clearLock();
    const localTotp = getStoredTotpConfig();
    const requires2fa =
      Boolean(localTotp?.enabled && localTotp?.secret) ||
      Boolean(profile?.totp_enabled && profile?.totp_secret);

    setUserProfile(profile);
    setError('');
    if (requires2fa) {
      setMfaStep(true);
    } else {
      onLoginSuccess(profile);
    }
  };

  const recordFailedAttempt = () => {
    const lock = readLock();
    const next = lock.attempts + 1;
    if (next >= MAX_FAILED_ATTEMPTS) {
      writeLock(next, Date.now() + LOCKOUT_MS);
      setError('Too many failed attempts. Admin login locked for 5 minutes.');
    } else {
      writeLock(next, 0);
      setError(`Invalid admin credentials. ${MAX_FAILED_ATTEMPTS - next} attempt(s) remaining.`);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const lock = readLock();
    if (lock.lockedUntil > Date.now()) {
      const secs = Math.ceil((lock.lockedUntil - Date.now()) / 1000);
      setError(`Login temporarily locked. Try again in ${Math.floor(secs / 60)}m ${secs % 60}s.`);
      return;
    }

    const queryTerm = identifier.trim();
    const passTerm = password.trim();

    if (!queryTerm || !passTerm) {
      setError('Please enter both username/email and password.');
      return;
    }

    try {
      const { data, error: dbError } = await supabase
        .from('admin_users')
        .select('*')
        .or(`username.eq.${queryTerm},email.eq.${queryTerm}`)
        .maybeSingle();

      if (!dbError && data && data.password_hash === passTerm) {
        proceedAfterPassword(data);
        return;
      }

      recordFailedAttempt();
    } catch {
      setError('Database connection error.');
    }
  };

  const handleVerifyMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setVerifying(true);

    const localTotp = getStoredTotpConfig();
    const activeSecret = localTotp?.secret || userProfile?.totp_secret || '';
    const input = totpCode.trim().toUpperCase();

    if (useRecoveryMode) {
      const savedCodes = localTotp?.recoveryCodes || [];
      const matchIndex = savedCodes.findIndex((c) => c.toUpperCase() === input);
      if (matchIndex !== -1) {
        const updatedCodes = savedCodes.filter((_, idx) => idx !== matchIndex);
        localStorage.setItem(
          TOTP_STORAGE_KEY,
          JSON.stringify({ ...localTotp, recoveryCodes: updatedCodes })
        );
        setVerifying(false);
        onLoginSuccess(userProfile);
        return;
      }
      setVerifying(false);
      setError('Invalid or already-used recovery code.');
      return;
    }

    const isValid = await verifyTotpCode(activeSecret, input);
    setVerifying(false);

    if (isValid) {
      onLoginSuccess(userProfile);
    } else {
      setError('Invalid 6-digit Authenticator code. Check your phone clock and try again.');
    }
  };

  return (
    <div className="p-8 max-w-md mx-auto my-auto w-full text-center space-y-6">
      <div className="w-16 h-16 bg-amber-500/10 border border-amber-500/30 rounded-2xl flex items-center justify-center mx-auto text-amber-500 text-2xl font-bold">
        🛡️
      </div>

      {!mfaStep ? (
        <form onSubmit={handlePasswordSubmit} className="space-y-4 text-left">
          <div className="text-center pb-1">
            <h4 className="text-lg font-bold text-white">Manager Command Login</h4>
            <p className="text-[11px] text-zinc-400">
              Sign in to manage bar, waiters, events, and revenue.
            </p>
          </div>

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
            <label className="text-xs text-zinc-400 font-semibold">Manager Password:</label>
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
                className="absolute right-3 text-zinc-400 hover:text-amber-400 transition"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {error && <p className="text-xs text-red-400 font-semibold text-center">{error}</p>}

          <button
            type="submit"
            className="w-full bg-amber-500 hover:bg-amber-600 text-black font-bold py-3.5 rounded-xl text-xs transition"
          >
            Authenticate &amp; Unlock Portal
          </button>
        </form>
      ) : (
        <form onSubmit={handleVerifyMfa} className="space-y-4">
          <div className="space-y-1">
            <h4 className="text-lg font-bold text-white">
              {useRecoveryMode ? 'Use Recovery Code' : 'Two-Factor Authentication (2FA)'}
            </h4>
            <p className="text-xs text-zinc-400">
              {useRecoveryMode
                ? 'Enter one of your saved 8-character backup codes (e.g. ABCD-1234).'
                : 'Open Google Authenticator / Authy and enter the 6-digit code.'}
            </p>
          </div>

          <input
            type="text"
            maxLength={useRecoveryMode ? 9 : 6}
            placeholder={useRecoveryMode ? 'XXXX-XXXX' : '123456'}
            value={totpCode}
            onChange={(e) => setTotpCode(e.target.value)}
            className="w-full text-center tracking-[0.35em] text-xl font-mono bg-zinc-950 border border-amber-500/50 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-amber-500"
          />

          {error && <p className="text-xs text-red-400 font-semibold">{error}</p>}

          <button
            type="submit"
            disabled={verifying}
            className="w-full bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-black font-bold py-3.5 rounded-xl text-xs transition"
          >
            {verifying ? 'Verifying...' : useRecoveryMode ? 'Verify Recovery Code' : 'Verify 6-Digit Code'}
          </button>

          <div className="flex justify-between items-center pt-1 text-[11px]">
            <button
              type="button"
              onClick={() => {
                setUseRecoveryMode(!useRecoveryMode);
                setTotpCode('');
                setError('');
              }}
              className="text-amber-400 hover:text-amber-300 font-semibold underline"
            >
              {useRecoveryMode ? 'Use Authenticator App' : 'Lost phone? Use backup code'}
            </button>
            <button
              type="button"
              onClick={() => {
                setMfaStep(false);
                setTotpCode('');
                setError('');
              }}
              className="text-zinc-400 hover:text-white font-semibold"
            >
              ← Back
            </button>
          </div>
        </form>
      )}
    </div>
  );
};