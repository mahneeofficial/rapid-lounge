import React, { useState, useEffect } from 'react';
import { supabase } from '../../supabaseClient';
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

  const [orders, setOrders] = useState<any[]>([]);
  const [reservations, setReservations] = useState<any[]>([]);
  const [menuItems, setMenuItems] = useState<any[]>([]);
  const [expenses, setExpenses] = useState<any[]>([]);
  const [checklists, setChecklists] = useState<any[]>([]);
  const [blockedPhones, setBlockedPhones] = useState<any[]>([]);
  const [deposits, setDeposits] = useState<any[]>([]);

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