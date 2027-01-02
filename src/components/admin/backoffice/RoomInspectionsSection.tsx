import React, { useState } from 'react';
import { adminInsert } from '../../../utils/adminApi';
import { emitStaffNotification } from '../../notifications/notificationCatalog';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000').replace(/\/$/, '');

const ROOM_CHECK_ITEMS = [
  'Towels & bedsheets intact',
  'TV & remote working',
  'AC / Fan & lights working',
  'Bathroom & hot shower OK',
  'Room key returned',
  'No smoke/furniture damage',
];

interface RoomInspectionsSectionProps {
  todayStr: string;
  inspections: any[];
  onRefresh: () => void;
  onFlash: (msg: string) => void;
  sessionToken?: string;
  staffName?: string;
  onAuthExpired?: () => void;
}

export const RoomInspectionsSection: React.FC<RoomInspectionsSectionProps> = ({
  todayStr,
  inspections,
  onRefresh,
  onFlash,
  sessionToken,
  staffName,
  onAuthExpired,
}) => {
  const [rName, setRName] = useState('');
  const [rGuest, setRGuest] = useState('');
  const [rInspector, setRInspector] = useState(staffName || 'Housekeeping');
  const [rChecked, setRChecked] = useState<string[]>([]);
  const [rNotes, setRNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const toggleRoomCheck = (label: string) => {
    setRChecked((prev) =>
      prev.includes(label) ? prev.filter((i) => i !== label) : [...prev, label]
    );
  };

  const handleSaveInspection = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError(null);

    if (!rName.trim() || !rGuest.trim()) {
      setSaveError('Please enter both the room name/number and guest name.');
      return;
    }

    const allChecked = rChecked.length === ROOM_CHECK_ITEMS.length && !rNotes.trim();
    const itemsPayload = ROOM_CHECK_ITEMS.map((label) => ({
      label,
      ok: rChecked.includes(label),
    }));
    const payload = {
      room_name: rName.trim(),
      guest_name: rGuest.trim(),
      inspector_name: staffName || rInspector.trim() || 'Housekeeping',
      inspection_date: todayStr,
      items: itemsPayload,
      damage_notes: rNotes.trim(),
      status: allChecked ? 'Cleared' : 'Issue Found',
    };

    setSaving(true);
    try {
      if (sessionToken) {
        const res = await fetch(`${API_BASE_URL}/api/staff/room-inspections`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${sessionToken}`,
          },
          body: JSON.stringify(payload),
        });
        if (res.status === 401) {
          onAuthExpired?.();
          return;
        }
        const json = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(json?.error || 'Could not save room inspection.');
      } else {
        await adminInsert('room_inspections', payload);
      }

      if (!allChecked) {
        const missing = ROOM_CHECK_ITEMS.filter((item) => !rChecked.includes(item)).join(', ');
        emitStaffNotification(
          'admin',
          'admin_staff_issue',
          `Room ${rName.trim()} (${rGuest.trim()}) flagged by ${payload.inspector_name}. ${
            rNotes.trim() ? `Note: ${rNotes.trim()}. ` : ''
          }${missing ? `Unchecked: ${missing}.` : ''}`,
          'Room Check-Out Issue!'
        );
      }

      setRName('');
      setRGuest('');
      setRChecked([]);
      setRNotes('');
      onRefresh();
      onFlash(allChecked ? 'Room cleared & ready!' : 'Issue logged & Manager alerted.');
    } catch (err: any) {
      const msg = `Could not save inspection: ${err?.message || 'Server error.'}`;
      setSaveError(msg);
      onFlash(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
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
            value={staffName || rInspector}
            readOnly={Boolean(staffName)}
            onChange={(e) => setRInspector(e.target.value)}
            className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-white read-only:text-zinc-400"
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

        {saveError && (
          <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/40 text-red-400 text-[11px] font-bold">
            {saveError}
          </div>
        )}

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
            disabled={saving}
            className="bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-black font-bold px-5 py-2.5 rounded-xl"
          >
            {saving ? 'Saving...' : 'Save Inspection'}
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
  );
};