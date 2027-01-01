import React, { useState, useEffect } from 'react';
import { useAppLanguage } from '../../utils/i18n';

export interface EventDetailsItem {
  id: number;
  title: string;
  dj: string;
  event_date: string;
  time_slot: string;
  tag: string;
  description: string;
  image_url: string;
  ticket_price?: number;
  ticket_cap?: number;
  tickets_sold?: number;
  ends_at?: string | null;
}

interface EventDetailsModalProps {
  event: EventDetailsItem;
  onClose: () => void;
  onBuyTicket: (event: EventDetailsItem) => void;
  onReserveTable: (event: EventDetailsItem) => void;
}

const SAVED_EVENTS_KEY = 'rl_saved_events_v1';

const readSavedEventIds = (): number[] => {
  try {
    const raw = localStorage.getItem(SAVED_EVENTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((id) => typeof id === 'number') : [];
  } catch {
    return [];
  }
};

export const EventDetailsModal: React.FC<EventDetailsModalProps> = ({
  event,
  onClose,
  onBuyTicket,
  onReserveTable,
}) => {
  const { t } = useAppLanguage();
  const [isSaved, setIsSaved] = useState(false);
  const [copied, setCopied] = useState(false);

  const price = Number(event.ticket_price || 0);
  const cap = Number(event.ticket_cap || 0);
  const sold = Number(event.tickets_sold || 0);
  const left = cap > 0 ? Math.max(0, cap - sold) : null;
  const isSoldOut = cap > 0 && left === 0;
  const hasFlyer = Boolean(event.image_url && event.image_url.trim().length > 0);

  useEffect(() => {
    setIsSaved(readSavedEventIds().includes(event.id));
  }, [event.id]);

  const toggleSaveEvent = () => {
    const current = readSavedEventIds();
    const next = current.includes(event.id)
      ? current.filter((id) => id !== event.id)
      : [...current, event.id];
    try {
      localStorage.setItem(SAVED_EVENTS_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
    setIsSaved(next.includes(event.id));
  };

  const buildShareText = () =>
    [
      `🎉 *${event.title}* at Rapid Lounge Voi!`,
      event.event_date ? `📅 ${event.event_date}${event.time_slot ? ` • ${event.time_slot}` : ''}` : '',
      event.dj ? `🎧 DJ: ${event.dj}` : '',
      price > 0 ? `🎟️ Entry: KES ${price.toLocaleString()}` : '🎟️ Entry: FREE',
      `Book your table or pass: ${window.location.origin}`,
    ]
      .filter(Boolean)
      .join('\n');

  const handleShareWhatsApp = () => {
    window.open(`https://wa.me/?text=${encodeURIComponent(buildShareText())}`, '_blank', 'noopener,noreferrer');
  };

  const handleNativeShareOrCopy = async () => {
    const text = buildShareText();
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: `${event.title} — Rapid Lounge Voi`, text, url: window.location.origin });
        return;
      } catch {
        // User cancelled or share unsupported; fall back to copy
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-zinc-950 border border-zinc-800 rounded-3xl shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="relative w-full h-64 sm:h-72 bg-zinc-900 border-b border-zinc-800 flex items-center justify-center overflow-hidden">
          {hasFlyer ? (
            <img src={event.image_url} alt={event.title} className="w-full h-full object-cover" />
          ) : (
            <div className="flex flex-col items-center gap-2 text-zinc-500">
              <span className="text-5xl">🎧</span>
              <span className="text-xs font-mono">Rapid Lounge Voi Event</span>
            </div>
          )}

          <div className="absolute top-3.5 right-3.5 flex items-center gap-2">
            <button
              type="button"
              onClick={toggleSaveEvent}
              aria-label={isSaved ? 'Remove saved event' : 'Save event'}
              className={`w-9 h-9 rounded-full border text-sm flex items-center justify-center transition ${
                isSaved
                  ? 'bg-amber-500 border-amber-400 text-black font-bold'
                  : 'bg-zinc-950/85 hover:bg-zinc-800 border-zinc-700 text-white'
              }`}
            >
              {isSaved ? '★' : '☆'}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close event details"
              className="w-9 h-9 rounded-full bg-zinc-950/85 hover:bg-zinc-800 border border-zinc-700 text-white text-sm font-bold flex items-center justify-center"
            >
              ✕
            </button>
          </div>

          {event.tag && (
            <span className="absolute top-3.5 left-3.5 bg-zinc-950/85 border border-amber-500/50 text-amber-400 text-[10px] font-black px-3 py-1 rounded-full uppercase tracking-wider">
              {event.tag}
            </span>
          )}
        </div>

        <div className="p-6 space-y-4">
          <div className="space-y-1.5">
            <p className="text-[11px] font-mono font-bold text-amber-400 uppercase tracking-wider">
              {event.event_date || t('eventsWeeklySession', 'Weekly Session')}
              {event.time_slot ? ` • ${event.time_slot}` : ''}
            </p>
            <h3 className="text-2xl font-serif font-extrabold text-white">{event.title}</h3>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
            <span className="px-3 py-1 rounded-lg bg-zinc-900 border border-zinc-800 text-amber-400 font-bold">
              {price > 0 ? `KES ${price.toLocaleString()}` : t('eventsFreeEntry')}
            </span>
            {event.dj && (
              <span className="px-3 py-1 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-200">
                🎧 {event.dj}
              </span>
            )}
            {isSoldOut ? (
              <span className="px-3 py-1 rounded-lg bg-red-600/20 border border-red-500/40 text-red-400 font-bold">
                {t('eventsSoldOut')}
              </span>
            ) : left !== null ? (
              <span className="px-3 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 font-bold">
                {left} {left === 1 ? t('eventsTicket') : t('eventsTickets')} {t('eventsLeft')}
              </span>
            ) : null}
          </div>

          {event.description && (
            <p className="text-sm text-zinc-300 leading-relaxed">{event.description}</p>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
            <button
              type="button"
              disabled={isSoldOut}
              onClick={() => {
                onClose();
                onBuyTicket(event);
              }}
              className="w-full py-3 rounded-xl text-xs font-extrabold bg-amber-500 hover:bg-amber-400 disabled:bg-zinc-800 disabled:text-zinc-500 text-black transition"
            >
              {isSoldOut
                ? t('eventsSoldOutBtn')
                : price > 0
                ? `🎟️ ${t('eventsBuyTicketBtn', 'Buy Ticket')} (KES ${price.toLocaleString()})`
                : `🎟️ ${t('eventsFreePassBtn', 'Get Free Entry Pass')}`}
            </button>

            <button
              type="button"
              disabled={isSoldOut}
              onClick={() => {
                onClose();
                onReserveTable(event);
              }}
              className="w-full py-3 rounded-xl text-xs font-bold bg-zinc-800 hover:bg-zinc-700 disabled:opacity-50 text-zinc-100 border border-zinc-700 transition"
            >
              🥂 {t('eventsReserveBtn')}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleShareWhatsApp}
              className="w-full py-2.5 rounded-xl text-xs font-bold bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/40 transition"
            >
              Share on WhatsApp
            </button>
            <button
              type="button"
              onClick={handleNativeShareOrCopy}
              className="w-full py-2.5 rounded-xl text-xs font-bold bg-zinc-900 hover:bg-zinc-800 text-zinc-200 border border-zinc-700 transition"
            >
              {copied ? '✓ Copied Details' : 'Share / Copy Link'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};