import React, { useState } from 'react';
import { emitCustomerNotification } from '../notifications/notificationCatalog';
import { resolveTillForZone } from '../../utils/tillConfig';
import { useAppLanguage } from '../../utils/i18n';

interface CheckoutExtrasPanelProps {
  subtotal: number;
  allowDeposit?: boolean;
  tillNumber?: string;
  onExtrasChange: (extras: {
    tipAmount: number;
    promoCode: string | null;
    discountAmount: number;
    depositPercent: 50 | 100;
    finalPayable: number;
  }) => void;
  onManualTillSubmit?: (receiptCode: string) => Promise<void> | void;
}

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000').replace(/\/$/, '');

export const CheckoutExtrasPanel: React.FC<CheckoutExtrasPanelProps> = ({
  subtotal,
  allowDeposit = false,
  tillNumber,
  onExtrasChange,
  onManualTillSubmit,
}) => {
  const { t } = useAppLanguage();
  const activeTill = tillNumber || resolveTillForZone().tillNumber;
  const [tipMode, setTipMode] = useState<'none' | '50' | '100' | '200' | '5%' | '10%'>('none');
  const [promoInput, setPromoInput] = useState('');
  const [appliedPromo, setAppliedPromo] = useState<{ code: string; percent: number } | null>(null);
  const [promoMsg, setPromoMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [depositPercent, setDepositPercent] = useState<50 | 100>(100);
  const [showManualTill, setShowManualTill] = useState(false);
  const [receiptCode, setReceiptCode] = useState('');
  const [submittingTill, setSubmittingTill] = useState(false);

  const computeTotals = (
    nextTipMode: typeof tipMode,
    nextPromo: typeof appliedPromo,
    nextDeposit: 50 | 100
  ) => {
    const discountAmount = nextPromo ? Math.round((subtotal * nextPromo.percent) / 100) : 0;
    const discounted = Math.max(0, subtotal - discountAmount);
    const tipAmount =
      nextTipMode === '50'
        ? 50
        : nextTipMode === '100'
        ? 100
        : nextTipMode === '200'
        ? 200
        : nextTipMode === '5%'
        ? Math.round(discounted * 0.05)
        : nextTipMode === '10%'
        ? Math.round(discounted * 0.1)
        : 0;
    const fullWithTip = discounted + tipAmount;
    const finalPayable = nextDeposit === 50 ? Math.ceil(fullWithTip / 2) : fullWithTip;
    return { tipAmount, discountAmount, finalPayable };
  };

  const emit = (
    nextTipMode: typeof tipMode,
    nextPromo: typeof appliedPromo,
    nextDeposit: 50 | 100
  ) => {
    const { tipAmount, discountAmount, finalPayable } = computeTotals(
      nextTipMode,
      nextPromo,
      nextDeposit
    );
    onExtrasChange({
      tipAmount,
      promoCode: nextPromo?.code || null,
      discountAmount,
      depositPercent: nextDeposit,
      finalPayable,
    });
  };

  const handleTipClick = (next: typeof tipMode) => {
    setTipMode(next);
    emit(next, appliedPromo, depositPercent);
  };

  const handleDepositClick = (next: 50 | 100) => {
    setDepositPercent(next);
    emit(tipMode, appliedPromo, next);
  };

  const applyPromo = async () => {
    const clean = promoInput.trim().toUpperCase();
    if (!clean) return;
    setPromoMsg(null);
    try {
      const res = await fetch(`${API_BASE_URL}/api/promo/validate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: clean }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        setAppliedPromo(null);
        setPromoMsg({ type: 'err', text: data?.error || t('promoInvalid', 'Invalid promo code.') });
        emit(tipMode, null, depositPercent);
        return;
      }
      const nextPromo = { code: data.code, percent: Number(data.discountPercent) };
      const savedAmount = Math.round((subtotal * nextPromo.percent) / 100);
      setAppliedPromo(nextPromo);
      setPromoMsg({ type: 'ok', text: `${nextPromo.code} applied (-${nextPromo.percent}%)` });
      emitCustomerNotification(
        'promo_code_applied',
        `${nextPromo.code} applied (-${nextPromo.percent}%). You saved KES ${savedAmount.toLocaleString()}!`
      );
      emit(tipMode, nextPromo, depositPercent);
    } catch {
      setPromoMsg({
        type: 'err',
        text: t('promoVerifyError', 'Could not verify promo code right now.'),
      });
    }
  };

  const handleTillSubmit = async () => {
    const cleanCode = receiptCode.trim().toUpperCase();
    if (!onManualTillSubmit || cleanCode.length < 8) return;
    setSubmittingTill(true);
    try {
      await onManualTillSubmit(cleanCode);
      emitCustomerNotification(
        'manual_till_submitted',
        `Receipt ${cleanCode} received — our staff will verify it shortly.`
      );
      setReceiptCode('');
      setShowManualTill(false);
    } finally {
      setSubmittingTill(false);
    }
  };

  return (
    <div className="bg-zinc-950/70 border border-zinc-800 rounded-2xl p-3 space-y-3 text-xs">
      {/* Tip Toggle */}
      <div className="space-y-1.5">
        <p className="text-[10px] font-mono uppercase text-zinc-400 font-bold">
          {t('checkoutTipLabel', 'Add Waiter / Bartender Tip (Optional)')}
        </p>
        <div className="grid grid-cols-6 gap-1">
          {(['none', '50', '100', '200', '5%', '10%'] as const).map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => handleTipClick(opt)}
              className={`py-1.5 rounded-lg text-[10px] font-bold border transition ${
                tipMode === opt
                  ? 'bg-amber-500 text-black border-amber-500'
                  : 'bg-zinc-900 text-zinc-400 border-zinc-800 hover:text-white'
              }`}
            >
              {opt === 'none' ? '0' : opt.includes('%') ? opt : `+${opt}`}
            </button>
          ))}
        </div>
      </div>

      {/* Deposit Option (for VIP Bookings) */}
      {allowDeposit && (
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => handleDepositClick(100)}
            className={`py-1.5 rounded-lg text-[10px] font-bold border transition ${
              depositPercent === 100
                ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/50'
                : 'bg-zinc-900 text-zinc-400 border-zinc-800'
            }`}
          >
            {t('checkoutPayFull', 'Pay Full 100%')}
          </button>
          <button
            type="button"
            onClick={() => handleDepositClick(50)}
            className={`py-1.5 rounded-lg text-[10px] font-bold border transition ${
              depositPercent === 50
                ? 'bg-amber-500/20 text-amber-400 border-amber-500/50'
                : 'bg-zinc-900 text-zinc-400 border-zinc-800'
            }`}
          >
            {t('checkoutDeposit50', '50% Deposit Now')}
          </button>
        </div>
      )}

      {/* Promo Code */}
      <div className="space-y-1">
        <div className="flex gap-1.5">
          <input
            type="text"
            placeholder={t('checkoutPromoPlaceholder', 'Promo code (e.g. RAPID10)')}
            value={promoInput}
            onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
            className="flex-1 bg-zinc-900 border border-zinc-800 rounded-lg px-2.5 py-1.5 text-[11px] font-mono text-white"
          />
          <button
            type="button"
            onClick={applyPromo}
            className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-amber-400 font-bold text-[10px]"
          >
            {t('checkoutApplyBtn', 'Apply')}
          </button>
        </div>
        {promoMsg && (
          <p className={`text-[10px] font-mono ${promoMsg.type === 'ok' ? 'text-emerald-400' : 'text-red-400'}`}>
            {promoMsg.text}
          </p>
        )}
      </div>

      {/* Manual Till Fallback */}
      {onManualTillSubmit && (
        <div className="pt-1 border-t border-zinc-800/80">
          <button
            type="button"
            onClick={() => setShowManualTill((v) => !v)}
            className="text-[10px] text-amber-400 hover:text-amber-300 underline font-mono"
          >
            {showManualTill
              ? t('checkoutHideManualTill', 'Hide manual till receipt')
              : `${t('checkoutAlreadyPaidTill', 'Already paid via Till')} ${activeTill}? ${t('checkoutEnterSmsCode', 'Enter SMS code')}`}
          </button>
          {showManualTill && (
            <div className="flex gap-1.5 mt-2">
              <input
                type="text"
                placeholder="e.g. UA82K19X0P"
                value={receiptCode}
                onChange={(e) => setReceiptCode(e.target.value.toUpperCase())}
                className="flex-1 bg-zinc-900 border border-zinc-800 rounded-lg px-2.5 py-1.5 text-[11px] font-mono text-white"
              />
              <button
                type="button"
                disabled={submittingTill || receiptCode.trim().length < 8}
                onClick={handleTillSubmit}
                className="px-3 py-1.5 rounded-lg bg-emerald-500 disabled:opacity-50 text-black font-bold text-[10px]"
              >
                {submittingTill ? t('checkoutSending', 'Sending...') : t('checkoutVerifyBtn', 'Verify')}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};