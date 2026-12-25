import React from 'react';

interface MenuItemsListProps {
  items: any[];
  loading: boolean;
  selectedIds: number[];
  editingPriceId: number | null;
  editingPriceValue: string;
  setEditingPriceId: (id: number | null) => void;
  setEditingPriceValue: (val: string) => void;
  onToggleSelectAll: () => void;
  onToggleSelect: (id: number) => void;
  onConfirmDeleteSelected: () => void;
  onQuickRestock: (item: any, delta: number) => void;
  onToggleAvailability: (item: any) => void;
  onSaveInlinePrice: (id: number) => void;
}

export const MenuItemsList: React.FC<MenuItemsListProps> = ({
  items,
  loading,
  selectedIds,
  editingPriceId,
  editingPriceValue,
  setEditingPriceId,
  setEditingPriceValue,
  onToggleSelectAll,
  onToggleSelect,
  onConfirmDeleteSelected,
  onQuickRestock,
  onToggleAvailability,
  onSaveInlinePrice,
}) => {
  const lowStockCount = items.filter((i) => (i.stock_quantity ?? 50) <= 5).length;

  return (
    <div className="bg-zinc-950 border border-zinc-800 rounded-xl sm:rounded-2xl p-3.5 sm:p-5 space-y-3 sm:space-y-4">
      <div className="flex flex-wrap justify-between items-center gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <h4 className="text-[11px] sm:text-xs font-bold text-zinc-300 uppercase tracking-wider">
            LIVE MENU ITEMS ({items.length})
          </h4>
          {lowStockCount > 0 && (
            <span className="text-[10px] font-mono font-bold bg-red-500/15 text-red-400 border border-red-500/30 px-2 py-0.5 rounded-full">
              ⚠ {lowStockCount} Low Stock
            </span>
          )}
        </div>

        {selectedIds.length > 0 && (
          <button
            type="button"
            onClick={onConfirmDeleteSelected}
            className="bg-red-500 hover:bg-red-600 text-white font-bold px-3 py-1.5 rounded-lg sm:rounded-xl text-[11px] sm:text-xs transition shadow-lg"
          >
            🗑️ Delete ({selectedIds.length})
          </button>
        )}
      </div>

      {loading ? (
        <p className="text-xs text-zinc-500 font-mono text-center py-6">Loading items...</p>
      ) : (
        <div className="space-y-2">
          <div className="flex items-center px-2 sm:px-3 py-1 text-[9px] sm:text-[10px] text-zinc-500 font-mono uppercase">
            <input
              type="checkbox"
              checked={items.length > 0 && selectedIds.length === items.length}
              onChange={onToggleSelectAll}
              className="w-4 h-4 rounded border-zinc-800 bg-zinc-900 text-amber-500 mr-2.5 sm:mr-3"
            />
            <span className="flex-1">Item &amp; Photo</span>
            <span className="w-28 text-right hidden sm:inline">Price</span>
            <span className="w-auto sm:w-44 text-right">Quick Controls</span>
          </div>

          {items.map((item) => {
            const isSelected = selectedIds.includes(item.id);
            const stock = Number(item.stock_quantity ?? 50);
            const isLow = stock <= 5;

            return (
              <div
                key={item.id}
                className={`flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 p-2.5 sm:p-3 rounded-xl border transition text-xs ${
                  isSelected
                    ? 'bg-amber-500/10 border-amber-500/40'
                    : 'bg-zinc-900/60 border-zinc-800'
                }`}
              >
                <div className="flex items-center gap-2.5 sm:gap-3 flex-1 min-w-0">
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => onToggleSelect(item.id)}
                    className="w-4 h-4 rounded border-zinc-800 bg-zinc-900 text-amber-500 shrink-0"
                  />

                  <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-zinc-950 border border-zinc-800 overflow-hidden shrink-0 flex items-center justify-center">
                    {item.image_url ? (
                      <img src={item.image_url} alt="" className="w-full h-full object-cover" />
                    ) : (
                      '🍹'
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <span className="text-[9px] text-amber-400 font-mono uppercase block truncate">
                      {item.category}
                    </span>
                    <p className="font-bold text-white text-xs truncate">{item.name}</p>
                    <span
                      className={`text-[10px] font-mono ${
                        isLow ? 'text-red-400 font-bold' : 'text-zinc-500'
                      }`}
                    >
                      Qty: {stock} {isLow ? '(Low!)' : ''}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-2 sm:gap-3 pt-2 sm:pt-0 border-t border-zinc-800/70 sm:border-t-0 pl-6 sm:pl-0 shrink-0">
                  <div className="sm:w-28 sm:text-right shrink-0">
                    {editingPriceId === item.id ? (
                      <div className="flex items-center gap-1 sm:justify-end">
                        <input
                          type="number"
                          value={editingPriceValue}
                          onChange={(e) => setEditingPriceValue(e.target.value)}
                          onKeyDown={(e) => e.key === 'Enter' && onSaveInlinePrice(item.id)}
                          className="w-16 bg-zinc-950 border border-amber-500 rounded px-1.5 py-1 text-[11px] font-mono text-white"
                          autoFocus
                        />
                        <button
                          type="button"
                          onClick={() => onSaveInlinePrice(item.id)}
                          className="text-emerald-400 font-bold text-xs px-1"
                        >
                          ✓
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPriceId(item.id);
                          setEditingPriceValue(String(item.price));
                        }}
                        title="Click to edit price"
                        className="font-mono font-bold text-amber-400 hover:underline text-xs"
                      >
                        KES {Number(item.price).toLocaleString()}
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 sm:w-44 justify-end shrink-0">
                    <button
                      type="button"
                      onClick={() => onQuickRestock(item, 10)}
                      className="px-2 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-mono text-[10px] font-bold"
                    >
                      +10
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleAvailability(item)}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border transition ${
                        item.is_available
                          ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/40'
                          : 'bg-red-500/15 text-red-400 border-red-500/40'
                      }`}
                    >
                      {item.is_available ? 'Live' : 'Hidden'}
                    </button>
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