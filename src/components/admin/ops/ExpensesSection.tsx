import React, { useState } from 'react';
import { adminInsert } from '../../../utils/adminApi';

interface ExpensesSectionProps {
  reportDate: string;
  expenses: any[];
  onRefresh: () => void;
  onNotice: (msg: string) => void;
}

export const ExpensesSection: React.FC<ExpensesSectionProps> = ({
  reportDate,
  expenses,
  onRefresh,
  onNotice,
}) => {
  const [expCategory, setExpCategory] = useState('Meat & Kitchen');
  const [expDesc, setExpDesc] = useState('');
  const [expSupplier, setExpSupplier] = useState('');
  const [expAmount, setExpAmount] = useState('');

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(expAmount);
    if (!expDesc.trim() || !amt || amt <= 0) return;
    try {
      await adminInsert('expenses', {
        expense_date: reportDate,
        category: expCategory,
        description: expDesc.trim(),
        supplier: expSupplier.trim(),
        amount: amt,
      });
      setExpDesc('');
      setExpSupplier('');
      setExpAmount('');
      onRefresh();
      onNotice('Expense logged & subtracted from Net Profit.');
    } catch (err: any) {
      onNotice(`Could not log expense: ${err?.message || 'Server error.'}`);
    }
  };

  return (
    <div className="bg-zinc-950 border border-zinc-800 p-6 rounded-2xl space-y-5">
      <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider">
        🧾 Supplier Invoice &amp; Expense Quick-Log
      </h4>
      <form onSubmit={handleAddExpense} className="grid grid-cols-1 sm:grid-cols-5 gap-3 text-xs">
        <select
          value={expCategory}
          onChange={(e) => setExpCategory(e.target.value)}
          className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-white"
        >
          <option>Meat &amp; Kitchen</option>
          <option>Drinks &amp; Ice</option>
          <option>Gas &amp; Electricity</option>
          <option>DJ &amp; Entertainment</option>
          <option>Staff / Transport</option>
          <option>Other</option>
        </select>
        <input
          type="text"
          placeholder="Description (e.g. 2 bags ice)"
          value={expDesc}
          onChange={(e) => setExpDesc(e.target.value)}
          className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-white"
        />
        <input
          type="text"
          placeholder="Supplier (optional)"
          value={expSupplier}
          onChange={(e) => setExpSupplier(e.target.value)}
          className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-white"
        />
        <input
          type="number"
          placeholder="Amount (KES)"
          value={expAmount}
          onChange={(e) => setExpAmount(e.target.value)}
          className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-white font-mono"
        />
        <button
          type="submit"
          className="bg-amber-500 hover:bg-amber-600 text-black font-bold rounded-xl px-4 py-2.5"
        >
          + Log Expense
        </button>
      </form>

      <div className="space-y-2">
        {expenses.slice(0, 15).map((e) => (
          <div
            key={e.id}
            className="p-3 bg-zinc-900 border border-zinc-800 rounded-xl flex justify-between items-center text-xs"
          >
            <div>
              <p className="font-bold text-white">{e.description}</p>
              <p className="text-[10px] text-zinc-400 font-mono">
                {e.expense_date} • {e.category} {e.supplier ? `• ${e.supplier}` : ''}
              </p>
            </div>
            <span className="font-mono font-bold text-red-400">
              - KES {Number(e.amount).toLocaleString()}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};