import React from 'react';

interface InventoryUnitListProps {
  units: any[];
  loading: boolean;
  onEdit: (unit: any) => void;
  onConfirmDelete: (id: number, unitName: string) => void;
}

export const InventoryUnitList: React.FC<InventoryUnitListProps> = ({
  units,
  loading,
  onEdit,
  onConfirmDelete,
}) => {
  return (
    <div className="bg-zinc-950 border border-zinc-800 rounded-xl sm:rounded-2xl p-3.5 sm:p-5 space-y-3 sm:space-y-4">
      <h4 className="text-[11px] sm:text-xs font-bold text-zinc-300 uppercase tracking-wider">
        LIVE CATALOG &amp; ROOMS ({units.length})
      </h4>

      {loading ? (
        <p className="text-xs text-zinc-500 font-mono text-center py-6">Loading inventory...</p>
      ) : units.length === 0 ? (
        <p className="text-xs text-zinc-500 text-center py-6 font-mono">
          No rooms or tables created yet.
        </p>
      ) : (
        <div className="space-y-2 sm:space-y-2.5">
          {units.map((unit) => {
            const galleryCount = Array.isArray(unit.gallery_urls)
              ? unit.gallery_urls.length
              : unit.image_url
              ? 1
              : 0;
            const hasVideo = Boolean(unit.video_url);

            return (
              <div
                key={unit.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-4 p-3 sm:p-3.5 bg-zinc-900/60 border border-zinc-800 rounded-xl text-xs"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-lg bg-zinc-950 border border-zinc-800 overflow-hidden flex items-center justify-center shrink-0">
                    {unit.image_url ? (
                      <img src={unit.image_url} alt="" className="w-full h-full object-cover" />
                    ) : (
                      '🛏️'
                    )}
                  </div>
                  <div className="min-w-0">
                    <span className="text-[9px] text-amber-400 font-mono uppercase font-bold block truncate">
                      {unit.zone} • {unit.category}
                    </span>
                    <p className="font-bold text-white text-xs sm:text-sm leading-tight truncate">
                      {unit.name}
                    </p>
                    <p className="text-[10px] text-zinc-400 font-mono mt-0.5">
                      ID: {unit.unit_id} | Cap: {unit.total_seats}
                      {galleryCount > 0 ? ` | 📷 ${galleryCount}` : ''}
                      {hasVideo ? ' | 🎥 Video' : ''}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-2.5 pt-2 sm:pt-0 border-t border-zinc-800/70 sm:border-t-0 shrink-0">
                  <span className="font-mono font-bold text-amber-400 text-xs sm:text-sm mr-1">
                    KES {Number(unit.price).toLocaleString()}
                  </span>
                  <button
                    type="button"
                    onClick={() => onEdit(unit)}
                    className="text-amber-400 hover:text-amber-300 bg-zinc-950 sm:bg-amber-500/10 border border-amber-500/30 text-[11px] sm:text-xs font-bold px-2.5 py-1 rounded-lg transition whitespace-nowrap"
                  >
                    ✏️ Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => onConfirmDelete(unit.id, unit.name)}
                    className="text-zinc-400 hover:text-red-400 bg-zinc-950 sm:bg-transparent border border-zinc-800 sm:border-0 text-[11px] sm:text-xs px-2.5 sm:px-2 py-1 rounded-lg transition whitespace-nowrap"
                  >
                    🗑️ Delete
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};