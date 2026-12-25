import React from 'react';
import type { EventItem } from './types';

export const EventCapBadge: React.FC<{ evt: EventItem }> = ({ evt }) => {
  const cap = Number(evt.ticket_cap || 0);
  const sold = Number(evt.tickets_sold || 0);
  if (cap <= 0) return null;

  const left = Math.max(0, cap - sold);

  return (
    <span
      className={`text-[9px] px-2 py-0.5 rounded-full font-mono font-bold whitespace-nowrap ${
        left === 0
          ? 'bg-red-500/20 text-red-400 border border-red-500/40'
          : left <= 15
          ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
          : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
      }`}
    >
      {left === 0 ? 'SOLD OUT' : `${left} / ${cap} left`}
    </span>
  );
};