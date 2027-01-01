import React from 'react';
import { VENUE_WHATSAPP } from './types';
import { useAppLanguage } from '../../utils/i18n';

interface UnitCardProps {
  unit: any;
  isSelected: boolean;
  formatPrice: (kesAmount: number) => string;
  onSelect: (unit: any) => void;
  onBookRoom: (unit: any) => void;
}

export const UnitCard: React.FC<UnitCardProps> = ({
  unit,
  isSelected,
  formatPrice,
  onSelect,
  onBookRoom,
}) => {
  const { t } = useAppLanguage();
  const isFull = unit.is_full;
  const isRoom = unit.category === 'room';
  const whatsappMsg = encodeURIComponent(
    `Hello Rapid Lounge Voi! I would like to inquire about ${unit.name} (${unit.unit_id}) priced at KES ${Number(unit.price).toLocaleString()}.`
  );

  return (
    <div
      onClick={() => {
        if (!isFull) onSelect(unit);
      }}
      className={`rounded-3xl border transition-all duration-200 overflow-hidden flex flex-col justify-between ${
        isFull
          ? 'bg-zinc-950/40 border-zinc-900 opacity-50 cursor-not-allowed'
          : isSelected
          ? 'bg-zinc-900 border-amber-500 shadow-xl shadow-amber-500/10 ring-2 ring-amber-500 cursor-pointer'
          : 'bg-zinc-900/80 border-zinc-800 hover:border-zinc-700 cursor-pointer'
      }`}
    >
      <div className="w-full h-56 sm:h-64 bg-zinc-950 relative overflow-hidden flex items-center justify-center border-b border-zinc-800/80">
        {unit.image_url ? (
          <img
            src={unit.image_url}
            alt={unit.name}
            className="w-full h-full object-cover hover:scale-105 transition duration-300"
          />
        ) : (
          <div className="text-center space-y-1.5">
            <span className="text-5xl">{isRoom ? '🏨' : '🥂'}</span>
            <p className="text-[11px] text-zinc-500 font-mono">
              Rapid Lounge Voi {isRoom ? 'Suite' : 'VIP'}
            </p>
          </div>
        )}

        {isFull && (
          <span className="absolute top-3 left-3 text-[10px] px-2.5 py-1 rounded-full font-bold uppercase font-mono tracking-wider backdrop-blur-md bg-red-500/80 text-white">
            Booked
          </span>
        )}

        <span className="absolute top-3 right-3 text-[10px] px-2.5 py-1 rounded-full font-bold uppercase font-mono tracking-wider bg-black/75 text-amber-400 border border-amber-500/30">
          {isRoom ? t('overnightRooms', 'Overnight Stay') : 'VIP Table'}
        </span>
      </div>

      <div className="p-5 sm:p-6 space-y-3 flex-1 flex flex-col justify-between">
        <div className="space-y-1.5">
          <span className="text-[10px] uppercase tracking-wider text-amber-400 font-mono font-bold block">
            📍 {unit.zone} • {unit.unit_id}
          </span>
          <h5 className="text-lg font-bold text-white">{unit.name}</h5>

          <div>
            <span className="font-black text-amber-400 font-mono text-xl">
              {formatPrice(Number(unit.price))}
            </span>
            <span className="text-xs text-zinc-500 ml-1">
              {isRoom ? '/ night' : '/ table'}
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5 pt-1 text-[10px] text-zinc-300 font-mono">
            {isRoom ? (
              <>
                <span className="px-2 py-0.5 rounded-lg bg-zinc-950 border border-zinc-800">
                  🛏️ En-Suite
                </span>
                <span className="px-2 py-0.5 rounded-lg bg-zinc-950 border border-zinc-800">
                  👥 Up to {unit.total_seats || 2}
                </span>
                <span className="px-2 py-0.5 rounded-lg bg-zinc-950 border border-zinc-800">
                  🛡️ 24/7 Security
                </span>
              </>
            ) : (
              <>
                <span className="px-2 py-0.5 rounded-lg bg-zinc-950 border border-zinc-800">
                  👥 {unit.remaining_seats} / {unit.total_seats} Seats
                </span>
                <span className="px-2 py-0.5 rounded-lg bg-zinc-950 border border-zinc-800">
                  🍸 Waiter Service
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 pt-4 border-t border-zinc-800">
          {isRoom && !isFull ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onBookRoom(unit);
              }}
              className="flex-1 bg-amber-500 hover:bg-amber-600 text-black font-bold py-3 px-4 rounded-xl text-xs transition"
            >
              📅 {t('bookStay', 'View & Book Stay')}
            </button>
          ) : (
            <button
              type="button"
              disabled={isFull}
              className="flex-1 bg-amber-500 hover:bg-amber-600 disabled:bg-zinc-800 disabled:text-zinc-500 text-black font-bold py-3 px-4 rounded-xl text-xs transition"
            >
              {isFull
                ? t('fullyBooked', 'Fully Booked')
                : isSelected
                ? `✓ ${t('selected', 'Selected')}`
                : t('selectTable', 'Select Table')}
            </button>
          )}

          <a
            href={`https://wa.me/${VENUE_WHATSAPP}?text=${whatsappMsg}`}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            title="Ask on WhatsApp"
            className="w-11 h-11 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-400 flex items-center justify-center text-base shrink-0 transition"
          >
            💬
          </a>
        </div>
      </div>
    </div>
  );
};