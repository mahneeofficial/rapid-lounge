import React from 'react';
import { MENU_MANAGER_CATEGORIES, type HappyHourPromo } from './types';

interface PromoCountdownCardProps {
  activePromo: HappyHourPromo | null;
  promoTitle: string;
  setPromoTitle: (val: string) => void;
  promoCategory: string;
  setPromoCategory: (val: string) => void;
  promoDiscount: string;
  setPromoDiscount: (val: string) => void;
  promoHours: string;
  setPromoHours: (val: string) => void;
  onStartPromo: (e: React.FormEvent) => void;
  onStopPromo: () => void;
}

export const PromoCountdownCard: React.FC<PromoCountdownCardProps> = ({
  activePromo,
  promoTitle,
  setPromoTitle,
  promoCategory,
  setPromoCategory,
  promoDiscount,
  setPromoDiscount,
  promoHours,
  setPromoHours,
  onStartPromo,
  onStopPromo,
}) => {
  return (
    <div className="bg-zinc-950 border border-amber-500/30 p-3.5 sm:p-6 rounded-xl sm:rounded-2xl space-y-2.5 sm:space-y-4">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
        <div>
          <h4 className="text-[11px] sm:text-xs font-bold text-amber-400 uppercase tracking-wider">
            🔥 Promo / Happy Hour Countdown
          </h4>
          <p className="text-[10px] sm:text-[11px] text-zinc-400 mt-0.5">
            Applies discounts and shows a live countdown on the customer menu.
          </p>
        </div>
        {activePromo?.active && (
          <button
            type="button"
            onClick={onStopPromo}
            className="bg-red-500/20 hover:bg-red-500/30 text-red-400 border border-red-500/40 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-lg sm:rounded-xl text-[10px] sm:text-[11px] font-bold transition shrink-0"
          >
            Stop Active Promo
          </button>
        )}
      </div>

      <form
        onSubmit={onStartPromo}
        className="grid grid-cols-2 sm:grid-cols-5 gap-2 sm:gap-3 text-[11px] sm:text-xs"
      >
        <input
          type="text"
          placeholder="Title (e.g. Friday Happy Hour)"
          value={promoTitle}
          onChange={(e) => setPromoTitle(e.target.value)}
          className="col-span-2 sm:col-span-2 bg-zinc-900 border border-zinc-800 rounded-lg sm:rounded-xl px-3 py-2 sm:py-2.5 text-white focus:outline-none focus:border-amber-500"
        />
        <select
          value={promoCategory}
          onChange={(e) => setPromoCategory(e.target.value)}
          className="bg-zinc-900 border border-zinc-800 text-white rounded-lg sm:rounded-xl px-2.5 sm:px-3 py-2 sm:py-2.5 focus:outline-none focus:border-amber-500"
        >
          <option value="All">All Categories</option>
          {MENU_MANAGER_CATEGORIES.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>
        <input
          type="number"
          min="1"
          max="90"
          placeholder="% Off"
          value={promoDiscount}
          onChange={(e) => setPromoDiscount(e.target.value)}
          className="bg-zinc-900 border border-zinc-800 rounded-lg sm:rounded-xl px-3 py-2 sm:py-2.5 text-white font-mono focus:outline-none focus:border-amber-500"
        />
        <div className="col-span-2 sm:col-span-1 flex gap-2">
          <input
            type="number"
            min="1"
            step="0.5"
            placeholder="Hrs"
            value={promoHours}
            onChange={(e) => setPromoHours(e.target.value)}
            className="w-16 bg-zinc-900 border border-zinc-800 rounded-lg sm:rounded-xl px-2.5 py-2 sm:py-2.5 text-white font-mono focus:outline-none focus:border-amber-500"
          />
          <button
            type="submit"
            className="flex-1 bg-amber-500 hover:bg-amber-600 text-black font-bold rounded-lg sm:rounded-xl px-3 py-2 transition"
          >
            Launch
          </button>
        </div>
      </form>
    </div>
  );
};