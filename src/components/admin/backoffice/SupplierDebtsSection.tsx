import React, { useState } from 'react';
import { adminInsert, adminUpdate } from '../../../utils/adminApi';

interface SupplierDebtsSectionProps {
  debts: any[];
  onRefresh: () => void;
  onFlash: (msg: string) => void;
}

export const SupplierDebtsSection: React.FC<SupplierDebtsSectionProps> = ({
  debts,
  onRefresh,
  onFlash,
}) => {
  const [dSupplier, setDSupplier] = useState('');
  const [dItem, setDItem] = useState('');
  const [dTotal, setDTotal] = useState('');
  const [dPaid, setDPaid] = useState('');
  const [dDue, setDDue] = useState('');

  const handleAddDebt = async (e: React.FormEvent) => {
    e.preventDefault();
    const total = Number(dTotal) || 0;
    const paid = Number(dPaid) || 0;
    if (!dSupplier.trim() || !dItem.trim() || total <= 0) return;

    const status = paid >= total ? 'Settled' : paid > 0 ? 'Partial' : 'Unpaid';
    try {
      await adminInsert('supplier_debts', {
        supplier_name: dSupplier.trim(),
        item_description: dItem.trim(),
        total_owed: total,
        amount_paid: paid,
        due_date: dDue || null,
        status,
      });
      setDSupplier('');
      setDItem('');
      setDTotal('');
      setDPaid('');
      setDDue('');
      onRefresh();
      onFlash('Supplier debt logged.');
    } catch (err: any) {
      onFlash(`Could not save supplier debt: ${err?.message || 'Server error.'}`);
    }
  };

  const handleSettleDebt = async (row: any) => {
    try {
      await adminUpdate('supplier_debts', row.id, {
        amount_paid: row.total_owed,
        status: 'Settled',
      });
      onRefresh();
    } catch (err: any) {
      onFlash(`Could not settle supplier debt: ${err?.message || 'Server error.'}`);
    }
  };

  return (
    <div className="bg-zinc-950 border border-zinc-800 p-6 rounded-2xl space-y-5">
      <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider">
        📒 Supplier Debt / Credit (&quot;Deni&quot;) Tracker
      </h4>

      <form onSubmit={handleAddDebt} className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <input
          type="text"
          placeholder="Supplier Name"
          value={dSupplier}
          onChange={(e) => setDSupplier(e.target.value)}
          className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-white"
        />
        <input
          type="text"
          placeholder="Items (e.g. 20 Crates Tusker)"
          value={dItem}
          onChange={(e) => setDItem(e.target.value)}
          className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-white"
        />
        <input
          type="number"
          placeholder="Total Owed (KES)"
          value={dTotal}
          onChange={(e) => setDTotal(e.target.value)}
          className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-white font-mono"
        />
        <input
          type="number"
          placeholder="Amount Paid So Far"
          value={dPaid}
          onChange={(e) => setDPaid(e.target.value)}
          className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-white font-mono"
        />
        <input
          type="date"
          value={dDue}
          onChange={(e) => setDDue(e.target.value)}
          className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-white font-mono"
        />
        <button
          type="submit"
          className="bg-amber-500 hover:bg-amber-600 text-black font-bold rounded-xl px-4 py-2.5"
        >
          + Log Deni
        </button>
      </form>

      <div className="space-y-2">
        {debts.map((row) => {
          const bal = Math.max(0, Number(row.total_owed) - Number(row.amount_paid));
          return (
            <div
              key={row.id}
              className="p-3.5 bg-zinc-900 border border-zinc-800 rounded-xl flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 text-xs"
            >
              <div>
                <p className="font-bold text-white">
                  {row.supplier_name} — {row.item_description}
                </p>
                <p className="text-[10px] text-zinc-400 font-mono">
                  Total: KES {Number(row.total_owed).toLocaleString()} • Paid: KES{' '}
                  {Number(row.amount_paid).toLocaleString()}
                  {row.due_date ? ` • Due: ${row.due_date}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className={`font-mono font-bold ${bal > 0 ? 'text-red-400' : 'text-emerald-400'}`}>
                  {bal > 0 ? `Bal: KES ${bal.toLocaleString()}` : 'Settled ✓'}
                </span>
                {bal > 0 && (
                  <button
                    onClick={() => handleSettleDebt(row)}
                    className="px-3 py-1.5 rounded-lg bg-emerald-500 text-black font-bold text-[10px]"
                  >
                    Mark Paid
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};