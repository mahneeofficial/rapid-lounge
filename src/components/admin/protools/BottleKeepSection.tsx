import React, { useState } from 'react';
import { adminInsert, adminUpdate } from '../../../utils/adminApi';

interface BottleKeepSectionProps {
  bottleKeeps: any[];
  onRefresh: () => void;
  onFlash: (msg: string) => void;
}

export const BottleKeepSection: React.FC<BottleKeepSectionProps> = ({
  bottleKeeps,
  onRefresh,
  onFlash,
}) => {
  const [bkName, setBkName] = useState('');
  const [bkPhone, setBkPhone] = useState('');
  const [bkBottle, setBkBottle] = useState('');
  const [bkLevel, setBkLevel] = useState('75%');
  const [bkLocker, setBkLocker] = useState('Shelf-A1');

  const handleAddBottle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bkName.trim() || !bkPhone.trim() || !bkBottle.trim()) return;
    try {
      await adminInsert('bottle_keeps', {
        customer_name: bkName.trim(),
        phone: bkPhone.trim(),
        bottle_name: bkBottle.trim(),
        level_remaining: bkLevel,
        locker_id: bkLocker.trim() || 'Shelf-A1',
        status: 'Stored',
      });
      setBkName('');
      setBkPhone('');
      setBkBottle('');
      onRefresh();
      onFlash('Bottle logged in VIP Locker.');
    } catch (err: any) {
      onFlash(`Could not store bottle: ${err?.message || 'Server error.'}`);
    }
  };

  const handleToggleBottle = async (row: any) => {
    const nextStatus = row.status === 'Stored' ? 'Collected' : 'Stored';
    try {
      await adminUpdate('bottle_keeps', row.id, { status: nextStatus });
      onRefresh();
    } catch (err: any) {
      onFlash(`Could not update bottle status: ${err?.message || 'Server error.'}`);
    }
  };

  return (
    <div className="bg-zinc-950 border border-zinc-800 p-6 rounded-2xl space-y-5">
      <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider">
        Bottle-Keep &amp; VIP Locker Tracker
      </h4>

      <form onSubmit={handleAddBottle} className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <input
          type="text"
          placeholder="Guest Name"
          value={bkName}
          onChange={(e) => setBkName(e.target.value)}
          className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-white"
        />
        <input
          type="tel"
          placeholder="Phone Number"
          value={bkPhone}
          onChange={(e) => setBkPhone(e.target.value)}
          className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-white font-mono"
        />
        <input
          type="text"
          placeholder="Bottle (e.g. Hennessy VSOP)"
          value={bkBottle}
          onChange={(e) => setBkBottle(e.target.value)}
          className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-white"
        />
        <select
          value={bkLevel}
          onChange={(e) => setBkLevel(e.target.value)}
          className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-white"
        >
          <option value="90%">~90% Full</option>
          <option value="75%">~75% Full</option>
          <option value="50%">~50% (Half)</option>
          <option value="25%">~25% Left</option>
        </select>
        <input
          type="text"
          placeholder="Locker / Shelf ID (e.g. Shelf-A2)"
          value={bkLocker}
          onChange={(e) => setBkLocker(e.target.value)}
          className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-white font-mono"
        />
        <button
          type="submit"
          className="bg-amber-500 hover:bg-amber-600 text-black font-bold rounded-xl px-4 py-2.5"
        >
          + Store Bottle
        </button>
      </form>

      <div className="space-y-2">
        {bottleKeeps.map((row) => (
          <div
            key={row.id}
            className="p-3.5 bg-zinc-900 border border-zinc-800 rounded-xl flex justify-between items-center text-xs"
          >
            <div>
              <p className="font-bold text-white">
                {row.bottle_name}{' '}
                <span className="text-amber-400 font-mono">({row.level_remaining})</span>
              </p>
              <p className="text-[10px] text-zinc-400 font-mono">
                {row.customer_name} • {row.phone} • Locker: {row.locker_id}
              </p>
            </div>
            <button
              onClick={() => handleToggleBottle(row)}
              className={`px-3 py-1.5 rounded-xl text-[10px] font-bold ${
                row.status === 'Stored'
                  ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                  : 'bg-zinc-800 text-zinc-400'
              }`}
            >
              {row.status === 'Stored' ? 'Mark Collected' : 'Collected ✓'}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};