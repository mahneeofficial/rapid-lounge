import React, { useState, useEffect, useMemo } from 'react';
import { supabase } from '../../supabaseClient';
import { adminInsert, adminUpdate } from '../../utils/adminApi';
import { KitchenTableRow, type KitchenEntry } from './kitchen/KitchenTableRow';

const parseSoldQuantitiesFromOrders = (orders: any[], targetDate: string) => {
  const soldByName: Record<string, number> = {};

  orders.forEach((o) => {
    const status = String(o?.status || '').toUpperCase();
    if (
      status.includes('NO-SHOW') ||
      status.includes('CANCELLED') ||
      status.includes('VOIDED')
    ) {
      return;
    }

    const rawDate = o?.created_at || o?.updated_at || '';
    if (rawDate && String(rawDate).slice(0, 10) !== targetDate) {
      return;
    }

    const cleaned = String(o?.unit_booked || '')
      .replace(/\s*\[CASH:[^\]]+\]/gi, '')
      .trim();
    const match = cleaned.match(/\[(.*)\]\s*$/);
    if (!match?.[1]) return;

    match[1]
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean)
      .forEach((part) => {
        const qtyMatch = part.match(/^(\d+)x\s+(.+)$/i);
        const qty = qtyMatch ? Math.max(1, parseInt(qtyMatch[1], 10)) : 1;
        const itemName = (qtyMatch ? qtyMatch[2] : part).trim().toLowerCase();
        if (!itemName) return;
        soldByName[itemName] = (soldByName[itemName] || 0) + qty;
      });
  });

  return soldByName;
};

