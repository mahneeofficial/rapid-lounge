import React from 'react';

interface CashierDrawerPanelProps {
  openingFloat: string;
  setOpeningFloat: (val: string) => void;
  pettyCash: string;
  setPettyCash: (val: string) => void;
  countedCash: string;
  setCountedCash: (val: string) => void;
  expectedDrawer: number;
  hasCounted: boolean;
  variance: number;
}

export const CashierDrawerPanel: React.FC<CashierDrawerPanelProps> = ({
  openingFloat,
  setOpeningFloat,
  pettyCash,
  setPettyCash,
  countedCash,
  setCountedCash,
  expectedDrawer,
  hasCounted,
  variance,
}) => {
  return (
    <div className="bg-zinc-950 border border-zinc-800 p-5 rounded-2xl space-y-3">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
        <h5 className="text-xs font-bold text-amber-400 uppercase tracking-wider">
          🧮 Shift Drawer Float &amp; Variance Check
        </h5>
        <span className="text-[10px] font-mono text-zinc-500">
          Expected Drawer = Opening Float + Cash Handed Over − Petty Cash
        </span>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
        <label className="space-y-1">
          <span className="text-[10px] font-mono text-zinc-400 uppercase">Opening Float</span>
          <input
            type="number"
            min="0"
            placeholder="0"
            value={openingFloat}
            onChange={(e) => setOpeningFloat(e.target.value)}
            className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-white font-mono focus:outline-none focus:border-amber-500"
          />
        </label>
        <label className="space-y-1">
          <span className="text-[10px] font-mono text-zinc-400 uppercase">Petty Cash Out</span>
          <input
            type="number"
            min="0"
            placeholder="0"
            value={pettyCash}
            onChange={(e) => setPettyCash(e.target.value)}
            className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-white font-mono focus:outline-none focus:border-amber-500"
          />
        </label>
        <label className="space-y-1">
          <span className="text-[10px] font-mono text-zinc-400 uppercase">Actual Cash Counted</span>
          <input
            type="number"
            min="0"
            placeholder="Enter count..."
            value={countedCash}
            onChange={(e) => setCountedCash(e.target.value)}
            className="w-full bg-zinc-900 border border-amber-500/40 rounded-xl px-3 py-2 text-white font-mono focus:outline-none focus:border-amber-500"
          />
        </label>
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-2.5 flex flex-col justify-center">
          <span className="text-[10px] font-mono text-zinc-400 uppercase">Expected in Drawer</span>
          <span className="font-mono font-black text-white text-sm mt-0.5">
            KES {expectedDrawer.toLocaleString()}
          </span>
        </div>
        <div
          className={`border rounded-xl p-2.5 flex flex-col justify-center col-span-2 lg:col-span-1 ${
            !hasCounted
              ? 'bg-zinc-900 border-zinc-800 text-zinc-400'
              : variance === 0
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : variance > 0
              ? 'bg-sky-500/10 border-sky-500/30 text-sky-300'
              : 'bg-red-500/10 border-red-500/30 text-red-300'
          }`}
        >
          <span className="text-[10px] font-mono uppercase">Drawer Variance</span>
          <span className="font-mono font-black text-sm mt-0.5">
            {!hasCounted
              ? '—'
              : variance === 0
              ? 'BALANCED (0)'
              : `${variance > 0 ? '+' : ''}KES ${variance.toLocaleString()}`}
          </span>
        </div>
      </div>
    </div>
  );
};