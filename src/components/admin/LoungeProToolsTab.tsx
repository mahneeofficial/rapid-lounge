import React, { useState, useEffect } from 'react';
import { supabase } from '../../supabaseClient';
import { QrGeneratorSection } from './protools/QrGeneratorSection';
import { LeaderboardSection } from './protools/LeaderboardSection';
import { BottleKeepSection } from './protools/BottleKeepSection';
import { DjQueueSection } from './protools/DjQueueSection';
import { WhatsappSummarySection } from './protools/WhatsappSummarySection';

type ProSubTab = 'qr' | 'leaderboard' | 'bottlekeep' | 'dj' | 'whatsapp';

export const LoungeProToolsTab: React.FC = () => {
  const [subTab, setSubTab] = useState<ProSubTab>('qr');
  const todayStr = new Date().toISOString().slice(0, 10);

  const [units, setUnits] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [expenses, setExpenses] = useState<any[]>([]);
  const [reservations, setReservations] = useState<any[]>([]);
  const [bottleKeeps, setBottleKeeps] = useState<any[]>([]);
  const [djRequests, setDjRequests] = useState<any[]>([]);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    fetchAll();
  }, []);

  const flash = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(''), 3000);
  };

  const fetchAll = async () => {
    const [u, o, e, r, b, d] = await Promise.all([
      supabase.from('inventory_units').select('unit_id, name, category').order('id', { ascending: true }),
      supabase.from('orders').select('*').order('id', { ascending: false }),
      supabase.from('expenses').select('*').eq('expense_date', todayStr),
      supabase.from('reservations').select('*').neq('status', 'Cancelled'),
      supabase.from('bottle_keeps').select('*').order('id', { ascending: false }),
      supabase.from('dj_requests').select('*').order('id', { ascending: false }),
    ]);

    if (u.data) setUnits(u.data);
    if (o.data) setOrders(o.data);
    if (e.data) setExpenses(e.data);
    if (r.data) setReservations(r.data);
    if (b.data) setBottleKeeps(b.data);
    if (d.data) setDjRequests(d.data);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'qr', label: 'Table QR Generator' },
          { id: 'leaderboard', label: 'Waiter Tips & Sales' },
          {
            id: 'bottlekeep',
            label: `Bottle-Keep (${bottleKeeps.filter((b) => b.status === 'Stored').length})`,
          },
          {
            id: 'dj',
            label: `DJ Queue (${djRequests.filter((d) => d.status === 'Queued').length})`,
          },
          { id: 'whatsapp', label: 'Owner WhatsApp Summary' },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setSubTab(tab.id as ProSubTab)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition ${
              subTab === tab.id
                ? 'bg-amber-500 text-black'
                : 'bg-zinc-950 border border-zinc-800 text-zinc-400 hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {notice && (
        <div className="p-3 bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs font-bold rounded-xl">
          {notice}
        </div>
      )}

      {subTab === 'qr' && <QrGeneratorSection units={units} />}
      {subTab === 'leaderboard' && <LeaderboardSection orders={orders} />}
      {subTab === 'bottlekeep' && (
        <BottleKeepSection bottleKeeps={bottleKeeps} onRefresh={fetchAll} onFlash={flash} />
      )}
      {subTab === 'dj' && (
        <DjQueueSection djRequests={djRequests} onRefresh={fetchAll} onFlash={flash} />
      )}
      {subTab === 'whatsapp' && (
        <WhatsappSummarySection
          todayStr={todayStr}
          orders={orders}
          reservations={reservations}
          expenses={expenses}
        />
      )}
    </div>
  );
};