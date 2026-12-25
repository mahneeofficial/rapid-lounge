import React, { useState, useEffect } from 'react';
import { supabase } from '../../supabaseClient';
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

  const [debts, setDebts] = useState<any[]>([]);
  const [inspections, setInspections] = useState<any[]>([]);
  const [lostItems, setLostItems] = useState<any[]>([]);
  const [advances, setAdvances] = useState<any[]>([]);
  const [maintLogs, setMaintLogs] = useState<any[]>([]);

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