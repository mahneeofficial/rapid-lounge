import React, { useState } from 'react';
import { adminInsert, adminUpdate } from '../../../utils/adminApi';

interface DepositsSectionProps {
  todayStr: string;
  deposits: any[];
  onRefresh: () => void;
  onNotice: (msg: string) => void;
}

export const DepositsSection: React.FC<DepositsSectionProps> = ({
  todayStr,
  deposits,
  onRefresh,
  onNotice,
}) => {
  const [depName, setDepName] = useState('');
  const [depPhone, setDepPhone] = useState('');
  const [depTable, setDepTable] = useState('');
  const [depDate, setDepDate] = useState(todayStr);
  const [depTotal, setDepTotal] = useState('');
  const [depPaid, setDepPaid] = useState('');

  const handleAddDeposit = async (e: React.FormEvent) => {
    e.preventDefault();
    const total = parseFloat(depTotal) || 0;
    const paid = parseFloat(depPaid) || 0;
    if (!depName.trim() || !depPhone.trim() || total <= 0) return;

    try {
      await adminInsert('vip_deposits', {
        customer_name: depName.trim(),
        phone: depPhone.trim(),
        table_or_event: depTable.trim() || 'VIP Booth',
        event_date: depDate,
        total_agreed: total,
        deposit_paid: paid,
        status: paid >= total ? 'Settled' : 'Partial',
      });
      setDepName('');
      setDepPhone('');
      setDepTable('');
      setDepTotal('');
      setDepPaid('');
      onRefresh();
      onNotice('VIP deposit recorded.');
    } catch (err: any) {
      onNotice(`Could not save deposit: ${err?.message || 'Server error.'}`);
    }
  };

  const handleSettleDeposit = async (row: any) => {
    try {
      await adminUpdate('vip_deposits', row.id, {
        deposit_paid: row.total_agreed,
        status: 'Settled',
      });
      onRefresh();
    } catch (err: any) {
      onNotice(`Could not settle deposit: ${err?.message || 'Server error.'}`);
    }
  };

  return (
    <div className="bg-zinc-950 border border-zinc-800 p-6 rounded-2xl space-y-5">
      <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider">
        💰 VIP Deposit &amp; Balance Tracker
      </h4>
      <form onSubmit={handleAddDeposit} className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <input
          type="text"
          placeholder="Customer / Group Name"
          value={depName}
          onChange={(e) => setDepName(e.target.value)}
          className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-white"
        />
        <input
          type="tel"
          placeholder="Phone Number"
          value={depPhone}
          onChange={(e) => setDepPhone(e.target.value)}
          className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-white font-mono"
        />
        <input
          type="text"
          placeholder="Table / Event (e.g. VIP-A1 Birthday)"
          value={depTable}
          onChange={(e) => setDepTable(e.target.value)}
          className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-white"
        />
        <input
          type="date"
          value={depDate}
          onChange={(e) => setDepDate(e.target.value)}
          className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-white font-mono"
        />
        <input
          type="number"
          placeholder="Total Agreed (KES)"
          value={depTotal}
          onChange={(e) => setDepTotal(e.target.value)}
          className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-white font-mono"
        />
        <div className="flex gap-2">
          <input
            type="number"
            placeholder="Deposit Paid"
            value={depPaid}
            onChange={(e) => setDepPaid(e.target.value)}
            className="flex-1 bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-white font-mono"
          />
          <button
            type="submit"
            className="bg-amber-500 hover:bg-amber-600 text-black font-bold px-4 rounded-xl"
          >
            Save
          </button>
        </div>
      </form>

      <div className="space-y-2">
        {deposits.map((row) => {
          const balance = Math.max(0, Number(row.total_agreed) - Number(row.deposit_paid));
          return (
            <div
              key={row.id}
              className="p-3.5 bg-zinc-900 border border-zinc-800 rounded-xl flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 text-xs"
            >
              <div>
                <p className="font-bold text-white">
                  {row.customer_name} — {row.table_or_event}
                </p>
                <p className="text-[10px] text-zinc-400 font-mono">
                  {row.phone} • Event: {row.event_date}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-mono text-[11px] text-amber-400">
                  Balance: <strong>KES {balance.toLocaleString()}</strong>
                </span>
                {balance > 0 ? (
                  <button
                    onClick={() => handleSettleDeposit(row)}
                    className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-black font-bold text-[11px]"
                  >
                    Mark Settled
                  </button>
                ) : (
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-500/20 text-emerald-400 text-[10px] font-bold">
                    ✓ Paid in Full
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};