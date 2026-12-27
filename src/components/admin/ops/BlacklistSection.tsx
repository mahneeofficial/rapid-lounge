import React, { useState } from 'react';
import { adminInsert, adminDelete } from '../../../utils/adminApi';

interface BlacklistSectionProps {
  blockedPhones: any[];
  onRefresh: () => void;
  onNotice: (msg: string) => void;
}

export const BlacklistSection: React.FC<BlacklistSectionProps> = ({
  blockedPhones,
  onRefresh,
  onNotice,
}) => {
  const [blockPhone, setBlockPhone] = useState('');
  const [blockReason, setBlockReason] = useState('');

  const handleBlockPhone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!blockPhone.trim() || !blockReason.trim()) return;
    try {
      await adminInsert('blocked_phones', {
        phone: blockPhone.trim(),
        reason: blockReason.trim(),
      });
      setBlockPhone('');
      setBlockReason('');
      onRefresh();
      onNotice('Phone number flagged & blocked.');
    } catch (err: any) {
      onNotice(`Could not flag phone: ${err?.message || 'Server error.'}`);
    }
  };

  const handleUnblockPhone = async (id: number) => {
    try {
      await adminDelete('blocked_phones', id);
      onRefresh();
    } catch (err: any) {
      onNotice(`Could not unblock phone: ${err?.message || 'Server error.'}`);
    }
  };

  return (
    <div className="bg-zinc-950 border border-zinc-800 p-6 rounded-2xl space-y-4">
      <h4 className="text-xs font-bold text-red-400 uppercase tracking-wider">
        🚫 Flagged / Blacklisted Phone Numbers
      </h4>
      <form onSubmit={handleBlockPhone} className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <input
          type="tel"
          placeholder="Phone (e.g. 0712345678)"
          value={blockPhone}
          onChange={(e) => setBlockPhone(e.target.value)}
          className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-white font-mono"
        />
        <input
          type="text"
          placeholder="Reason (e.g. Repeated fake cash order)"
          value={blockReason}
          onChange={(e) => setBlockReason(e.target.value)}
          className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-white"
        />
        <button
          type="submit"
          className="bg-red-500 hover:bg-red-600 text-white font-bold rounded-xl px-4 py-2.5"
        >
          Flag Number
        </button>
      </form>

      <div className="space-y-2">
        {blockedPhones.map((row) => (
          <div
            key={row.id}
            className="p-3 bg-zinc-900 border border-red-500/30 rounded-xl flex justify-between items-center text-xs"
          >
            <div>
              <p className="font-mono font-bold text-red-300">{row.phone}</p>
              <p className="text-[11px] text-zinc-400">{row.reason}</p>
            </div>
            <button
              onClick={() => handleUnblockPhone(row.id)}
              className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-[11px] font-bold"
            >
              Unblock
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};