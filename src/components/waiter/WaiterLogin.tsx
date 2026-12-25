import React, { useState } from 'react';
import { supabase } from '../../supabaseClient';
import { Eye, EyeOff } from 'lucide-react';

interface WaiterLoginProps {
  onLoginSuccess: (username: string, badge: string, role?: string) => void;
}

const ACTIVE_SESSION_WINDOW_MS = 2 * 60 * 1000; // 2 minutes
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 5 * 60 * 1000; // 5 minutes

interface LockoutState {
  attempts: number;
  lockedUntil: number;
}

const getLockoutKey = (staffName: string) =>
  `rl_pin_lock_${staffName.trim().toLowerCase()}`;

const readLockout = (staffName: string): LockoutState => {
  try {
    const raw = localStorage.getItem(getLockoutKey(staffName));
    if (!raw) return { attempts: 0, lockedUntil: 0 };
    const parsed = JSON.parse(raw) as Partial<LockoutState>;
    return {
      attempts: Number(parsed.attempts) || 0,
      lockedUntil: Number(parsed.lockedUntil) || 0,
    };
  } catch {
    return { attempts: 0, lockedUntil: 0 };
  }
};

const writeLockout = (staffName: string, state: LockoutState) => {
  try {
    localStorage.setItem(getLockoutKey(staffName), JSON.stringify(state));
  } catch {
    // Ignore storage errors
  }
};

const clearLockout = (staffName: string) => {
  try {
    localStorage.removeItem(getLockoutKey(staffName));
  } catch {
    // Ignore storage errors
  }
};

export const WaiterLogin: React.FC<WaiterLoginProps> = ({ onLoginSuccess }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleCredentialsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanName = username.trim();
    const cleanPin = password.trim();

    if (!cleanName || !cleanPin) {
      setError('Please enter both your staff name and Login PIN.');
      return;
    }

    // Check brute-force lockout before querying Supabase
    const lock = readLockout(cleanName);
    if (lock.lockedUntil > Date.now()) {
      const secsLeft = Math.ceil((lock.lockedUntil - Date.now()) / 1000);
      const minsLeft = Math.floor(secsLeft / 60);
      const remSecs = secsLeft % 60;
      setError(
        `Too many wrong PIN attempts. Try again in ${minsLeft}m ${remSecs}s or ask the Manager.`
      );
      return;
    }

    setLoading(true);
    try {
      const { data, error: dbError } = await supabase
        .from('waiters')
        .select('*')
        .ilike('name', cleanName)
        .maybeSingle();

      if (dbError || !data) {
        setLoading(false);
        setError('Staff account not found. Ask the Manager to add you in Staff Roster.');
        return;
      }

      if (data.is_blocked) {
        setLoading(false);
        setError('This staff account is BLOCKED. Contact the Manager for access.');
        return;
      }

      if (data.pin !== cleanPin) {
        const nextAttempts = lock.attempts + 1;
        if (nextAttempts >= MAX_FAILED_ATTEMPTS) {
          writeLockout(cleanName, {
            attempts: nextAttempts,
            lockedUntil: Date.now() + LOCKOUT_DURATION_MS,
          });
          setLoading(false);
          setError('Account temporarily locked for 5 minutes after 5 wrong PIN attempts.');
        } else {
          writeLockout(cleanName, { attempts: nextAttempts, lockedUntil: 0 });
          const remaining = MAX_FAILED_ATTEMPTS - nextAttempts;
          setLoading(false);
          setError(
            `Incorrect Login PIN. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`
          );
        }
        return;
      }

      // Single-active-session check: block if active within last 2 minutes
      if (data.is_online && data.last_seen) {
        const lastSeenMs = new Date(data.last_seen).getTime();
        const isStillFresh =
          Number.isFinite(lastSeenMs) && Date.now() - lastSeenMs < ACTIVE_SESSION_WINDOW_MS;
        if (isStillFresh) {
          setLoading(false);
          setError(
            'This account is already active on another device. Log out there first, or ask the Manager to click Force Logout.'
          );
          return;
        }
      }

      clearLockout(cleanName);

      const assignedBadge = data.badge || 'Staff Badge';
      const assignedRole = String(data.role || 'waiter').toLowerCase();

      await supabase
        .from('waiters')
        .update({
          is_online: true,
          last_seen: new Date().toISOString(),
        })
        .eq('id', data.id);

      localStorage.setItem(
        `session_${data.name.toLowerCase()}`,
        JSON.stringify({
          username: data.name,
          badge: assignedBadge,
          role: assignedRole,
        })
      );

      setLoading(false);
      onLoginSuccess(data.name, assignedBadge, assignedRole);
    } catch {
      setLoading(false);
      setError('Connection error checking credentials.');
    }
  };

  return (
    <div className="max-w-md mx-auto my-auto w-full bg-zinc-900 border border-zinc-800 p-6 rounded-3xl space-y-6 text-center shadow-2xl">
      <div className="w-14 h-14 bg-amber-500/10 border border-amber-500/30 rounded-2xl flex items-center justify-center mx-auto text-amber-400 text-2xl font-bold">
        🔐
      </div>

      <div className="space-y-1">
        <h4 className="text-lg font-bold text-white">Staff Floor Login</h4>
        <p className="text-xs text-zinc-400">
          Enter your assigned staff name and PIN to access your role portal.
        </p>
      </div>

      <form onSubmit={handleCredentialsSubmit} className="space-y-4 text-left">
        <div className="space-y-1">
          <label className="text-xs text-zinc-400 font-semibold">Staff Name:</label>
          <input
            type="text"
            placeholder="e.g. Samuel"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-amber-500"
          />
        </div>

        <div className="space-y-1 relative">
          <label className="text-xs text-zinc-400 font-semibold">Login PIN:</label>
          <div className="relative flex items-center">
            <input
              type={showPassword ? 'text' : 'password'}
              placeholder="Enter your PIN..."
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full bg-zinc-950 border border-zinc-800 rounded-xl pl-4 pr-10 py-2.5 text-xs text-white focus:outline-none focus:border-amber-500 font-mono"
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-3 text-zinc-400 hover:text-amber-400"
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {error && (
          <p className="text-xs text-red-400 font-semibold bg-red-500/10 border border-red-500/30 p-2.5 rounded-xl text-center">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-black font-bold py-3 rounded-xl text-xs transition"
        >
          {loading ? 'Checking Credentials...' : 'Sign In to Staff Portal'}
        </button>
      </form>
    </div>
  );
};