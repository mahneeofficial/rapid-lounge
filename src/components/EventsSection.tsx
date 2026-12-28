import React, { useState, useEffect } from 'react';
import { supabase } from '../supabaseClient';
import { useAppLanguage } from '../utils/i18n';

interface EventItem {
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
}

interface EventsSectionProps {
  setActiveTab: (tab: 'home' | 'menu' | 'events' | 'vip') => void;
  onSelectEvent?: (event: { title: string; date: string; timeSlot: string }) => void;
}

export const EventsSection: React.FC<EventsSectionProps> = ({ setActiveTab, onSelectEvent }) => {
  const { t } = useAppLanguage();
  const [events, setEvents] = useState<EventItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchEvents();
  }, []);

  const fetchEvents = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('events')
      .select('*')
      .eq('is_active', true);

    if (!error && data) {
      setEvents(data as EventItem[]);
    }
    setLoading(false);
  };

  const handleEventBooking = (event: EventItem) => {
    if (onSelectEvent) {
      onSelectEvent({
        title: event.title,
        date: event.event_date,
        timeSlot: event.time_slot,
      });
    }
    setActiveTab('vip');
  };

  return (
    <div className="max-w-5xl mx-auto py-8 px-2 sm:px-0 space-y-8">
      <div className="border-b border-zinc-800 pb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="space-y-1.5">
          <p className="text-[10px] font-mono uppercase tracking-[0.25em] text-amber-400">
            Rapid Lounge Voi • Live Lineup
          </p>
          <h2 className="text-2xl sm:text-3xl font-serif font-extrabold text-white tracking-wide">
            {t('eventsHeading')}
          </h2>
        </div>
        <p className="text-xs text-zinc-400 max-w-sm sm:text-right">{t('eventsSubtitle')}</p>
      </div>

      {loading ? (
        <div className="p-12 text-center text-zinc-500 font-mono text-xs animate-pulse">
          {t('eventsLoading')}
        </div>
      ) : events.length === 0 ? (
        <div className="p-12 text-center text-zinc-500 text-xs">{t('eventsEmpty')}</div>
      ) : (
        <div className="divide-y divide-zinc-800/80 border-t border-b border-zinc-800/80">
          {events.map((evt, index) => {
            const price = Number(evt.ticket_price || 0);
            const cap = Number(evt.ticket_cap || 0);
            const sold = Number(evt.tickets_sold || 0);
            const left = cap > 0 ? Math.max(0, cap - sold) : null;
            const isSoldOut = cap > 0 && left === 0;
            const hasFlyer = Boolean(evt.image_url && evt.image_url.trim().length > 0);
            const slotNumber = String(index + 1).padStart(2, '0');

            return (
              <div
                key={evt.id}
                className="py-6 flex flex-col md:flex-row gap-5 md:gap-7 items-stretch md:items-center group"
              >
                {hasFlyer ? (
                  <div className="w-full md:w-56 h-52 md:h-36 rounded-2xl overflow-hidden shrink-0 border border-zinc-800 bg-zinc-950">
                    <img
                      src={evt.image_url}
                      alt={evt.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
                    />
                  </div>
                ) : (
                  <div className="w-full md:w-56 h-24 md:h-32 rounded-2xl shrink-0 border border-zinc-800/90 bg-zinc-950/70 flex flex-row md:flex-col items-center md:items-start justify-between px-5 py-4">
                    <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-zinc-500">
                      Session {slotNumber}
                    </span>
                    <div className="text-right md:text-left">
                      <p className="text-sm font-black text-amber-400 font-mono">
                        {evt.event_date || 'Weekly'}
                      </p>
                      <p className="text-[11px] text-zinc-400 font-mono mt-0.5">
                        {evt.time_slot || 'Evening Till Late'}
                      </p>
                    </div>
                  </div>
                )}

                <div className="flex-1 min-w-0 space-y-2">
                  <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono uppercase tracking-wider">
                    {evt.tag && (
                      <span className="text-amber-400 font-bold border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 rounded-full">
                        {evt.tag}
                      </span>
                    )}
                    <span className="text-zinc-300 font-semibold">
                      {price > 0
                        ? `${t('eventsEntry')} ${price.toLocaleString()}`
                        : t('eventsFreeEntry')}
                    </span>
                    {hasFlyer && (evt.event_date || evt.time_slot) && (
                      <span className="text-zinc-500">
                        • {evt.event_date} {evt.time_slot ? `(${evt.time_slot})` : ''}
                      </span>
                    )}
                    {isSoldOut ? (
                      <span className="text-red-400 font-black">• {t('eventsSoldOut')}</span>
                    ) : left !== null ? (
                      <span
                        className={`font-bold ${left <= 15 ? 'text-red-400' : 'text-emerald-400'}`}
                      >
                        • {left} {left === 1 ? t('eventsTicket') : t('eventsTickets')} {t('eventsLeft')}
                      </span>
                    ) : null}
                  </div>

                  <h3 className="text-xl font-bold text-white group-hover:text-amber-300 transition">
                    {evt.title}
                  </h3>
                  {evt.description && (
                    <p className="text-xs text-zinc-400 leading-relaxed max-w-xl">
                      {evt.description}
                    </p>
                  )}
                  {evt.dj && (
                    <p className="text-[11px] font-mono text-zinc-500 pt-0.5">
                      {t('eventsDj')} <span className="text-zinc-300">{evt.dj}</span>
                    </p>
                  )}
                </div>

                <div className="shrink-0 w-full md:w-auto">
                  <button
                    onClick={() => handleEventBooking(evt)}
                    disabled={isSoldOut}
                    className={`w-full md:w-44 font-bold py-3 px-4 rounded-xl text-xs transition border ${
                      isSoldOut
                        ? 'bg-zinc-900 border-zinc-800 text-zinc-500 cursor-not-allowed'
                        : 'bg-zinc-900 hover:bg-amber-500 text-amber-400 hover:text-black border-amber-500/40'
                    }`}
                  >
                    {isSoldOut ? t('eventsSoldOutBtn') : t('eventsReserveBtn')}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};