export const KitchenInventoryTab: React.FC = () => {
  const todayStr = new Date().toISOString().slice(0, 10);
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [entries, setEntries] = useState<KitchenEntry[]>([]);
  const [existingLogIds, setExistingLogIds] = useState<Record<number, number>>({});
  const [systemSoldMap, setSystemSoldMap] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [filterMode, setFilterMode] = useState<'all' | 'low' | 'waste'>('all');
  const [savedBanner, setSavedBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  useEffect(() => {
    loadShiftData();
  }, [selectedDate]);

  const loadShiftData = async () => {
    setLoading(true);
    const [{ data: menuData }, { data: logData }, { data: orderData }] = await Promise.all([
      supabase.from('menu_items').select('*').order('name', { ascending: true }),
      supabase.from('kitchen_logs').select('*').eq('log_date', selectedDate),
      supabase.from('orders').select('unit_booked, status, created_at'),
    ]);

    const soldMap = parseSoldQuantitiesFromOrders(orderData || [], selectedDate);
    setSystemSoldMap(soldMap);

    const savedMap: Record<number, any> = {};
    const idMap: Record<number, number> = {};
    (logData || []).forEach((row: any) => {
      savedMap[row.menu_item_id] = row;
      if (row.id !== undefined) idMap[row.menu_item_id] = Number(row.id);
    });
    setExistingLogIds(idMap);

    const trackedItems = (menuData || []).filter((item: any) => {
      const cat = String(item.category || '').toLowerCase();
      return (
        cat.includes('grill') ||
        cat.includes('nyama') ||
        cat.includes('food') ||
        cat.includes('snack') ||
        cat.includes('bar') ||
        cat.includes('drink') ||
        cat.includes('cocktail') ||
        cat.includes('beer') ||
        cat.includes('spirit') ||
        cat.includes('wine') ||
        cat.includes('whisk') ||
        cat.includes('vodka') ||
        cat.includes('gin') ||
        cat.includes('rum') ||
        cat.includes('shot') ||
        cat.includes('bottle') ||
        cat.includes('beverage') ||
        cat.includes('soft') ||
        savedMap[item.id]
      );
    });

    const sourceList = trackedItems.length > 0 ? trackedItems : menuData || [];

    const hydrated: KitchenEntry[] = sourceList.map((item: any) => {
      const prev = savedMap[item.id] || {};
      const sellPrice = Number(item.price || 0);
      const sysSold = soldMap[String(item.name || '').trim().toLowerCase()] || 0;
      return {
        id: item.id,
        name: item.name,
        category: item.category || 'Kitchen / Bar',
        unitCost: prev.unit_cost !== undefined ? Number(prev.unit_cost) : Math.round(sellPrice * 0.55),
        sellingPrice: sellPrice,
        opening: prev.opening !== undefined ? Number(prev.opening) : Number(item.stock_quantity ?? 20),
        added: prev.added !== undefined ? Number(prev.added) : 0,
        sold: prev.sold !== undefined ? Number(prev.sold) : sysSold,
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

  const handleSyncSystemSold = () => {
    let updatedCount = 0;
    setEntries((prev) =>
      prev.map((row) => {
        const sysSold = systemSoldMap[row.name.trim().toLowerCase()] || 0;
        if (sysSold !== row.sold && sysSold > 0) {
          updatedCount++;
          return { ...row, sold: sysSold };
        }
        return row;
      })
    );
    setSavedBanner({
      type: 'success',
      text:
        updatedCount > 0
          ? `Synced ${updatedCount} item(s) from ${selectedDate} orders. Click "Save Shift Log" to persist.`
          : `No new order quantities found to sync for ${selectedDate}.`,
    });
    setTimeout(() => setSavedBanner(null), 4000);
  };

  const updateField = <K extends keyof KitchenEntry>(id: number, field: K, value: KitchenEntry[K]) => {
    setEntries((prev) => prev.map((row) => (row.id === id ? { ...row, [field]: value } : row)));
  };

  const handleSaveLog = async () => {
    if (entries.length === 0) return;
    setSaving(true);
    setSavedBanner(null);

    try {
      const updatedIds: Record<number, number> = { ...existingLogIds };
      const nowIso = new Date().toISOString();

      await Promise.all(
        entries.map(async (e) => {
          const rowPayload = {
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
            updated_at: nowIso,
          };

          const existingId = updatedIds[e.id];
          if (existingId) {
            await adminUpdate('kitchen_logs', existingId, rowPayload);
          } else {
            const inserted = await adminInsert<any>('kitchen_logs', rowPayload);
            const row = Array.isArray(inserted) ? inserted[0] : inserted;
            if (row?.id !== undefined) updatedIds[e.id] = Number(row.id);
          }
        })
      );

      setExistingLogIds(updatedIds);
      setSavedBanner({
        type: 'success',
        text: `Synced kitchen & bar stock sheet for ${selectedDate} to Supabase!`,
      });
      setTimeout(() => setSavedBanner(null), 3500);
    } catch (err: any) {
      setSavedBanner({
        type: 'error',
        text: `Save failed: ${err?.message || 'Could not sync kitchen & bar log.'}`,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleExportCSV = () => {
    const headers = [
      'Date',
      'Item',
      'Category',
      'Opening',
      'Added',
      'System Sold',
      'Sheet Sold',
      'Sold Variance',
      'Wasted',
      'Remaining',
      'Unit Cost (KES)',
      'Waste Loss (KES)',
      'Expected Revenue (KES)',
      'QC Passed',
      'Waste Reason',
    ];
    const rows = entries.map((e) => {
      const sysSold = systemSoldMap[e.name.trim().toLowerCase()] || 0;
      const remaining = Math.max(0, e.opening + e.added - e.sold - e.wasted);
      return [
        selectedDate,
        `"${e.name}"`,
        `"${e.category}"`,
        e.opening,
        e.added,
        sysSold,
        e.sold,
        e.sold - sysSold,
        e.wasted,
        remaining,
        e.unitCost,
        e.wasted * e.unitCost,
        e.sold * e.sellingPrice,
        e.qcPassed ? 'YES' : 'NO',
        `"${e.wasteReason}"`,
      ].join(',');
    });
    const csv = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.join('\n')].join('\n');
    const a = document.createElement('a');
    a.href = encodeURI(csv);
    a.download = `Rapid_Kitchen_Bar_Log_${selectedDate}.csv`;
    a.click();
  };

  const totals = useMemo(() => {
    let totalSold = 0;
    let totalSystemSold = 0;
    let totalWasted = 0;
    let totalWasteLoss = 0;
    let expectedRevenue = 0;
    let lowStockCount = 0;

    entries.forEach((e) => {
      const sysSold = systemSoldMap[e.name.trim().toLowerCase()] || 0;
      const remaining = e.opening + e.added - e.sold - e.wasted;
      totalSold += e.sold;
      totalSystemSold += sysSold;
      totalWasted += e.wasted;
      totalWasteLoss += e.wasted * e.unitCost;
      expectedRevenue += e.sold * e.sellingPrice;
      if (remaining <= e.parLevel) lowStockCount++;
    });

    return {
      totalSold,
      totalSystemSold,
      soldVariance: totalSold - totalSystemSold,
      totalWasted,
      totalWasteLoss,
      expectedRevenue,
      lowStockCount,
    };
  }, [entries, systemSoldMap]);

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
              Kitchen &amp; Bar Quantity, Waste &amp; Quality Control (Supabase Synced)
            </h4>
            <p className="text-xs text-zinc-400 mt-1">
              Track daily opening portions/bottles, restocks, system-synced order sales, spoilage/breakage loss in KES, and quality checks.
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
              onClick={handleSyncSystemSold}
              className="bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 border border-sky-500/40 font-bold px-3.5 py-2 rounded-xl text-xs transition"
            >
              ↻ Sync System Sold
            </button>
            <button
              onClick={handleExportCSV}
              className="bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-bold px-3.5 py-2 rounded-xl text-xs transition"
            >
              Export CSV
            </button>
            <button
              onClick={handleSaveLog}
              disabled={saving}
              className="bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-black font-bold px-4 py-2 rounded-xl text-xs transition"
            >
              {saving ? 'Syncing...' : 'Save Shift Log'}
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

        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
          <div className="bg-zinc-900 border border-zinc-800 p-3.5 rounded-xl">
            <p className="text-[10px] text-zinc-500 font-mono uppercase">Sheet Sold</p>
            <p className="text-lg font-black text-white font-mono mt-0.5">{totals.totalSold}</p>
          </div>
          <div className="bg-sky-500/10 border border-sky-500/30 p-3.5 rounded-xl">
            <p className="text-[10px] text-sky-400 font-mono uppercase">System Sold (Orders)</p>
            <p className="text-lg font-black text-sky-300 font-mono mt-0.5">
              {totals.totalSystemSold}
              {totals.soldVariance !== 0 && (
                <span className="text-[10px] ml-1.5 text-amber-300">
                  ({totals.soldVariance > 0 ? '+' : ''}
                  {totals.soldVariance})
                </span>
              )}
            </p>
          </div>
          <div className="bg-emerald-500/10 border border-emerald-500/30 p-3.5 rounded-xl">
            <p className="text-[10px] text-emerald-400 font-mono uppercase">Expected Sales</p>
            <p className="text-lg font-black text-emerald-300 font-mono mt-0.5">
              KES {totals.expectedRevenue.toLocaleString()}
            </p>
          </div>
          <div className="bg-red-500/10 border border-red-500/30 p-3.5 rounded-xl">
            <p className="text-[10px] text-red-400 font-mono uppercase">Waste / Breakage Loss</p>
            <p className="text-lg font-black text-red-300 font-mono mt-0.5">
              KES {totals.totalWasteLoss.toLocaleString()}
            </p>
          </div>
          <div className="bg-amber-500/10 border border-amber-500/30 p-3.5 rounded-xl col-span-2 lg:col-span-1">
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
          { key: 'low', label: `Needs Restock (${totals.lowStockCount})` },
          { key: 'waste', label: `Has Waste (${entries.filter((e) => e.wasted > 0).length})` },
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
        <p className="text-xs text-zinc-500 font-mono text-center py-8">Loading kitchen &amp; bar sheet...</p>
      ) : visibleEntries.length === 0 ? (
        <div className="p-8 bg-zinc-950 border border-zinc-800 rounded-2xl text-center text-xs text-zinc-500 font-mono">
          No items match this filter.
        </div>
      ) : (
        <div className="bg-zinc-950 border border-zinc-800 rounded-2xl overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[920px]">
            <thead className="bg-zinc-900 text-zinc-400 uppercase text-[10px] border-b border-zinc-800 font-mono">
              <tr>
                <th className="p-3">Item &amp; Category</th>
                <th className="p-3 text-center">Opening</th>
                <th className="p-3 text-center">Added</th>
                <th className="p-3 text-center">Sold</th>
                <th className="p-3 text-center">Wasted</th>
                <th className="p-3 text-center">Remaining</th>
                <th className="p-3 text-center">Unit Cost</th>
                <th className="p-3">QC Check &amp; Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800">
              {visibleEntries.map((row) => (
                <KitchenTableRow key={row.id} row={row} onUpdate={updateField} />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};