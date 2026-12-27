import React, { useState } from 'react';
import { adminInsert, adminUpdate } from '../../../utils/adminApi';

interface DjQueueSectionProps {
  djRequests: any[];
  onRefresh: () => void;
  onFlash: (msg: string) => void;
}

export const DjQueueSection: React.FC<DjQueueSectionProps> = ({
  djRequests,
  onRefresh,
  onFlash,
}) => {
  const [djCustomer, setDjCustomer] = useState('');
  const [djTable, setDjTable] = useState('');
  const [djSong, setDjSong] = useState('');
  const [djTip, setDjTip] = useState('');

  const handleAddDjRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!djCustomer.trim() || !djSong.trim()) return;
    try {
      await adminInsert('dj_requests', {
        customer_name: djCustomer.trim(),
        table_name: djTable.trim(),
        song_or_shoutout: djSong.trim(),
        tip_amount: Number(djTip) || 0,
        status: 'Queued',
      });
      setDjCustomer('');
      setDjTable('');
      setDjSong('');
      setDjTip('');
      onRefresh();
      onFlash('Added to DJ Queue.');
    } catch (err: any) {
      onFlash(`Could not add DJ request: ${err?.message || 'Server error.'}`);
    }
  };

  const handleUpdateDjStatus = async (id: number, status: 'Played' | 'Skipped') => {
    try {
      await adminUpdate('dj_requests', id, { status });
      onRefresh();
    } catch (err: any) {
      onFlash(`Could not update DJ request: ${err?.message || 'Server error.'}`);
    }
  };

  return (
    <div className="bg-zinc-950 border border-zinc-800 p-6 rounded-2xl space-y-5">
      <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider">
        Live DJ Song Request &amp; Shoutout Queue
      </h4>

      <form onSubmit={handleAddDjRequest} className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
        <input
          type="text"
          placeholder="Guest Name"
          value={djCustomer}
          onChange={(e) => setDjCustomer(e.target.value)}
          className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-white"
        />
        <input
          type="text"
          placeholder="Table (optional)"
          value={djTable}
          onChange={(e) => setDjTable(e.target.value)}
          className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-white"
        />
        <input
          type="text"
          placeholder="Song / Birthday Shoutout"
          value={djSong}
          onChange={(e) => setDjSong(e.target.value)}
          className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-white"
        />
        <div className="flex gap-2">
          <input
            type="number"
            placeholder="Tip KES"
            value={djTip}
            onChange={(e) => setDjTip(e.target.value)}
            className="w-24 bg-zinc-900 border border-zinc-800 rounded-xl px-2.5 py-2.5 text-white font-mono"
          />
          <button
            type="submit"
            className="flex-1 bg-amber-500 hover:bg-amber-600 text-black font-bold rounded-xl"
          >
            Queue
          </button>
        </div>
      </form>

      <div className="space-y-2">
        {djRequests.map((req) => (
          <div
            key={req.id}
            className="p-3.5 bg-zinc-900 border border-zinc-800 rounded-xl flex justify-between items-center text-xs"
          >
            <div>
              <p className="font-bold text-white">{req.song_or_shoutout}</p>
              <p className="text-[10px] text-zinc-400 font-mono">
                {req.customer_name}
                {req.table_name ? ` • ${req.table_name}` : ''}
                {Number(req.tip_amount) > 0 ? ` • Tip: KES ${req.tip_amount}` : ''}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {req.status === 'Queued' ? (
                <>
                  <button
                    onClick={() => handleUpdateDjStatus(req.id, 'Played')}
                    className="px-2.5 py-1 rounded-lg bg-emerald-500 text-black font-bold text-[10px]"
                  >
                    Played
                  </button>
                  <button
                    onClick={() => handleUpdateDjStatus(req.id, 'Skipped')}
                    className="px-2.5 py-1 rounded-lg bg-zinc-800 text-zinc-300 font-bold text-[10px]"
                  >
                    Skip
                  </button>
                </>
              ) : (
                <span className="text-[10px] font-mono text-zinc-400">{req.status}</span>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};