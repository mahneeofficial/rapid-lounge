import React, { useState, useEffect, useMemo } from 'react';
import { supabase } from '../../supabaseClient';

interface KitchenEntry {
  id: number;
  name: string;
  category: string;
  unitCost: number;
  sellingPrice: number;
  opening: number;
  added: number;
  sold: number;
  wasted: number;
  parLevel: number;
  wasteReason: string;
  qcPassed: boolean;
  qcNote: string;
}

export const KitchenInventoryTab: React.FC = () => {
  const todayStr = new Date().toISOString().slice(0, 10);
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [entries, setEntries] = useState<KitchenEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [filterMode, setFilterMode] = useState<'all' | 'low' | 'waste'>('all');
  const [savedBanner, setSavedBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    loadShiftData();
  }, [selectedDate]);

  const loadShiftData = async () => {
    setLoading(true);

    const [{ data: menuData }, { data: logData }] = await Promise.all([
      supabase.from('menu_items').select('*').order('name', { ascending: true }),
      supabase.from('kitchen_logs').select('*').eq('log_date', selectedDate),
    ]);

    const savedMap: Record<number, any> = {};
    (logData || []).forEach((row: any) => {
      savedMap[row.menu_item_id] = row;
    });

    const foodItems = (menuData || []).filter(
      (item: any) =>
        String(item.category || '').toLowerCase().includes('grill') ||
        String(item.category || '').toLowerCase().includes('nyama') ||
        String(item.category || '').toLowerCase().includes('food') ||
        String(item.category || '').toLowerCase().includes('snack') ||
        savedMap[item.id]
    );

    const sourceList = foodItems.length > 0 ? foodItems : menuData || [];

    const hydrated: KitchenEntry[] = sourceList.map((item: any) => {
      const prev = savedMap[item.id] || {};
      const sellPrice = Number(item.price || 0);
      return {
        id: item.id,
        name: item.name,
        category: item.category || 'Kitchen / Food',
        unitCost: prev.unit_cost !== undefined ? Number(prev.unit_cost) : Math.round(sellPrice * 0.55),
        sellingPrice: sellPrice,
        opening: prev.opening !== undefined ? Number(prev.opening) : Number(item.stock_quantity ?? 20),
        added: prev.added !== undefined ? Number(prev.added) : 0,
        sold: prev.sold !== undefined ? Number(prev.sold) : 0,
        wasted: prev.wasted !== undefined ? Number(prev.wasted) : 0,
        parLevel: prev.par_level !== undefined ? Number(prev.par_level) : 5,
        wasteReason: prev.waste_reason || '',
        qcPassed: Boolean(prev.qc_passed),
        qcNote: prev.qc_note || '',
      };
    });

    setEntries(hydrated);
    setLoading(false);
  };

  const updateField = <K extends keyof KitchenEntry>(
    id: number,
    field: K,
    value: KitchenEntry[K]
  ) => {
    setEntries((prev) =>
      prev.map((row) => (row.id === id ? { ...row, [field]: value } : row))
    );
  };

  const handleSaveLog = async () => {
    if (entries.length === 0) return;
    setSaving(true);
    setSavedBanner(null);

    const payload = entries.map((e) => ({
      log_date: selectedDate,
      menu_item_id: e.id,
      name: e.name,
      category: e.category,
      unit_cost: e.unitCost,
      selling_price: e.sellingPrice,
      opening: e.opening,
      added: e.added,
      sold: e.sold,
      wasted: e.wasted,
      par_level: e.parLevel,
      waste_reason: e.wasteReason,
      qc_passed: e.qcPassed,
      qc_note: e.qcNote,
      updated_at: new Date().toISOString(),
    }));

    const { error } = await supabase
      .from('kitchen_logs')
      .upsert(payload, { onConflict: 'log_date,menu_item_id' });

    setSaving(false);
    if (error) {
      setSavedBanner({ type: 'error', text: `Supabase save failed: ${error.message}` });
    } else {
      setSavedBanner({
        type: 'success',
        text: `Synced kitchen stock sheet for ${selectedDate} to Supabase!`,
      });
      setTimeout(() => setSavedBanner(null), 3500);
    }
  };

  const handleExportCSV = () => {
    const headers = [
      'Date',
      'Item',
      'Category',
      'Opening',
      'Added',
      'Sold',
      'Wasted',
      'Remaining',
      'Unit Cost (KES)',
      'Waste Loss (KES)',
      'Expected Revenue (KES)',
      'QC Passed',
      'Waste Reason',
    ];
    const rows = entries.map((e) => {
      const remaining = Math.max(0, e.opening + e.added - e.sold - e.wasted);
      const wasteLoss = e.wasted * e.unitCost;
      const revenue = e.sold * e.sellingPrice;
      return [
        selectedDate,
        `"${e.name}"`,
        `"${e.category}"`,
        e.opening,
        e.added,
        e.sold,
        e.wasted,
        remaining,
        e.unitCost,
        wasteLoss,
        revenue,
        e.qcPassed ? 'YES' : 'NO',
        `"${e.wasteReason}"`,
      ].join(',');
    });
    const csv = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows].join('\n');
    const a = document.createElement('a');
    a.href = encodeURI(csv);
    a.download = `Rapid_Kitchen_Log_${selectedDate}.csv`;
    a.click();
  };

  const totals = useMemo(() => {
    let totalSold = 0;
    let totalWasted = 0;
    let totalWasteLoss = 0;
    let expectedRevenue = 0;
    let lowStockCount = 0;

    entries.forEach((e) => {
      const remaining = e.opening + e.added - e.sold - e.wasted;
      totalSold += e.sold;
      totalWasted += e.wasted;
      totalWasteLoss += e.wasted * e.unitCost;
      expectedRevenue += e.sold * e.sellingPrice;
      if (remaining <= e.parLevel) lowStockCount++;
    });

    return { totalSold, totalWasted, totalWasteLoss, expectedRevenue, lowStockCount };
  }, [entries]);

  const visibleEntries = entries.filter((e) => {
    const remaining = e.opening + e.added - e.sold - e.wasted;
    if (filterMode === 'low') return remaining <= e.parLevel;
    if (filterMode === 'waste') return e.wasted > 0;
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="bg-zinc-950 border border-zinc-800 p-6 rounded-2xl space-y-4">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider">
              🍳 Kitchen Quantity, Waste & Quality Control (Supabase Synced)
            </h4>
            <p className="text-xs text-zinc-400 mt-1">
              Track daily opening portions, restocks, portions sold, spoilage/waste loss in KES, and chef quality checks across all devices.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white font-mono"
            />
            <button
              onClick={handleExportCSV}
              className="bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-bold px-3.5 py-2 rounded-xl text-xs transition"
            >
              ⬇️ Export CSV
            </button>
            <button
              onClick={handleSaveLog}
              disabled={saving}
              className="bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-black font-bold px-4 py-2 rounded-xl text-xs transition"
            >
              {saving ? 'Syncing...' : '💾 Save Shift Log'}
            </button>
          </div>
        </div>

        {savedBanner && (
          <div
            className={`text-xs font-bold p-3 rounded-xl border ${
              savedBanner.type === 'success'
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                : 'bg-red-500/15 border-red-500/40 text-red-300'
            }`}
          >
            {savedBanner.text}
          </div>
        )}

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="bg-zinc-900 border border-zinc-800 p-3.5 rounded-xl">
            <p className="text-[10px] text-zinc-500 font-mono uppercase">Portions Sold</p>
            <p className="text-lg font-black text-white font-mono mt-0.5">{totals.totalSold}</p>
          </div>
          <div className="bg-emerald-500/10 border border-emerald-500/30 p-3.5 rounded-xl">
            <p className="text-[10px] text-emerald-400 font-mono uppercase">Expected Sales</p>
            <p className="text-lg font-black text-emerald-300 font-mono mt-0.5">
              KES {totals.expectedRevenue.toLocaleString()}
            </p>
          </div>
          <div className="bg-red-500/10 border border-red-500/30 p-3.5 rounded-xl">
            <p className="text-[10px] text-red-400 font-mono uppercase">Waste Loss</p>
            <p className="text-lg font-black text-red-300 font-mono mt-0.5">
              KES {totals.totalWasteLoss.toLocaleString()}
            </p>
          </div>
          <div className="bg-amber-500/10 border border-amber-500/30 p-3.5 rounded-xl">
            <p className="text-[10px] text-amber-400 font-mono uppercase">Low-Stock Alerts</p>
            <p className="text-lg font-black text-amber-300 font-mono mt-0.5">
              {totals.lowStockCount} items
            </p>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          { key: 'all', label: `All Items (${entries.length})` },
          { key: 'low', label: `⚠️ Needs Restock (${totals.lowStockCount})` },
          { key: 'waste', label: `🗑️ Has Waste (${entries.filter((e) => e.wasted > 0).length})` },
        ].map((t) => (
          <button
            key={t.key}
            onClick={() => setFilterMode(t.key as 'all' | 'low' | 'waste')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition ${
              filterMode === t.key
                ? 'bg-amber-500 text-black'
                : 'bg-zinc-950 border border-zinc-800 text-zinc-400 hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <p className="text-xs text-zinc-500 font-mono text-center py-8">Loading kitchen sheet...</p>
      ) : visibleEntries.length === 0 ? (
        <div className="p-8 bg-zinc-950 border border-zinc-800 rounded-2xl text-center text-xs text-zinc-500 font-mono">
          No items match this filter.
        </div>
      ) : (
        <div className="bg-zinc-950 border border-zinc-800 rounded-2xl overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[920px]">
            <thead className="bg-zinc-900 text-zinc-400 uppercase text-[10px] border-b border-zinc-800 font-mono">
              <tr>
                <th className="p-3">Item & Category</th>
                <th className="p-3 text-center">Opening</th>
                <th className="p-3 text-center">Added</th>
                <th className="p-3 text-center">Sold</th>
                <th className="p-3 text-center">Wasted</th>
                <th className="p-3 text-center">Remaining</th>
                <th className="p-3 text-center">Unit Cost</th>
                <th className="p-3">QC Check & Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800">
              {visibleEntries.map((row) => {
                const remaining = row.opening + row.added - row.sold - row.wasted;
                const isLow = remaining <= row.parLevel;
                return (
                  <tr key={row.id} className="hover:bg-zinc-900/40">
                    <td className="p-3">
                      <p className="font-bold text-white">{row.name}</p>
                      <p className="text-[10px] text-amber-400 font-mono">{row.category}</p>
                    </td>
                    <td className="p-2 text-center">
                      <input
                        type="number"
                        min={0}
                        value={row.opening}
                        onChange={(e) => updateField(row.id, 'opening', Math.max(0, Number(e.target.value)))}
                        className="w-16 bg-zinc-900 border border-zinc-700 rounded-lg px-2 py-1 text-center font-mono text-white"
                      />
                    </td>
                    <td className="p-2 text-center">
                      <input
                        type="number"
                        min={0}
                        value={row.added}
                        onChange={(e) => updateField(row.id, 'added', Math.max(0, Number(e.target.value)))}
                        className="w-16 bg-zinc-900 border border-zinc-700 rounded-lg px-2 py-1 text-center font-mono text-emerald-300"
                      />
                    </td>
                    <td className="p-2 text-center">
                      <input
                        type="number"
                        min={0}
                        value={row.sold}
                        onChange={(e) => updateField(row.id, 'sold', Math.max(0, Number(e.target.value)))}
                        className="w-16 bg-zinc-900 border border-zinc-700 rounded-lg px-2 py-1 text-center font-mono text-amber-300"
                      />
                    </td>
                    <td className="p-2 text-center">
                      <input
                        type="number"
                        min={0}
                        value={row.wasted}
                        onChange={(e) => updateField(row.id, 'wasted', Math.max(0, Number(e.target.value)))}
                        className="w-16 bg-zinc-900 border border-zinc-700 rounded-lg px-2 py-1 text-center font-mono text-red-400"
                      />
                    </td>
                    <td className="p-2 text-center font-mono font-black">
                      <span
                        className={`px-2.5 py-1 rounded-lg ${
                          remaining < 0
                            ? 'bg-red-500/30 text-red-300'
                            : isLow
                            ? 'bg-amber-500/20 text-amber-400'
                            : 'bg-emerald-500/20 text-emerald-400'
                        }`}
                      >
                        {remaining}
                      </span>
                    </td>
                    <td className="p-2 text-center">
                      <input
                        type="number"
                        min={0}
                        value={row.unitCost}
                        onChange={(e) => updateField(row.id, 'unitCost', Math.max(0, Number(e.target.value)))}
                        className="w-20 bg-zinc-900 border border-zinc-700 rounded-lg px-2 py-1 text-center font-mono text-zinc-200"
                      />
                    </td>
                    <td className="p-2 space-y-1.5">
                      <label className="flex items-center gap-2 text-[10px] font-bold text-zinc-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={row.qcPassed}
                          onChange={(e) => updateField(row.id, 'qcPassed', e.target.checked)}
                          className="accent-emerald-500"
                        />
                        <span className={row.qcPassed ? 'text-emerald-400' : 'text-zinc-500'}>
                          {row.qcPassed ? 'QC Passed ✓' : 'Mark QC Passed'}
                        </span>
                      </label>
                      <input
                        type="text"
                        placeholder="Waste / QC note (e.g. burnt, expired)"
                        value={row.wasteReason}
                        onChange={(e) => updateField(row.id, 'wasteReason', e.target.value)}
                        className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-2 py-1 text-[10px] text-white"
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};