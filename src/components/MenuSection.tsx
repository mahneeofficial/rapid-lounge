import React, { useState } from 'react';
import { MENU_CATEGORIES, type CartItem } from './menu/types';
import { useMenuData } from './menu/useMenuData';
import { MenuOrderSidebar } from './menu/MenuOrderSidebar';
import { useAppLanguage } from '../utils/i18n';

interface MenuSectionProps {
  cart: CartItem[];
  addToCart: (name: string, price: number, image_url?: string, id?: number) => void;
  removeFromCart: (name: string) => void;
}

export const MenuSection: React.FC<MenuSectionProps> = ({ cart, addToCart, removeFromCart }) => {
  const { t } = useAppLanguage();
  const { items, loading, promo, promoCountdown, promoActiveNow, formatPrice, getEffectivePrice } =
    useMenuData();
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'default' | 'price-asc' | 'price-desc' | 'name' | 'stock'>(
    'default'
  );
  const [inStockOnly, setInStockOnly] = useState(false);
  const [brokenImages, setBrokenImages] = useState<Record<number, boolean>>({});

  const filteredAndSortedItems = items
    .filter((item) => {
      const matchesCat = selectedCategory === 'All' || item.category === selectedCategory;
      const matchesQuery =
        item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.category.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesStock = !inStockOnly || (item.is_available && (item.stock_quantity ?? 50) > 0);
      return matchesCat && matchesQuery && matchesStock;
    })
    .sort((a, b) => {
      if (sortBy === 'price-asc') return getEffectivePrice(a) - getEffectivePrice(b);
      if (sortBy === 'price-desc') return getEffectivePrice(b) - getEffectivePrice(a);
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      if (sortBy === 'stock') return (b.stock_quantity ?? 50) - (a.stock_quantity ?? 50);
      return b.id - a.id;
    });

  return (
    <div className="py-8 space-y-6 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
      {promoActiveNow && promo && (
        <div className="bg-gradient-to-r from-amber-500/20 via-amber-500/10 to-zinc-900 border border-amber-500/40 rounded-2xl p-4 flex flex-col sm:flex-row justify-between items-center gap-3 shadow-lg">
          <div className="text-center sm:text-left">
            <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-amber-400">
              {t('menuLivePromo')}
            </span>
            <h3 className="text-sm sm:text-base font-black text-white">
              {promo.title} {promo.discountPercent}% {t('menuOff')} ({promo.category})
            </h3>
          </div>
          <div className="bg-zinc-950 border border-amber-500/40 rounded-xl px-4 py-2 font-mono text-xs font-black text-amber-400">
            {t('menuEndsIn')} {promoCountdown}
          </div>
        </div>
      )}

      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-zinc-800/80 pb-6">
        <div>
          <span className="text-[10px] text-amber-400 font-mono font-bold tracking-widest uppercase">
            {t('menuTagline')}
          </span>
          <h2 className="text-2xl sm:text-3xl font-serif font-black text-white tracking-tight mt-1">
            {t('menuHeading')}
          </h2>
          <p className="text-xs text-zinc-400 mt-1 max-w-xl">{t('menuSubtitle')}</p>
        </div>
        <input
          type="text"
          placeholder={t('menuSearchPlaceholder')}
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="max-w-xs w-full bg-zinc-900 border border-zinc-800/90 rounded-2xl px-4 py-2.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-amber-500 transition"
        />
      </div>

      <div className="bg-zinc-950/80 border border-zinc-800/80 p-3.5 sm:p-4 rounded-3xl shadow-xl backdrop-blur-md">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {MENU_CATEGORIES.map((cat) => (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition ${
                  selectedCategory === cat
                    ? 'bg-amber-500 text-black shadow-lg shadow-amber-500/20 font-extrabold'
                    : 'bg-zinc-900/90 border border-zinc-800 text-zinc-400 hover:text-white'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-3">
            <label className="flex items-center gap-2 text-xs text-zinc-400 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={inStockOnly}
                onChange={(e) => setInStockOnly(e.target.checked)}
                className="w-4 h-4 rounded border-zinc-700 text-amber-500 focus:ring-amber-500 bg-zinc-900"
              />
              <span className="font-mono text-[11px]">{t('menuInStockOnly')}</span>
            </label>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              className="bg-zinc-900 border border-zinc-800 text-xs text-white rounded-xl px-3 py-2 focus:outline-none focus:border-amber-500 font-mono font-bold"
            >
              <option value="default">{t('menuSortNewest')}</option>
              <option value="price-asc">{t('menuSortPriceAsc')}</option>
              <option value="price-desc">{t('menuSortPriceDesc')}</option>
              <option value="name">{t('menuSortName')}</option>
              <option value="stock">{t('menuSortStock')}</option>
            </select>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 sm:gap-8">
        <div className="lg:col-span-2 space-y-4">
          {loading ? (
            <p className="text-xs text-zinc-500 font-mono text-center py-16">
              {t('menuLoading')}
            </p>
          ) : filteredAndSortedItems.length === 0 ? (
            <div className="p-12 bg-zinc-950/80 border border-zinc-800/80 rounded-3xl text-center space-y-2">
              <p className="text-sm font-bold text-zinc-300">{t('menuEmptyTitle')}</p>
              <p className="text-xs text-zinc-500">{t('menuEmptySub')}</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              {filteredAndSortedItems.map((item) => {
                const stock = item.stock_quantity ?? 50;
                const isOut = !item.is_available || stock <= 0;
                const cartMatch = cart.find((c) => c.name === item.name);
                const finalPrice = getEffectivePrice(item);
                const isDiscounted = finalPrice < item.price;
                const showPhoto = Boolean(item.image_url && !brokenImages[item.id]);

                return (
                  <div
                    key={item.id}
                    className={`rounded-3xl border overflow-hidden transition flex flex-col justify-between group ${
                      isOut
                        ? 'bg-zinc-950/40 border-zinc-900/80 opacity-50'
                        : 'bg-zinc-900/60 border-zinc-800/80 hover:border-amber-500/50 shadow-xl'
                    }`}
                  >
                    <div className="w-full h-52 sm:h-56 bg-zinc-950 border-b border-zinc-800/80 overflow-hidden relative flex items-center justify-center">
                      {showPhoto ? (
                        <img
                          src={item.image_url}
                          alt={item.name}
                          loading="lazy"
                          onError={() =>
                            setBrokenImages((prev) => ({ ...prev, [item.id]: true }))
                          }
                          className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
                        />
                      ) : (
                        <div className="flex flex-col items-center justify-center gap-2 text-zinc-500">
                          <span className="text-4xl opacity-60">🍸</span>
                          <span className="text-[10px] font-mono uppercase tracking-widest opacity-60">
                            {item.category}
                          </span>
                        </div>
                      )}
                      {isDiscounted && promo && (
                        <span className="absolute top-3 left-3 text-[10px] px-2.5 py-1 rounded-full font-bold uppercase font-mono bg-amber-500 text-black shadow-lg">
                          -{promo.discountPercent}% {t('menuOff')}
                        </span>
                      )}
                      <span
                        className={`absolute top-3 right-3 text-[10px] px-2.5 py-1 rounded-full font-mono font-bold uppercase shadow-lg ${
                          !isOut
                            ? 'bg-black/75 text-emerald-400 border border-emerald-500/40'
                            : 'bg-black/75 text-red-400 border border-red-500/40'
                        }`}
                      >
                        {!isOut ? `${t('menuInStock')} (${stock})` : t('menuOutOfStock')}
                      </span>
                    </div>

                    <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                      <div>
                        <span className="text-[10px] text-amber-400 font-mono uppercase font-bold tracking-wider">
                          {item.category}
                        </span>
                        <h4 className="text-base sm:text-lg font-bold text-white mt-0.5">
                          {item.name}
                        </h4>
                        {item.description && (
                          <p className="text-xs text-zinc-400 line-clamp-2 mt-1">
                            {item.description}
                          </p>
                        )}
                      </div>

                      <div className="flex justify-between items-center pt-3 border-t border-zinc-800/80 gap-2">
                        <div>
                          {isDiscounted && (
                            <span className="block text-[10px] text-zinc-500 line-through font-mono">
                              KES {item.price.toLocaleString()}
                            </span>
                          )}
                          <span className="text-sm sm:text-base font-black text-amber-400 font-mono">
                            {formatPrice(finalPrice)}
                          </span>
                        </div>
                        {!isOut ? (
                          <div className="flex items-center gap-2 shrink-0">
                            {cartMatch && (
                              <button
                                onClick={() => removeFromCart(item.name)}
                                className="w-8 h-8 bg-zinc-800 hover:bg-zinc-700 text-white rounded-xl font-bold text-xs"
                              >
                                -
                              </button>
                            )}
                            <button
                              onClick={() =>
                                addToCart(item.name, finalPrice, item.image_url, item.id)
                              }
                              className="bg-amber-500 hover:bg-amber-600 text-black font-extrabold px-4 py-2 rounded-xl text-xs transition"
                            >
                              {cartMatch ? `${cartMatch.qty} ${t('menuInCart')}` : t('menuAddBtn')}
                            </button>
                          </div>
                        ) : (
                          <span className="text-[10px] text-red-400 font-bold uppercase font-mono">
                            {t('menuUnavailable')}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
        <MenuOrderSidebar cart={cart} removeFromCart={removeFromCart} formatPrice={formatPrice} />
      </div>
    </div>
  );
};