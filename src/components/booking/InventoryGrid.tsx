import React from 'react';

interface InventoryUnit {
  id: number;
  unit_id: string;
  name: string;
  category: 'table' | 'room';
  zone: string;
  price: number;
  total_seats: number;
  booked_seats: number;
  status: string;
  image_url?: string;
}

interface InventoryGridProps {
  units: InventoryUnit[];
  loading: boolean;
  selectedUnit: InventoryUnit | null;
  onSelectUnit: (unit: InventoryUnit) => void;
}

export const InventoryGrid: React.FC<InventoryGridProps> = ({
  units,
  loading,
  selectedUnit,
  onSelectUnit,
}) => {
  return (
    <div className="space-y-6">
      <h3 className="text-sm font-bold text-amber-400 uppercase tracking-wider">
        1. Select Live Available Table or Room
      </h3>

      {loading ? (
        <div className="p-12 text-center text-zinc-500 font-mono text-xs animate-pulse">
          Querying live table &amp; room inventory from database...
        </div>
      ) : units.length === 0 ? (
        <div className="p-8 bg-zinc-900 border border-zinc-800 rounded-2xl text-center text-xs text-zinc-500">
          No inventory units configured yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {units.map((unit) => {
            const availableSeats = unit.total_seats - unit.booked_seats;
            const isFullyBooked = availableSeats <= 0 || unit.status === 'booked';
            const isSelected = selectedUnit?.id === unit.id;
            const isRoom = unit.category === 'room';

            return (
              <div
                key={unit.id}
                onClick={() => !isFullyBooked && onSelectUnit(unit)}
                className={`rounded-3xl border overflow-hidden transition flex flex-col justify-between cursor-pointer ${
                  isFullyBooked
                    ? 'bg-zinc-950 border-zinc-900 opacity-40 cursor-not-allowed'
                    : isSelected
                    ? 'bg-amber-500/10 border-amber-500 ring-2 ring-amber-500'
                    : 'bg-zinc-900 border-zinc-800 hover:border-zinc-700'
                }`}
              >
                <div className="w-full h-56 sm:h-64 bg-zinc-950 relative overflow-hidden flex items-center justify-center border-b border-zinc-800/80">
                  {unit.image_url ? (
                    <img
                      src={unit.image_url}
                      alt={unit.name}
                      className="w-full h-full object-cover hover:scale-105 transition duration-300"
                    />
                  ) : (
                    <span className="text-5xl">{isRoom ? '🏨' : '🥂'}</span>
                  )}
                  <span
                    className={`absolute top-3 right-3 text-[10px] px-2.5 py-1 rounded-full font-bold uppercase ${
                      isFullyBooked
                        ? 'bg-red-500/80 text-white'
                        : 'bg-emerald-500/90 text-black'
                    }`}
                  >
                    {isFullyBooked ? '🔒 Fully Booked' : `${availableSeats} Seats Available`}
                  </span>
                </div>

                <div className="p-5 sm:p-6 space-y-4">
                  <div>
                    <span className="text-[10px] uppercase tracking-widest text-amber-400 font-mono font-bold">
                      {unit.zone} • {unit.category.toUpperCase()}
                    </span>
                    <h4 className="text-lg font-bold text-white mt-0.5">{unit.name}</h4>
                  </div>

                  <div className="flex justify-between items-center pt-3 border-t border-zinc-800">
                    <span className="text-lg font-black text-amber-400 font-mono">
                      KES {unit.price.toLocaleString()}{' '}
                      <span className="text-xs text-zinc-500 font-normal">
                        {isRoom ? '/ night' : '/ seat'}
                      </span>
                    </span>
                    <span className="text-xs text-zinc-300 font-bold">
                      {isSelected ? '✓ Selected' : 'Tap to Select'}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};