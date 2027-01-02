import React, { useState, useRef, useEffect } from 'react';
import { emitCustomerNotification } from '../notifications/notificationCatalog';

interface TabItem {
  id?: number | string;
  name: string;
  qty: number;
  price: number;
}

interface TableTabData {
  id: number;
  table_code: string;
  customer_name: string;
  phone?: string;
  items: TabItem[];
  subtotal: number;
  status: string;
}

interface SettleTabPanelProps {
  defaultTableCode?: string;
  defaultPhone?: string;
  tillNumber?: string;
  onSettled?: (receiptSummary: string) => void;
}

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000').replace(/\/$/, '');
const DEFAULT_TILL = String(import.meta.env.VITE_MPESA_TILL || '1815773');

const maskPhone = (raw?: string): string => {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length < 7) return '';
  return `${digits.slice(0, 3)}***${digits.slice(-3)}`;
};

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export const SettleTabPanel: React.FC<SettleTabPanelProps> = ({
  defaultTableCode = '',
  defaultPhone = '',
  tillNumber = DEFAULT_TILL,
  onSettled,
}) => {
  const [tableCode, setTableCode] = useState(defaultTableCode.toUpperCase());
  const [phone, setPhone] = useState(defaultPhone);
  const [tab, setTab] = useState<TableTabData | null>(null);
  const [loading, setLoading] = useState(false);
  const [paying, setPaying] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err' | 'info'; text: string } | null>(null);
  const pollRef = useRef<number | null>(null);
  const inFlightRef = useRef(false);

  useEffect(() => {
    if (defaultTableCode && !tableCode) {
      setTableCode(defaultTableCode.toUpperCase());
    }
  }, [defaultTableCode, tableCode]);

  useEffect(() => {
    if (defaultPhone && !phone) {
      setPhone(defaultPhone);
    }
  }, [defaultPhone, phone]);

  const stopPoll = () => {
    if (pollRef.current !== null) {
      window.clearInterval(pollRef.current);
      pollRef.current = null;
    }
  };

  useEffect(() => () => stopPoll(), []);

  const handleLookup = async () => {
    const clean = tableCode.trim().toUpperCase();
    if (!clean) {
      setStatusMsg({ type: 'err', text: 'Enter your table code (e.g. DJ-04).' });
      return;
    }
    setLoading(true);
    setStatusMsg(null);
    setTab(null);
    try {
      const res = await fetch(`${API_BASE_URL}/api/tabs/${encodeURIComponent(clean)}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok || !data.tab) {
        setStatusMsg({ type: 'err', text: data?.error || 'No open tab found for that table.' });
      } else {
        const loaded = data.tab as TableTabData;
        setTab(loaded);
        if (Number(loaded.subtotal || 0) >= 5000) {
          emitCustomerNotification(
            'tab_over_limit',
            `Your tab at ${loaded.table_code} is KES ${Number(loaded.subtotal).toLocaleString()}. A waiter may briefly confirm your tab.`
          );
        }
      }
    } catch {
      setStatusMsg({ type: 'err', text: 'Server offline. Could not load your table tab.' });
    } finally {
      setLoading(false);
    }
  };

  const settleOnServerWithRetry = async (tabId: number, checkoutRequestId: string) => {
    let lastReceipt = '';
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const closeRes = await fetch(`${API_BASE_URL}/api/tabs/${tabId}/settle`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ checkoutRequestId }),
        });
        const closeData = await closeRes.json().catch(() => ({}));
        if (closeRes.ok) {
          return { ok: true, receiptNumber: String(closeData?.receiptNumber || '') };
        }
        if (closeRes.status === 409 && attempt < 3) {
          await wait(2500);
          continue;
        }
        return { ok: false, receiptNumber: lastReceipt };
      } catch {
        if (attempt < 3) {
          await wait(2000);
          continue;
        }
        return { ok: false, receiptNumber: lastReceipt };
      }
    }
    return { ok: false, receiptNumber: lastReceipt };
  };

  const handleSettle = async () => {
    if (!tab || inFlightRef.current) return;
    if (phone.replace(/\D/g, '').length < 9) {
      setStatusMsg({ type: 'err', text: 'Enter a valid M-Pesa number (07XX / 01XX) to pay.' });
      return;
    }

    const cartItems = (Array.isArray(tab.items) ? tab.items : [])
      .filter((i) => i.id !== undefined)
      .map((i) => ({ id: i.id, qty: Math.max(1, Number(i.qty || 1)) }));

    if (cartItems.length === 0) {
      setStatusMsg({
        type: 'err',
        text: `This tab has unlinked items. Please settle with your waiter via Till ${tillNumber}.`,
      });
      return;
    }

    stopPoll();
    inFlightRef.current = true;
    setPaying(true);
    setStatusMsg({ type: 'info', text: 'Sending M-Pesa STK Push to your phone...' });

    try {
      const res = await fetch(`${API_BASE_URL}/api/stk-push`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: phone.trim(),
          table: tab.table_code,
          cartItems,
          tabId: tab.id,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || String(data.ResponseCode) !== '0' || !data.CheckoutRequestID) {
        inFlightRef.current = false;
        setPaying(false);
        const errMsg = data?.error || 'Could not start M-Pesa payment.';
        setStatusMsg({ type: 'err', text: errMsg });
        emitCustomerNotification('payment_failed', errMsg);
        return;
      }

      const cid = data.CheckoutRequestID;
      setStatusMsg({ type: 'info', text: 'Enter your M-Pesa PIN on your phone to settle the tab...' });
      emitCustomerNotification(
        'mpesa_stk_sent',
        `Check ${phone.trim()} and enter your M-Pesa PIN to settle Tab ${tab.table_code} (KES ${Number(tab.subtotal).toLocaleString()}).`
      );

      let attempts = 0;
      pollRef.current = window.setInterval(async () => {
        if (document.hidden) return;
        attempts++;
        try {
          const qRes = await fetch(`${API_BASE_URL}/api/stk-query`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ checkoutRequestId: cid }),
          });
          const qData = await qRes.json().catch(() => ({}));
          const code = String(qData.ResultCode ?? '').trim();

          if (code === 'PENDING' || code === '') {
            if (attempts >= 20) {
              stopPoll();
              inFlightRef.current = false;
              setPaying(false);
              const timeoutMsg = 'Payment prompt timed out before PIN entry.';
              setStatusMsg({ type: 'err', text: timeoutMsg });
              emitCustomerNotification('payment_failed', timeoutMsg);
            }
            return;
          }

          stopPoll();

          if (code === '0') {
            setStatusMsg({ type: 'info', text: 'Payment confirmed! Closing your table tab...' });
            const settleResult = await settleOnServerWithRetry(tab.id, cid);
            const receipt = settleResult.receiptNumber || qData.MpesaReceiptNumber || 'PAID';

            inFlightRef.current = false;
            setPaying(false);

            const summary = settleResult.ok
              ? `Tab ${tab.table_code} settled — KES ${Number(tab.subtotal).toLocaleString()} [${receipt}].`
              : `Payment received [${receipt}], KES ${Number(tab.subtotal).toLocaleString()}. Show this code to your waiter to close Tab ${tab.table_code}.`;

            setStatusMsg({ type: settleResult.ok ? 'ok' : 'info', text: summary });
            emitCustomerNotification('tab_settled', summary);
            setTab(null);
            onSettled?.(summary);
          } else {
            inFlightRef.current = false;
            setPaying(false);
            const failMsg = qData.ResultDesc || 'Payment cancelled or declined.';
            setStatusMsg({ type: 'err', text: failMsg });
            emitCustomerNotification('payment_failed', failMsg);
          }
        } catch {
          if (attempts >= 20) {
            stopPoll();
            inFlightRef.current = false;
            setPaying(false);
            const netMsg = 'Could not verify M-Pesa payment status.';
            setStatusMsg({ type: 'err', text: netMsg });
            emitCustomerNotification('payment_failed', netMsg);
          }
        }
      }, 3000);
    } catch {
      inFlightRef.current = false;
      setPaying(false);
      setStatusMsg({ type: 'err', text: 'Payment server offline. Please try again.' });
    }
  };

  const maskedTabPhone = maskPhone(tab?.phone);

  return (
    <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-3.5 space-y-3 text-xs">
      <div className="space-y-1">
        <p className="text-[10px] font-mono font-bold uppercase text-amber-400">
          View / Settle My Open Tab
        </p>
        <p className="text-[10px] text-zinc-400">
          Enter your table code to view your running bill and pay via M-Pesa.
        </p>
      </div>

      <div className="flex gap-1.5">
        <input
          type="text"
          placeholder="Table Code (e.g. DJ-04)"
          value={tableCode}
          onChange={(e) => setTableCode(e.target.value.toUpperCase())}
          className="flex-1 min-w-0 bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-amber-500"
        />
        <button
          type="button"
          disabled={loading}
          onClick={handleLookup}
          className="px-3.5 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 disabled:opacity-50 text-white font-bold text-[11px] shrink-0"
        >
          {loading ? 'Checking...' : 'Check Tab'}
        </button>
      </div>

      {tab && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-3 space-y-2.5">
          <div className="flex justify-between items-start gap-2 border-b border-zinc-800 pb-2">
            <div>
              <p className="font-bold text-white">{tab.customer_name}</p>
              <p className="text-[10px] font-mono text-zinc-400">
                Table {tab.table_code}{maskedTabPhone ? ` • ${maskedTabPhone}` : ''}
              </p>
            </div>
            <span className="font-mono font-black text-emerald-400 text-sm">
              KES {Number(tab.subtotal || 0).toLocaleString()}
            </span>
          </div>

          <div className="space-y-1 max-h-32 overflow-y-auto text-[11px] font-mono">
            {(Array.isArray(tab.items) ? tab.items : []).map((item, idx) => (
              <div key={idx} className="flex justify-between text-zinc-300">
                <span>{item.qty}× {item.name}</span>
                <span className="text-amber-400">
                  KES {(Number(item.qty || 1) * Number(item.price || 0)).toLocaleString()}
                </span>
              </div>
            ))}
          </div>

          <input
            type="tel"
            placeholder="M-Pesa Phone (07XX / 01XX)"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-amber-500"
          />

          <button
            type="button"
            disabled={paying}
            onClick={handleSettle}
            className="w-full bg-emerald-500 hover:bg-emerald-600 disabled:opacity-50 text-black font-extrabold py-2.5 rounded-xl text-xs transition"
          >
            {paying
              ? 'Waiting for M-Pesa PIN...'
              : `Pay Full Tab — KES ${Number(tab.subtotal || 0).toLocaleString()}`}
          </button>
        </div>
      )}

      {statusMsg && (
        <div
          className={`text-[11px] font-bold p-2.5 rounded-xl border ${
            statusMsg.type === 'ok'
              ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-400'
              : statusMsg.type === 'err'
              ? 'bg-red-500/10 border-red-500/40 text-red-400'
              : 'bg-amber-500/10 border-amber-500/40 text-amber-300'
          }`}
        >
          {statusMsg.text}
        </div>
      )}
    </div>
  );
};