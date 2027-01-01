export type StkErrorKind =
  | 'cancelled'
  | 'timeout'
  | 'insufficient'
  | 'wrong_pin'
  | 'invalid_phone'
  | 'offline'
  | 'generic';

export interface StkErrorMeta {
  kind: StkErrorKind;
  title: string;
  hint: string;
  badge: string;
  glowClass: string;
  borderClass: string;
}

export const classifyStkError = (rawMessage?: string): StkErrorMeta => {
  const msg = (rawMessage || '').toLowerCase();

  if (msg.includes('cancel') || msg.includes('abort') || msg.includes('request cancelled')) {
    return {
      kind: 'cancelled',
      title: 'Prompt Cancelled',
      hint: 'No worries — nothing was charged. Ready when you are!',
      badge: 'Cancelled',
      glowClass: 'bg-zinc-500',
      borderClass: 'border-zinc-700',
    };
  }

  if (msg.includes('time') && msg.includes('out') || msg.includes('ds timeout') || msg.includes('expired')) {
    return {
      kind: 'timeout',
      title: 'PIN Prompt Timed Out',
      hint: 'The prompt fell asleep before PIN entry. Unlock your phone and try again.',
      badge: 'Timed Out',
      glowClass: 'bg-amber-500',
      borderClass: 'border-amber-500/40',
    };
  }

  if (msg.includes('insufficient') || msg.includes('balance') || msg.includes('funds') || msg.includes('not enough')) {
    return {
      kind: 'insufficient',
      title: 'Insufficient M-Pesa Balance',
      hint: 'Top up M-Pesa or switch to Pay Cash / another number.',
      badge: 'Low Balance',
      glowClass: 'bg-orange-500',
      borderClass: 'border-orange-500/40',
    };
  }

  if (msg.includes('pin') || msg.includes('wrong') || msg.includes('locked') || msg.includes('attempt')) {
    return {
      kind: 'wrong_pin',
      title: 'M-Pesa PIN Issue',
      hint: 'Double-check your M-Pesa PIN carefully before trying again.',
      badge: 'PIN Error',
      glowClass: 'bg-red-500',
      borderClass: 'border-red-500/40',
    };
  }

  if (msg.includes('phone') || msg.includes('invalid') || msg.includes('msisdn') || msg.includes('number') || msg.includes('subscriber')) {
    return {
      kind: 'invalid_phone',
      title: 'Phone Number Not Reachable',
      hint: 'Use a valid Safaricom number starting with 07XX or 01XX.',
      badge: 'Check Number',
      glowClass: 'bg-sky-500',
      borderClass: 'border-sky-500/40',
    };
  }

  if (msg.includes('offline') || msg.includes('network') || msg.includes('could not confirm') || msg.includes('fetch')) {
    return {
      kind: 'offline',
      title: 'Connection Interrupted',
      hint: 'Order was NOT dispatched. Check your signal or enter your Till code manually.',
      badge: 'Offline',
      glowClass: 'bg-purple-500',
      borderClass: 'border-purple-500/40',
    };
  }

  return {
    kind: 'generic',
    title: 'Payment Not Completed',
    hint: rawMessage || 'The payment did not go through. Please try again or pay via Cash / Till.',
    badge: 'Try Again',
    glowClass: 'bg-amber-600',
    borderClass: 'border-amber-500/40',
  };
};