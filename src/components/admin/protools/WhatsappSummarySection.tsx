import React, { useMemo } from 'react';

const OWNER_WHATSAPP = '254788652156';

interface WhatsappSummarySectionProps {
  todayStr: string;
  orders: any[];
  reservations: any[];
  expenses: any[];
}

export const WhatsappSummarySection: React.FC<WhatsappSummarySectionProps> = ({
  todayStr,
  orders,
  reservations,
  expenses,
}) => {
  const summaryStats = useMemo(() => {
    let mpesa = 0;
    let cash = 0;
    orders.forEach((o) => {
      const amt = Number(o.total_amount || 0);
      const st = String(o.status || '').toUpperCase();
      if (st.includes('CASH')) cash += amt;
      else if (st.includes('PAID')) mpesa += amt;
    });
    const bookings = reservations.reduce((s, r) => s + Number(r.total_amount || 0), 0);
    const expTotal = expenses.reduce((s, e) => s + Number(e.amount || 0), 0);
    const gross = mpesa + cash + bookings;
    return { mpesa, cash, bookings, expTotal, gross, net: gross - expTotal };
  }, [orders, reservations, expenses]);

  const whatsappSummaryText = [
    `*RAPID LOUNGE VOI — DAILY SUMMARY (${todayStr})*`,
    `M-Pesa Bar Orders: KES ${summaryStats.mpesa.toLocaleString()}`,
    `Cash Bar Orders: KES ${summaryStats.cash.toLocaleString()}`,
    `VIP / Room Bookings: KES ${summaryStats.bookings.toLocaleString()}`,
    `Gross Revenue: KES ${summaryStats.gross.toLocaleString()}`,
    `Today's Expenses: -KES ${summaryStats.expTotal.toLocaleString()}`,
    `*Net Profit: KES ${summaryStats.net.toLocaleString()}*`,
  ].join('\n');

  return (
    <div className="bg-zinc-950 border border-zinc-800 p-6 rounded-2xl space-y-4">
      <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider">
        Automated Daily Summary to Owner&apos;s WhatsApp
      </h4>
      <pre className="bg-zinc-900 border border-zinc-800 p-4 rounded-xl text-xs font-mono text-zinc-200 whitespace-pre-wrap">
        {whatsappSummaryText}
      </pre>
      <a
        href={`https://wa.me/${OWNER_WHATSAPP}?text=${encodeURIComponent(whatsappSummaryText)}`}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-2 bg-emerald-500 hover:bg-emerald-600 text-black font-extrabold px-5 py-3 rounded-xl text-xs transition"
      >
        Send Summary to Owner WhatsApp (0788652156)
      </a>
    </div>
  );
};