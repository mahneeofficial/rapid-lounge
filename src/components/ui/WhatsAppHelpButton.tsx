import React, { useState, useRef } from 'react';

interface WhatsAppHelpButtonProps {
  venuePhone?: string;
}

const STORAGE_KEY = 'rl_whatsapp_btn_pos_v2';

export const WhatsAppHelpButton: React.FC<WhatsAppHelpButtonProps> = ({
  venuePhone = '254700000000',
}) => {
  const [open, setOpen] = useState(false);
  const [tableInput, setTableInput] = useState('');
  const [posPct, setPosPct] = useState<{ xPct: number; yPct: number } | null>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      if (saved && typeof saved.xPct === 'number' && typeof saved.yPct === 'number') {
        return saved;
      }
    } catch {
      // Ignore storage errors
    }
    return null;
  });

  const dragRef = useRef<{
    startX: number;
    startY: number;
    origLeft: number;
    origTop: number;
    moved: boolean;
  } | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origLeft: rect.left,
      origTop: rect.top,
      moved: false,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (Math.abs(dx) > 5 || Math.abs(dy) > 5) dragRef.current.moved = true;
    if (!dragRef.current.moved) return;

    const vw = window.innerWidth || 1;
    const vh = window.innerHeight || 1;
    const nextLeft = Math.min(Math.max(8, dragRef.current.origLeft + dx), vw - 72);
    const nextTop = Math.min(Math.max(8, dragRef.current.origTop + dy), vh - 56);
    setPosPct({
      xPct: (nextLeft / vw) * 100,
      yPct: (nextTop / vh) * 100,
    });
  };

  const handlePointerUp = () => {
    if (!dragRef.current) return;
    const wasDrag = dragRef.current.moved;
    dragRef.current = null;
    if (wasDrag && posPct) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(posPct));
      } catch {
        // Ignore storage errors
      }
      return;
    }
    setOpen((prev) => !prev);
  };

  const buildWhatsAppUrl = (message: string) => {
    const cleanPhone = venuePhone.replace(/\D/g, '');
    return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;
  };

  const callWaiterMsg = tableInput.trim()
    ? `Hello Rapid Lounge Voi! I am at table/room ${tableInput.trim()} and would like a waiter to assist me.`
    : `Hello Rapid Lounge Voi! I am currently inside the lounge and need a waiter at my table.`;

  const bookVipMsg = `Hello Rapid Lounge Voi! I would like to book a VIP booth or overnight room.`;

  const stylePos = posPct
    ? { left: `${posPct.xPct}vw`, top: `${posPct.yPct}vh`, right: 'auto', bottom: 'auto' }
    : undefined;

  return (
    <div
      ref={containerRef}
      style={stylePos}
      className="fixed bottom-14 md:bottom-5 right-4 z-40 flex flex-col items-end gap-2 touch-none"
    >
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
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        aria-label="Call waiter or book on WhatsApp (drag to move)"
        className="flex items-center gap-2 px-4 py-3 rounded-full bg-emerald-500 hover:bg-emerald-600 text-black font-extrabold text-xs shadow-xl shadow-emerald-500/20 transition cursor-grab active:cursor-grabbing select-none"
      >
        <span className="text-base leading-none">💬</span>
        <span className="hidden sm:inline">{open ? 'Close' : 'Help / Call Waiter'}</span>
      </button>
    </div>
  );
};