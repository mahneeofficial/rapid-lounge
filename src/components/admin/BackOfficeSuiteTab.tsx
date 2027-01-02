import React, { useState, useEffect, useCallback } from 'react';
import { adminFetchTable } from '../../utils/adminApi';
import { SupplierDebtsSection } from './backoffice/SupplierDebtsSection';
import { RoomInspectionsSection } from './backoffice/RoomInspectionsSection';
import { LostAndFoundSection } from './backoffice/LostAndFoundSection';
import { StaffAdvancesSection } from './backoffice/StaffAdvancesSection';
import { InvoiceBuilderSection } from './backoffice/InvoiceBuilderSection';
import { MaintenanceSection } from './backoffice/MaintenanceSection';

type BackOfficeSubTab = 'debts' | 'rooms' | 'lostfound' | 'advances' | 'invoice' | 'maintenance';

export const BackOfficeSuiteTab: React.FC = () => {
  const [subTab, setSubTab] = useState<BackOfficeSubTab>('debts');
  const todayStr = new Date().toISOString().slice(0, 10);
  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const [debts, setDebts] = useState<any[]>([]);
  const [inspections, setInspections] = useState<any[]>([]);
  const [lostItems, setLostItems] = useState<any[]>([]);
  const [advances, setAdvances] = useState<any[]>([]);
  const [maintLogs, setMaintLogs] = useState<any[]>([]);

  const flash = useCallback((msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(''), 3000);
  }, []);

  const fetchAll = useCallback(async () => {
    setErrorMsg('');
    try {
      const [d, r, l, a, m] = await Promise.all([
        adminFetchTable<any>('supplier_debts', { select: '*', order: 'id.desc' }),
        adminFetchTable<any>('room_inspections', { select: '*', order: 'id.desc', limit: 20 }),
        adminFetchTable<any>('lost_and_found', { select: '*', order: 'id.desc' }),
        adminFetchTable<any>('staff_advances', { select: '*', order: 'id.desc' }),
        adminFetchTable<any>('maintenance_logs', { select: '*', order: 'id.desc' }),
      ]);

      setDebts(d);
      setInspections(r);
      setLostItems(l);
      setAdvances(a);
      setMaintLogs(m);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not load back-office records.');
    }
  }, []);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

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
      {errorMsg && (
        <div className="p-3 bg-red-500/15 border border-red-500/40 text-red-300 text-xs font-bold rounded-xl">
          Error: {errorMsg}
        </div>
      )}

      {subTab === 'debts' && (
        <SupplierDebtsSection debts={debts} onRefresh={fetchAll} onFlash={flash} />
      )}
      {subTab === 'rooms' && (
        <RoomInspectionsSection
          todayStr={todayStr}
          inspections={inspections}
          onRefresh={fetchAll}
          onFlash={flash}
        />
      )}
      {subTab === 'lostfound' && (
        <LostAndFoundSection
          todayStr={todayStr}
          lostItems={lostItems}
          onRefresh={fetchAll}
          onFlash={flash}
        />
      )}
      {subTab === 'advances' && (
        <StaffAdvancesSection
          todayStr={todayStr}
          advances={advances}
          onRefresh={fetchAll}
          onFlash={flash}
        />
      )}
      {subTab === 'invoice' && <InvoiceBuilderSection todayStr={todayStr} />}
      {subTab === 'maintenance' && (
        <MaintenanceSection
          todayStr={todayStr}
          maintLogs={maintLogs}
          onRefresh={fetchAll}
          onFlash={flash}
        />
      )}
    </div>
  );
};