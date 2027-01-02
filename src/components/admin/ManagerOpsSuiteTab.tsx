import React, { useState, useEffect, useCallback } from 'react';
import { adminFetchTable } from '../../utils/adminApi';
import { ZReportSection } from './ops/ZReportSection';
import { LowStockSection } from './ops/LowStockSection';
import { ExpensesSection } from './ops/ExpensesSection';
import { DepositsSection } from './ops/DepositsSection';
import { ChecklistSection } from './ops/ChecklistSection';
import { BlacklistSection } from './ops/BlacklistSection';
import { ReservationsOpsSection } from './ops/ReservationsOpsSection';

type OpsSubTab =
  | 'zreport'
  | 'arrivals'
  | 'lowstock'
  | 'checklist'
  | 'deposits'
  | 'blacklist'
  | 'expenses';

export const ManagerOpsSuiteTab: React.FC = () => {
  const [subTab, setSubTab] = useState<OpsSubTab>('zreport');
  const todayStr = new Date().toISOString().slice(0, 10);
  const [reportDate, setReportDate] = useState(todayStr);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const [orders, setOrders] = useState<any[]>([]);
  const [reservations, setReservations] = useState<any[]>([]);
  const [menuItems, setMenuItems] = useState<any[]>([]);
  const [expenses, setExpenses] = useState<any[]>([]);
  const [checklists, setChecklists] = useState<any[]>([]);
  const [blockedPhones, setBlockedPhones] = useState<any[]>([]);
  const [deposits, setDeposits] = useState<any[]>([]);

  const showNotice = useCallback((msg: string) => {
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg(''), 3500);
  }, []);

  const fetchAll = useCallback(async () => {
    setErrorMsg('');
    try {
      const [o, r, m, e, c, b, d] = await Promise.all([
        adminFetchTable<any>('orders', { select: '*', order: 'id.desc', limit: 1000 }),
        adminFetchTable<any>('reservations', { select: '*', order: 'id.desc', limit: 1000 }),
        adminFetchTable<any>('menu_items', { select: '*', order: 'stock_quantity.asc' }),
        adminFetchTable<any>('expenses', { select: '*', order: 'id.desc', limit: 500 }),
        adminFetchTable<any>('shift_checklists', { select: '*', order: 'id.desc', limit: 15 }),
        adminFetchTable<any>('blocked_phones', { select: '*', order: 'id.desc' }),
        adminFetchTable<any>('vip_deposits', { select: '*', order: 'id.desc' }),
      ]);

      setOrders(o);
      setReservations(r);
      setMenuItems(m);
      setExpenses(e);
      setChecklists(c);
      setBlockedPhones(b);
      setDeposits(d);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not load Manager Ops data.');
    }
  }, []);

  useEffect(() => {
    fetchAll();
  }, [fetchAll, reportDate]);

  const lowStockItems = menuItems.filter((i) => Number(i.stock_quantity ?? 50) <= 10);
  const pendingTodayCount = reservations.filter((r) => {
    const s = String(r.status || '').toLowerCase();
    return r.date === todayStr && !s.includes('arrived') && !s.includes('no-show') && !s.includes('cancel');
  }).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'zreport', label: '📊 Z-Report Closeout' },
          { id: 'arrivals', label: `🗓️ Arrivals / No-Shows (${pendingTodayCount})` },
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
      {errorMsg && (
        <div className="p-3 bg-red-500/15 border border-red-500/40 text-red-300 text-xs font-bold rounded-xl">
          Error: {errorMsg}
        </div>
      )}

      {subTab === 'zreport' && (
        <ZReportSection
          reportDate={reportDate}
          setReportDate={setReportDate}
          orders={orders}
          reservations={reservations}
          expenses={expenses}
        />
      )}
      {subTab === 'arrivals' && (
        <ReservationsOpsSection
          todayStr={todayStr}
          reservations={reservations}
          onRefresh={fetchAll}
          onNotice={showNotice}
        />
      )}
      {subTab === 'lowstock' && (
        <LowStockSection todayStr={todayStr} lowStockItems={lowStockItems} onNotice={showNotice} />
      )}
      {subTab === 'expenses' && (
        <ExpensesSection
          reportDate={reportDate}
          expenses={expenses}
          onRefresh={fetchAll}
          onNotice={showNotice}
        />
      )}
      {subTab === 'deposits' && (
        <DepositsSection
          todayStr={todayStr}
          deposits={deposits}
          onRefresh={fetchAll}
          onNotice={showNotice}
        />
      )}
      {subTab === 'checklist' && (
        <ChecklistSection
          todayStr={todayStr}
          checklists={checklists}
          onRefresh={fetchAll}
          onNotice={showNotice}
        />
      )}
      {subTab === 'blacklist' && (
        <BlacklistSection
          blockedPhones={blockedPhones}
          onRefresh={fetchAll}
          onNotice={showNotice}
        />
      )}
    </div>
  );
};