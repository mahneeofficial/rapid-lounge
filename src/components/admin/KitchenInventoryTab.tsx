import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { KitchenTableRow, type KitchenEntry } from './kitchen/KitchenTableRow';
import { KitchenSummaryHeader } from './kitchen/KitchenSummaryHeader';
import { isTrackedKitchenBarItem, parseSoldQuantitiesFromOrders } from './kitchen/kitchenUtils';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000').replace(/\/$/, '');

interface KitchenInventoryTabProps {
  staffSessionToken?: string;
}

export const KitchenInventoryTab: React.FC<KitchenInventoryTabProps> = ({ staffSessionToken }) => {
  const todayStr = new Date().toISOString().slice(0, 10);
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [entries, setEntries] = useState<KitchenEntry[]>([]);
  const [existingLogIds, setExistingLogIds] = useState<Record<number, number>>({});
  const [systemSoldMap, setSystemSoldMap] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [sendingDigest, setSendingDigest] = useState(false);
  const [filterMode, setFilterMode] = useState<'all' | 'low' | 'waste'>('all');
  const [savedBanner, setSavedBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const authHeaders = useCallback((): Record<string, string> => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (staffSessionToken) headers.Authorization = `Bearer ${staffSessionToken}`;
    return headers;
  }, [staffSessionToken]);

  const loadShiftData = useCallback(async () => {
    setLoading(true);
    setSavedBanner(null);
    try {
      const res = await fetch(
        `${API_BASE}/api/staff/kitchen-data?date=${encodeURIComponent(selectedDate)}`,
        {
          method: 'GET',
          credentials: 'include',
          headers: authHeaders(),
        }
      );
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error || 'Could not load kitchen & bar sheet.');
      }

      const menuData = Array.isArray(json.menu_items) ? json.menu_items : [];
      const logData = Array.isArray(json.kitchen_logs) ? json.kitchen_logs : [];
      const orderData = Array.isArray(json.orders) ? json.orders : [];

      const soldMap = parseSoldQuantitiesFromOrders(orderData, selectedDate);
      setSystemSoldMap(soldMap);

      const savedMap: Record<number, any> = {};
      const idMap: Record<number, number> = {};
      logData.forEach((row: any) => {
        savedMap[row.menu_item_id] = row;
        if (row.id !== undefined) idMap[row.menu_item_id] = Number(row.id);
      });
      setExistingLogIds(idMap);

      const trackedItems = menuData.filter((item: any) => isTrackedKitchenBarItem(item, savedMap));
      const sourceList = trackedItems.length > 0 ? trackedItems : menuData;

      setEntries(
        sourceList.map((item: any) => {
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
        })
      );
    } catch (err: any) {
      setSavedBanner({
        type: 'error',
        text: err?.message || 'Could not load kitchen & bar sheet.',
      });
    } finally {
      setLoading(false);
    }
  }, [authHeaders, selectedDate]);

  useEffect(() => {
    loadShiftData();
  }, [loadShiftData]);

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
      const payloadEntries = entries.map((e) => ({
        id: existingLogIds[e.id] || undefined,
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
      }));

      const res = await fetch(`${API_BASE}/api/staff/kitchen-logs`, {
        method: 'POST',
        credentials: 'include',
        headers: authHeaders(),
        body: JSON.stringify({ entries: payloadEntries }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error || 'Could not sync kitchen & bar log.');
      }

      if (json?.savedIds && typeof json.savedIds === 'object') {
        setExistingLogIds((prev) => ({ ...prev, ...json.savedIds }));
      }
      setSavedBanner({ type: 'success', text: `Synced kitchen & bar stock sheet for ${selectedDate}!` });
      setTimeout(() => setSavedBanner(null), 3500);
    } catch (err: any) {
      setSavedBanner({ type: 'error', text: `Save failed: ${err?.message || 'Could not sync kitchen & bar log.'}` });
    } finally {
      setSaving(false);
    }
  };

  const handleSendDigest = async () => {
    setSendingDigest(true);
    setSavedBanner(null);
    try {
      const lowStockItems = entries
        .map((e) => ({ name: e.name, category: e.category, remaining: Math.max(0, e.opening + e.added - e.sold - e.wasted), parLevel: e.parLevel }))
        .filter((e) => e.remaining <= e.parLevel);
      const wastedItems = entries
        .filter((e) => e.wasted > 0)
        .map((e) => ({ name: e.name, wasted: e.wasted, wasteLoss: e.wasted * e.unitCost, reason: e.wasteReason || '-' }));

      const res = await fetch(`${API_BASE}/api/kitchen/send-digest`, {
        method: 'POST',
        credentials: 'include',
        headers: authHeaders(),
        body: JSON.stringify({ date: selectedDate, lowStockItems, wastedItems, totalWasteLoss: totals.totalWasteLoss }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.ok) throw new Error(json?.error || 'Could not send digest email.');
      setSavedBanner({ type: 'success', text: `Low-stock & wastage digest emailed to ${json.recipient}!` });
      setTimeout(() => setSavedBanner(null), 4500);
    } catch (err: any) {
      setSavedBanner({ type: 'error', text: `Digest failed: ${err?.message || 'Server error.'}` });
    } finally {
      setSendingDigest(false);
    }
  };

  const handleExportCSV = () => {
    const headers = ['Date', 'Item', 'Category', 'Opening', 'Added', 'System Sold', 'Sheet Sold', 'Sold Variance', 'Wasted', 'Remaining', 'Unit Cost (KES)', 'Waste Loss (KES)', 'Expected Revenue (KES)', 'QC Passed', 'Waste Reason'];
    const rows = entries.map((e) => {
      const sysSold = systemSoldMap[e.name.trim().toLowerCase()] || 0;
      const remaining = Math.max(0, e.opening + e.added - e.sold - e.wasted);
      return [selectedDate, `"${e.name}"`, `"${e.category}"`, e.opening, e.added, sysSold, e.sold, e.sold - sysSold, e.wasted, remaining, e.unitCost, e.wasted * e.unitCost, e.sold * e.sellingPrice, e.qcPassed ? 'YES' : 'NO', `"${e.wasteReason}"`].join(',');
    });
    const csv = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows].join('\n');
    const a = document.createElement('a');
    a.href = encodeURI(csv);
    a.download = `Rapid_Kitchen_Bar_Log_${selectedDate}.csv`;
    a.click();
  };

  const totals = useMemo(() => {
    let totalSold = 0;
    let totalSystemSold = 0;
    let totalWasteLoss = 0;
    let expectedRevenue = 0;
    let lowStockCount = 0;

    entries.forEach((e) => {
      const sysSold = systemSoldMap[e.name.trim().toLowerCase()] || 0;
      const remaining = e.opening + e.added - e.sold - e.wasted;
      totalSold += e.sold;
      totalSystemSold += sysSold;
      totalWasteLoss += e.wasted * e.unitCost;
      expectedRevenue += e.sold * e.sellingPrice;
      if (remaining <= e.parLevel) lowStockCount++;
    });

    return { totalSold, totalSystemSold, soldVariance: totalSold - totalSystemSold, totalWasteLoss, expectedRevenue, lowStockCount };
  }, [entries, systemSoldMap]);

  const visibleEntries = entries.filter((e) => {
    const remaining = e.opening + e.added - e.sold - e.wasted;
    if (filterMode === 'low') return remaining <= e.parLevel;
    if (filterMode === 'waste') return e.wasted > 0;
    return true;
  });

  return (
    <div className="space-y-6">
      <KitchenSummaryHeader
        selectedDate={selectedDate}
        setSelectedDate={setSelectedDate}
        saving={saving}
        sendingDigest={sendingDigest}
        savedBanner={savedBanner}
        totals={totals}
        onSyncSystemSold={handleSyncSystemSold}
        onExportCSV={handleExportCSV}
        onSendDigest={handleSendDigest}
        onSaveLog={handleSaveLog}
      />

      <div className="flex flex-wrap gap-2">
        {[
          { key: 'all', label: `All Items (${entries.length})` },
          { key: 'low', label: `Needs Restock (${totals.lowStockCount})` },
          { key: 'waste', label: `Has Waste (${entries.filter((e) => e.wasted > 0).length})` },
        ].map((t) => (
          <button key={t.key} onClick={() => setFilterMode(t.key as 'all' | 'low' | 'waste')} className={`px-3.5 py-2 rounded-xl text-xs font-bold transition ${filterMode === t.key ? 'bg-amber-500 text-black' : 'bg-zinc-950 border border-zinc-800 text-zinc-400 hover:text-white'}`}>
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <p className="text-xs text-zinc-500 font-mono text-center py-8">Loading kitchen &amp; bar sheet...</p>
      ) : visibleEntries.length === 0 ? (
        <div className="p-8 bg-zinc-950 border border-zinc-800 rounded-2xl text-center text-xs text-zinc-500 font-mono">No items match this filter.</div>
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