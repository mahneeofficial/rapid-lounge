import React from 'react';
import { useAppLanguage } from '../../utils/i18n';

interface MenuCatalogProps {
  menuItems: any[];
  loading: boolean;
  selectedCategory: string;
  setSelectedCategory: (cat: string) => void;
  sortBy: string;
  setSortBy: (sort: any) => void;
  currency: 'KES' | 'USD' | 'EUR';
  setCurrency: (curr: 'KES' | 'USD' | 'EUR') => void;
  onAddToCart: (name: string, price: number) => void;
  convertPrice: (price: number) => number;
  currencySymbol: Record<string, string>;
}

const LOW_STOCK_THRESHOLD = 5;

export const MenuCatalog: React.FC<MenuCatalogProps> = ({
  menuItems,
  loading,
  selectedCategory,
  setSelectedCategory,
  sortBy,
  setSortBy,
  currency,
  onAddToCart,
  convertPrice,
  currencySymbol,
}) => {
  const { t } = useAppLanguage();
  const categories = ['All', ...Array.from(new Set(menuItems.map((i) => i.category)))];

  const filtered = menuItems.filter(
    (i) => selectedCategory === 'All' || i.category === selectedCategory
  );
  const sorted = [...filtered].sort((a, b) => {
    if (sortBy === 'lowToHigh') return a.price - b.price;
    if (sortBy === 'highToLow') return b.price - a.price;
    if (sortBy === 'aToZ') return a.name.localeCompare(b.name);
    if (sortBy === 'zToA') return b.name.localeCompare(a.name);
    return 0;
  });

  return (
    <div className="space-y-6">
      <div className="bg-zinc-900 border border-zinc-800 p-4 rounded-2xl flex flex-col sm:flex-row justify-between items-center gap-4">
        <div className="flex flex-wrap gap-1.5 w-full sm:w-auto">
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                selectedCategory === cat
                  ? 'bg-amber-500 text-black'
                  : 'bg-zinc-950 text-zinc-400 border border-zinc-800'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="bg-zinc-950 border border-zinc-800 text-white text-xs font-bold px-3 py-1.5 rounded-xl focus:outline-none focus:border-amber-500"
          >
            <option value="default">{t('menuSortNewest', 'Featured')}</option>
            <option value="aToZ">{t('menuSortName', 'Name: A to Z')}</option>
            <option value="lowToHigh">{t('menuSortPriceAsc', 'Price: Low to High')}</option>
            <option value="highToLow">{t('menuSortPriceDesc', 'Price: High to Low')}</option>
          </select>
        </div>
      </div>

      {loading ? (
        <div className="p-12 text-center text-zinc-500 font-mono text-xs animate-pulse">
          {t('menuLoading', 'Loading menu...')}
        </div>
      ) : sorted.length === 0 ? (
        <div className="p-12 text-center text-zinc-500 text-xs">
          {t('menuEmptyTitle', 'No items found.')}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {sorted.map((item) => {
            const hasStockCount = item.stock_quantity !== null && item.stock_quantity !== undefined;
            const stockCount = hasStockCount ? Math.max(0, Number(item.stock_quantity) || 0) : null;
            const isSoldOut = item.is_available === false || (stockCount !== null && stockCount === 0);
            const isLowStock = !isSoldOut && stockCount !== null && stockCount <= LOW_STOCK_THRESHOLD;

            return (
              <div
                key={item.id}
                className={`bg-zinc-900 border border-zinc-800 rounded-3xl overflow-hidden flex flex-col justify-between shadow-lg transition ${
                  isSoldOut ? 'opacity-65' : 'hover:border-amber-500/40'
                }`}
              >
                <div className="w-full h-72 sm:h-80 bg-zinc-950 relative overflow-hidden flex items-center justify-center border-b border-zinc-800/80">
                  {item.image_url ? (
                    <img
                      src={item.image_url}
                      alt={item.name}
                      loading="lazy"
                      className={`w-full h-full object-cover transition duration-500 ${
                        isSoldOut ? 'grayscale' : 'hover:scale-105'
                      }`}
                    />
                  ) : (
                    <span className="text-6xl">🍹</span>
                  )}
                  <span className="absolute top-3 left-3 text-[10px] uppercase tracking-widest bg-black/75 border border-white/10 text-zinc-200 px-3 py-1 rounded-full font-mono font-bold backdrop-blur-sm">
                    {item.category}
                  </span>
                  {isSoldOut && (
                    <span className="absolute top-3 right-3 text-[10px] uppercase tracking-widest bg-red-600/90 border border-red-400/50 text-white px-3 py-1 rounded-full font-mono font-extrabold backdrop-blur-sm">
                      Sold Out
                    </span>
                  )}
                  {isLowStock && (
                    <span className="absolute top-3 right-3 text-[10px] uppercase tracking-widest bg-amber-500/90 border border-amber-300/60 text-black px-3 py-1 rounded-full font-mono font-extrabold backdrop-blur-sm">
                      Only {stockCount} left
                    </span>
                  )}
                </div>

                <div className="p-5 sm:p-6 flex flex-col justify-between flex-1 space-y-4">
                  <div>
                    <h4 className="text-lg font-bold text-white">{item.name}</h4>
                    <p className="text-xs sm:text-sm text-zinc-400 mt-1.5 leading-relaxed">
                      {item.description}
                    </p>
                  </div>
                  <div className="flex justify-between items-center pt-4 border-t border-zinc-800">
                    <span className="text-lg font-black text-amber-400 font-mono">
                      {currencySymbol[currency]} {convertPrice(item.price).toLocaleString()}
                    </span>
                    <button
                      type="button"
                      disabled={isSoldOut}
                      onClick={() => onAddToCart(item.name, item.price)}
                      className={`px-5 py-2.5 rounded-xl text-xs font-extrabold transition shadow-md ${
                        isSoldOut
                          ? 'bg-zinc-800 text-zinc-500 cursor-not-allowed'
                          : 'bg-amber-500 hover:bg-amber-600 text-black'
                      }`}
                    >
                      {isSoldOut ? 'Sold Out' : t('menuAddBtn', '+ Add')}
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