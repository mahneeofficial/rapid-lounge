import React from 'react';

interface KitchenTotals {
  totalSold: number;
  totalSystemSold: number;
  soldVariance: number;
  totalWasteLoss: number;
  expectedRevenue: number;
  lowStockCount: number;
}

interface KitchenSummaryHeaderProps {
  selectedDate: string;
  setSelectedDate: (date: string) => void;
  saving: boolean;
  sendingDigest: boolean;
  savedBanner: { type: 'success' | 'error'; text: string } | null;
  totals: KitchenTotals;
  onSyncSystemSold: () => void;
  onExportCSV: () => void;
  onSendDigest: () => void;
  onSaveLog: () => void;
}

export const KitchenSummaryHeader: React.FC<KitchenSummaryHeaderProps> = ({
  selectedDate,
  setSelectedDate,
  saving,
  sendingDigest,
  savedBanner,
  totals,
  onSyncSystemSold,
  onExportCSV,
  onSendDigest,
  onSaveLog,
}) => {
  return (
    <div className="bg-zinc-950 border border-zinc-800 p-6 rounded-2xl space-y-4">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider">
            Kitchen &amp; Bar Quantity, Waste &amp; Quality Control (Supabase Synced)
          </h4>
          <p className="text-xs text-zinc-400 mt-1">
            Track daily opening portions/bottles, restocks, system-synced order sales, spoilage/breakage loss in KES, and quality checks.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white font-mono"
          />
          <button
            onClick={onSyncSystemSold}
            className="bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 border border-sky-500/40 font-bold px-3.5 py-2 rounded-xl text-xs transition"
          >
            ↻ Sync System Sold
          </button>
          <button
            onClick={onSendDigest}
            disabled={sendingDigest}
            className="bg-emerald-500/15 hover:bg-emerald-500/25 disabled:opacity-50 text-emerald-300 border border-emerald-500/40 font-bold px-3.5 py-2 rounded-xl text-xs transition"
          >
            {sendingDigest ? 'Sending...' : 'Send Digest'}
          </button>
          <button
            onClick={onExportCSV}
            className="bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-bold px-3.5 py-2 rounded-xl text-xs transition"
          >
            Export CSV
          </button>
          <button
            onClick={onSaveLog}
            disabled={saving}
            className="bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-black font-bold px-4 py-2 rounded-xl text-xs transition"
          >
            {saving ? 'Syncing...' : 'Save Shift Log'}
          </button>
        </div>
      </div>

      {savedBanner && (
        <div
          className={`text-xs font-bold p-3 rounded-xl border ${
            savedBanner.type === 'success'
              ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
              : 'bg-red-500/15 border-red-500/40 text-red-300'
          }`}
        >
          {savedBanner.text}
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
        <div className="bg-zinc-900 border border-zinc-800 p-3.5 rounded-xl">
          <p className="text-[10px] text-zinc-500 font-mono uppercase">Sheet Sold</p>
          <p className="text-lg font-black text-white font-mono mt-0.5">{totals.totalSold}</p>
        </div>
        <div className="bg-sky-500/10 border border-sky-500/30 p-3.5 rounded-xl">
          <p className="text-[10px] text-sky-400 font-mono uppercase">System Sold (Orders)</p>
          <p className="text-lg font-black text-sky-300 font-mono mt-0.5">
            {totals.totalSystemSold}
            {totals.soldVariance !== 0 && (
              <span className="text-[10px] ml-1.5 text-amber-300">
                ({totals.soldVariance > 0 ? '+' : ''}
                {totals.soldVariance})
              </span>
            )}
          </p>
        </div>
        <div className="bg-emerald-500/10 border border-emerald-500/30 p-3.5 rounded-xl">
          <p className="text-[10px] text-emerald-400 font-mono uppercase">Expected Sales</p>
          <p className="text-lg font-black text-emerald-300 font-mono mt-0.5">
            KES {totals.expectedRevenue.toLocaleString()}
          </p>
        </div>
        <div className="bg-red-500/10 border border-red-500/30 p-3.5 rounded-xl">
          <p className="text-[10px] text-red-400 font-mono uppercase">Waste / Breakage Loss</p>
          <p className="text-lg font-black text-red-300 font-mono mt-0.5">
            KES {totals.totalWasteLoss.toLocaleString()}
          </p>
        </div>
        <div className="bg-amber-500/10 border border-amber-500/30 p-3.5 rounded-xl col-span-2 lg:col-span-1">
          <p className="text-[10px] text-amber-400 font-mono uppercase">Low-Stock Alerts</p>
          <p className="text-lg font-black text-amber-300 font-mono mt-0.5">
            {totals.lowStockCount} items
          </p>
        </div>
      </div>
    </div>
  );
};