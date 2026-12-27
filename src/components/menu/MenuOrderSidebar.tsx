import React, { useState, useEffect } from 'react';
import type { CartItem } from './types';
import { useMenuCheckout } from './useMenuCheckout';
import { OrderSuccessCard } from './OrderSuccessCard';
import { GroupSplitPay, type GroupPayState } from '../payments/GroupSplitPay';
import { CheckoutExtrasPanel } from '../payments/CheckoutExtrasPanel';
import { SettleTabPanel } from '../payments/SettleTabPanel';
import { MpesaWaitingAnimation } from '../ui/MpesaWaitingAnimation';
import { useAppLanguage } from '../../utils/i18n';

interface MenuOrderSidebarProps {
  cart: CartItem[];
  removeFromCart: (name: string) => void;
  formatPrice: (kesAmount: number) => string;
}

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000').replace(/\/$/, '');

export const MenuOrderSidebar: React.FC<MenuOrderSidebarProps> = ({
  cart,
  removeFromCart,
  formatPrice,
}) => {
  const { t } = useAppLanguage();
  const c = useMenuCheckout(cart);
  const [mode, setMode] = useState<'single' | 'group' | 'tab'>('single');
  const [qrTableDetected, setQrTableDetected] = useState<string | null>(null);
  const [qrSig, setQrSig] = useState<string | null>(null);
  const [callingWaiter, setCallingWaiter] = useState(false);
  const [callWaiterMsg, setCallWaiterMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [customCashMode, setCustomCashMode] = useState(false);
  const [extras, setExtras] = useState({
    tipAmount: 0,
    promoCode: null as string | null,
    discountAmount: 0,
    depositPercent: 100 as 50 | 100,
    finalPayable: c.cartTotal,
  });
  const [manualTillError, setManualTillError] = useState<string | null>(null);
  const [tabMsg, setTabMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [tabLoading, setTabLoading] = useState(false);

  // Table-Specific QR Auto-Fill: reads ?table=DJ-04&sig=<hmac>
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const scanned = (params.get('table') || params.get('t') || '').trim().toUpperCase().slice(0, 30);
      const sig = (params.get('sig') || '').trim();
      if (scanned) {
        setQrTableDetected(scanned);
        if (!c.tableNumber.trim()) {
          c.setTableNumber(scanned);
        }
      }
      if (sig) {
        setQrSig(sig);
      }
    } catch {
      // Ignore URL parse errors
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    setExtras((prev) => {
      const discounted = Math.max(0, c.cartTotal - prev.discountAmount);
      return { ...prev, finalPayable: discounted + prev.tipAmount };
    });
  }, [c.cartTotal]);

  const effectiveTotal = extras.finalPayable > 0 ? extras.finalPayable : c.cartTotal;
  const verifiedCartPayload = cart.map((i) => ({ id: i.id, qty: i.qty }));
  const liveChange =
    c.cashTendered !== null && c.cashTendered > effectiveTotal
      ? c.cashTendered - effectiveTotal
      : 0;
  const cashTooLow = c.cashTendered !== null && c.cashTendered < effectiveTotal;

  const handleCallWaiter = async () => {
    if (!qrTableDetected || !qrSig || callingWaiter) return;
    setCallingWaiter(true);
    setCallWaiterMsg(null);
    try {
      const res = await fetch(`${API_BASE_URL}/api/qr/call-waiter`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tableCode: qrTableDetected,
          sig: qrSig,
          reason: `Guest at ${qrTableDetected} requested assistance.`,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        setCallWaiterMsg({
          type: 'err',
          text: data?.error || 'Could not alert a waiter right now.',
        });
      } else {
        setCallWaiterMsg({
          type: 'ok',
          text: data?.message || `Waiter notified for ${qrTableDetected}!`,
        });
      }
    } catch {
      setCallWaiterMsg({
        type: 'err',
        text: 'Server offline. Please wave a waiter or use WhatsApp.',
      });
    } finally {
      setCallingWaiter(false);
    }
  };

  const handleGroupAllPaid = (group: GroupPayState) => {
    setMode('single');
    c.setOrderSubmitted({
      ticketCode: `RL-${group.groupId}`,
      method: 'mpesa',
      total: group.totalAmount,
      table: c.tableNumber.trim() || 'Main Floor',
    });
  };

  const handleManualTillSubmit = async (receiptCode: string) => {
    try {
      setManualTillError(null);
      const res = await fetch(`${API_BASE_URL}/api/orders/manual-till`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          receiptCode,
          tableNumber: c.tableNumber.trim() || 'Main Floor',
          customerName: c.customerName.trim() || 'Guest',
          phone: c.phone.trim(),
          cartItems: verifiedCartPayload,
          promoCode: extras.promoCode,
          tipAmount: extras.tipAmount,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        setManualTillError(data?.error || 'Could not submit manual till receipt.');
        return;
      }
      c.setOrderSubmitted({
        ticketCode: data.ticketCode,
        method: 'mpesa',
        total: Number(data.total || effectiveTotal),
        table: c.tableNumber.trim() || 'Main Floor',
      });
    } catch {
      setManualTillError('Payment server offline. Please try again.');
    }
  };

  const handleAddToOpenTab = async () => {
    setTabMsg(null);
    const tableCode = c.tableNumber.trim().toUpperCase();
    if (!tableCode) {
      setTabMsg({ type: 'err', text: 'Enter your table code first (e.g. DJ-04).' });
      return;
    }
    if (!c.customerName.trim()) {
      setTabMsg({ type: 'err', text: 'Enter your full name to open or update a tab.' });
      return;
    }
    if (c.phone.replace(/\D/g, '').length < 9) {
      setTabMsg({ type: 'err', text: 'Enter a valid Safaricom number (07XX / 01XX) for your tab.' });
      return;
    }

    setTabLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/tabs/add`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tableCode,
          customerName: c.customerName.trim(),
          phone: c.phone.trim(),
          items: verifiedCartPayload,
        }),
      });
      const data = await res.json().catch(() => ({}));
      setTabLoading(false);
      if (!res.ok || !data.ok) {
        setTabMsg({ type: 'err', text: data?.error || 'Could not add items to table tab.' });
        return;
      }
      const nextSub = Number(data.tab?.subtotal || c.cartTotal);
      setTabMsg({
        type: 'ok',
        text: `Added to ${tableCode} tab! Running total: KES ${nextSub.toLocaleString()}.${
          data.requiresWaiterCheck ? ' Waiter confirmation required for tabs over KES 5,000.' : ''
        }`,
      });
    } catch {
      setTabLoading(false);
      setTabMsg({ type: 'err', text: 'Payment server offline. Please try again.' });
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-zinc-900/90 border border-zinc-800/80 p-5 sm:p-6 rounded-3xl space-y-5 shadow-2xl backdrop-blur-md sticky top-24">
        <div className="flex justify-between items-center border-b border-zinc-800 pb-3">
          <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider font-mono">
            {t('digitalWaiterOrder', 'Digital Waiter Order')}
          </h4>
          <span className="text-xs font-mono font-bold text-zinc-400">
            {cart.reduce((s, item) => s + item.qty, 0)} items
          </span>
        </div>

        {qrTableDetected && !c.orderSubmitted && (
          <div className="space-y-2">
            <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-[11px] font-mono">
              <div className="min-w-0">
                <span className="text-emerald-400 font-bold block truncate">
                  QR Table: {qrTableDetected}
                </span>
                <span className="text-emerald-300/80 text-[10px]">
                  {qrSig ? 'Verified table link' : 'Auto-filled'}
                </span>
              </div>
              {qrSig && (
                <button
                  type="button"
                  onClick={handleCallWaiter}
                  disabled={callingWaiter}
                  className="shrink-0 bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-black font-bold px-3 py-1.5 rounded-lg text-[10px] transition"
                >
                  {callingWaiter ? 'Calling...' : '🔔 Call Waiter'}
                </button>
              )}
            </div>
            {callWaiterMsg && (
              <div
                className={`text-[11px] font-bold px-3 py-2 rounded-xl border ${
                  callWaiterMsg.type === 'ok'
                    ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-400'
                    : 'bg-red-500/10 border-red-500/40 text-red-400'
                }`}
              >
                {callWaiterMsg.text}
              </div>
            )}
          </div>
        )}

        {c.orderSubmitted ? (
          <OrderSuccessCard
            orderSubmitted={c.orderSubmitted}
            onPlaceAnother={() => {
              setMode('single');
              setCustomCashMode(false);
              setManualTillError(null);
              setTabMsg(null);
              c.setOrderSubmitted(null);
            }}
          />
        ) : cart.length === 0 ? (
          <div className="space-y-4">
            <div className="p-6 bg-zinc-950/60 border border-zinc-800/80 rounded-2xl text-center text-xs text-zinc-500 space-y-1">
              <p className="font-semibold text-zinc-400">
                {t('emptyOrderList', 'Your order list is empty.')}
              </p>
              <p className="text-[10px] text-zinc-600">
                {t('selectMenuItems', 'Select drinks/food or settle an open tab below.')}
              </p>
            </div>
            <SettleTabPanel defaultTableCode={c.tableNumber} defaultPhone={c.phone} />
          </div>
        ) : (
          <form onSubmit={(e) => c.handleCheckout(e, effectiveTotal)} className="space-y-4">
            <div className="divide-y divide-zinc-800/80 max-h-56 overflow-y-auto space-y-2 pr-1">
              {cart.map((item, idx) => (
                <div key={idx} className="pt-2 flex justify-between items-center text-xs">
                  <div>
                    <p className="font-bold text-white">{item.name}</p>
                    <p className="text-[10px] text-zinc-400 font-mono">
                      {item.qty} x KES {item.price.toLocaleString()}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-amber-400 font-bold">
                      KES {(item.price * item.qty).toLocaleString()}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeFromCart(item.name)}
                      className="text-zinc-500 hover:text-red-400 text-xs px-1"
                    >
                      ✕
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="pt-3 border-t border-zinc-800 space-y-3">
              <div className="space-y-1 text-xs">
                <div className="flex justify-between items-center font-bold">
                  <span className="text-zinc-400">{t('totalPayable', 'Total Payable')}:</span>
                  <span className="text-amber-400 font-mono text-base">{formatPrice(effectiveTotal)}</span>
                </div>
                {(extras.discountAmount > 0 || extras.tipAmount > 0) && (
                  <p className="text-[10px] font-mono text-zinc-400 text-right">
                    Subtotal KES {c.cartTotal.toLocaleString()}
                    {extras.discountAmount > 0 ? ` − KES ${extras.discountAmount.toLocaleString()} (${extras.promoCode})` : ''}
                    {extras.tipAmount > 0 ? ` + KES ${extras.tipAmount.toLocaleString()} tip` : ''}
                  </p>
                )}
              </div>

              <CheckoutExtrasPanel
                subtotal={c.cartTotal}
                allowDeposit={false}
                onExtrasChange={setExtras}
                onManualTillSubmit={handleManualTillSubmit}
              />

              {manualTillError && (
                <div className="bg-red-500/10 border border-red-500/40 text-red-400 text-[11px] font-bold p-2.5 rounded-xl">
                  {manualTillError}
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-[10px] text-zinc-400 font-mono uppercase font-bold block">
                  {t('paymentMethod', 'Payment Method')}
                </label>
                <div className="grid grid-cols-4 gap-1">
                  {(['mpesa', 'group', 'tab', 'cash'] as const).map((opt) => {
                    const active =
                      opt === 'group' ? mode === 'group' : opt === 'tab' ? mode === 'tab' : mode === 'single' && c.paymentMethod === opt;
                    const label = opt === 'mpesa' ? 'M-Pesa' : opt === 'group' ? 'Group' : opt === 'tab' ? 'Tab' : t('payCash', 'Cash');
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => {
                          if (opt === 'group' || opt === 'tab') setMode(opt);
                          else {
                            setMode('single');
                            c.setPaymentMethod(opt);
                          }
                        }}
                        className={`py-2 rounded-xl text-[10px] font-bold border transition ${
                          active
                            ? 'bg-amber-500/20 text-amber-400 border-amber-500/50'
                            : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:text-white'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <input
                type="text"
                placeholder="Table Number (e.g. DJ-04, Main-02)"
                value={c.tableNumber}
                onChange={(e) => c.setTableNumber(e.target.value)}
                className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-amber-500 font-bold"
              />
              <input
                type="text"
                placeholder={t('fullName', 'Full Name')}
                value={c.customerName}
                onChange={(e) => c.setCustomerName(e.target.value)}
                className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-amber-500"
              />

              {mode === 'group' ? (
                <GroupSplitPay
                  totalAmount={effectiveTotal}
                  cartItems={verifiedCartPayload}
                  tableRef={c.tableNumber.trim() || 'RapidLoungeVoi'}
                  onAllPaid={handleGroupAllPaid}
                />
              ) : mode === 'tab' ? (
                <div className="space-y-3">
                  <input
                    type="tel"
                    placeholder="Phone Number (required for tab)"
                    value={c.phone}
                    onChange={(e) => c.setPhone(e.target.value)}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-amber-500 font-mono"
                  />
                  {tabMsg && (
                    <div
                      className={`text-[11px] font-bold p-2.5 rounded-xl border ${
                        tabMsg.type === 'ok'
                          ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-400'
                          : 'bg-red-500/10 border-red-500/40 text-red-400'
                      }`}
                    >
                      {tabMsg.text}
                    </div>
                  )}
                  <button
                    type="button"
                    disabled={tabLoading}
                    onClick={handleAddToOpenTab}
                    className="w-full bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-black font-extrabold py-3.5 rounded-xl text-xs transition"
                  >
                    {tabLoading ? 'Adding to Tab...' : `Add KES ${c.cartTotal.toLocaleString()} to Table Tab`}
                  </button>
                  <SettleTabPanel defaultTableCode={c.tableNumber} defaultPhone={c.phone} />
                </div>
              ) : (
                <>
                  <input
                    type="tel"
                    placeholder={
                      c.paymentMethod === 'cash'
                        ? 'Phone Number (for reference)'
                        : t('mpesaPhone', 'M-Pesa Phone (07XX / 01XX)')
                    }
                    value={c.phone}
                    onChange={(e) => c.setPhone(e.target.value)}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-amber-500 font-mono"
                  />

                  {c.paymentMethod === 'cash' && (
                    <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-3 space-y-2">
                      <label className="text-[10px] text-zinc-400 font-mono uppercase font-bold block">
                        Paying with Cash — Need Change?
                      </label>
                      <div className="grid grid-cols-4 gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setCustomCashMode(false);
                            c.setCashTendered(null);
                          }}
                          className={`py-1.5 rounded-lg text-[10px] font-bold border transition ${
                            !customCashMode && c.cashTendered === null
                              ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/50'
                              : 'bg-zinc-900 border-zinc-800 text-zinc-400'
                          }`}
                        >
                          Exact
                        </button>
                        {[1000, 2000].map((note) => (
                          <button
                            key={note}
                            type="button"
                            onClick={() => {
                              setCustomCashMode(false);
                              c.setCashTendered(note);
                            }}
                            className={`py-1.5 rounded-lg text-[10px] font-bold border transition font-mono ${
                              !customCashMode && c.cashTendered === note
                                ? 'bg-amber-500/20 text-amber-400 border-amber-500/50'
                                : 'bg-zinc-900 border-zinc-800 text-zinc-400'
                            }`}
                          >
                            {note.toLocaleString()}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => setCustomCashMode(true)}
                          className={`py-1.5 rounded-lg text-[10px] font-bold border transition ${
                            customCashMode
                              ? 'bg-amber-500/20 text-amber-400 border-amber-500/50'
                              : 'bg-zinc-900 border-zinc-800 text-zinc-400'
                          }`}
                        >
                          Custom
                        </button>
                      </div>

                      {customCashMode && (
                        <input
                          type="number"
                          min={0}
                          inputMode="numeric"
                          placeholder="Enter cash amount (e.g. 1500)"
                          value={c.cashTendered ?? ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            c.setCashTendered(val === '' ? null : Math.max(0, Number(val)));
                          }}
                          className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-amber-500"
                        />
                      )}

                      {cashTooLow ? (
                        <p className="text-[10px] font-mono font-bold text-red-400">
                          Amount is below KES {effectiveTotal.toLocaleString()}.
                        </p>
                      ) : liveChange > 0 ? (
                        <p className="text-[10px] font-mono font-bold text-emerald-400">
                          Waiter brings KES {liveChange.toLocaleString()} change
                        </p>
                      ) : (
                        <p className="text-[10px] font-mono text-zinc-500">
                          No change needed — exact KES {effectiveTotal.toLocaleString()}.
                        </p>
                      )}
                    </div>
                  )}

                  {c.submitting && c.paymentMethod === 'mpesa' ? (
                    <MpesaWaitingAnimation
                      compact
                      amount={effectiveTotal}
                      tillNumber="1815773"
                      statusText={c.stkStatusMsg || 'Sending M-Pesa PIN prompt...'}
                    />
                  ) : (
                    c.stkStatusMsg && (
                      <div className="bg-amber-500/10 border border-amber-500/40 text-amber-300 text-[11px] font-bold p-2.5 rounded-xl">
                        {c.stkStatusMsg}
                      </div>
                    )
                  )}

                  {c.submitError && (
                    <div className="bg-red-500/10 border border-red-500/40 text-red-400 text-[11px] font-bold p-2.5 rounded-xl">
                      {c.submitError}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={c.submitting || (c.paymentMethod === 'cash' && cashTooLow)}
                    className={`w-full font-extrabold py-3.5 rounded-xl text-xs transition shadow-lg disabled:opacity-50 ${
                      c.paymentMethod === 'cash'
                        ? 'bg-zinc-100 hover:bg-white text-black shadow-white/10'
                        : 'bg-amber-500 hover:bg-amber-600 text-black shadow-amber-500/10'
                    }`}
                  >
                    {c.submitting
                      ? c.paymentMethod === 'cash'
                        ? 'Sending to Bar...'
                        : 'Waiting for M-Pesa PIN...'
                      : c.paymentMethod === 'cash'
                        ? liveChange > 0
                          ? `Order Cash (${c.cashTendered?.toLocaleString()} • Change ${liveChange.toLocaleString()})`
                          : `Order Now — Pay KES ${effectiveTotal.toLocaleString()} Cash`
                        : `Pay KES ${effectiveTotal.toLocaleString()} via M-Pesa`}
                  </button>
                </>
              )}
            </div>
          </form>
        )}
      </div>
    </div>
  );
};