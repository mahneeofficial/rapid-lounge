import React, { useState, useEffect } from 'react';
import { supabase } from '../supabaseClient';
import { useAppLanguage } from '../utils/i18n';
import { DjRequestWidget } from './menu/DjRequestWidget';
import { EventTicketModal, type EventTicketTarget } from './events/EventTicketModal';
import { EventDetailsModal, type EventDetailsItem } from './events/EventDetailsModal';

interface EventsSectionProps {
  setActiveTab: (tab: 'home' | 'menu' | 'events' | 'vip') => void;
  onSelectEvent?: (event: { title: string; date: string; timeSlot: string }) => void;
}

const MAX_LIVE_EVENTS = 6;

const isEventStillLive = (evt: EventDetailsItem): boolean => {
  if (!evt.ends_at) return true;
  const endTime = new Date(evt.ends_at).getTime();
  return Number.isNaN(endTime) || endTime > Date.now();
};

export const EventsSection: React.FC<EventsSectionProps> = ({ setActiveTab, onSelectEvent }) => {
  const { t } = useAppLanguage();
  const [events, setEvents] = useState<EventDetailsItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [ticketEvent, setTicketEvent] = useState<EventTicketTarget | null>(null);
  const [detailsEvent, setDetailsEvent] = useState<EventDetailsItem | null>(null);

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
      const liveEvents = (data as EventDetailsItem[])
        .filter(isEventStillLive)
        .slice(0, MAX_LIVE_EVENTS);
      setEvents(liveEvents);
    }
    setLoading(false);
  };

  const handleEventBooking = (event: EventDetailsItem) => {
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
    <div className="max-w-6xl mx-auto py-8 px-4 sm:px-6 space-y-8">
      <div className="border-b border-zinc-800/80 pb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <p className="text-[10px] font-mono uppercase tracking-[0.25em] text-amber-400">
            {t('eventsEyebrow', 'Rapid Lounge Voi • Live Lineup')}
          </p>
          <h2 className="text-2xl sm:text-3xl font-serif font-extrabold text-white tracking-wide">
            {t('eventsHeading')}
          </h2>
        </div>
        <div className="flex flex-col sm:items-end gap-2.5">
          <p className="text-xs text-zinc-400 max-w-sm sm:text-right">{t('eventsSubtitle')}</p>
          <DjRequestWidget />
        </div>
      </div>

      {loading ? (
        <div className="p-12 text-center text-zinc-500 font-mono text-xs animate-pulse">
          {t('eventsLoading')}
        </div>
      ) : events.length === 0 ? (
        <div className="p-12 text-center text-zinc-500 text-xs">{t('eventsEmpty')}</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {events.map((evt) => {
            const price = Number(evt.ticket_price || 0);
            const cap = Number(evt.ticket_cap || 0);
            const sold = Number(evt.tickets_sold || 0);
            const left = cap > 0 ? Math.max(0, cap - sold) : null;
            const isSoldOut = cap > 0 && left === 0;
            const hasFlyer = Boolean(evt.image_url && evt.image_url.trim().length > 0);
            const badgeText = evt.tag || (price > 0 ? t('eventsLiveTag', 'LIVE EVENT') : t('eventsFreeEntry'));

            return (
              <div
                key={evt.id}
                className="bg-zinc-900/60 border border-zinc-800/90 rounded-3xl overflow-hidden shadow-2xl flex flex-col justify-between group hover:border-amber-500/50 transition"
              >
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => setDetailsEvent(evt)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') setDetailsEvent(evt);
                  }}
                  className="relative w-full aspect-[4/3] bg-zinc-950 border-b border-zinc-800/80 overflow-hidden flex items-center justify-center cursor-pointer"
                >
                  {hasFlyer ? (
                    <img
                      src={evt.image_url}
                      alt={evt.title}
                      loading="lazy"
                      className="w-full h-full object-contain group-hover:scale-[1.02] transition duration-500"
                    />
                  ) : (
                    <div className="flex flex-col items-center justify-center gap-2 text-center px-4">
                      <span className="text-4xl">🎧</span>
                      <span className="text-xs font-mono text-zinc-500 tracking-wide">
                        {t('eventsFlyerFallback', 'Rapid Lounge Voi Event')}
                      </span>
                    </div>
                  )}

                  <span className="absolute top-3.5 right-3.5 bg-zinc-950/85 border border-amber-500/50 text-amber-400 text-[10px] font-black px-3 py-1 rounded-full uppercase tracking-wider shadow-lg">
                    {badgeText}
                  </span>

                  {isSoldOut ? (
                    <span className="absolute bottom-3.5 left-3.5 bg-red-600 text-white text-[10px] font-mono font-black px-3 py-1 rounded-full uppercase tracking-wider shadow-lg">
                      {t('eventsSoldOut')}
                    </span>
                  ) : left !== null ? (
                    <span
                      className={`absolute bottom-3.5 left-3.5 text-[10px] font-mono font-black px-3 py-1 rounded-full shadow-lg ${
                        left <= 15
                          ? 'bg-red-500 text-white animate-pulse'
                          : 'bg-zinc-950/85 text-emerald-400 border border-emerald-500/40'
                      }`}
                    >
                      {left} {left === 1 ? t('eventsTicket') : t('eventsTickets')} {t('eventsLeft')}
                    </span>
                  ) : null}
                </div>

                <div className="p-6 flex-1 flex flex-col justify-between gap-5">
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => setDetailsEvent(evt)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') setDetailsEvent(evt);
                    }}
                    className="space-y-2.5 cursor-pointer"
                  >
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono font-bold text-amber-400 uppercase tracking-wider">
                      <span>{evt.event_date || t('eventsWeeklySession', 'Weekly Session')}</span>
                      {evt.time_slot && (
                        <>
                          <span className="text-zinc-600">•</span>
                          <span>{evt.time_slot}</span>
                        </>
                      )}
                    </div>

                    <h3 className="text-xl font-bold text-white group-hover:text-amber-300 transition">
                      {evt.title}
                    </h3>

                    <p className="text-sm font-black font-mono text-amber-400">
                      {price > 0 ? (
                        <>
                          {t('eventsEntry')} {price.toLocaleString()}
                        </>
                      ) : (
                        <span className="text-zinc-300">{t('eventsFreeEntry')}</span>
                      )}
                    </p>

                    {evt.description && (
                      <p className="text-xs text-zinc-400 leading-relaxed line-clamp-2">{evt.description}</p>
                    )}

                    {evt.dj && (
                      <div className="pt-1 flex flex-wrap gap-2">
                        <span className="text-[11px] font-mono font-semibold text-zinc-300 bg-zinc-950/80 border border-zinc-800 px-3 py-1 rounded-lg">
                          🎧 {t('eventsDj')} {evt.dj}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setTicketEvent(evt)}
                      disabled={isSoldOut}
                      className={`w-full font-extrabold py-3 rounded-xl text-xs transition shadow-lg ${
                        isSoldOut
                          ? 'bg-zinc-800 text-zinc-500 cursor-not-allowed'
                          : 'bg-amber-500 hover:bg-amber-400 text-black shadow-amber-500/10'
                      }`}
                    >
                      {isSoldOut
                        ? t('eventsSoldOutBtn')
                        : price > 0
                        ? `🎟️ ${t('eventsBuyTicketBtn', 'Buy Ticket')} (KES ${price.toLocaleString()})`
                        : `🎟️ ${t('eventsFreePassBtn', 'Get Free Entry Pass')}`}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleEventBooking(evt)}
                      disabled={isSoldOut}
                      className="w-full font-bold py-3 rounded-xl text-xs transition bg-zinc-800 hover:bg-zinc-700 disabled:opacity-50 text-zinc-100 border border-zinc-700"
                    >
                      🥂 {t('eventsReserveBtn')}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {detailsEvent && (
        <EventDetailsModal
          event={detailsEvent}
          onClose={() => setDetailsEvent(null)}
          onBuyTicket={(evt) => setTicketEvent(evt)}
          onReserveTable={handleEventBooking}
        />
      )}

      {ticketEvent && (
        <EventTicketModal
          event={ticketEvent}
          onClose={() => setTicketEvent(null)}
          onTicketBooked={fetchEvents}
        />
      )}
    </div>
  );
};