import React, { useState, useEffect } from 'react';
import { supabase } from '../../supabaseClient';

type BackOfficeSubTab = 'debts' | 'rooms' | 'lostfound' | 'advances' | 'invoice' | 'maintenance';

const ROOM_CHECK_ITEMS = [
  'Towels & bedsheets intact',
  'TV & remote working',
  'AC / Fan & lights working',
  'Bathroom & hot shower OK',
  'Room key returned',
  'No smoke/furniture damage',
];

export const BackOfficeSuiteTab: React.FC = () => {
  const [subTab, setSubTab] = useState<BackOfficeSubTab>('debts');
  const todayStr = new Date().toISOString().slice(0, 10);
  const [notice, setNotice] = useState('');

  const [debts, setDebts] = useState<any[]>([]);
  const [inspections, setInspections] = useState<any[]>([]);
  const [lostItems, setLostItems] = useState<any[]>([]);
  const [advances, setAdvances] = useState<any[]>([]);
  const [maintLogs, setMaintLogs] = useState<any[]>([]);

  // 1. Supplier Debt Form
  const [dSupplier, setDSupplier] = useState('');
  const [dItem, setDItem] = useState('');
  const [dTotal, setDTotal] = useState('');
  const [dPaid, setDPaid] = useState('');
  const [dDue, setDDue] = useState('');

  // 2. Room Inspection Form
  const [rName, setRName] = useState('');
  const [rGuest, setRGuest] = useState('');
  const [rInspector, setRInspector] = useState('Housekeeping');
  const [rChecked, setRChecked] = useState<string[]>([]);
  const [rNotes, setRNotes] = useState('');

  // 3. Lost & Found Form
  const [lfItem, setLfItem] = useState('');
  const [lfLocation, setLfLocation] = useState('');
  const [claimName, setClaimName] = useState('');
  const [claimPhone, setClaimPhone] = useState('');
  const [claimingId, setClaimingId] = useState<number | null>(null);

  // 4. Staff Advances Form
  const [advStaff, setAdvStaff] = useState('');
  const [advType, setAdvType] = useState<'Advance' | 'Late' | 'Absent' | 'Bonus'>('Advance');
  const [advAmount, setAdvAmount] = useState('');
  const [advNotes, setAdvNotes] = useState('');

  // 5. Invoice Builder
  const [invClient, setInvClient] = useState('');
  const [invPhone, setInvPhone] = useState('');
  const [invDate, setInvDate] = useState(todayStr);
  const [invNumber, setInvNumber] = useState(`RL-INV-${Math.floor(1000 + Math.random() * 9000)}`);
  const [invLines, setInvLines] = useState([{ desc: 'VIP Venue Hire / Private Event', qty: 1, price: 25000 }]);

  // 6. Maintenance Form
  const [mAsset, setMAsset] = useState('Generator');
  const [mTask, setMTask] = useState('');
  const [mCost, setMCost] = useState('');
  const [mNextDue, setMNextDue] = useState('');

  useEffect(() => {
    fetchAll();
  }, []);

  const flash = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(''), 3000);
  };

  const fetchAll = async () => {
    const [d, r, l, a, m] = await Promise.all([
      supabase.from('supplier_debts').select('*').order('id', { ascending: false }),
      supabase.from('room_inspections').select('*').order('id', { ascending: false }).limit(20),
      supabase.from('lost_and_found').select('*').order('id', { ascending: false }),
      supabase.from('staff_advances').select('*').order('id', { ascending: false }),
      supabase.from('maintenance_logs').select('*').order('id', { ascending: false }),
    ]);

    if (d.data) setDebts(d.data);
    if (r.data) setInspections(r.data);
    if (l.data) setLostItems(l.data);
    if (a.data) setAdvances(a.data);
    if (m.data) setMaintLogs(m.data);
  };

  // --- Supplier Debt Handlers ---
  const handleAddDebt = async (e: React.FormEvent) => {
    e.preventDefault();
    const total = Number(dTotal) || 0;
    const paid = Number(dPaid) || 0;
    if (!dSupplier.trim() || !dItem.trim() || total <= 0) return;

    const status = paid >= total ? 'Settled' : paid > 0 ? 'Partial' : 'Unpaid';
    const { error } = await supabase.from('supplier_debts').insert([
      {
        supplier_name: dSupplier.trim(),
        item_description: dItem.trim(),
        total_owed: total,
        amount_paid: paid,
        due_date: dDue || null,
        status,
      },
    ]);
    if (!error) {
      setDSupplier('');
      setDItem('');
      setDTotal('');
      setDPaid('');
      setDDue('');
      fetchAll();
      flash('Supplier debt logged.');
    }
  };

  const handleSettleDebt = async (row: any) => {
    await supabase
      .from('supplier_debts')
      .update({ amount_paid: row.total_owed, status: 'Settled' })
      .eq('id', row.id);
    fetchAll();
  };

  // --- Room Inspection Handlers ---
  const toggleRoomCheck = (label: string) => {
    setRChecked((prev) =>
      prev.includes(label) ? prev.filter((i) => i !== label) : [...prev, label]
    );
  };

  const handleSaveInspection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rName.trim() || !rGuest.trim()) return;
    const allChecked = rChecked.length === ROOM_CHECK_ITEMS.length && !rNotes.trim();
    const itemsPayload = ROOM_CHECK_ITEMS.map((label) => ({
      label,
      ok: rChecked.includes(label),
    }));

    const { error } = await supabase.from('room_inspections').insert([
      {
        room_name: rName.trim(),
        guest_name: rGuest.trim(),
        inspector_name: rInspector.trim() || 'Housekeeping',
        inspection_date: todayStr,
        items: itemsPayload,
        damage_notes: rNotes.trim(),
        status: allChecked ? 'Cleared' : 'Issue Found',
      },
    ]);
    if (!error) {
      setRName('');
      setRGuest('');
      setRChecked([]);
      setRNotes('');
      fetchAll();
      flash('Room inspection saved.');
    }
  };

  // --- Lost & Found Handlers ---
  const handleAddLost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lfItem.trim() || !lfLocation.trim()) return;
    const { error } = await supabase.from('lost_and_found').insert([
      {
        item_name: lfItem.trim(),
        location_found: lfLocation.trim(),
        date_found: todayStr,
        status: 'Stored',
      },
    ]);
    if (!error) {
      setLfItem('');
      setLfLocation('');
      fetchAll();
      flash('Item logged in Lost & Found.');
    }
  };

  const handleClaimLost = async (id: number) => {
    if (!claimName.trim()) return;
    await supabase
      .from('lost_and_found')
      .update({
        status: 'Claimed',
        claimed_by: claimName.trim(),
        claimed_phone: claimPhone.trim(),
      })
      .eq('id', id);
    setClaimingId(null);
    setClaimName('');
    setClaimPhone('');
    fetchAll();
    flash('Marked as claimed.');
  };

  // --- Staff Advances Handlers ---
  const handleAddAdvance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!advStaff.trim()) return;
    const { error } = await supabase.from('staff_advances').insert([
      {
        staff_name: advStaff.trim(),
        entry_type: advType,
        amount: Number(advAmount) || 0,
        entry_date: todayStr,
        notes: advNotes.trim(),
        settled: false,
      },
    ]);
    if (!error) {
      setAdvStaff('');
      setAdvAmount('');
      setAdvNotes('');
      fetchAll();
      flash('Staff log entry saved.');
    }
  };

  const handleToggleAdvanceSettled = async (row: any) => {
    await supabase
      .from('staff_advances')
      .update({ settled: !row.settled })
      .eq('id', row.id);
    fetchAll();
  };

  // --- Maintenance Handlers ---
  const handleAddMaint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mTask.trim()) return;
    const { error } = await supabase.from('maintenance_logs').insert([
      {
        asset_name: mAsset,
        task_description: mTask.trim(),
        service_date: todayStr,
        next_due_date: mNextDue || null,
        cost: Number(mCost) || 0,
        status: 'Completed',
      },
    ]);
    if (!error) {
      setMTask('');
      setMCost('');
      setMNextDue('');
      fetchAll();
      flash('Maintenance record saved.');
    }
  };

  const invoiceSubtotal = invLines.reduce((sum, l) => sum + Number(l.qty) * Number(l.price), 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'debts', label: '📒 Supplier Deni' },
          { id: 'rooms', label: '🛏️ Room Check' },
          { id: 'lostfound', label: '🔍 Lost & Found' },
          { id: 'advances', label: '💸 Staff Advances' },
          { id: 'invoice', label: '🧾 Invoice Builder' },
          { id: 'maintenance', label: '🔧 Maintenance' },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setSubTab(t.id as BackOfficeSubTab)}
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

      {notice && (
        <div className="p-3 bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs font-bold rounded-xl">
          {notice}
        </div>
      )}

      {/* 1. SUPPLIER DEBT / CREDIT ("DENI") TRACKER */}
      {subTab === 'debts' && (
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
                      {Number(row.amount_paid).toLocaleString()} {row.due_date ? `• Due: ${row.due_date}` : ''}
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
      )}

      {/* 2. ROOM DAMAGE & LINEN INSPECTION */}
      {subTab === 'rooms' && (
        <div className="bg-zinc-950 border border-zinc-800 p-6 rounded-2xl space-y-5">
          <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider">
            🛏️ Room Check-Out Damage &amp; Linen Inspection
          </h4>
          <form onSubmit={handleSaveInspection} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                placeholder="Room Name / # (e.g. Suite 02)"
                value={rName}
                onChange={(e) => setRName(e.target.value)}
                className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-white"
              />
              <input
                type="text"
                placeholder="Guest Name"
                value={rGuest}
                onChange={(e) => setRGuest(e.target.value)}
                className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-white"
              />
              <input
                type="text"
                placeholder="Inspector Name"
                value={rInspector}
                onChange={(e) => setRInspector(e.target.value)}
                className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-white"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {ROOM_CHECK_ITEMS.map((label) => (
                <label
                  key={label}
                  className="flex items-center gap-2.5 p-2.5 bg-zinc-900 border border-zinc-800 rounded-xl cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={rChecked.includes(label)}
                    onChange={() => toggleRoomCheck(label)}
                    className="w-4 h-4 accent-amber-500"
                  />
                  <span className="text-white">{label}</span>
                </label>
              ))}
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                placeholder="Damage / missing item notes (leave empty if clean)"
                value={rNotes}
                onChange={(e) => setRNotes(e.target.value)}
                className="flex-1 bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-white"
              />
              <button
                type="submit"
                className="bg-amber-500 hover:bg-amber-600 text-black font-bold px-5 py-2.5 rounded-xl"
              >
                Save Inspection
              </button>
            </div>
          </form>

          <div className="space-y-2">
            {inspections.map((ins) => (
              <div
                key={ins.id}
                className="p-3 bg-zinc-900 border border-zinc-800 rounded-xl flex justify-between items-center text-xs"
              >
                <div>
                  <p className="font-bold text-white">
                    {ins.room_name} — {ins.guest_name}
                  </p>
                  <p className="text-[10px] text-zinc-400 font-mono">
                    {ins.inspection_date} • Checked by {ins.inspector_name}
                    {ins.damage_notes ? ` • Note: ${ins.damage_notes}` : ''}
                  </p>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${
                    ins.status === 'Cleared'
                      ? 'bg-emerald-500/20 text-emerald-400'
                      : 'bg-red-500/20 text-red-400'
                  }`}
                >
                  {ins.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3. LOST & FOUND LOG */}
      {subTab === 'lostfound' && (
        <div className="bg-zinc-950 border border-zinc-800 p-6 rounded-2xl space-y-5">
          <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider">
            🔍 Lost &amp; Found Register
          </h4>
          <form onSubmit={handleAddLost} className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <input
              type="text"
              placeholder="Item Found (e.g. Black iPhone / Leather Jacket)"
              value={lfItem}
              onChange={(e) => setLfItem(e.target.value)}
              className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-white"
            />
            <input
              type="text"
              placeholder="Where Found (e.g. VIP Booth 2)"
              value={lfLocation}
              onChange={(e) => setLfLocation(e.target.value)}
              className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-white"
            />
            <button
              type="submit"
              className="bg-amber-500 hover:bg-amber-600 text-black font-bold rounded-xl px-4 py-2.5"
            >
              + Log Found Item
            </button>
          </form>

          <div className="space-y-2">
            {lostItems.map((item) => (
              <div
                key={item.id}
                className="p-3.5 bg-zinc-900 border border-zinc-800 rounded-xl space-y-2 text-xs"
              >
                <div className="flex justify-between items-center">
                  <div>
                    <p className="font-bold text-white">{item.item_name}</p>
                    <p className="text-[10px] text-zinc-400 font-mono">
                      Found at {item.location_found} • {item.date_found}
                      {item.status === 'Claimed'
                        ? ` • Claimed by ${item.claimed_by} (${item.claimed_phone})`
                        : ''}
                    </p>
                  </div>
                  {item.status === 'Stored' ? (
                    <button
                      onClick={() => setClaimingId(claimingId === item.id ? null : item.id)}
                      className="px-3 py-1 rounded-lg bg-emerald-500 text-black font-bold text-[10px]"
                    >
                      Mark Claimed
                    </button>
                  ) : (
                    <span className="text-emerald-400 font-bold text-[10px]">Claimed ✓</span>
                  )}
                </div>

                {claimingId === item.id && (
                  <div className="flex flex-wrap gap-2 pt-2 border-t border-zinc-800">
                    <input
                      type="text"
                      placeholder="Owner Name"
                      value={claimName}
                      onChange={(e) => setClaimName(e.target.value)}
                      className="flex-1 bg-zinc-950 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-white"
                    />
                    <input
                      type="tel"
                      placeholder="Owner Phone"
                      value={claimPhone}
                      onChange={(e) => setClaimPhone(e.target.value)}
                      className="flex-1 bg-zinc-950 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-white font-mono"
                    />
                    <button
                      onClick={() => handleClaimLost(item.id)}
                      className="bg-emerald-500 text-black font-bold px-3 py-1.5 rounded-lg"
                    >
                      Confirm Handover
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 4. STAFF ADVANCES & ATTENDANCE LOG */}
      {subTab === 'advances' && (
        <div className="bg-zinc-950 border border-zinc-800 p-6 rounded-2xl space-y-5">
          <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider">
            💸 Staff Advances, Bonuses &amp; Attendance Log
          </h4>
          <form onSubmit={handleAddAdvance} className="grid grid-cols-1 sm:grid-cols-5 gap-3 text-xs">
            <input
              type="text"
              placeholder="Staff Name"
              value={advStaff}
              onChange={(e) => setAdvStaff(e.target.value)}
              className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-white"
            />
            <select
              value={advType}
              onChange={(e) => setAdvType(e.target.value as any)}
              className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-white"
            >
              <option value="Advance">Salary Advance</option>
              <option value="Bonus">Bonus</option>
              <option value="Late">Late Arrival</option>
              <option value="Absent">Absent</option>
            </select>
            <input
              type="number"
              placeholder="Amount (KES)"
              value={advAmount}
              onChange={(e) => setAdvAmount(e.target.value)}
              className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-white font-mono"
            />
            <input
              type="text"
              placeholder="Notes (optional)"
              value={advNotes}
              onChange={(e) => setAdvNotes(e.target.value)}
              className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-white"
            />
            <button
              type="submit"
              className="bg-amber-500 hover:bg-amber-600 text-black font-bold rounded-xl px-4 py-2.5"
            >
              + Save Entry
            </button>
          </form>

          <div className="space-y-2">
            {advances.map((row) => (
              <div
                key={row.id}
                className="p-3 bg-zinc-900 border border-zinc-800 rounded-xl flex justify-between items-center text-xs"
              >
                <div>
                  <p className="font-bold text-white">
                    {row.staff_name} — <span className="text-amber-400">{row.entry_type}</span>
                  </p>
                  <p className="text-[10px] text-zinc-400 font-mono">
                    {row.entry_date} {row.notes ? `• ${row.notes}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  {Number(row.amount) > 0 && (
                    <span className="font-mono font-bold text-white">
                      KES {Number(row.amount).toLocaleString()}
                    </span>
                  )}
                  <button
                    onClick={() => handleToggleAdvanceSettled(row)}
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-bold ${
                      row.settled
                        ? 'bg-emerald-500/20 text-emerald-400'
                        : 'bg-zinc-800 text-zinc-300'
                    }`}
                  >
                    {row.settled ? 'Settled ✓' : 'Mark Settled'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 5. CORPORATE / EVENT INVOICE BUILDER */}
      {subTab === 'invoice' && (
        <div className="bg-zinc-950 border border-zinc-800 p-6 rounded-2xl space-y-5">
          <div className="flex flex-wrap justify-between items-center gap-3">
            <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider">
              🧾 Printable Corporate / Private Event Invoice Builder
            </h4>
            <button
              onClick={() => window.print()}
              className="bg-amber-500 hover:bg-amber-600 text-black font-bold px-4 py-2 rounded-xl text-xs"
            >
              🖨️ Print / Save as PDF
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
            <input
              type="text"
              placeholder="Client / Company Name"
              value={invClient}
              onChange={(e) => setInvClient(e.target.value)}
              className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-white"
            />
            <input
              type="tel"
              placeholder="Client Phone"
              value={invPhone}
              onChange={(e) => setInvPhone(e.target.value)}
              className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-white font-mono"
            />
            <input
              type="date"
              value={invDate}
              onChange={(e) => setInvDate(e.target.value)}
              className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-white font-mono"
            />
            <input
              type="text"
              value={invNumber}
              onChange={(e) => setInvNumber(e.target.value)}
              className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-amber-400 font-mono font-bold"
            />
          </div>

          <div className="space-y-2 text-xs">
            {invLines.map((line, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2">
                <input
                  type="text"
                  placeholder="Description"
                  value={line.desc}
                  onChange={(e) => {
                    const copy = [...invLines];
                    copy[idx].desc = e.target.value;
                    setInvLines(copy);
                  }}
                  className="col-span-6 bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-white"
                />
                <input
                  type="number"
                  min={1}
                  value={line.qty}
                  onChange={(e) => {
                    const copy = [...invLines];
                    copy[idx].qty = Number(e.target.value) || 1;
                    setInvLines(copy);
                  }}
                  className="col-span-2 bg-zinc-900 border border-zinc-800 rounded-xl px-2 py-2 text-white font-mono text-center"
                />
                <input
                  type="number"
                  min={0}
                  value={line.price}
                  onChange={(e) => {
                    const copy = [...invLines];
                    copy[idx].price = Number(e.target.value) || 0;
                    setInvLines(copy);
                  }}
                  className="col-span-3 bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-white font-mono"
                />
                <button
                  onClick={() => setInvLines(invLines.filter((_, i) => i !== idx))}
                  className="col-span-1 text-red-400 font-bold"
                >
                  ✕
                </button>
              </div>
            ))}
            <button
              onClick={() => setInvLines([...invLines, { desc: '', qty: 1, price: 0 }])}
              className="text-amber-400 font-bold underline"
            >
              + Add Line Item
            </button>
          </div>

          <div className="bg-white text-black p-6 rounded-2xl space-y-3 text-xs">
            <div className="flex justify-between items-start border-b border-zinc-200 pb-3">
              <div>
                <h5 className="font-serif font-black text-base">RAPID LOUNGE VOI</h5>
                <p className="text-[10px] text-zinc-600">M-Pesa Till: 1815773 • Head Office: 1346033</p>
                <p className="text-[10px] text-zinc-600">WhatsApp / Tel: 0788652156</p>
              </div>
              <div className="text-right font-mono">
                <p className="font-black text-sm">INVOICE</p>
                <p className="text-[10px]">{invNumber}</p>
                <p className="text-[10px]">{invDate}</p>
              </div>
            </div>
            <p className="text-[11px]">
              <strong>Bill To:</strong> {invClient || 'Client Name'} {invPhone ? `(${invPhone})` : ''}
            </p>
            <table className="w-full text-left border-t border-b border-zinc-200">
              <thead className="text-[10px] uppercase text-zinc-500">
                <tr>
                  <th className="py-2">Item</th>
                  <th className="py-2 text-center">Qty</th>
                  <th className="py-2 text-right">Amount (KES)</th>
                </tr>
              </thead>
              <tbody>
                {invLines.map((l, i) => (
                  <tr key={i} className="border-t border-zinc-100">
                    <td className="py-1.5">{l.desc || '—'}</td>
                    <td className="py-1.5 text-center font-mono">{l.qty}</td>
                    <td className="py-1.5 text-right font-mono">
                      {(Number(l.qty) * Number(l.price)).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="text-right font-mono text-sm font-black pt-1">
              TOTAL DUE: KES {invoiceSubtotal.toLocaleString()}
            </div>
          </div>
        </div>
      )}

      {/* 6. GENERATOR / WATER / MAINTENANCE SCHEDULE */}
      {subTab === 'maintenance' && (
        <div className="bg-zinc-950 border border-zinc-800 p-6 rounded-2xl space-y-5">
          <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider">
            🔧 Generator, Water, Gas &amp; Servicing Log
          </h4>
          <form onSubmit={handleAddMaint} className="grid grid-cols-1 sm:grid-cols-5 gap-3 text-xs">
            <select
              value={mAsset}
              onChange={(e) => setMAsset(e.target.value)}
              className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-white"
            >
              <option>Generator</option>
              <option>Cooking Gas</option>
              <option>Water Tank</option>
              <option>Fridges / Freezer</option>
              <option>Sound / DJ System</option>
              <option>Rooms / Plumbing</option>
            </select>
            <input
              type="text"
              placeholder="Action (e.g. 20L Diesel Refill)"
              value={mTask}
              onChange={(e) => setMTask(e.target.value)}
              className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-white"
            />
            <input
              type="number"
              placeholder="Cost (KES)"
              value={mCost}
              onChange={(e) => setMCost(e.target.value)}
              className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-white font-mono"
            />
            <input
              type="date"
              value={mNextDue}
              onChange={(e) => setMNextDue(e.target.value)}
              title="Next due date"
              className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-white font-mono"
            />
            <button
              type="submit"
              className="bg-amber-500 hover:bg-amber-600 text-black font-bold rounded-xl px-4 py-2.5"
            >
              + Log Task
            </button>
          </form>

          <div className="space-y-2">
            {maintLogs.map((row) => (
              <div
                key={row.id}
                className="p-3 bg-zinc-900 border border-zinc-800 rounded-xl flex justify-between items-center text-xs"
              >
                <div>
                  <p className="font-bold text-white">
                    {row.asset_name} — {row.task_description}
                  </p>
                  <p className="text-[10px] text-zinc-400 font-mono">
                    Done: {row.service_date} {row.next_due_date ? `• Next Due: ${row.next_due_date}` : ''}
                  </p>
                </div>
                <span className="font-mono font-bold text-amber-400">
                  KES {Number(row.cost || 0).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};