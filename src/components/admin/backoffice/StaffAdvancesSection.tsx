import React, { useState } from 'react';
import { adminInsert, adminUpdate } from '../../../utils/adminApi';

interface StaffAdvancesSectionProps {
  todayStr: string;
  advances: any[];
  onRefresh: () => void;
  onFlash: (msg: string) => void;
}

export const StaffAdvancesSection: React.FC<StaffAdvancesSectionProps> = ({
  todayStr,
  advances,
  onRefresh,
  onFlash,
}) => {
  const [advStaff, setAdvStaff] = useState('');
  const [advType, setAdvType] = useState<'Advance' | 'Late' | 'Absent' | 'Bonus'>('Advance');
  const [advAmount, setAdvAmount] = useState('');
  const [advNotes, setAdvNotes] = useState('');

  const handleAddAdvance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!advStaff.trim()) return;
    try {
      await adminInsert('staff_advances', {
        staff_name: advStaff.trim(),
        entry_type: advType,
        amount: Number(advAmount) || 0,
        entry_date: todayStr,
        notes: advNotes.trim(),
        settled: false,
      });
      setAdvStaff('');
      setAdvAmount('');
      setAdvNotes('');
      onRefresh();
      onFlash('Staff log entry saved.');
    } catch (err: any) {
      onFlash(`Could not save staff entry: ${err?.message || 'Server error.'}`);
    }
  };

  const handleToggleAdvanceSettled = async (row: any) => {
    try {
      await adminUpdate('staff_advances', row.id, { settled: !row.settled });
      onRefresh();
    } catch (err: any) {
      onFlash(`Could not update entry: ${err?.message || 'Server error.'}`);
    }
  };

  return (
    <div className="bg-zinc-950 border border-zinc-800 p-6 rounded-2xl space-y-5">
      <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider">
        💸 Staff Advances, Bonuses &amp; Attendance Log
      </h4>

      <form onSubmit={handleAddAdvance} className="grid grid-cols-1 sm:grid-cols-5 gap-3 text-xs">
        <input
          type="text"
          placeholder="Staff Name"
          value={advStaff}
          onChange={(e) => setAdvStaff(e.target.value)}
          className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-white"
        />
        <select
          value={advType}
          onChange={(e) => setAdvType(e.target.value as 'Advance' | 'Late' | 'Absent' | 'Bonus')}
          className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-white"
        >
          <option value="Advance">Salary Advance</option>
          <option value="Bonus">Bonus</option>
          <option value="Late">Late Arrival</option>
          <option value="Absent">Absent</option>
        </select>
        <input
          type="number"
          placeholder="Amount (KES)"
          value={advAmount}
          onChange={(e) => setAdvAmount(e.target.value)}
          className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-white font-mono"
        />
        <input
          type="text"
          placeholder="Notes (optional)"
          value={advNotes}
          onChange={(e) => setAdvNotes(e.target.value)}
          className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-white"
        />
        <button
          type="submit"
          className="bg-amber-500 hover:bg-amber-600 text-black font-bold rounded-xl px-4 py-2.5"
        >
          + Save Entry
        </button>
      </form>

      <div className="space-y-2">
        {advances.map((row) => (
          <div
            key={row.id}
            className="p-3 bg-zinc-900 border border-zinc-800 rounded-xl flex justify-between items-center text-xs"
          >
            <div>
              <p className="font-bold text-white">
                {row.staff_name} • <span className="text-amber-400">{row.entry_type}</span>
              </p>
              <p className="text-[10px] text-zinc-400 font-mono">
                {row.entry_date}
                {row.notes ? ` • ${row.notes}` : ''}
              </p>
            </div>
            <div className="flex items-center gap-3">
              {Number(row.amount) > 0 && (
                <span className="font-mono font-bold text-white">
                  KES {Number(row.amount).toLocaleString()}
                </span>
              )}
              <button
                onClick={() => handleToggleAdvanceSettled(row)}
                className={`px-2.5 py-1 rounded-lg text-[10px] font-bold ${
                  row.settled ? 'bg-emerald-500/20 text-emerald-400' : 'bg-zinc-800 text-zinc-300'
                }`}
              >
                {row.settled ? 'Settled' : 'Mark Settled'}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};