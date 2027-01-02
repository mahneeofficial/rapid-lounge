import React, { useState, useRef, useEffect } from 'react';
import { useAppLanguage } from '../../utils/i18n';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000').replace(/\/$/, '');

interface WhatsAppHelpButtonProps {
  venuePhone?: string;
}

const STORAGE_KEY = 'rl_whatsapp_btn_pos_v2';
const GUEST_TABLE_STORAGE_KEY = 'rl_guest_table_v1';
const CALL_COOLDOWN_KEY = 'rl_waiter_call_cooldown_v1';
const COOLDOWN_MS = 60 * 1000;

const ENV_VENUE_PHONE = String(import.meta.env.VITE_VENUE_PHONE || '').replace(/\D/g, '');

const readInitialTable = (): string => {
  try {
    const params = new URLSearchParams(window.location.search);
    const qrTable = params.get('table')?.trim();
    if (qrTable) return qrTable;
    return localStorage.getItem(GUEST_TABLE_STORAGE_KEY)?.trim() || '';
  } catch {
    return '';
  }
};

export const WhatsAppHelpButton: React.FC<WhatsAppHelpButtonProps> = ({
  venuePhone,
}) => {
  const { t } = useAppLanguage();
  const activePhone = String(venuePhone || ENV_VENUE_PHONE).replace(/\D/g, '');
  const hasWhatsApp = activePhone.length >= 9;

  const [open, setOpen] = useState(false);
  const [tableInput, setTableInput] = useState<string>(readInitialTable);
  const [calling, setCalling] = useState(false);
  const [callStatus, setCallStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [cooldownSec, setCooldownSec] = useState<number>(0);

  const [showBugForm, setShowBugForm] = useState(false);
  const [bugText, setBugText] = useState('');
  const [sendingBug, setSendingBug] = useState(false);
  const [bugSent, setBugSent] = useState(false);
  const [bugError, setBugError] = useState<string | null>(null);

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

  const latestPosRef = useRef<{ xPct: number; yPct: number } | null>(posPct);
  const dragRef = useRef<{
    startX: number;
    startY: number;
    origLeft: number;
    origTop: number;
    moved: boolean;
    toggleOnTap: boolean;
  } | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const updateCooldown = () => {
      try {
        const lastTs = Number(localStorage.getItem(CALL_COOLDOWN_KEY) || 0);
        const remaining = Math.ceil((lastTs + COOLDOWN_MS - Date.now()) / 1000);
        setCooldownSec(remaining > 0 ? remaining : 0);
      } catch {
        setCooldownSec(0);
      }
    };
    updateCooldown();
    const timer = window.setInterval(updateCooldown, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const startDrag = (e: React.PointerEvent<HTMLElement>, toggleOnTap: boolean) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origLeft: rect.left,
      origTop: rect.top,
      moved: false,
      toggleOnTap,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (Math.abs(dx) > 5 || Math.abs(dy) > 5) dragRef.current.moved = true;
    if (!dragRef.current.moved) return;

    const vw = window.innerWidth || 1;
    const vh = window.innerHeight || 1;
    const rect = containerRef.current?.getBoundingClientRect();
    const width = rect?.width || 72;
    const height = rect?.height || 56;
    const nextLeft = Math.min(Math.max(8, dragRef.current.origLeft + dx), Math.max(8, vw - width - 8));
    const nextTop = Math.min(Math.max(8, dragRef.current.origTop + dy), Math.max(8, vh - height - 8));
    const nextPos = {
      xPct: (nextLeft / vw) * 100,
      yPct: (nextTop / vh) * 100,
    };
    latestPosRef.current = nextPos;
    setPosPct(nextPos);
  };

  const handlePointerUp = () => {
    if (!dragRef.current) return;
    const { moved, toggleOnTap } = dragRef.current;
    dragRef.current = null;

    if (moved && latestPosRef.current) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(latestPosRef.current));
      } catch {
        // Ignore storage errors
      }
      return;
    }

    if (toggleOnTap) {
      setOpen((prev) => !prev);
      setCallStatus(null);
    }
  };

  const handleRingWaiter = async () => {
    if (calling || cooldownSec > 0) return;
    const cleanTable = tableInput.trim();
    if (!cleanTable) {
      setCallStatus({
        type: 'err',
        text: t('helpEnterTableFirst', 'Please enter your table or room number first.'),
      });
      return;
    }
    setCalling(true);
    setCallStatus(null);

    try {
      localStorage.setItem(GUEST_TABLE_STORAGE_KEY, cleanTable);
      const res = await fetch(`${API_BASE}/api/public/issues`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category: 'Call Waiter',
          table: cleanTable,
        }),
      });
      const json = await res.json().catch(() => ({}));

      if (!res.ok) {
        setCallStatus({
          type: 'err',
          text: json?.error || t('helpCallFailed', 'Could not reach floor team. Try WhatsApp below.'),
        });
        return;
      }

      localStorage.setItem(CALL_COOLDOWN_KEY, String(Date.now()));
      setCooldownSec(60);
      setCallStatus({
        type: 'ok',
        text: `${t('helpWaiterAlerted', 'Waiter alerted for')} ${cleanTable}!`,
      });
    } catch {
      setCallStatus({
        type: 'err',
        text: t('helpNetworkError', 'Network error. Please try again.'),
      });
    } finally {
      setCalling(false);
    }
  };

  const handleSubmitBug = async (e: React.FormEvent) => {
    e.preventDefault();
    const note = bugText.trim();
    if (!note || sendingBug) return;
    setSendingBug(true);
    setBugError(null);
    try {
      const res = await fetch(`${API_BASE}/api/public/issues`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category: 'App Feedback',
          table: tableInput.trim(),
          message: note,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setBugError(json?.error || 'Could not send feedback right now. Please try again.');
        return;
      }
      setBugSent(true);
      setBugText('');
    } catch {
      setBugError('Network error sending feedback. Please try again.');
    } finally {
      setSendingBug(false);
    }
  };

  const buildWhatsAppUrl = (message: string) =>
    `https://wa.me/${activePhone}?text=${encodeURIComponent(message)}`;

  const askManagerMsg = tableInput.trim()
    ? `Hello Rapid Lounge Voi Manager! I am at table/room ${tableInput.trim()} and would like assistance.`
    : `Hello Rapid Lounge Voi Manager! I have a question or need assistance.`;

  const bookVipMsg = `Hello Rapid Lounge Voi Manager! I would like to book a VIP booth or overnight room.`;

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
          <div
            onPointerDown={(e) => startDrag(e, false)}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            className="flex justify-between items-center border-b border-zinc-800 pb-2 cursor-grab active:cursor-grabbing select-none"
            title={t('helpDragTitle', 'Drag to move')}
          >
            <h4 className="text-xs font-bold text-white uppercase tracking-wider">
              {t('helpTitle', 'Help & Waiter')}
            </h4>
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => setOpen(false)}
              className="text-zinc-400 hover:text-white text-xs px-1"
              aria-label="Close help menu"
            >
              ✕
            </button>
          </div>

          <input
            type="text"
            placeholder={t('helpTablePlaceholder', 'Your table / room (e.g. DJ-02)')}
            value={tableInput}
            onChange={(e) => setTableInput(e.target.value)}
            className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-emerald-500"
          />

          <div className="space-y-2">
            <button
              type="button"
              disabled={calling || cooldownSec > 0}
              onClick={handleRingWaiter}
              className="w-full flex items-center justify-center gap-2 bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-black font-extrabold py-2.5 rounded-xl text-xs transition"
            >
              <span>🔔</span>
              {calling
                ? t('helpAlerting', 'Alerting Floor...')
                : cooldownSec > 0
                ? `${t('helpWaiterAlertedShort', 'Waiter Alerted')} (${cooldownSec}s)`
                : t('helpRingWaiterBtn', 'Ring Waiter to My Table')}
            </button>

            {callStatus && (
              <p
                className={`text-[11px] font-bold text-center ${
                  callStatus.type === 'ok' ? 'text-emerald-400' : 'text-red-400'
                }`}
              >
                {callStatus.text}
              </p>
            )}

            {hasWhatsApp ? (
              <>
                <a
                  href={buildWhatsAppUrl(askManagerMsg)}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setOpen(false)}
                  className="w-full flex items-center justify-center gap-2 bg-emerald-500 hover:bg-emerald-600 text-black font-bold py-2.5 rounded-xl text-xs transition"
                >
                  <span>💬</span> {t('helpWhatsappManager', 'Message Manager on WhatsApp')}
                </a>

                <a
                  href={buildWhatsAppUrl(bookVipMsg)}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setOpen(false)}
                  className="w-full flex items-center justify-center gap-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-100 font-bold py-2.5 rounded-xl text-xs transition border border-zinc-700"
                >
                  <span>🥂</span> {t('helpWhatsappVip', 'Book VIP / Room on WhatsApp')}
                </a>
              </>
            ) : (
              <p className="text-[10px] font-mono text-zinc-500 text-center">
                WhatsApp contact not configured (set VITE_VENUE_PHONE in .env).
              </p>
            )}
          </div>

          <div className="pt-2 border-t border-zinc-800">
            <button
              type="button"
              onClick={() => {
                setShowBugForm((prev) => !prev);
                setBugSent(false);
                setBugError(null);
              }}
              className="w-full text-[10px] font-mono text-zinc-400 hover:text-amber-400 transition"
            >
              {showBugForm
                ? t('helpHideFeedback', 'Hide Bug / Suggestion Form')
                : t('helpReportFeedback', 'Report Website Bug / Suggest Feature')}
            </button>

            {showBugForm && (
              <div className="mt-2">
                {bugSent ? (
                  <p className="text-[11px] text-emerald-400 font-bold text-center py-1">
                    {t('helpFeedbackSent', 'Thanks! Sent to the tech team.')}
                  </p>
                ) : (
                  <form onSubmit={handleSubmitBug} className="space-y-1.5">
                    <textarea
                      rows={2}
                      maxLength={280}
                      placeholder={t('helpFeedbackPlaceholder', 'Spotted a bug or have an idea for this website?')}
                      value={bugText}
                      onChange={(e) => setBugText(e.target.value)}
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-2.5 py-1.5 text-[11px] text-white placeholder-zinc-500 focus:outline-none focus:border-amber-500 resize-none"
                    />
                    {bugError && (
                      <p className="text-[10px] text-red-400 font-bold text-center">{bugError}</p>
                    )}
                    <button
                      type="submit"
                      disabled={sendingBug || !bugText.trim()}
                      className="w-full bg-zinc-800 hover:bg-zinc-700 disabled:opacity-50 text-amber-400 font-bold py-1.5 rounded-lg text-[10px] transition"
                    >
                      {sendingBug ? t('checkoutSending', 'Sending...') : t('helpSendFeedback', 'Send App Feedback')}
                    </button>
                  </form>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      <button
        type="button"
        onPointerDown={(e) => startDrag(e, true)}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        aria-label="Help and Call Waiter (drag to move)"
        className="flex items-center gap-2 px-4 py-3 rounded-full bg-emerald-500 hover:bg-emerald-600 text-black font-extrabold text-xs shadow-xl shadow-emerald-500/20 transition cursor-grab active:cursor-grabbing select-none"
      >
        <span className="text-base leading-none">💬</span>
        <span className="hidden sm:inline">{open ? t('close', 'Close') : t('helpBtn', 'Help')}</span>
      </button>
    </div>
  );
};