import React, { useState, useEffect, useCallback } from 'react';
import { supabase } from '../../supabaseClient';
import { CustomModal } from '../ui/CustomModal';
import { formatStaffPresence } from '../../utils/formatLastSeen';

type StaffRole = 'waiter' | 'bartender' | 'chef' | 'cashier' | 'housekeeping';

interface Waiter {
  id: number;
  name: string;
  badge: string;
  pin: string;
  role?: StaffRole;
  status: string;
  is_online: boolean;
  is_blocked: boolean;
  last_seen: string;
}

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000').replace(/\/$/, '');

const ROLE_LABELS: Record<StaffRole, string> = {
  waiter: 'Waiter',
  bartender: 'Bartender',
  chef: 'Kitchen Manager',
  cashier: 'Cashier / Counter',
  housekeeping: 'Room Checker / Housekeeping',
};

const isEncryptedPin = (pin: string) => String(pin || '').startsWith('scrypt:');

export const WaiterDispatchTab: React.FC = () => {
  const [waiters, setWaiters] = useState<Waiter[]>([]);
  const [name, setName] = useState('');
  const [badge, setBadge] = useState('');
  const [pin, setPin] = useState('');
  const [role, setRole] = useState<StaffRole>('waiter');
  const [roleFilter, setRoleFilter] = useState<'all' | StaffRole>('all');
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [activeModal, setActiveModal] = useState<{ id: number; action: 'delete' | 'block' } | null>(null);
  const [resetTarget, setResetTarget] = useState<Waiter | null>(null);
  const [newPin, setNewPin] = useState('');
  const [resetSaving, setResetSaving] = useState(false);

  const flash = (type: 'ok' | 'err', text: string) => {
    setNotice({ type, text });
    setTimeout(() => setNotice(null), 4000);
  };

  const adminWaitersRequest = async (
    method: 'POST' | 'PATCH' | 'DELETE',
    body: Record<string, unknown>
  ) => {
    const res = await fetch(`${API_BASE_URL}/api/admin/table/waiters`, {
      method,
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data?.error || 'Request failed. Please verify admin session.');
    return data;
  };

  const fetchWaiters = useCallback(async () => {
    const { data } = await supabase.from('waiters').select('*').order('id', { ascending: false });
    if (data) setWaiters(data as Waiter[]);
  }, []);

  useEffect(() => {
    fetchWaiters();
    const interval = setInterval(() => {
      if (document.hidden) return;
      fetchWaiters();
    }, 5000);

    const onVisibility = () => {
      if (!document.hidden) fetchWaiters();
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [fetchWaiters]);

  const handleCreateWaiter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !pin.trim()) return;
    try {
      await adminWaitersRequest('POST', {
        name: name.trim(),
        badge: badge.trim() || `Badge #${Math.floor(10 + Math.random() * 90)}`,
        pin: pin.trim(),
        role,
        status: 'Active',
        is_online: false,
        is_blocked: false,
      });
      setName('');
      setBadge('');
      setPin('');
      setRole('waiter');
      flash('ok', 'Staff member added with encrypted PIN.');
      fetchWaiters();
    } catch (err: any) {
      flash('err', err?.message || 'Could not add staff member.');
    }
  };

  const handleRoleChange = async (id: number, newRole: StaffRole) => {
    try {
      await adminWaitersRequest('PATCH', { id, updates: { role: newRole } });
      setWaiters((prev) => prev.map((w) => (w.id === id ? { ...w, role: newRole } : w)));
      flash('ok', 'Staff role updated.');
    } catch (err: any) {
      flash('err', err?.message || 'Could not update staff role.');
    }
  };

  const handleForceLogout = async (id: number) => {
    try {
      const pastIso = new Date(Date.now() - 5 * 60 * 1000).toISOString();
      await adminWaitersRequest('PATCH', {
        id,
        updates: {
          is_online: false,
          last_seen: pastIso,
        },
      });
      setWaiters((prev) =>
        prev.map((w) => (w.id === id ? { ...w, is_online: false, last_seen: pastIso } : w))
      );
      flash('ok', 'Staff session marked offline.');
    } catch (err: any) {
      flash('err', err?.message || 'Could not force logout.');
    }
  };

  const handleResetPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget || newPin.trim().length < 4) return;
    setResetSaving(true);
    try {
      await adminWaitersRequest('PATCH', {
        id: resetTarget.id,
        updates: { pin: newPin.trim(), is_online: false },
      });
      flash('ok', `PIN reset & encrypted for ${resetTarget.name}. Active session invalidated.`);
      setResetTarget(null);
      setNewPin('');
      fetchWaiters();
    } catch (err: any) {
      flash('err', err?.message || 'Could not reset PIN.');
    } finally {
      setResetSaving(false);
    }
  };

  const handleCopyCredentials = async (waiter: Waiter) => {
    const label = ROLE_LABELS[(waiter.role || 'waiter') as StaffRole] || waiter.role || 'waiter';
    const pinLine = isEncryptedPin(waiter.pin)
      ? 'PIN: (Encrypted — ask manager to reset if forgotten)'
      : `PIN: ${waiter.pin}`;
    const text = `Rapid Lounge Voi Staff Login\nURL: ${window.location.origin}/#rl-floor-ops-v901\nName: ${waiter.name}\nRole: ${label}\n${pinLine}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(waiter.id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const toggleBlockStatus = async (id: number, currentBlocked: boolean) => {
    try {
      const updates: Record<string, unknown> = {
        is_blocked: !currentBlocked,
        status: !currentBlocked ? 'Blocked' : 'Active',
      };
      if (!currentBlocked) updates.is_online = false;
      await adminWaitersRequest('PATCH', { id, updates });
      setActiveModal(null);
      flash('ok', !currentBlocked ? 'Staff blocked & logged out.' : 'Staff unblocked.');
      fetchWaiters();
    } catch (err: any) {
      setActiveModal(null);
      flash('err', err?.message || 'Could not toggle staff access.');
    }
  };

  const deleteWaiter = async (id: number) => {
    try {
      await adminWaitersRequest('DELETE', { id });
      setActiveModal(null);
      flash('ok', 'Staff account deleted.');
      fetchWaiters();
    } catch (err: any) {
      setActiveModal(null);
      flash('err', err?.message || 'Could not delete staff account.');
    }
  };

  const filteredWaiters = waiters.filter((w) =>
    roleFilter === 'all' ? true : (w.role || 'waiter') === roleFilter
  );

  return (
    <div className="space-y-6">
      <div className="bg-zinc-950 border border-zinc-800 p-6 rounded-2xl space-y-4">
        <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider">
          STAFF ROSTER, ROLES &amp; LIVE PRESENCE MONITORING
        </h4>

        {notice && (
          <div
            className={`text-xs font-semibold px-4 py-2.5 rounded-xl border ${
              notice.type === 'ok'
                ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-300'
                : 'bg-red-500/10 border-red-500/40 text-red-300'
            }`}
          >
            {notice.text}
          </div>
        )}

        <form onSubmit={handleCreateWaiter} className="grid grid-cols-1 sm:grid-cols-5 gap-3">
          <input
            type="text"
            placeholder="Staff Name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-amber-500"
          />
          <input
            type="text"
            placeholder="Badge #"
            value={badge}
            onChange={(e) => setBadge(e.target.value)}
            className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-amber-500"
          />
          <input
            type="text"
            placeholder="Login PIN"
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-xs text-white font-mono focus:outline-none focus:border-amber-500"
          />
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as StaffRole)}
            className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-xs text-amber-400 font-bold focus:outline-none focus:border-amber-500"
          >
            <option value="waiter">Waiter</option>
            <option value="bartender">Bartender</option>
            <option value="chef">Kitchen Manager</option>
            <option value="cashier">Cashier / Counter</option>
            <option value="housekeeping">Room Checker</option>
          </select>
          <button
            type="submit"
            className="bg-amber-500 hover:bg-amber-600 text-black font-bold py-2.5 rounded-xl text-xs transition"
          >
            + Add Staff
          </button>
        </form>
      </div>

      <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
          <h5 className="text-xs font-bold text-zinc-400 uppercase tracking-wider">
            REGISTERED STAFF ({filteredWaiters.length})
          </h5>
          <div className="flex flex-wrap gap-1.5">
            {(['all', 'waiter', 'bartender', 'chef', 'cashier', 'housekeeping'] as const).map((r) => (
              <button
                key={r}
                onClick={() => setRoleFilter(r)}
                className={`px-2.5 py-1 rounded-xl text-[10px] font-bold uppercase transition ${
                  roleFilter === r
                    ? 'bg-amber-500 text-black'
                    : 'bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white'
                }`}
              >
                {r === 'chef' ? 'Kitchen Mgr' : r === 'housekeeping' ? 'Room Checker' : r}
              </button>
            ))}
          </div>
        </div>

        <div className="divide-y divide-zinc-800">
          {filteredWaiters.map((waiter) => {
            const currentRole = (waiter.role || 'waiter') as StaffRole;
            const encrypted = isEncryptedPin(waiter.pin);
            const presence = formatStaffPresence(waiter.last_seen, waiter.is_blocked);
            const badgeStyle =
              presence.state === 'online'
                ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                : presence.state === 'blocked'
                ? 'bg-red-500/15 text-red-400 border-red-500/30'
                : 'bg-zinc-900 text-zinc-400 border-zinc-800';
            const dotColor =
              presence.state === 'online'
                ? 'bg-emerald-400'
                : presence.state === 'blocked'
                ? 'bg-red-400'
                : 'bg-zinc-500';

            return (
              <div
                key={waiter.id}
                className="py-3.5 flex flex-col md:flex-row justify-between items-start md:items-center gap-3 text-xs"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h6 className="font-bold text-white">{waiter.name}</h6>
                    <span
                      className={`inline-flex items-center gap-1.5 text-[10px] font-mono font-semibold px-2 py-0.5 rounded-full border ${badgeStyle}`}
                      title={presence.detail}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${dotColor}`} />
                      {presence.state === 'online'
                        ? 'Online'
                        : presence.state === 'blocked'
                        ? 'Blocked'
                        : presence.detail}
                    </span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/30">
                      {ROLE_LABELS[currentRole] || currentRole}
                    </span>
                  </div>
                  <p className="text-[10px] text-amber-400 font-mono mt-0.5">
                    {waiter.badge} • PIN: {encrypted ? '•••• (Encrypted)' : waiter.pin}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <select
                    value={currentRole}
                    onChange={(e) => handleRoleChange(waiter.id, e.target.value as StaffRole)}
                    className="bg-zinc-900 border border-zinc-700 rounded-xl px-2.5 py-1 text-[10px] font-bold text-zinc-200 focus:outline-none focus:border-amber-500"
                    title="Change staff role"
                  >
                    <option value="waiter">Waiter</option>
                    <option value="bartender">Bartender</option>
                    <option value="chef">Kitchen Manager</option>
                    <option value="cashier">Cashier</option>
                    <option value="housekeeping">Room Checker</option>
                  </select>
                  <button
                    onClick={() => {
                      setResetTarget(waiter);
                      setNewPin('');
                    }}
                    className="px-2.5 py-1 rounded-xl text-[10px] font-bold bg-zinc-900 hover:bg-zinc-800 text-amber-400 border border-amber-500/30 transition"
                    title="Reset login PIN"
                  >
                    Reset PIN
                  </button>
                  {presence.state === 'online' && (
                    <button
                      onClick={() => handleForceLogout(waiter.id)}
                      className="px-2.5 py-1 rounded-xl text-[10px] font-bold bg-amber-500/15 hover:bg-amber-500/25 text-amber-400 border border-amber-500/40 transition"
                      title="Force logout this active session"
                    >
                      Force Logout
                    </button>
                  )}
                  <button
                    onClick={() => handleCopyCredentials(waiter)}
                    className="px-2.5 py-1 rounded-xl text-[10px] font-bold bg-zinc-900 hover:bg-zinc-800 text-zinc-200 border border-zinc-700 transition"
                  >
                    {copiedId === waiter.id ? 'Copied!' : 'Copy Login'}
                  </button>
                  <button
                    onClick={() => setActiveModal({ id: waiter.id, action: 'block' })}
                    className={`px-3 py-1 rounded-xl text-[10px] font-bold transition ${
                      waiter.is_blocked
                        ? 'bg-red-500/20 text-red-400 border border-red-500/40'
                        : 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                    }`}
                  >
                    {waiter.is_blocked ? 'BLOCKED' : 'ACTIVE'}
                  </button>
                  <button
                    onClick={() => setActiveModal({ id: waiter.id, action: 'delete' })}
                    className="text-zinc-500 hover:text-red-400 text-xs px-2"
                    title="Delete staff member"
                  >
                    ✕
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {resetTarget && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleResetPin}
            className="w-full max-w-sm bg-zinc-950 border border-zinc-800 rounded-2xl p-5 space-y-4 shadow-2xl"
          >
            <div>
              <h5 className="text-sm font-bold text-white">Reset PIN — {resetTarget.name}</h5>
              <p className="text-[11px] text-zinc-400 mt-1">
                Enter a new login PIN (at least 4 digits). Their active session will be logged out.
              </p>
            </div>
            <input
              type="text"
              autoFocus
              placeholder="New PIN (e.g. 4829)"
              value={newPin}
              onChange={(e) => setNewPin(e.target.value)}
              className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-3 py-2.5 text-xs text-white font-mono focus:outline-none focus:border-amber-500"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setResetTarget(null);
                  setNewPin('');
                }}
                className="px-3.5 py-2 rounded-xl text-xs font-bold bg-zinc-900 text-zinc-300 hover:bg-zinc-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={resetSaving || newPin.trim().length < 4}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-600 text-black disabled:opacity-40"
              >
                {resetSaving ? 'Saving...' : 'Save New PIN'}
              </button>
            </div>
          </form>
        </div>
      )}

      {activeModal && (
        <CustomModal
          isOpen={true}
          type="confirm"
          title={activeModal.action === 'delete' ? 'Delete Staff Account' : 'Toggle Staff Access'}
          message={
            activeModal.action === 'delete'
              ? 'Are you sure you want to permanently delete this staff account?'
              : 'Blocking this staff member will immediately invalidate their active terminal session.'
          }
          onConfirm={() => {
            const target = waiters.find((w) => w.id === activeModal.id);
            if (activeModal.action === 'delete') {
              deleteWaiter(activeModal.id);
            } else if (target) {
              toggleBlockStatus(activeModal.id, target.is_blocked);
            }
          }}
          onCancel={() => setActiveModal(null)}
        />
      )}
    </div>
  );
};