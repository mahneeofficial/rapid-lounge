import React, { useState } from 'react';
import { GroupSplitPay, type GroupPayState } from '../payments/GroupSplitPay';
import { CheckoutExtrasPanel } from '../payments/CheckoutExtrasPanel';
import { MpesaWaitingAnimation } from '../ui/MpesaWaitingAnimation';
import { resolveTillForZone } from '../../utils/tillConfig';

interface PaymentModalProps {
  resPhone: string;
  totalPayable: number;
  paymentStep: 'prompt' | 'processing' | 'error';
  errorMessage?: string;
  unitBooking?: { unitId: number | string; seats?: number; nights?: number };
  tableRef?: string;
  onCancel: () => void;
  onConfirm: (payerPhone?: string) => void;
  onRetry?: () => void;
  onSplitComplete?: (summary: string, group?: GroupPayState) => void;
}

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000';

export const PaymentModal: React.FC<PaymentModalProps> = ({
  resPhone,
  totalPayable,
  paymentStep,
  errorMessage,
  unitBooking,
  tableRef,
  onCancel,
  onConfirm,
  onRetry,
  onSplitComplete,
}) => {
  const tillInfo = resolveTillForZone(tableRef);
  const [mode, setMode] = useState<'single' | 'split'>('single');
  const [useDifferentPayer, setUseDifferentPayer] = useState(false);
  const [payerPhone, setPayerPhone] = useState('');
  const [extras, setExtras] = useState({
    tipAmount: 0,
    promoCode: null as string | null,
    discountAmount: 0,
    depositPercent: 100 as 50 | 100,
    finalPayable: totalPayable,
  });
  const [manualStatus, setManualStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const effectiveTotal = extras.finalPayable > 0 ? extras.finalPayable : totalPayable;

  const handlePay = () => {
    if (useDifferentPayer && !payerPhone.trim()) {
      alert('Please enter the M-Pesa phone number that will make the payment.');
      return;
    }
    const activePhone = useDifferentPayer ? payerPhone.trim() : resPhone;
    onConfirm(activePhone);
  };

  const handleManualTillSubmit = async (receiptCode: string) => {
    setManualStatus(null);
    try {
      const res = await fetch(`${API_BASE_URL}/api/orders/manual-till`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          receiptCode,
          tableNumber: tableRef || 'VIP Booking',
          customerName: 'VIP Guest',
          phone: useDifferentPayer && payerPhone.trim() ? payerPhone.trim() : resPhone,
          unitBooking,
          promoCode: extras.promoCode,
          tipAmount: extras.tipAmount,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        setManualStatus({
          type: 'err',
          text: data?.error || 'Could not submit manual till receipt.',
        });
        return;
      }
      const verifiedTotal = Number(data.total || effectiveTotal);
      const summary = `Manual Till ${tillInfo.tillNumber} [${receiptCode}] — KES ${verifiedTotal.toLocaleString()} (Ref: ${data.ticketCode}) • ${tillInfo.verifyInstruction}.`;
      if (onSplitComplete) {
        onSplitComplete(summary);
      } else {
        setManualStatus({ type: 'ok', text: summary });
      }
    } catch {
      setManualStatus({ type: 'err', text: 'Payment server offline. Please try again.' });
    }
  };

  const handleGroupAllPaid = (group: GroupPayState) => {
    const breakdown = group.contributors
      .map(
        (c) =>
          `${c.name} (${c.maskedPhone}): KES ${c.amount.toLocaleString()}${
            c.receiptNumber ? ` [${c.receiptNumber}]` : ''
          }`
      )
      .join(' | ');
    const summary = `Group Split ${group.groupId} Paid — KES ${group.totalAmount.toLocaleString()} (${breakdown})`;
    if (onSplitComplete) {
      onSplitComplete(summary, group);
    } else {
      onCancel();
    }
  };

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 z-50">
      <div className="bg-zinc-900 border border-zinc-800 rounded-3xl p-6 sm:p-8 max-w-md w-full space-y-5 shadow-2xl relative text-center max-h-[90vh] overflow-y-auto">
        {paymentStep === 'prompt' && (
          <>
            <div className="w-14 h-14 bg-amber-500/10 border border-amber-500/30 rounded-2xl flex items-center justify-center mx-auto text-amber-500 text-xl font-bold">
              KSh
            </div>

            <div className="space-y-1">
              <h3 className="text-xl sm:text-2xl font-serif font-extrabold text-white">
                Confirm M-Pesa Payment
              </h3>
              <p className="text-zinc-400 text-sm">
                Total Amount:{' '}
                <span className="text-amber-400 font-semibold font-mono">
                  KES {effectiveTotal.toLocaleString()}
                </span>
              </p>
              <p className="text-[10px] font-mono text-zinc-500">
                Zone: {tillInfo.zoneLabel} • Till {tillInfo.tillNumber}
              </p>
              {(extras.depositPercent === 50 || extras.discountAmount > 0 || extras.tipAmount > 0) && (
                <p className="text-[10px] font-mono text-zinc-400">
                  Base KES {totalPayable.toLocaleString()}
                  {extras.discountAmount > 0 ? ` − KES ${extras.discountAmount.toLocaleString()} (${extras.promoCode})` : ''}
                  {extras.tipAmount > 0 ? ` + KES ${extras.tipAmount.toLocaleString()} tip` : ''}
                  {extras.depositPercent === 50 ? ' • 50% Deposit' : ''}
                </p>
              )}
            </div>

            <div className="text-left">
              <CheckoutExtrasPanel
                subtotal={totalPayable}
                allowDeposit={true}
                onExtrasChange={setExtras}
                onManualTillSubmit={handleManualTillSubmit}
              />
            </div>

            {manualStatus && (
              <div
                className={`text-[11px] font-bold p-2.5 rounded-xl border ${
                  manualStatus.type === 'ok'
                    ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-400'
                    : 'bg-red-500/10 border-red-500/40 text-red-400'
                }`}
              >
                {manualStatus.text}
              </div>
            )}

            {/* Single vs Split Bill Switcher */}
            <div className="grid grid-cols-2 gap-1.5 bg-zinc-950 p-1 rounded-xl border border-zinc-800 text-xs font-bold">
              <button
                type="button"
                onClick={() => setMode('single')}
                className={`py-2 rounded-lg transition ${
                  mode === 'single'
                    ? 'bg-amber-500 text-black'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                Single / Friend
              </button>
              <button
                type="button"
                onClick={() => setMode('split')}
                className={`py-2 rounded-lg transition ${
                  mode === 'split'
                    ? 'bg-amber-500 text-black'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                Split Bill
              </button>
            </div>

            {mode === 'single' ? (
              <>
                <div className="bg-zinc-950 border border-zinc-800/80 rounded-2xl p-4 text-left space-y-3">
                  <label className="flex items-center space-x-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={useDifferentPayer}
                      onChange={(e) => setUseDifferentPayer(e.target.checked)}
                      className="w-4 h-4 rounded border-zinc-700 text-amber-500 focus:ring-amber-500 bg-zinc-900"
                    />
                    <span className="text-xs text-zinc-300 font-medium">
                      Pay with a different M-Pesa number (e.g. friend or parent)
                    </span>
                  </label>

                  {useDifferentPayer ? (
                    <div className="space-y-1">
                      <label className="text-xs text-zinc-400">
                        Payer&apos;s Safaricom Number (07XX or 011X)
                      </label>
                      <input
                        type="tel"
                        placeholder="e.g. 0712345678"
                        value={payerPhone}
                        onChange={(e) => setPayerPhone(e.target.value)}
                        className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-3 py-2 text-sm text-white font-mono focus:outline-none focus:border-amber-500"
                      />
                    </div>
                  ) : (
                    <p className="text-xs text-zinc-400">
                      Prompt will be sent to:{' '}
                      <span className="text-amber-400 font-mono font-semibold">{resPhone}</span>
                    </p>
                  )}
                </div>

                <div className="pt-1 space-y-2.5">
                  <button
                    onClick={handlePay}
                    className="w-full bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-black font-bold py-3.5 rounded-xl transition shadow-lg shadow-amber-500/10 text-sm"
                  >
                    Send M-Pesa Prompt (Till {tillInfo.tillNumber})
                  </button>
                  <button
                    onClick={onCancel}
                    className="w-full bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs py-2.5 rounded-xl transition"
                  >
                    Cancel
                  </button>
                </div>
              </>
            ) : (
              <div className="space-y-3 text-left">
                <GroupSplitPay
                  totalAmount={effectiveTotal}
                  unitBooking={unitBooking}
                  tableRef={tableRef}
                  onAllPaid={handleGroupAllPaid}
                />
                <button
                  onClick={onCancel}
                  className="w-full bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs py-2.5 rounded-xl transition"
                >
                  Close
                </button>
              </div>
            )}
          </>
        )}

        {paymentStep === 'processing' && (
          <div className="py-2">
            <MpesaWaitingAnimation
              amount={effectiveTotal}
              tillNumber={tillInfo.tillNumber}
              statusText="Waiting for M-Pesa PIN Entry..."
            />
          </div>
        )}

        {paymentStep === 'error' && (
          <div className="py-6 space-y-6">
            <div className="w-16 h-16 bg-red-500/10 border border-red-500/30 rounded-2xl flex items-center justify-center mx-auto text-red-500 text-3xl font-bold">
              ✕
            </div>
            <div className="space-y-2">
              <h4 className="text-xl font-bold text-white">Payment Unsuccessful</h4>
              <p className="text-xs text-red-400 bg-red-950/50 border border-red-900/50 rounded-xl p-3 text-center">
                {errorMessage || 'Transaction was declined or cancelled.'}
              </p>
            </div>
            <div className="space-y-3 pt-2">
              <button
                onClick={onRetry || onCancel}
                className="w-full bg-amber-500 hover:bg-amber-600 text-black font-bold py-3 rounded-xl transition text-sm"
              >
                Try Again
              </button>
              <button
                onClick={onCancel}
                className="w-full bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs py-2.5 rounded-xl transition"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};