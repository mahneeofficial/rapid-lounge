import React from 'react';
import type { EventItem } from './types';
import { EventCapBadge } from './EventBadge';

interface EventListProps {
  events: EventItem[];
  viewMode: 'cards' | 'table';
  onIncrementSold: (evt: EventItem) => void;
  onEdit: (evt: EventItem) => void;
  onDuplicate: (evt: EventItem) => void;
  onToggleStatus: (id: number, currentStatus: boolean) => void;
  onDelete: (evt: EventItem) => void;
}

export const EventList: React.FC<EventListProps> = ({
  events,
  viewMode,
  onIncrementSold,
  onEdit,
  onDuplicate,
  onToggleStatus,
  onDelete,
}) => {
  if (events.length === 0) {
    return (
      <div className="p-8 bg-zinc-900/40 border border-zinc-800 rounded-xl text-center text-xs text-zinc-500 font-mono">
        No events match your current filter.
      </div>
    );
  }

  if (viewMode === 'table') {
    return (
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-x-auto">
        <table className="w-full text-left text-xs min-w-[680px]">
          <thead className="bg-zinc-950 text-zinc-400 uppercase text-[10px] border-b border-zinc-800">
            <tr>
              <th className="p-3">Poster &amp; Event</th>
              <th className="p-3">Schedule</th>
              <th className="p-3">Tickets</th>
              <th className="p-3">Status</th>
              <th className="p-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800 text-zinc-300">
            {events.map((evt) => (
              <tr key={evt.id} className="hover:bg-zinc-800/40">
                <td className="p-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-zinc-950 border border-zinc-800 overflow-hidden shrink-0 flex items-center justify-center">
                      {evt.image_url ? (
                        <img src={evt.image_url} alt="" className="w-full h-full object-cover" />
                      ) : (
                        '🎉'
                      )}
                    </div>
                    <div>
                      <p className="font-bold text-white">{evt.title}</p>
                      <p className="text-[10px] text-amber-400 font-mono">
                        {evt.dj || 'Resident DJ'} {evt.tag ? `• ${evt.tag}` : ''}
                      </p>
                    </div>
                  </div>
                </td>
                <td className="p-3 font-mono text-zinc-300">
                  {evt.event_date} ({evt.time_slot})
                </td>
                <td className="p-3 space-y-1">
                  <div className="text-[10px] font-mono text-white">
                    {Number(evt.ticket_price || 0) > 0
                      ? `KES ${Number(evt.ticket_price).toLocaleString()}`
                      : 'Free'}
                  </div>
                  <EventCapBadge evt={evt} />
                </td>
                <td className="p-3">
                  <span
                    className={`text-[9px] px-2 py-0.5 rounded-full font-bold uppercase ${
                      evt.is_active
                        ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                        : 'bg-red-500/20 text-red-400 border border-red-500/30'
                    }`}
                  >
                    {evt.is_active ? 'Active' : 'Archived'}
                  </span>
                </td>
                <td className="p-3 text-right space-x-1.5 whitespace-nowrap">
                  {Number(evt.ticket_cap || 0) > 0 && (
                    <button
                      onClick={() => onIncrementSold(evt)}
                      className="bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 px-2 py-1 rounded-lg text-[10px] font-bold"
                    >
                      +1 Sold
                    </button>
                  )}
                  <button
                    onClick={() => onEdit(evt)}
                    className="bg-zinc-800 hover:bg-zinc-700 text-white px-2.5 py-1 rounded-lg text-[10px] font-bold"
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => onDuplicate(evt)}
                    className="bg-zinc-800 hover:bg-zinc-700 text-amber-400 px-2.5 py-1 rounded-lg text-[10px] font-bold"
                  >
                    Clone
                  </button>
                  <button
                    onClick={() => onToggleStatus(evt.id, evt.is_active)}
                    className="bg-zinc-800 hover:bg-zinc-700 text-zinc-300 px-2.5 py-1 rounded-lg text-[10px] font-bold"
                  >
                    {evt.is_active ? 'Archive' : 'Publish'}
                  </button>
                  <button
                    onClick={() => onDelete(evt)}
                    className="bg-red-500/20 hover:bg-red-500/30 text-red-400 px-2.5 py-1 rounded-lg text-[10px] font-bold"
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
      {events.map((evt) => (
        <div
          key={evt.id}
          className={`rounded-2xl border overflow-hidden flex flex-col justify-between transition ${
            evt.is_active
              ? 'bg-zinc-900/80 border-zinc-800 hover:border-amber-500/40'
              : 'bg-zinc-950 border-zinc-900 opacity-75'
          }`}
        >
          <div>
            <div className="w-full h-36 sm:h-40 bg-zinc-950 relative overflow-hidden flex items-center justify-center border-b border-zinc-800">
              {evt.image_url ? (
                <img src={evt.image_url} alt={evt.title} className="w-full h-full object-cover" />
              ) : (
                <span className="text-4xl opacity-40">🎉</span>
              )}
              <span
                className={`absolute top-2 right-2 text-[9px] px-2 py-0.5 rounded-full font-bold uppercase ${
                  evt.is_active
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                    : 'bg-red-500/20 text-red-300 border border-red-500/40'
                }`}
              >
                {evt.is_active ? 'Live' : 'Archived'}
              </span>
              {evt.tag && (
                <span className="absolute top-2 left-2 text-[9px] px-2 py-0.5 rounded-full font-bold bg-amber-500 text-black">
                  {evt.tag}
                </span>
              )}
            </div>

            <div className="p-3 sm:p-4 space-y-1">
              <h5 className="font-bold text-white text-sm leading-tight">{evt.title}</h5>
              <p className="text-[11px] text-amber-400 font-mono">{evt.dj || 'Resident DJ'}</p>
              <p className="text-[11px] text-zinc-400 font-mono">
                {evt.event_date} • {evt.time_slot}
              </p>

              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <span className="text-[10px] font-mono font-bold text-white bg-zinc-950 border border-zinc-800 px-2 py-0.5 rounded-full">
                  {Number(evt.ticket_price || 0) > 0
                    ? `KES ${Number(evt.ticket_price).toLocaleString()}`
                    : 'FREE ENTRY'}
                </span>
                <EventCapBadge evt={evt} />
              </div>

              {evt.description && (
                <p className="text-[11px] text-zinc-400 line-clamp-2 pt-1">{evt.description}</p>
              )}
            </div>
          </div>

          <div className="px-3 py-2.5 border-t border-zinc-800/80 grid grid-cols-2 gap-1.5 text-[10px] font-bold">
            {Number(evt.ticket_cap || 0) > 0 && (
              <button
                onClick={() => onIncrementSold(evt)}
                className="col-span-2 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 py-1.5 rounded-lg transition"
              >
                +1 Ticket Sold ({evt.tickets_sold || 0} / {evt.ticket_cap})
              </button>
            )}
            <button
              onClick={() => onEdit(evt)}
              className="bg-zinc-800 hover:bg-zinc-700 text-white py-1.5 rounded-lg transition"
            >
              Edit
            </button>
            <button
              onClick={() => onDuplicate(evt)}
              className="bg-zinc-800 hover:bg-zinc-700 text-amber-400 py-1.5 rounded-lg transition"
            >
              Clone
            </button>
            <button
              onClick={() => onToggleStatus(evt.id, evt.is_active)}
              className="bg-zinc-800 hover:bg-zinc-700 text-zinc-300 py-1.5 rounded-lg transition"
            >
              {evt.is_active ? 'Archive' : 'Publish'}
            </button>
            <button
              onClick={() => onDelete(evt)}
              className="bg-red-500/20 hover:bg-red-500/30 text-red-400 py-1.5 rounded-lg transition"
            >
              Delete
            </button>
          </div>
        </div>
      ))}
    </div>
  );
};