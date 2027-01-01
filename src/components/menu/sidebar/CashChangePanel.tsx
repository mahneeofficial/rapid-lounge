import React from 'react';

interface CashChangePanelProps {
  effectiveTotal: number;
  cashTendered: number | null;
  setCashTendered: (val: number | null) => void;
  customCashMode: boolean;
  setCustomCashMode: (val: boolean) => void;
  liveChange: number;
  cashTooLow: boolean;
}

export const CashChangePanel: React.FC<CashChangePanelProps> = ({
  effectiveTotal,
  cashTendered,
  setCashTendered,
  customCashMode,
  setCustomCashMode,
  liveChange,
  cashTooLow,
}) => {
  return (
    <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-3 space-y-2">
      <label className="text-[10px] text-zinc-400 font-mono uppercase font-bold block">
        Paying with Cash — Need Change?
      </label>

      <div className="grid grid-cols-4 gap-1">
        <button
          type="button"
          onClick={() => {
            setCustomCashMode(false);
            setCashTendered(null);
          }}
          className={`py-1.5 rounded-lg text-[10px] font-bold border transition ${
            !customCashMode && cashTendered === null
              ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/50'
              : 'bg-zinc-900 border-zinc-800 text-zinc-400'
          }`}
        >
          Exact
        </button>

        {[1000, 2000].map((note) => (
          <button
            key={note}
            type="button"
            onClick={() => {
              setCustomCashMode(false);
              setCashTendered(note);
            }}
            className={`py-1.5 rounded-lg text-[10px] font-bold border transition font-mono ${
              !customCashMode && cashTendered === note
                ? 'bg-amber-500/20 text-amber-400 border-amber-500/50'
                : 'bg-zinc-900 border-zinc-800 text-zinc-400'
            }`}
          >
            {note.toLocaleString()}
          </button>
        ))}

        <button
          type="button"
          onClick={() => setCustomCashMode(true)}
          className={`py-1.5 rounded-lg text-[10px] font-bold border transition ${
            customCashMode
              ? 'bg-amber-500/20 text-amber-400 border-amber-500/50'
              : 'bg-zinc-900 border-zinc-800 text-zinc-400'
          }`}
        >
          Custom
        </button>
      </div>

      {customCashMode && (
        <input
          type="number"
          min={0}
          inputMode="numeric"
          placeholder="Enter cash amount (e.g. 1500)"
          value={cashTendered ?? ''}
          onChange={(e) => {
            const val = e.target.value;
            setCashTendered(val === '' ? null : Math.max(0, Number(val)));
          }}
          className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-amber-500"
        />
      )}

      {cashTooLow ? (
        <p className="text-[10px] font-mono font-bold text-red-400">
          Amount is below KES {effectiveTotal.toLocaleString()}.
        </p>
      ) : liveChange > 0 ? (
        <p className="text-[10px] font-mono font-bold text-emerald-400">
          Waiter brings KES {liveChange.toLocaleString()} change
        </p>
      ) : (
        <p className="text-[10px] font-mono text-zinc-500">
          No change needed — exact KES {effectiveTotal.toLocaleString()}.
        </p>
      )}
    </div>
  );
};