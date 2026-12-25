import React, { useMemo } from 'react';

interface ZReportSectionProps {
  reportDate: string;
  setReportDate: (date: string) => void;
  orders: any[];
  reservations: any[];
  expenses: any[];
}

export const ZReportSection: React.FC<ZReportSectionProps> = ({
  reportDate,
  setReportDate,
  orders,
  reservations,
  expenses,
}) => {
  const zTotals = useMemo(() => {
    let mpesaOrders = 0;
    let cashOrders = 0;
    let pendingOrders = 0;

    orders.forEach((o) => {
      const amt = Number(o.total_amount || 0);
      const st = String(o.status || '').toUpperCase();
      if (st.includes('CASH')) cashOrders += amt;
      else if (st.includes('PAID')) mpesaOrders += amt;
      else pendingOrders += amt;
    });

    const bookingRev = reservations
      .filter((r) => r.status !== 'Cancelled')
      .reduce((sum, r) => sum + Number(r.total_amount || 0), 0);

    const totalExpenses = expenses
      .filter((e) => e.expense_date === reportDate)
      .reduce((sum, e) => sum + Number(e.amount || 0), 0);

    const grossRevenue = mpesaOrders + cashOrders + bookingRev;
    return {
      mpesaOrders,
      cashOrders,
      pendingOrders,
      bookingRev,
      totalExpenses,
      grossRevenue,
      netProfit: grossRevenue - totalExpenses,
    };
  }, [orders, reservations, expenses, reportDate]);

  const handleExportZReport = () => {
    const lines = [
      'Metric,Amount (KES)',
      `Report Date,${reportDate}`,
      `M-Pesa Bar Orders,${zTotals.mpesaOrders}`,
      `Cash Bar Orders,${zTotals.cashOrders}`,
      `VIP & Room Bookings,${zTotals.bookingRev}`,
      `Pending/Unpaid Orders,${zTotals.pendingOrders}`,
      `Gross Revenue,${zTotals.grossRevenue}`,
      `Today's Expenses,${zTotals.totalExpenses}`,
      `Estimated Net Profit,${zTotals.netProfit}`,
    ];
    const link = document.createElement('a');
    link.href = 'data:text/csv;charset=utf-8,' + encodeURIComponent(lines.join('\n'));
    link.download = `Rapid_Lounge_ZReport_${reportDate}.csv`;
    link.click();
  };

  return (
    <div className="bg-zinc-950 border border-zinc-800 p-6 rounded-2xl space-y-5">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
        <div>
          <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider">
            📊 1-Click End-of-Night Z-Report
          </h4>
          <p className="text-[11px] text-zinc-400 mt-0.5">
            Live breakdown of M-Pesa Till, Cash orders, VIP bookings, expenses, and estimated net profit.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="date"
            value={reportDate}
            onChange={(e) => setReportDate(e.target.value)}
            className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white font-mono"
          />
          <button
            onClick={handleExportZReport}
            className="bg-amber-500 hover:bg-amber-600 text-black font-bold px-4 py-2 rounded-xl text-xs"
          >
            ⬇️ Download CSV
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
        <div className="bg-emerald-500/10 border border-emerald-500/30 p-4 rounded-xl">
          <p className="text-[10px] font-mono text-emerald-400 uppercase">M-Pesa Orders</p>
          <p className="text-lg font-black text-emerald-300 font-mono">
            KES {zTotals.mpesaOrders.toLocaleString()}
          </p>
        </div>
        <div className="bg-amber-500/10 border border-amber-500/30 p-4 rounded-xl">
          <p className="text-[10px] font-mono text-amber-400 uppercase">Cash Orders</p>
          <p className="text-lg font-black text-amber-300 font-mono">
            KES {zTotals.cashOrders.toLocaleString()}
          </p>
        </div>
        <div className="bg-zinc-900 border border-zinc-800 p-4 rounded-xl">
          <p className="text-[10px] font-mono text-zinc-400 uppercase">VIP &amp; Room Bookings</p>
          <p className="text-lg font-black text-white font-mono">
            KES {zTotals.bookingRev.toLocaleString()}
          </p>
        </div>
        <div className="bg-red-500/10 border border-red-500/30 p-4 rounded-xl">
          <p className="text-[10px] font-mono text-red-400 uppercase">Pending / Unpaid</p>
          <p className="text-lg font-black text-red-300 font-mono">
            KES {zTotals.pendingOrders.toLocaleString()}
          </p>
        </div>
        <div className="bg-zinc-900 border border-zinc-800 p-4 rounded-xl">
          <p className="text-[10px] font-mono text-zinc-400 uppercase">Expenses ({reportDate})</p>
          <p className="text-lg font-black text-red-400 font-mono">
            - KES {zTotals.totalExpenses.toLocaleString()}
          </p>
        </div>
        <div className="bg-amber-500 text-black p-4 rounded-xl">
          <p className="text-[10px] font-mono font-bold uppercase opacity-80">Net Profit</p>
          <p className="text-lg font-black font-mono">
            KES {zTotals.netProfit.toLocaleString()}
          </p>
        </div>
      </div>
    </div>
  );
};