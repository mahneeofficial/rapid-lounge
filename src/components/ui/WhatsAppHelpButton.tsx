import React, { useState } from 'react';

interface WhatsAppHelpButtonProps {
  venuePhone?: string;
}

export const WhatsAppHelpButton: React.FC<WhatsAppHelpButtonProps> = ({
  venuePhone = '254700000000',
}) => {
  const [open, setOpen] = useState(false);
  const [tableInput, setTableInput] = useState('');

  const buildWhatsAppUrl = (message: string) => {
    const cleanPhone = venuePhone.replace(/\D/g, '');
    return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;
  };

  const callWaiterMsg = tableInput.trim()
    ? `Hello Rapid Lounge Voi! I am at table/room ${tableInput.trim()} and would like a waiter to assist me.`
    : `Hello Rapid Lounge Voi! I am currently inside the lounge and need a waiter at my table.`;

  const bookVipMsg = `Hello Rapid Lounge Voi! I would like to book a VIP booth or overnight room.`;

  return (
    <div className="fixed bottom-14 md:bottom-5 right-4 z-40 flex flex-col items-end gap-2">
      {open && (
        <div className="w-72 bg-zinc-900 border border-zinc-800 rounded-2xl p-4 shadow-2xl space-y-3">
          <div className="flex justify-between items-center border-b border-zinc-800 pb-2">
            <h4 className="text-xs font-bold text-white uppercase tracking-wider">
              💬 Rapid Lounge Help
            </h4>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-zinc-400 hover:text-white text-xs px-1"
              aria-label="Close help menu"
            >
              ✕
            </button>
          </div>

          <input
            type="text"
            placeholder="Your table / room (e.g. DJ-02)"
            value={tableInput}
            onChange={(e) => setTableInput(e.target.value)}
            className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-emerald-500"
          />

          <div className="space-y-2">
            <a
              href={buildWhatsAppUrl(callWaiterMsg)}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setOpen(false)}
              className="w-full flex items-center justify-center gap-2 bg-emerald-500 hover:bg-emerald-600 text-black font-bold py-2.5 rounded-xl text-xs transition"
            >
              <span>🛎️</span> Call Waiter on WhatsApp
            </a>

            <a
              href={buildWhatsAppUrl(bookVipMsg)}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setOpen(false)}
              className="w-full flex items-center justify-center gap-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-100 font-bold py-2.5 rounded-xl text-xs transition border border-zinc-700"
            >
              <span>🥂</span> Book VIP / Room on WhatsApp
            </a>
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label="Call waiter or book on WhatsApp"
        className="flex items-center gap-2 px-4 py-3 rounded-full bg-emerald-500 hover:bg-emerald-600 text-black font-extrabold text-xs shadow-xl shadow-emerald-500/20 transition"
      >
        <span className="text-base leading-none">💬</span>
        <span className="hidden sm:inline">{open ? 'Close' : 'Help / Call Waiter'}</span>
      </button>
    </div>
  );
};