import React from 'react';

export interface KitchenEntry {
  id: number;
  name: string;
  category: string;
  unitCost: number;
  sellingPrice: number;
  opening: number;
  added: number;
  sold: number;
  wasted: number;
  parLevel: number;
  wasteReason: string;
  qcPassed: boolean;
  qcNote: string;
}

interface KitchenTableRowProps {
  row: KitchenEntry;
  onUpdate: <K extends keyof KitchenEntry>(id: number, field: K, value: KitchenEntry[K]) => void;
}

const parseNonNegativeInt = (raw: string) => {
  if (raw.trim() === '') return 0;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
};

export const KitchenTableRow: React.FC<KitchenTableRowProps> = ({ row, onUpdate }) => {
  const remaining = row.opening + row.added - row.sold - row.wasted;
  const isLow = remaining <= row.parLevel;

  return (
    <tr className="hover:bg-zinc-900/40">
      <td className="p-3">
        <p className="font-bold text-white">{row.name}</p>
        <p className="text-[10px] text-amber-400 font-mono">{row.category}</p>
      </td>
      <td className="p-2 text-center">
        <input
          type="number"
          min={0}
          placeholder="0"
          value={row.opening === 0 ? '' : row.opening}
          onChange={(e) => onUpdate(row.id, 'opening', parseNonNegativeInt(e.target.value))}
          className="w-16 bg-zinc-900 border border-zinc-700 rounded-lg px-2 py-1 text-center font-mono text-white placeholder-zinc-600 focus:outline-none focus:border-amber-500"
        />
      </td>
      <td className="p-2 text-center">
        <input
          type="number"
          min={0}
          placeholder="0"
          value={row.added === 0 ? '' : row.added}
          onChange={(e) => onUpdate(row.id, 'added', parseNonNegativeInt(e.target.value))}
          className="w-16 bg-zinc-900 border border-zinc-700 rounded-lg px-2 py-1 text-center font-mono text-emerald-300 placeholder-zinc-600 focus:outline-none focus:border-emerald-500"
        />
      </td>
      <td className="p-2 text-center">
        <input
          type="number"
          min={0}
          placeholder="0"
          value={row.sold === 0 ? '' : row.sold}
          onChange={(e) => onUpdate(row.id, 'sold', parseNonNegativeInt(e.target.value))}
          className="w-16 bg-zinc-900 border border-zinc-700 rounded-lg px-2 py-1 text-center font-mono text-amber-300 placeholder-zinc-600 focus:outline-none focus:border-amber-500"
        />
      </td>
      <td className="p-2 text-center">
        <input
          type="number"
          min={0}
          placeholder="0"
          value={row.wasted === 0 ? '' : row.wasted}
          onChange={(e) => onUpdate(row.id, 'wasted', parseNonNegativeInt(e.target.value))}
          className="w-16 bg-zinc-900 border border-zinc-700 rounded-lg px-2 py-1 text-center font-mono text-red-400 placeholder-zinc-600 focus:outline-none focus:border-red-500"
        />
      </td>
      <td className="p-2 text-center font-mono font-black">
        <span
          className={`px-2.5 py-1 rounded-lg ${
            remaining < 0
              ? 'bg-red-500/30 text-red-300'
              : isLow
              ? 'bg-amber-500/20 text-amber-400'
              : 'bg-emerald-500/20 text-emerald-400'
          }`}
        >
          {remaining}
        </span>
      </td>
      <td className="p-2 text-center">
        <input
          type="number"
          min={0}
          placeholder="0"
          value={row.unitCost === 0 ? '' : row.unitCost}
          onChange={(e) => onUpdate(row.id, 'unitCost', parseNonNegativeInt(e.target.value))}
          className="w-20 bg-zinc-900 border border-zinc-700 rounded-lg px-2 py-1 text-center font-mono text-zinc-200 placeholder-zinc-600 focus:outline-none focus:border-amber-500"
        />
      </td>
      <td className="p-2 space-y-1.5">
        <label className="flex items-center gap-2 text-[10px] font-bold text-zinc-300 cursor-pointer">
          <input
            type="checkbox"
            checked={row.qcPassed}
            onChange={(e) => onUpdate(row.id, 'qcPassed', e.target.checked)}
            className="accent-emerald-500"
          />
          <span className={row.qcPassed ? 'text-emerald-400' : 'text-zinc-500'}>
            {row.qcPassed ? 'QC Passed' : 'Mark QC Passed'}
          </span>
        </label>
        <input
          type="text"
          placeholder="Waste / QC note (e.g. burnt, expired)"
          value={row.wasteReason}
          onChange={(e) => onUpdate(row.id, 'wasteReason', e.target.value)}
          className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-2 py-1 text-[10px] text-white"
        />
      </td>
    </tr>
  );
};