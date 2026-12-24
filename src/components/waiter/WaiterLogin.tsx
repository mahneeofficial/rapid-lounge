import React, { useState } from 'react';
import { supabase } from '../../supabaseClient';
import { Eye, EyeOff } from 'lucide-react';

interface WaiterLoginProps {
  onLoginSuccess: (username: string, badge: string, role?: string) => void;
}

export const WaiterLogin: React.FC<WaiterLoginProps> = ({ onLoginSuccess }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleCredentialsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!username.trim() || !password.trim()) {
      setError('Please enter both your staff name and Login PIN.');
      return;
    }

    setLoading(true);
    try {
      const { data, error: dbError } = await supabase
        .from('waiters')
        .select('*')
        .ilike('name', username.trim())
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

      if (data.pin !== password.trim()) {
        setLoading(false);
        setError('Incorrect Login PIN.');
        return;
      }

      const assignedBadge = data.badge || 'Staff Badge';
      const assignedRole = String(data.role || 'waiter').toLowerCase();

      // Update live presence so the Admin Roster shows this staff member Active Now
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