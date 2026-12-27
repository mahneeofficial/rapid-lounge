import React, { useState } from 'react';
import { adminInsert } from '../../../utils/adminApi';

const DEFAULT_OPENING_ITEMS = [
  'Count cash float at reception/counter',
  'Verify M-Pesa Till 1815773 test notification',
  'Check bar & kitchen fridge temperatures',
  'Confirm nyama choma & ice stock levels',
  'Test DJ deck sound & Wi-Fi',
];

const DEFAULT_CLOSING_ITEMS = [
  'Reconcile M-Pesa Till total vs orders log',
  'Collect & count all waiter cash handovers',
  'Lock liquor store & verify high-value bottles',
  'Log any kitchen waste / spoilage',
  'Lock all doors & set alarm',
];

interface ChecklistSectionProps {
  todayStr: string;
  checklists: any[];
  onRefresh: () => void;
  onNotice: (msg: string) => void;
}

export const ChecklistSection: React.FC<ChecklistSectionProps> = ({
  todayStr,
  checklists,
  onRefresh,
  onNotice,
}) => {
  const [shiftType, setShiftType] = useState<'opening' | 'closing'>('closing');
  const [managerName, setManagerName] = useState('Manager');
  const [shiftNotes, setShiftNotes] = useState('');
  const [checkedItems, setCheckedItems] = useState<string[]>([]);

  const activeTemplate =
    shiftType === 'opening' ? DEFAULT_OPENING_ITEMS : DEFAULT_CLOSING_ITEMS;

  const toggleItem = (text: string) => {
    setCheckedItems((prev) =>
      prev.includes(text) ? prev.filter((i) => i !== text) : [...prev, text]
    );
  };

  const handleSaveChecklist = async () => {
    const payload = activeTemplate.map((label) => ({
      label,
      done: checkedItems.includes(label),
    }));
    try {
      await adminInsert('shift_checklists', {
        shift_date: todayStr,
        shift_type: shiftType,
        manager_name: managerName.trim() || 'Manager',
        items: payload,
        notes: shiftNotes.trim(),
      });
      setCheckedItems([]);
      setShiftNotes('');
      onRefresh();
      onNotice(`${shiftType.toUpperCase()} checklist saved & stamped.`);
    } catch (err: any) {
      onNotice(`Could not save checklist: ${err?.message || 'Server error.'}`);
    }
  };

  return (
    <div className="bg-zinc-950 border border-zinc-800 p-6 rounded-2xl space-y-4">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider">
          ✅ Opening &amp; Closing Shift Checklist
        </h4>
        <div className="flex gap-2">
          {(['opening', 'closing'] as const).map((t) => (
            <button
              key={t}
              onClick={() => {
                setShiftType(t);
                setCheckedItems([]);
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold uppercase ${
                shiftType === t ? 'bg-amber-500 text-black' : 'bg-zinc-900 text-zinc-400'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-2 text-xs">
        {activeTemplate.map((label) => (
          <label
            key={label}
            className="flex items-center gap-3 p-3 bg-zinc-900 border border-zinc-800 rounded-xl cursor-pointer"
          >
            <input
              type="checkbox"
              checked={checkedItems.includes(label)}
              onChange={() => toggleItem(label)}
              className="w-4 h-4 accent-amber-500"
            />
            <span className={checkedItems.includes(label) ? 'line-through text-zinc-500' : 'text-white'}>
              {label}
            </span>
          </label>
        ))}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <input
          type="text"
          placeholder="Manager Name"
          value={managerName}
          onChange={(e) => setManagerName(e.target.value)}
          className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-white"
        />
        <input
          type="text"
          placeholder="Handover notes (optional)"
          value={shiftNotes}
          onChange={(e) => setShiftNotes(e.target.value)}
          className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-white"
        />
        <button
          onClick={handleSaveChecklist}
          className="bg-amber-500 hover:bg-amber-600 text-black font-bold rounded-xl px-4 py-2.5"
        >
          Stamp &amp; Save Checklist
        </button>
      </div>

      {checklists.length > 0 && (
        <div className="pt-3 border-t border-zinc-800 space-y-2">
          <p className="text-[10px] font-mono uppercase text-zinc-500">Recent Logs</p>
          {checklists.slice(0, 5).map((c) => (
            <div
              key={c.id}
              className="p-2.5 bg-zinc-900/60 border border-zinc-800 rounded-xl text-[11px] flex justify-between"
            >
              <span className="text-white font-bold uppercase">
                {c.shift_date} • {c.shift_type} — {c.manager_name}
              </span>
              <span className="text-emerald-400 font-mono">
                {Array.isArray(c.items) ? c.items.filter((i: any) => i.done).length : 0} /{' '}
                {Array.isArray(c.items) ? c.items.length : 0} done
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};