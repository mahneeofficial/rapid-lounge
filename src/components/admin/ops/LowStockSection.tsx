import React from 'react';

interface LowStockSectionProps {
  todayStr: string;
  lowStockItems: any[];
  onNotice: (msg: string) => void;
}

export const LowStockSection: React.FC<LowStockSectionProps> = ({
  todayStr,
  lowStockItems,
  onNotice,
}) => {
  const handleCopySupplierOrder = async () => {
    if (lowStockItems.length === 0) return;
    const msg = [
      `*RAPID LOUNGE VOI — RESTOCK ORDER (${todayStr})*`,
      ...lowStockItems.map(
        (item) => `• ${item.name} (Current: ${item.stock_quantity ?? 0}) — Please supply: ___`
      ),
    ].join('\n');
    try {
      await navigator.clipboard.writeText(msg);
      onNotice('Restock order copied! Paste directly into supplier WhatsApp.');
    } catch {
      onNotice('Could not copy automatically. Select text manually.');
    }
  };

  return (
    <div className="bg-zinc-950 border border-zinc-800 p-6 rounded-2xl space-y-4">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
        <div>
          <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider">
            ⚠️ Low-Stock Restock List (≤ 10 left)
          </h4>
          <p className="text-[11px] text-zinc-400 mt-0.5">
            Copy the auto-generated WhatsApp message straight to your supplier.
          </p>
        </div>
        <button
          onClick={handleCopySupplierOrder}
          disabled={lowStockItems.length === 0}
          className="bg-emerald-500 hover:bg-emerald-600 disabled:opacity-40 text-black font-bold px-4 py-2 rounded-xl text-xs"
        >
          📋 Copy Restock Order (WhatsApp)
        </button>
      </div>

      {lowStockItems.length === 0 ? (
        <p className="text-xs text-emerald-400 font-mono py-6 text-center">
          All items are stocked above 10 units!
        </p>
      ) : (
        <div className="space-y-2">
          {lowStockItems.map((item) => (
            <div
              key={item.id}
              className="p-3 bg-zinc-900 border border-red-500/30 rounded-xl flex justify-between items-center text-xs"
            >
              <div>
                <p className="font-bold text-white">{item.name}</p>
                <p className="text-[10px] text-zinc-400 font-mono">{item.category}</p>
              </div>
              <span className="font-mono font-black text-red-400">
                Qty: {item.stock_quantity ?? 0}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};