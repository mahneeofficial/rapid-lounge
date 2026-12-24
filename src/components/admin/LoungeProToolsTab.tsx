import React, { useState, useEffect, useMemo } from 'react';
import { supabase } from '../../supabaseClient';

type ProSubTab = 'qr' | 'leaderboard' | 'bottlekeep' | 'dj' | 'whatsapp';

const OWNER_WHATSAPP = '254788652156';

export const LoungeProToolsTab: React.FC = () => {
  const [subTab, setSubTab] = useState<ProSubTab>('qr');
  const todayStr = new Date().toISOString().slice(0, 10);

  const [units, setUnits] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [expenses, setExpenses] = useState<any[]>([]);
  const [reservations, setReservations] = useState<any[]>([]);
  const [bottleKeeps, setBottleKeeps] = useState<any[]>([]);
  const [djRequests, setDjRequests] = useState<any[]>([]);

  // QR Generator
  const [selectedTableCode, setSelectedTableCode] = useState('VIP-A1');
  const [customTableCode, setCustomTableCode] = useState('');

  // Leaderboard
  const [commissionPct, setCommissionPct] = useState(5);

  // Bottle-Keep Form
  const [bkName, setBkName] = useState('');
  const [bkPhone, setBkPhone] = useState('');
  const [bkBottle, setBkBottle] = useState('');
  const [bkLevel, setBkLevel] = useState('75%');
  const [bkLocker, setBkLocker] = useState('Shelf-A1');

  // DJ Request Form
  const [djCustomer, setDjCustomer] = useState('');
  const [djTable, setDjTable] = useState('');
  const [djSong, setDjSong] = useState('');
  const [djTip, setDjTip] = useState('');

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

  // QR Code Link
  const activeQrCode = (customTableCode.trim() || selectedTableCode || 'VIP-A1').toUpperCase();
  const menuLink = `${window.location.origin}/?table=${encodeURIComponent(activeQrCode)}`;
  const qrImageUrl = `https://api.qrserver.com/v1/create-qr-code/?size=300x300&margin=12&data=${encodeURIComponent(
    menuLink
  )}`;

  // Waiter Leaderboard
  const leaderboard = useMemo(() => {
    const map: Record<string, { orders: number; sales: number }> = {};
    orders.forEach((o) => {
      const staff = o.claimed_by || 'Unassigned';
      if (!map[staff]) map[staff] = { orders: 0, sales: 0 };
      map[staff].orders += 1;
      map[staff].sales += Number(o.total_amount || 0);
    });
    return Object.entries(map)
      .map(([name, stats]) => ({
        name,
        orders: stats.orders,
        sales: stats.sales,
        payout: Math.round((stats.sales * commissionPct) / 100),
      }))
      .sort((a, b) => b.sales - a.sales);
  }, [orders, commissionPct]);

  // Daily WhatsApp Summary
  const summaryStats = useMemo(() => {
    let mpesa = 0;
    let cash = 0;
    orders.forEach((o) => {
      const amt = Number(o.total_amount || 0);
      if (String(o.status || '').toUpperCase().includes('CASH')) cash += amt;
      else if (String(o.status || '').toUpperCase().includes('PAID')) mpesa += amt;
    });
    const bookings = reservations.reduce((s, r) => s + Number(r.total_amount || 0), 0);
    const expTotal = expenses.reduce((s, e) => s + Number(e.amount || 0), 0);
    const gross = mpesa + cash + bookings;
    return { mpesa, cash, bookings, expTotal, gross, net: gross - expTotal };
  }, [orders, reservations, expenses]);

  const whatsappSummaryText = [
    `*RAPID LOUNGE VOI — DAILY SUMMARY (${todayStr})*`,
    `• M-Pesa Bar Orders: KES ${summaryStats.mpesa.toLocaleString()}`,
    `• Cash Bar Orders: KES ${summaryStats.cash.toLocaleString()}`,
    `• VIP / Room Bookings: KES ${summaryStats.bookings.toLocaleString()}`,
    `• Gross Revenue: KES ${summaryStats.gross.toLocaleString()}`,
    `• Today's Expenses: -KES ${summaryStats.expTotal.toLocaleString()}`,
    `*Net Profit: KES ${summaryStats.net.toLocaleString()}*`,
  ].join('\n');

  // Bottle-Keep Handlers
  const handleAddBottle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bkName.trim() || !bkPhone.trim() || !bkBottle.trim()) return;
    const { error } = await supabase.from('bottle_keeps').insert([
      {
        customer_name: bkName.trim(),
        phone: bkPhone.trim(),
        bottle_name: bkBottle.trim(),
        level_remaining: bkLevel,
        locker_id: bkLocker.trim() || 'Shelf-A1',
        status: 'Stored',
      },
    ]);
    if (!error) {
      setBkName('');
      setBkPhone('');
      setBkBottle('');
      fetchAll();
      flash('Bottle logged in VIP Locker.');
    }
  };

  const handleToggleBottle = async (row: any) => {
    const nextStatus = row.status === 'Stored' ? 'Collected' : 'Stored';
    await supabase.from('bottle_keeps').update({ status: nextStatus }).eq('id', row.id);
    fetchAll();
  };

  // DJ Request Handlers
  const handleAddDjRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!djCustomer.trim() || !djSong.trim()) return;
    const { error } = await supabase.from('dj_requests').insert([
      {
        customer_name: djCustomer.trim(),
        table_name: djTable.trim(),
        song_or_shoutout: djSong.trim(),
        tip_amount: Number(djTip) || 0,
        status: 'Queued',
      },
    ]);
    if (!error) {
      setDjCustomer('');
      setDjTable('');
      setDjSong('');
      setDjTip('');
      fetchAll();
      flash('Added to DJ Queue.');
    }
  };

  const handleUpdateDjStatus = async (id: number, status: 'Played' | 'Skipped') => {
    await supabase.from('dj_requests').update({ status }).eq('id', id);
    fetchAll();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'qr', label: '📱 Table QR Generator' },
          { id: 'leaderboard', label: '🏆 Waiter Tips & Sales' },
          { id: 'bottlekeep', label: `🥃 Bottle-Keep (${bottleKeeps.filter((b) => b.status === 'Stored').length})` },
          { id: 'dj', label: `🎶 DJ Queue (${djRequests.filter((d) => d.status === 'Queued').length})` },
          { id: 'whatsapp', label: '📲 Owner WhatsApp Summary' },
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

      {/* 1. PRINTABLE TABLE QR CODE GENERATOR */}
      {subTab === 'qr' && (
        <div className="bg-zinc-950 border border-zinc-800 p-6 rounded-2xl grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
          <div className="space-y-4 text-xs">
            <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider">
              📱 Printable Table Tent QR Generator
            </h4>
            <p className="text-zinc-400">
              Select a table or type a custom code to generate a QR linking straight to your digital menu with the table pre-filled.
            </p>
            <div className="space-y-2">
              <label className="text-[10px] font-mono text-zinc-400 uppercase">Choose Unit</label>
              <select
                value={selectedTableCode}
                onChange={(e) => {
                  setSelectedTableCode(e.target.value);
                  setCustomTableCode('');
                }}
                className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-white"
              >
                {units.length > 0 ? (
                  units.map((u) => (
                    <option key={u.unit_id} value={u.unit_id}>
                      {u.unit_id} — {u.name}
                    </option>
                  ))
                ) : (
                  <>
                    <option value="VIP-A1">VIP-A1</option>
                    <option value="DJ-01">DJ-01</option>
                    <option value="MAIN-04">MAIN-04</option>
                  </>
                )}
              </select>
            </div>
            <div className="space-y-2">
              <label className="text-[10px] font-mono text-zinc-400 uppercase">
                Or Custom Table Code
              </label>
              <input
                type="text"
                placeholder="e.g. GARDEN-07"
                value={customTableCode}
                onChange={(e) => setCustomTableCode(e.target.value)}
                className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-white font-mono"
              />
            </div>
            <div className="flex flex-wrap gap-2 pt-2">
              <a
                href={qrImageUrl}
                download={`RapidLounge_QR_${activeQrCode}.png`}
                target="_blank"
                rel="noopener noreferrer"
                className="bg-amber-500 hover:bg-amber-600 text-black font-bold px-4 py-2.5 rounded-xl"
              >
                ⬇️ Open / Save QR PNG
              </a>
              <button
                onClick={() => window.print()}
                className="bg-zinc-800 hover:bg-zinc-700 text-white font-bold px-4 py-2.5 rounded-xl"
              >
                🖨️ Print Page
              </button>
            </div>
          </div>

          <div className="bg-white text-black p-6 rounded-3xl flex flex-col items-center text-center space-y-2 shadow-xl">
            <p className="font-serif font-black text-base tracking-wide">RAPID LOUNGE VOI</p>
            <p className="text-[10px] font-mono uppercase tracking-widest text-zinc-600">
              Scan to Order &amp; Pay via M-Pesa
            </p>
            <img src={qrImageUrl} alt={`QR for ${activeQrCode}`} className="w-48 h-48 rounded-xl" />
            <p className="font-mono font-black text-lg bg-black text-amber-400 px-4 py-1 rounded-full">
              TABLE: {activeQrCode}
            </p>
          </div>
        </div>
      )}

      {/* 2. WAITER TIP & COMMISSION LEADERBOARD */}
      {subTab === 'leaderboard' && (
        <div className="bg-zinc-950 border border-zinc-800 p-6 rounded-2xl space-y-4">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
            <div>
              <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider">
                🏆 Waiter Sales &amp; Commission Leaderboard
              </h4>
              <p className="text-[11px] text-zinc-400 mt-0.5">
                Automatically calculates payout bonuses based on total claimed order revenue.
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span className="text-zinc-400 font-mono">Bonus %:</span>
              <input
                type="number"
                min={0}
                max={50}
                value={commissionPct}
                onChange={(e) => setCommissionPct(Number(e.target.value) || 0)}
                className="w-16 bg-zinc-900 border border-zinc-800 rounded-xl px-2.5 py-1.5 text-amber-400 font-mono font-bold text-center"
              />
            </div>
          </div>

          <div className="space-y-2">
            {leaderboard.length === 0 ? (
              <p className="text-xs text-zinc-500 font-mono text-center py-6">No orders yet.</p>
            ) : (
              leaderboard.map((row, idx) => (
                <div
                  key={row.name}
                  className="p-3.5 bg-zinc-900 border border-zinc-800 rounded-xl flex justify-between items-center text-xs"
                >
                  <div className="flex items-center gap-3">
                    <span className="w-7 h-7 rounded-full bg-amber-500/15 text-amber-400 font-mono font-black flex items-center justify-center">
                      #{idx + 1}
                    </span>
                    <div>
                      <p className="font-bold text-white">{row.name}</p>
                      <p className="text-[10px] text-zinc-400 font-mono">{row.orders} orders</p>
                    </div>
                  </div>
                  <div className="text-right font-mono">
                    <p className="font-bold text-white">KES {row.sales.toLocaleString()}</p>
                    <p className="text-[10px] text-emerald-400">
                      Bonus ({commissionPct}%): KES {row.payout.toLocaleString()}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* 3. BOTTLE-KEEP / VIP LOCKER TRACKER */}
      {subTab === 'bottlekeep' && (
        <div className="bg-zinc-950 border border-zinc-800 p-6 rounded-2xl space-y-5">
          <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider">
            🥃 Bottle-Keep &amp; VIP Locker Tracker
          </h4>
          <form onSubmit={handleAddBottle} className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <input
              type="text"
              placeholder="Guest Name"
              value={bkName}
              onChange={(e) => setBkName(e.target.value)}
              className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-white"
            />
            <input
              type="tel"
              placeholder="Phone Number"
              value={bkPhone}
              onChange={(e) => setBkPhone(e.target.value)}
              className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-white font-mono"
            />
            <input
              type="text"
              placeholder="Bottle (e.g. Hennessy VSOP)"
              value={bkBottle}
              onChange={(e) => setBkBottle(e.target.value)}
              className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-white"
            />
            <select
              value={bkLevel}
              onChange={(e) => setBkLevel(e.target.value)}
              className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-white"
            >
              <option value="90%">~90% Full</option>
              <option value="75%">~75% Full</option>
              <option value="50%">~50% (Half)</option>
              <option value="25%">~25% Left</option>
            </select>
            <input
              type="text"
              placeholder="Locker / Shelf ID (e.g. Shelf-A2)"
              value={bkLocker}
              onChange={(e) => setBkLocker(e.target.value)}
              className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-white font-mono"
            />
            <button
              type="submit"
              className="bg-amber-500 hover:bg-amber-600 text-black font-bold rounded-xl px-4 py-2.5"
            >
              + Store Bottle
            </button>
          </form>

          <div className="space-y-2">
            {bottleKeeps.map((row) => (
              <div
                key={row.id}
                className="p-3.5 bg-zinc-900 border border-zinc-800 rounded-xl flex justify-between items-center text-xs"
              >
                <div>
                  <p className="font-bold text-white">
                    {row.bottle_name}{' '}
                    <span className="text-amber-400 font-mono">({row.level_remaining})</span>
                  </p>
                  <p className="text-[10px] text-zinc-400 font-mono">
                    {row.customer_name} • {row.phone} • Locker: {row.locker_id}
                  </p>
                </div>
                <button
                  onClick={() => handleToggleBottle(row)}
                  className={`px-3 py-1.5 rounded-xl text-[10px] font-bold ${
                    row.status === 'Stored'
                      ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                      : 'bg-zinc-800 text-zinc-400'
                  }`}
                >
                  {row.status === 'Stored' ? 'Mark Collected' : 'Collected ✓'}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 4. LIVE DJ SONG REQUEST & SHOUTOUT QUEUE */}
      {subTab === 'dj' && (
        <div className="bg-zinc-950 border border-zinc-800 p-6 rounded-2xl space-y-5">
          <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider">
            🎶 Live DJ Song Request &amp; Shoutout Queue
          </h4>
          <form onSubmit={handleAddDjRequest} className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
            <input
              type="text"
              placeholder="Guest Name"
              value={djCustomer}
              onChange={(e) => setDjCustomer(e.target.value)}
              className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-white"
            />
            <input
              type="text"
              placeholder="Table (optional)"
              value={djTable}
              onChange={(e) => setDjTable(e.target.value)}
              className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-white"
            />
            <input
              type="text"
              placeholder="Song / Birthday Shoutout"
              value={djSong}
              onChange={(e) => setDjSong(e.target.value)}
              className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-white"
            />
            <div className="flex gap-2">
              <input
                type="number"
                placeholder="Tip KES"
                value={djTip}
                onChange={(e) => setDjTip(e.target.value)}
                className="w-24 bg-zinc-900 border border-zinc-800 rounded-xl px-2.5 py-2.5 text-white font-mono"
              />
              <button
                type="submit"
                className="flex-1 bg-amber-500 hover:bg-amber-600 text-black font-bold rounded-xl"
              >
                Queue
              </button>
            </div>
          </form>

          <div className="space-y-2">
            {djRequests.map((req) => (
              <div
                key={req.id}
                className="p-3.5 bg-zinc-900 border border-zinc-800 rounded-xl flex justify-between items-center text-xs"
              >
                <div>
                  <p className="font-bold text-white">{req.song_or_shoutout}</p>
                  <p className="text-[10px] text-zinc-400 font-mono">
                    {req.customer_name} {req.table_name ? `• ${req.table_name}` : ''}{' '}
                    {Number(req.tip_amount) > 0 ? `• Tip: KES ${req.tip_amount}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {req.status === 'Queued' ? (
                    <>
                      <button
                        onClick={() => handleUpdateDjStatus(req.id, 'Played')}
                        className="px-2.5 py-1 rounded-lg bg-emerald-500 text-black font-bold text-[10px]"
                      >
                        Played
                      </button>
                      <button
                        onClick={() => handleUpdateDjStatus(req.id, 'Skipped')}
                        className="px-2.5 py-1 rounded-lg bg-zinc-800 text-zinc-300 font-bold text-[10px]"
                      >
                        Skip
                      </button>
                    </>
                  ) : (
                    <span className="text-[10px] font-mono text-zinc-400">{req.status}</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 5. 1-CLICK OWNER WHATSAPP DAILY SUMMARY */}
      {subTab === 'whatsapp' && (
        <div className="bg-zinc-950 border border-zinc-800 p-6 rounded-2xl space-y-4">
          <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider">
            📲 Automated Daily Summary to Owner&apos;s WhatsApp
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
            💬 Send Summary to Owner WhatsApp (0788652156)
          </a>
        </div>
      )}
    </div>
  );
};