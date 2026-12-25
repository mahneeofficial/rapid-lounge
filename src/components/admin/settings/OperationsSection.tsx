import React from 'react';

interface OperationsSectionProps {
  vibeText: string;
  setVibeText: (val: string) => void;
  currency: string;
  setCurrency: (val: string) => void;
  mpesaTill: string;
  setMpesaTill: (val: string) => void;
  mpesaShortcode: string;
  setMpesaShortcode: (val: string) => void;
  lowStockThreshold: string;
  setLowStockThreshold: (val: string) => void;
  pollIntervalSec: string;
  setPollIntervalSec: (val: string) => void;
  vatRate: string;
  setVatRate: (val: string) => void;
  receiptFooter: string;
  setReceiptFooter: (val: string) => void;
}

export const OperationsSection: React.FC<OperationsSectionProps> = ({
  vibeText,
  setVibeText,
  currency,
  setCurrency,
  mpesaTill,
  setMpesaTill,
  mpesaShortcode,
  setMpesaShortcode,
  lowStockThreshold,
  setLowStockThreshold,
  pollIntervalSec,
  setPollIntervalSec,
  vatRate,
  setVatRate,
  receiptFooter,
  setReceiptFooter,
}) => {
  return (
    <div className="bg-zinc-950 border border-zinc-800 p-3.5 sm:p-6 rounded-xl sm:rounded-2xl space-y-3 sm:space-y-4">
      <h4 className="text-[11px] sm:text-xs font-bold text-amber-400 uppercase tracking-wider">
        Lounge Operations &amp; Payment Display
      </h4>

      <div className="grid grid-cols-2 gap-2.5 sm:gap-4">
        <div className="col-span-2 sm:col-span-1">
          <label className="text-[10px] sm:text-xs text-zinc-400">Live Top Vibe Banner:</label>
          <input
            type="text"
            value={vibeText}
            onChange={(e) => setVibeText(e.target.value)}
            className="w-full bg-zinc-900 border border-zinc-800 rounded-lg sm:rounded-xl px-2.5 sm:px-3 py-1.5 sm:py-2.5 text-[11px] sm:text-xs text-white mt-0.5 sm:mt-1"
          />
        </div>
        <div className="col-span-2 sm:col-span-1">
          <label className="text-[10px] sm:text-xs text-zinc-400">Default Currency:</label>
          <select
            value={currency}
            onChange={(e) => setCurrency(e.target.value)}
            className="w-full bg-zinc-900 border border-zinc-800 rounded-lg sm:rounded-xl px-2.5 sm:px-3 py-1.5 sm:py-2.5 text-[11px] sm:text-xs text-white mt-0.5 sm:mt-1"
          >
            <option value="KES">KES - Kenyan Shilling</option>
            <option value="USD">USD - US Dollar</option>
            <option value="EUR">EUR - Euro</option>
          </select>
        </div>
        <div>
          <label className="text-[10px] sm:text-xs text-zinc-400">M-Pesa Till No.:</label>
          <input
            type="text"
            value={mpesaTill}
            onChange={(e) => setMpesaTill(e.target.value)}
            className="w-full bg-zinc-900 border border-zinc-800 rounded-lg sm:rounded-xl px-2.5 sm:px-3 py-1.5 sm:py-2.5 text-[11px] sm:text-xs text-white mt-0.5 sm:mt-1 font-mono"
          />
        </div>
        <div>
          <label className="text-[10px] sm:text-xs text-zinc-400">Shortcode (HO):</label>
          <input
            type="text"
            value={mpesaShortcode}
            onChange={(e) => setMpesaShortcode(e.target.value)}
            className="w-full bg-zinc-900 border border-zinc-800 rounded-lg sm:rounded-xl px-2.5 sm:px-3 py-1.5 sm:py-2.5 text-[11px] sm:text-xs text-white mt-0.5 sm:mt-1 font-mono"
          />
        </div>
        <div>
          <label className="text-[10px] sm:text-xs text-zinc-400">Low-Stock Alert:</label>
          <input
            type="number"
            value={lowStockThreshold}
            onChange={(e) => setLowStockThreshold(e.target.value)}
            className="w-full bg-zinc-900 border border-zinc-800 rounded-lg sm:rounded-xl px-2.5 sm:px-3 py-1.5 sm:py-2.5 text-[11px] sm:text-xs text-white mt-0.5 sm:mt-1 font-mono"
          />
        </div>
        <div>
          <label className="text-[10px] sm:text-xs text-zinc-400">Refresh (Sec):</label>
          <input
            type="number"
            min={2}
            max={30}
            value={pollIntervalSec}
            onChange={(e) => setPollIntervalSec(e.target.value)}
            className="w-full bg-zinc-900 border border-zinc-800 rounded-lg sm:rounded-xl px-2.5 sm:px-3 py-1.5 sm:py-2.5 text-[11px] sm:text-xs text-white mt-0.5 sm:mt-1 font-mono"
          />
        </div>
        <div>
          <label className="text-[10px] sm:text-xs text-zinc-400">VAT Rate (%):</label>
          <input
            type="number"
            value={vatRate}
            onChange={(e) => setVatRate(e.target.value)}
            className="w-full bg-zinc-900 border border-zinc-800 rounded-lg sm:rounded-xl px-2.5 sm:px-3 py-1.5 sm:py-2.5 text-[11px] sm:text-xs text-white mt-0.5 sm:mt-1 font-mono"
          />
        </div>
        <div className="col-span-2 sm:col-span-1">
          <label className="text-[10px] sm:text-xs text-zinc-400">Receipt Footer Message:</label>
          <input
            type="text"
            value={receiptFooter}
            onChange={(e) => setReceiptFooter(e.target.value)}
            className="w-full bg-zinc-900 border border-zinc-800 rounded-lg sm:rounded-xl px-2.5 sm:px-3 py-1.5 sm:py-2.5 text-[11px] sm:text-xs text-white mt-0.5 sm:mt-1"
          />
        </div>
      </div>
    </div>
  );
};