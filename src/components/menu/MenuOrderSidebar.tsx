import React, { useState, useEffect } from 'react';
import type { CartItem } from './types';
import { useMenuCheckout } from './useMenuCheckout';
import { OrderSuccessCard } from './OrderSuccessCard';
import { GroupSplitPay, type GroupPayState } from '../payments/GroupSplitPay';
import { CheckoutExtrasPanel } from '../payments/CheckoutExtrasPanel';

interface MenuOrderSidebarProps {
  cart: CartItem[];
  removeFromCart: (name: string) => void;
  formatPrice: (kesAmount: number) => string;
}

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000';

export const MenuOrderSidebar: React.FC<MenuOrderSidebarProps> = ({
  cart,
  removeFromCart,
  formatPrice,
}) => {
  const c = useMenuCheckout(cart);
  const [useGroupSplit, setUseGroupSplit] = useState(false);
  const [extras, setExtras] = useState({
    tipAmount: 0,
    promoCode: null as string | null,
    discountAmount: 0,
    depositPercent: 100 as 50 | 100,
    finalPayable: c.cartTotal,
  });
  const [manualTillError, setManualTillError] = useState<string | null>(null);

  useEffect(() => {
    setExtras((prev) => {
      const discounted = Math.max(0, c.cartTotal - prev.discountAmount);
      return {
        ...prev,
        finalPayable: discounted + prev.tipAmount,
      };
    });
  }, [c.cartTotal]);

  const effectiveTotal = extras.finalPayable > 0 ? extras.finalPayable : c.cartTotal;

  const handleGroupAllPaid = (group: GroupPayState) => {
    setUseGroupSplit(false);
    c.setOrderSubmitted({
      ticketCode: `RL-${group.groupId}`,
      method: 'mpesa',
      total: group.totalAmount,
      table: c.tableNumber.trim() || 'Main Floor',
    });
  };

  const handleManualTillSubmit = async (receiptCode: string) => {
    setManualTillError(null);
    try {
      const res = await fetch(`${API_BASE_URL}/api/orders/manual-till`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          receiptCode,
          tableNumber: c.tableNumber.trim() || 'Main Floor',
          customerName: c.customerName.trim() || 'Guest',
          phone: c.phone.trim(),
          totalAmount: effectiveTotal,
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
        total: effectiveTotal,
        table: c.tableNumber.trim() || 'Main Floor',
      });
    } catch {
      setManualTillError('Payment server offline. Please try again.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-zinc-900/90 border border-zinc-800/80 p-5 sm:p-6 rounded-3xl space-y-5 shadow-2xl backdrop-blur-md sticky top-24">
        <div className="flex justify-between items-center border-b border-zinc-800 pb-3">
          <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider font-mono">
            Digital Waiter Order
          </h4>
          <span className="text-xs font-mono font-bold text-zinc-400">
            {cart.reduce((s, item) => s + item.qty, 0)} items
          </span>
        </div>

        {c.orderSubmitted ? (
          <OrderSuccessCard
            orderSubmitted={c.orderSubmitted}
            onPlaceAnother={() => {
              setUseGroupSplit(false);
              setManualTillError(null);
              c.setOrderSubmitted(null);
            }}
          />
        ) : cart.length === 0 ? (
          <div className="p-8 bg-zinc-950/60 border border-zinc-800/80 rounded-2xl text-center text-xs text-zinc-500 space-y-1">
            <p className="font-semibold text-zinc-400">Your order list is empty.</p>
            <p className="text-[10px] text-zinc-600">Select drinks or food items from the menu.</p>
          </div>
        ) : (
          <form onSubmit={c.handleCheckout} className="space-y-4">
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
                  <span className="text-zinc-400">Total Payable:</span>
                  <span className="text-amber-400 font-mono text-base">
                    {formatPrice(effectiveTotal)}
                  </span>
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
                  Payment Method
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setUseGroupSplit(false);
                      c.setPaymentMethod('mpesa');
                    }}
                    className={`py-2.5 rounded-xl text-[10px] font-bold border transition ${
                      !useGroupSplit && c.paymentMethod === 'mpesa'
                        ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/50'
                        : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:text-white'
                    }`}
                  >
                    M-Pesa STK
                  </button>
                  <button
                    type="button"
                    onClick={() => setUseGroupSplit(true)}
                    className={`py-2.5 rounded-xl text-[10px] font-bold border transition ${
                      useGroupSplit
                        ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/50'
                        : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:text-white'
                    }`}
                  >
                    Group Split
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setUseGroupSplit(false);
                      c.setPaymentMethod('cash');
                    }}
                    className={`py-2.5 rounded-xl text-[10px] font-bold border transition ${
                      !useGroupSplit && c.paymentMethod === 'cash'
                        ? 'bg-amber-500/20 text-amber-400 border-amber-500/50'
                        : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:text-white'
                    }`}
                  >
                    Pay Cash
                  </button>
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
                placeholder="Full Name"
                value={c.customerName}
                onChange={(e) => c.setCustomerName(e.target.value)}
                className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-amber-500"
              />

              {useGroupSplit ? (
                <GroupSplitPay
                  totalAmount={effectiveTotal}
                  cartItems={cart.map((i) => ({ id: i.id, qty: i.qty }))}
                  tableRef={c.tableNumber.trim() || 'RapidLoungeVoi'}
                  onAllPaid={handleGroupAllPaid}
                />
              ) : (
                <>
                  <input
                    type="tel"
                    placeholder={
                      c.paymentMethod === 'cash'
                        ? 'Phone Number (for reference)'
                        : 'M-Pesa Phone (07XX / 01XX)'
                    }
                    value={c.phone}
                    onChange={(e) => c.setPhone(e.target.value)}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-amber-500 font-mono"
                  />

                  {c.stkStatusMsg && (
                    <div className="bg-amber-500/10 border border-amber-500/40 text-amber-300 text-[11px] font-bold p-2.5 rounded-xl">
                      {c.stkStatusMsg}
                    </div>
                  )}

                  {c.submitError && (
                    <div className="bg-red-500/10 border border-red-500/40 text-red-400 text-[11px] font-bold p-2.5 rounded-xl">
                      {c.submitError}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={c.submitting}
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
                      ? `Order Now — Pay KES ${effectiveTotal.toLocaleString()} Cash`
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