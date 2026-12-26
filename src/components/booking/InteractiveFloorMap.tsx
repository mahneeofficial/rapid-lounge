import React, { useState, useEffect } from 'react';
import { supabase } from '../../supabaseClient';

interface InteractiveFloorMapProps {
  selectedTable: string | null;
  onSelectTable: (tableName: string) => void;
}

interface FloorUnit {
  id: number;
  unit_id: string;
  name: string;
  zone: string;
  category: string;
  total_seats: number;
  price: number;
}

export const InteractiveFloorMap: React.FC<InteractiveFloorMapProps> = ({
  selectedTable,
  onSelectTable,
}) => {
  const [units, setUnits] = useState<FloorUnit[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchFloorUnits();
  }, []);

  const fetchFloorUnits = async () => {
    setLoading(true);
    const { data } = await supabase
      .from('inventory_units')
      .select('id, unit_id, name, zone, category, total_seats, price')
      .order('id', { ascending: true });

    if (data) setUnits(data as FloorUnit[]);
    setLoading(false);
  };

  return (
    <div className="bg-zinc-950/80 border border-zinc-800/80 p-6 rounded-3xl space-y-4 shadow-2xl backdrop-blur-md">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 border-b border-zinc-800/80 pb-3">
        <div>
          <span className="text-[10px] text-amber-400 font-mono font-bold uppercase tracking-wider">
            Live Venue Blueprint
          </span>
          <h4 className="text-sm font-bold text-white uppercase tracking-wider">
            SELECT TABLE OR ROOM LOCATION
          </h4>
        </div>
        <span className="text-[10px] text-zinc-500 font-mono bg-zinc-900 border border-zinc-800 px-3 py-1 rounded-full">
          {units.length} active units • synced live
        </span>
      </div>

      {loading ? (
        <p className="text-xs text-zinc-500 font-mono text-center py-6">
          Loading live venue blueprint...
        </p>
      ) : units.length === 0 ? (
        <p className="text-xs text-zinc-400 font-mono text-center py-6">
          No tables or rooms are currently available for online selection. Please check back shortly or contact our VIP host.
        </p>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {units.map((u) => {
            const isSelected = selectedTable === u.unit_id;

            return (
              <button
                key={u.id}
                type="button"
                onClick={() => onSelectTable(u.unit_id)}
                className={`p-4 rounded-2xl border text-left transition-all duration-200 space-y-1.5 ${
                  isSelected
                    ? 'bg-amber-500 text-black border-amber-400 shadow-xl shadow-amber-500/20 font-bold scale-[1.02]'
                    : 'bg-zinc-900/80 border-zinc-800 hover:border-amber-500/50 text-zinc-300'
                }`}
              >
                <div className="flex justify-between items-start gap-2">
                  <span
                    className={`text-[9px] uppercase tracking-wider font-mono truncate ${
                      isSelected ? 'text-black/80' : 'text-amber-400'
                    }`}
                  >
                    {u.zone}
                  </span>
                  <span
                    className={`text-[10px] font-mono font-bold shrink-0 ${
                      isSelected ? 'text-black' : 'text-zinc-400'
                    }`}
                  >
                    {u.category === 'room' ? '🛏️' : `👥 ${u.total_seats}`}
                  </span>
                </div>
                <h5 className="text-sm font-black font-mono tracking-tight truncate">
                  {u.unit_id}
                </h5>
                <p
                  className={`text-[10px] truncate ${
                    isSelected ? 'text-black/75' : 'text-zinc-500'
                  }`}
                >
                  KES {Number(u.price).toLocaleString()}
                </p>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};