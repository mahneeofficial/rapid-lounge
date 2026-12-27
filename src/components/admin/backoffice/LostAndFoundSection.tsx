import React, { useState } from 'react';
import { adminInsert, adminUpdate } from '../../../utils/adminApi';

interface LostAndFoundSectionProps {
  todayStr: string;
  lostItems: any[];
  onRefresh: () => void;
  onFlash: (msg: string) => void;
}

export const LostAndFoundSection: React.FC<LostAndFoundSectionProps> = ({
  todayStr,
  lostItems,
  onRefresh,
  onFlash,
}) => {
  const [lfItem, setLfItem] = useState('');
  const [lfLocation, setLfLocation] = useState('');
  const [claimName, setClaimName] = useState('');
  const [claimPhone, setClaimPhone] = useState('');
  const [claimingId, setClaimingId] = useState<number | null>(null);

  const handleAddLost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lfItem.trim() || !lfLocation.trim()) return;
    try {
      await adminInsert('lost_and_found', {
        item_name: lfItem.trim(),
        location_found: lfLocation.trim(),
        date_found: todayStr,
        status: 'Stored',
      });
      setLfItem('');
      setLfLocation('');
      onRefresh();
      onFlash('Item logged in Lost & Found.');
    } catch (err: any) {
      onFlash(`Could not log item: ${err?.message || 'Server error.'}`);
    }
  };

  const handleClaimLost = async (id: number) => {
    if (!claimName.trim()) return;
    try {
      await adminUpdate('lost_and_found', id, {
        status: 'Claimed',
        claimed_by: claimName.trim(),
        claimed_phone: claimPhone.trim(),
      });
      setClaimingId(null);
      setClaimName('');
      setClaimPhone('');
      onRefresh();
      onFlash('Marked as claimed.');
    } catch (err: any) {
      onFlash(`Could not update item: ${err?.message || 'Server error.'}`);
    }
  };

  return (
    <div className="bg-zinc-950 border border-zinc-800 p-6 rounded-2xl space-y-5">
      <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider">
        🔍 Lost &amp; Found Register
      </h4>

      <form onSubmit={handleAddLost} className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <input
          type="text"
          placeholder="Item Found (e.g. Black iPhone / Leather Jacket)"
          value={lfItem}
          onChange={(e) => setLfItem(e.target.value)}
          className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-white"
        />
        <input
          type="text"
          placeholder="Where Found (e.g. VIP Booth 2)"
          value={lfLocation}
          onChange={(e) => setLfLocation(e.target.value)}
          className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-white"
        />
        <button
          type="submit"
          className="bg-amber-500 hover:bg-amber-600 text-black font-bold rounded-xl px-4 py-2.5"
        >
          + Log Found Item
        </button>
      </form>

      <div className="space-y-2">
        {lostItems.map((item) => (
          <div
            key={item.id}
            className="p-3.5 bg-zinc-900 border border-zinc-800 rounded-xl space-y-2 text-xs"
          >
            <div className="flex justify-between items-center">
              <div>
                <p className="font-bold text-white">{item.item_name}</p>
                <p className="text-[10px] text-zinc-400 font-mono">
                  Found at {item.location_found} • {item.date_found}
                  {item.status === 'Claimed'
                    ? ` • Claimed by ${item.claimed_by} (${item.claimed_phone})`
                    : ''}
                </p>
              </div>
              {item.status === 'Stored' ? (
                <button
                  onClick={() => setClaimingId(claimingId === item.id ? null : item.id)}
                  className="px-3 py-1 rounded-lg bg-emerald-500 text-black font-bold text-[10px]"
                >
                  Mark Claimed
                </button>
              ) : (
                <span className="text-emerald-400 font-bold text-[10px]">Claimed ✓</span>
              )}
            </div>

            {claimingId === item.id && (
              <div className="flex flex-wrap gap-2 pt-2 border-t border-zinc-800">
                <input
                  type="text"
                  placeholder="Owner Name"
                  value={claimName}
                  onChange={(e) => setClaimName(e.target.value)}
                  className="flex-1 bg-zinc-950 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-white"
                />
                <input
                  type="tel"
                  placeholder="Owner Phone"
                  value={claimPhone}
                  onChange={(e) => setClaimPhone(e.target.value)}
                  className="flex-1 bg-zinc-950 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-white font-mono"
                />
                <button
                  onClick={() => handleClaimLost(item.id)}
                  className="bg-emerald-500 text-black font-bold px-3 py-1.5 rounded-lg"
                >
                  Confirm Handover
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};