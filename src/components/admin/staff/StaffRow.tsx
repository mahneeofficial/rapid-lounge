import React from 'react';
import { formatStaffPresence } from '../../../utils/formatLastSeen';
import { ROLE_LABELS, isEncryptedPin, type StaffRole, type Waiter } from './staffTypes';

interface StaffRowProps {
  waiter: Waiter;
  copiedId: number | null;
  onRoleChange: (id: number, newRole: StaffRole) => void;
  onOpenResetPin: (waiter: Waiter) => void;
  onForceLogout: (id: number) => void;
  onCopyCredentials: (waiter: Waiter) => void;
  onOpenModal: (id: number, action: 'delete' | 'block') => void;
}

export const StaffRow: React.FC<StaffRowProps> = ({
  waiter,
  copiedId,
  onRoleChange,
  onOpenResetPin,
  onForceLogout,
  onCopyCredentials,
  onOpenModal,
}) => {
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
    <div className="py-3.5 flex flex-col md:flex-row justify-between items-start md:items-center gap-3 text-xs">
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
          onChange={(e) => onRoleChange(waiter.id, e.target.value as StaffRole)}
          className="bg-zinc-900 border border-zinc-700 rounded-xl px-2.5 py-1 text-[10px] font-bold text-zinc-200 focus:outline-none focus:border-amber-500"
          title="Change staff role"
        >
          <option value="waiter">Waiter</option>
          <option value="bartender">Bartender</option>
          <option value="chef">Kitchen Manager</option>
          <option value="cashier">Cashier</option>
          <option value="housekeeping">Room Checker</option>
          <option value="bouncer">Bouncer / Gate</option>
        </select>
        <button
          onClick={() => onOpenResetPin(waiter)}
          className="px-2.5 py-1 rounded-xl text-[10px] font-bold bg-zinc-900 hover:bg-zinc-800 text-amber-400 border border-amber-500/30 transition"
          title="Reset login PIN"
        >
          Reset PIN
        </button>
        {presence.state === 'online' && (
          <button
            onClick={() => onForceLogout(waiter.id)}
            className="px-2.5 py-1 rounded-xl text-[10px] font-bold bg-amber-500/15 hover:bg-amber-500/25 text-amber-400 border border-amber-500/40 transition"
            title="Force logout this active session"
          >
            Force Logout
          </button>
        )}
        <button
          onClick={() => onCopyCredentials(waiter)}
          className="px-2.5 py-1 rounded-xl text-[10px] font-bold bg-zinc-900 hover:bg-zinc-800 text-zinc-200 border border-zinc-700 transition"
        >
          {copiedId === waiter.id ? 'Copied!' : 'Copy Login'}
        </button>
        <button
          onClick={() => onOpenModal(waiter.id, 'block')}
          className={`px-3 py-1 rounded-xl text-[10px] font-bold transition ${
            waiter.is_blocked
              ? 'bg-red-500/20 text-red-400 border border-red-500/40'
              : 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
          }`}
        >
          {waiter.is_blocked ? 'BLOCKED' : 'ACTIVE'}
        </button>
        <button
          onClick={() => onOpenModal(waiter.id, 'delete')}
          className="text-zinc-500 hover:text-red-400 text-xs px-2"
          title="Delete staff member"
        >
          ✕
        </button>
      </div>
    </div>
  );
};