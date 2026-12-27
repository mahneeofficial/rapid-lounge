import React, { useState } from 'react';
import { adminInsert } from '../../../utils/adminApi';

interface MaintenanceSectionProps {
  todayStr: string;
  maintLogs: any[];
  onRefresh: () => void;
  onFlash: (msg: string) => void;
}

export const MaintenanceSection: React.FC<MaintenanceSectionProps> = ({
  todayStr,
  maintLogs,
  onRefresh,
  onFlash,
}) => {
  const [mAsset, setMAsset] = useState('Generator');
  const [mTask, setMTask] = useState('');
  const [mCost, setMCost] = useState('');
  const [mNextDue, setMNextDue] = useState('');

  const handleAddMaint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mTask.trim()) return;
    try {
      await adminInsert('maintenance_logs', {
        asset_name: mAsset,
        service_date: todayStr,
        task_description: mTask.trim(),
        next_due_date: mNextDue || null,
        cost: Number(mCost) || 0,
        status: 'Completed',
      });
      setMTask('');
      setMCost('');
      setMNextDue('');
      onRefresh();
      onFlash('Maintenance record saved.');
    } catch (err: any) {
      onFlash(`Could not save maintenance record: ${err?.message || 'Server error.'}`);
    }
  };

  return (
    <div className="bg-zinc-950 border border-zinc-800 p-6 rounded-2xl space-y-5">
      <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider">
        🔧 Generator, Water, Gas &amp; Servicing Log
      </h4>

      <form onSubmit={handleAddMaint} className="grid grid-cols-1 sm:grid-cols-5 gap-3 text-xs">
        <select
          value={mAsset}
          onChange={(e) => setMAsset(e.target.value)}
          className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-white"
        >
          <option>Generator</option>
          <option>Cooking Gas</option>
          <option>Water Tank</option>
          <option>Fridges / Freezer</option>
          <option>Sound / DJ System</option>
          <option>Rooms / Plumbing</option>
        </select>
        <input
          type="text"
          placeholder="Action (e.g. 20L Diesel Refill)"
          value={mTask}
          onChange={(e) => setMTask(e.target.value)}
          className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-white"
        />
        <input
          type="number"
          placeholder="Cost (KES)"
          value={mCost}
          onChange={(e) => setMCost(e.target.value)}
          className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-white font-mono"
        />
        <input
          type="date"
          value={mNextDue}
          onChange={(e) => setMNextDue(e.target.value)}
          title="Next due date"
          className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-white font-mono"
        />
        <button
          type="submit"
          className="bg-amber-500 hover:bg-amber-600 text-black font-bold rounded-xl px-4 py-2.5"
        >
          + Log Task
        </button>
      </form>

      <div className="space-y-2">
        {maintLogs.map((row) => (
          <div
            key={row.id}
            className="p-3 bg-zinc-900 border border-zinc-800 rounded-xl flex justify-between items-center text-xs"
          >
            <div>
              <p className="font-bold text-white">
                {row.asset_name} — {row.task_description}
              </p>
              <p className="text-[10px] text-zinc-400 font-mono">
                Done: {row.service_date}
                {row.next_due_date ? ` • Next Due: ${row.next_due_date}` : ''}
              </p>
            </div>
            <span className="font-mono font-bold text-amber-400">
              KES {Number(row.cost || 0).toLocaleString()}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};