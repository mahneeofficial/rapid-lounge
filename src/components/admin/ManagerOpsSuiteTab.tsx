import React, { useState, useEffect, useMemo } from 'react';
import { supabase } from '../../supabaseClient';

type OpsSubTab = 'zreport' | 'lowstock' | 'checklist' | 'deposits' | 'blacklist' | 'expenses';

const DEFAULT_OPENING_ITEMS = [
  'Count cash float at reception/counter',
  'Verify M-Pesa Till 1815773 test notification',
  'Check bar & kitchen fridge temperatures',
  'Confirm nyama choma & ice stock levels',
  'Test DJ deck sound & Wi-Fi',
];

const DEFAULT_CLOSING_ITEMS = [
  'Reconcile M-Pesa Till total vs orders log',
  'Collect & count all waiter cash handovers',
  'Lock liquor store & verify high-value bottles',
  'Log any kitchen waste / spoilage',
  'Lock all doors & set alarm',
];

export const ManagerOpsSuiteTab: React.FC = () => {
  const [subTab, setSubTab] = useState<OpsSubTab>('zreport');
  const todayStr = new Date().toISOString().slice(0, 10);
  const [reportDate, setReportDate] = useState(todayStr);
  const [statusMsg, setStatusMsg] = useState('');

  // Shared Supabase Data
  const [orders, setOrders] = useState<any[]>([]);
  const [reservations, setReservations] = useState<any[]>([]);
  const [menuItems, setMenuItems] = useState<any[]>([]);
  const [expenses, setExpenses] = useState<any[]>([]);
  const [checklists, setChecklists] = useState<any[]>([]);
  const [blockedPhones, setBlockedPhones] = useState<any[]>([]);
  const [deposits, setDeposits] = useState<any[]>([]);

  // Expense Form
  const [expCategory, setExpCategory] = useState('Meat & Kitchen');
  const [expDesc, setExpDesc] = useState('');
  const [expSupplier, setExpSupplier] = useState('');
  const [expAmount, setExpAmount] = useState('');

  // Checklist Form
  const [shiftType, setShiftType] = useState<'opening' | 'closing'>('closing');
  const [managerName, setManagerName] = useState('Manager');
  const [shiftNotes, setShiftNotes] = useState('');
  const [checkedItems, setCheckedItems] = useState<string[]>([]);

  // Blocked Phone Form
  const [blockPhone, setBlockPhone] = useState('');
  const [blockReason, setBlockReason] = useState('');

  // VIP Deposit Form
  const [depName, setDepName] = useState('');
  const [depPhone, setDepPhone] = useState('');
  const [depTable, setDepTable] = useState('');
  const [depDate, setDepDate] = useState(todayStr);
  const [depTotal, setDepTotal] = useState('');
  const [depPaid, setDepPaid] = useState('');

  useEffect(() => {
    fetchAll();
  }, [reportDate]);

  const showNotice = (msg: string) => {
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg(''), 3500);
  };

  const fetchAll = async () => {
    const [o, r, m, e, c, b, d] = await Promise.all([
      supabase.from('orders').select('*').order('id', { ascending: false }),
      supabase.from('reservations').select('*').order('id', { ascending: false }),
      supabase.from('menu_items').select('*').order('stock_quantity', { ascending: true }),
      supabase.from('expenses').select('*').order('id', { ascending: false }),
      supabase.from('shift_checklists').select('*').order('id', { ascending: false }).limit(15),
      supabase.from('blocked_phones').select('*').order('id', { ascending: false }),
      supabase.from('vip_deposits').select('*').order('id', { ascending: false }),
    ]);

    if (o.data) setOrders(o.data);
    if (r.data) setReservations(r.data);
    if (m.data) setMenuItems(m.data);
    if (e.data) setExpenses(e.data);
    if (c.data) setChecklists(c.data);
    if (b.data) setBlockedPhones(b.data);
    if (d.data) setDeposits(d.data);
  };

  // Z-Report Calculations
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

  // Low Stock List
  const lowStockItems = menuItems.filter((i) => Number(i.stock_quantity ?? 50) <= 10);

  const handleCopySupplierOrder = async () => {
    if (lowStockItems.length === 0) return;
    const msg = [
      `*RAPID LOUNGE VOI — RESTOCK ORDER (${todayStr})*`,
      ...lowStockItems.map(
        (item) => `• ${item.name} (Current: ${item.stock_quantity ?? 0}) — Please supply: ___`
      ),
    ].join('\n');
    try {
      await navigator.clipboard.writeText(msg);
      showNotice('Restock order copied! Paste directly into supplier WhatsApp.');
    } catch {
      showNotice('Could not copy automatically. Select text manually.');
    }
  };

  // Expense Quick-Log
  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(expAmount);
    if (!expDesc.trim() || !amt || amt <= 0) return;
    const { error } = await supabase.from('expenses').insert([
      {
        expense_date: reportDate,
        category: expCategory,
        description: expDesc.trim(),
        supplier: expSupplier.trim(),
        amount: amt,
      },
    ]);
    if (!error) {
      setExpDesc('');
      setExpSupplier('');
      setExpAmount('');
      fetchAll();
      showNotice('Expense logged & subtracted from Net Profit.');
    }
  };

  // Checklist Save
  const activeChecklistTemplate =
    shiftType === 'opening' ? DEFAULT_OPENING_ITEMS : DEFAULT_CLOSING_ITEMS;

  const toggleChecklistItem = (text: string) => {
    setCheckedItems((prev) =>
      prev.includes(text) ? prev.filter((i) => i !== text) : [...prev, text]
    );
  };

  const handleSaveChecklist = async () => {
    const payload = activeChecklistTemplate.map((label) => ({
      label,
      done: checkedItems.includes(label),
    }));
    const { error } = await supabase.from('shift_checklists').insert([
      {
        shift_date: todayStr,
        shift_type: shiftType,
        manager_name: managerName.trim() || 'Manager',
        items: payload,
        notes: shiftNotes.trim(),
      },
    ]);
    if (!error) {
      setCheckedItems([]);
      setShiftNotes('');
      fetchAll();
      showNotice(`${shiftType.toUpperCase()} checklist saved & stamped.`);
    }
  };

  // Blocked Phones
  const handleBlockPhone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!blockPhone.trim() || !blockReason.trim()) return;
    const { error } = await supabase.from('blocked_phones').insert([
      { phone: blockPhone.trim(), reason: blockReason.trim() },
    ]);
    if (!error) {
      setBlockPhone('');
      setBlockReason('');
      fetchAll();
      showNotice('Phone number flagged & blocked.');
    }
  };

  const handleUnblockPhone = async (id: number) => {
    await supabase.from('blocked_phones').delete().eq('id', id);
    fetchAll();
  };

  // VIP Deposits
  const handleAddDeposit = async (e: React.FormEvent) => {
    e.preventDefault();
    const total = parseFloat(depTotal) || 0;
    const paid = parseFloat(depPaid) || 0;
    if (!depName.trim() || !depPhone.trim() || total <= 0) return;

    const { error } = await supabase.from('vip_deposits').insert([
      {
        customer_name: depName.trim(),
        phone: depPhone.trim(),
        table_or_event: depTable.trim() || 'VIP Booth',
        event_date: depDate,
        total_agreed: total,
        deposit_paid: paid,
        status: paid >= total ? 'Settled' : 'Partial',
      },
    ]);
    if (!error) {
      setDepName('');
      setDepPhone('');
      setDepTable('');
      setDepTotal('');
      setDepPaid('');
      fetchAll();
      showNotice('VIP deposit recorded.');
    }
  };

  const handleSettleDeposit = async (row: any) => {
    await supabase
      .from('vip_deposits')
      .update({ deposit_paid: row.total_agreed, status: 'Settled' })
      .eq('id', row.id);
    fetchAll();
  };

  return (
    <div className="space-y-5">
      {/* Sub-Navigation Pills */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'zreport', label: '📊 Z-Report Closeout' },
          { id: 'lowstock', label: `⚠️ Low Stock (${lowStockItems.length})` },
          { id: 'expenses', label: '🧾 Expenses Log' },
          { id: 'deposits', label: '💰 VIP Deposits' },
          { id: 'checklist', label: '✅ Shift Checklist' },
          { id: 'blacklist', label: `🚫 Blocked Phones (${blockedPhones.length})` },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setSubTab(t.id as OpsSubTab)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition ${
              subTab === t.id
                ? 'bg-amber-500 text-black'
                : 'bg-zinc-950 border border-zinc-800 text-zinc-400 hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {statusMsg && (
        <div className="p-3 bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs font-bold rounded-xl">
          {statusMsg}
        </div>
      )}

      {/* 1. END-OF-NIGHT Z-REPORT */}
      {subTab === 'zreport' && (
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
      )}

      {/* 2. LOW-STOCK AUTO-ALERT LIST */}
      {subTab === 'lowstock' && (
        <div className="bg-zinc-950 border border-zinc-800 p-6 rounded-2xl space-y-4">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
            <div>
              <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider">
                ⚠️ Low-Stock Restock List (≤ 10 left)
              </h4>
              <p className="text-[11px] text-zinc-400 mt-0.5">
                Copy the auto-generated WhatsApp message straight to your supplier.
              </p>
            </div>
            <button
              onClick={handleCopySupplierOrder}
              disabled={lowStockItems.length === 0}
              className="bg-emerald-500 hover:bg-emerald-600 disabled:opacity-40 text-black font-bold px-4 py-2 rounded-xl text-xs"
            >
              📋 Copy Restock Order (WhatsApp)
            </button>
          </div>

          {lowStockItems.length === 0 ? (
            <p className="text-xs text-emerald-400 font-mono py-6 text-center">
              All items are stocked above 10 units!
            </p>
          ) : (
            <div className="space-y-2">
              {lowStockItems.map((item) => (
                <div
                  key={item.id}
                  className="p-3 bg-zinc-900 border border-red-500/30 rounded-xl flex justify-between items-center text-xs"
                >
                  <div>
                    <p className="font-bold text-white">{item.name}</p>
                    <p className="text-[10px] text-zinc-400 font-mono">{item.category}</p>
                  </div>
                  <span className="font-mono font-black text-red-400">
                    Qty: {item.stock_quantity ?? 0}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 3. SUPPLIER INVOICE & EXPENSE QUICK-LOG */}
      {subTab === 'expenses' && (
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
      )}

      {/* 4. VIP DEPOSIT / BALANCE TRACKER */}
      {subTab === 'deposits' && (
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
      )}

      {/* 5. SHIFT HANDOVER CHECKLIST */}
      {subTab === 'checklist' && (
        <div className="bg-zinc-950 border border-zinc-800 p-6 rounded-2xl space-y-4">
          <div className="flex flex-wrap justify-between items-center gap-3">
            <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider">
              ✅ Opening &amp; Closing Shift Checklist
            </h4>
            <div className="flex gap-2">
              {(['opening', 'closing'] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => {
                    setShiftType(t);
                    setCheckedItems([]);
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold uppercase ${
                    shiftType === t ? 'bg-amber-500 text-black' : 'bg-zinc-900 text-zinc-400'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2 text-xs">
            {activeChecklistTemplate.map((label) => (
              <label
                key={label}
                className="flex items-center gap-3 p-3 bg-zinc-900 border border-zinc-800 rounded-xl cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={checkedItems.includes(label)}
                  onChange={() => toggleChecklistItem(label)}
                  className="w-4 h-4 accent-amber-500"
                />
                <span className={checkedItems.includes(label) ? 'line-through text-zinc-500' : 'text-white'}>
                  {label}
                </span>
              </label>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <input
              type="text"
              placeholder="Manager Name"
              value={managerName}
              onChange={(e) => setManagerName(e.target.value)}
              className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-white"
            />
            <input
              type="text"
              placeholder="Handover notes (optional)"
              value={shiftNotes}
              onChange={(e) => setShiftNotes(e.target.value)}
              className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-white"
            />
            <button
              onClick={handleSaveChecklist}
              className="bg-amber-500 hover:bg-amber-600 text-black font-bold rounded-xl px-4 py-2.5"
            >
              Stamp &amp; Save Checklist
            </button>
          </div>

          {checklists.length > 0 && (
            <div className="pt-3 border-t border-zinc-800 space-y-2">
              <p className="text-[10px] font-mono uppercase text-zinc-500">Recent Logs</p>
              {checklists.slice(0, 5).map((c) => (
                <div
                  key={c.id}
                  className="p-2.5 bg-zinc-900/60 border border-zinc-800 rounded-xl text-[11px] flex justify-between"
                >
                  <span className="text-white font-bold uppercase">
                    {c.shift_date} • {c.shift_type} — {c.manager_name}
                  </span>
                  <span className="text-emerald-400 font-mono">
                    {Array.isArray(c.items) ? c.items.filter((i: any) => i.done).length : 0} /{' '}
                    {Array.isArray(c.items) ? c.items.length : 0} done
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 6. BLOCKED / FLAGGED PHONES */}
      {subTab === 'blacklist' && (
        <div className="bg-zinc-950 border border-zinc-800 p-6 rounded-2xl space-y-4">
          <h4 className="text-xs font-bold text-red-400 uppercase tracking-wider">
            🚫 Flagged / Blacklisted Phone Numbers
          </h4>
          <form onSubmit={handleBlockPhone} className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <input
              type="tel"
              placeholder="Phone (e.g. 0712345678)"
              value={blockPhone}
              onChange={(e) => setBlockPhone(e.target.value)}
              className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-white font-mono"
            />
            <input
              type="text"
              placeholder="Reason (e.g. Repeated fake cash order)"
              value={blockReason}
              onChange={(e) => setBlockReason(e.target.value)}
              className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-white"
            />
            <button
              type="submit"
              className="bg-red-500 hover:bg-red-600 text-white font-bold rounded-xl px-4 py-2.5"
            >
              Flag Number
            </button>
          </form>

          <div className="space-y-2">
            {blockedPhones.map((row) => (
              <div
                key={row.id}
                className="p-3 bg-zinc-900 border border-red-500/30 rounded-xl flex justify-between items-center text-xs"
              >
                <div>
                  <p className="font-mono font-bold text-red-300">{row.phone}</p>
                  <p className="text-[11px] text-zinc-400">{row.reason}</p>
                </div>
                <button
                  onClick={() => handleUnblockPhone(row.id)}
                  className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-[11px] font-bold"
                >
                  Unblock
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};