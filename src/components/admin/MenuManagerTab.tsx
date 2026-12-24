import React, { useState, useEffect } from 'react';
import { supabase } from '../../supabaseClient';
import { CustomModal } from '../ui/CustomModal';

const PROMO_STORAGE_KEY = 'rl_happy_hour_promo';

interface HappyHourPromo {
  active: boolean;
  title: string;
  discountPercent: number;
  category: string;
  endsAt: string;
}

export const MenuManagerTab: React.FC = () => {
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Add Item Form State
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('');
  const [category, setCategory] = useState('Whiskey & Spirit');
  const [stockQuantity, setStockQuantity] = useState('50');
  const [imagePreview, setImagePreview] = useState<string>('');

  // Quick Inline Price Edit State
  const [editingPriceId, setEditingPriceId] = useState<number | null>(null);
  const [editingPriceValue, setEditingPriceValue] = useState<string>('');

  // Happy Hour Promo State
  const [promoTitle, setPromoTitle] = useState('Happy Hour Special');
  const [promoDiscount, setPromoDiscount] = useState('20');
  const [promoCategory, setPromoCategory] = useState('Cocktails');
  const [promoHours, setPromoHours] = useState('3');
  const [activePromo, setActivePromo] = useState<HappyHourPromo | null>(() => {
    try {
      const saved = localStorage.getItem(PROMO_STORAGE_KEY);
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  // Selection & Modal State
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [modalConfig, setModalConfig] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    type: 'confirm' | 'alert';
    action?: () => void;
  }>({
    isOpen: false,
    title: '',
    message: '',
    type: 'alert',
  });

  useEffect(() => {
    fetchMenuItems();
  }, []);

  const fetchMenuItems = async () => {
    setLoading(true);
    const { data } = await supabase.from('menu_items').select('*').order('id', { ascending: false });
    if (data) setItems(data);
    setLoading(false);
  };

  // Convert File to Base64 String for Storage/Display
  const handleImageFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 2 * 1024 * 1024) {
        setModalConfig({
          isOpen: true,
          title: 'Image Too Large',
          message: 'Please select an image file under 2MB.',
          type: 'alert',
        });
        return;
      }

      const reader = new FileReader();
      reader.onloadend = () => {
        setImagePreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleAddItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !price) {
      setModalConfig({
        isOpen: true,
        title: 'Missing Details',
        message: 'Please enter item name and price.',
        type: 'alert',
      });
      return;
    }

    const newItem = {
      name: name.trim(),
      description: description.trim(),
      price: parseFloat(price),
      category,
      stock_quantity: parseInt(stockQuantity) || 50,
      is_available: true,
      image_url: imagePreview || null,
    };

    const { error } = await supabase.from('menu_items').insert([newItem]);

    if (!error) {
      const addedName = name.trim();
      setName('');
      setDescription('');
      setPrice('');
      setImagePreview('');
      fetchMenuItems();
      setModalConfig({
        isOpen: true,
        title: 'Item Added',
        message: `${addedName} has been added to the live menu.`,
        type: 'alert',
      });
    }
  };

  // Quick Manager Actions (Saves hours of manual editing)
  const handleQuickRestock = async (item: any, delta: number) => {
    const current = Number(item.stock_quantity ?? 50);
    const updated = Math.max(0, current + delta);
    await supabase
      .from('menu_items')
      .update({ stock_quantity: updated, is_available: updated > 0 })
      .eq('id', item.id);
    fetchMenuItems();
  };

  const handleToggleAvailability = async (item: any) => {
    await supabase
      .from('menu_items')
      .update({ is_available: !item.is_available })
      .eq('id', item.id);
    fetchMenuItems();
  };

  const handleSaveInlinePrice = async (id: number) => {
    const parsed = parseFloat(editingPriceValue);
    if (!parsed || parsed <= 0) {
      setEditingPriceId(null);
      return;
    }
    await supabase.from('menu_items').update({ price: parsed }).eq('id', id);
    setEditingPriceId(null);
    setEditingPriceValue('');
    fetchMenuItems();
  };

  // Happy Hour / Promo Controls
  const handleStartPromo = (e: React.FormEvent) => {
    e.preventDefault();
    const hours = Math.max(0.5, parseFloat(promoHours) || 3);
    const discount = Math.min(90, Math.max(1, parseInt(promoDiscount) || 20));
    const endsAt = new Date(Date.now() + hours * 3600000).toISOString();

    const promoData: HappyHourPromo = {
      active: true,
      title: promoTitle.trim() || 'Happy Hour Special',
      discountPercent: discount,
      category: promoCategory,
      endsAt,
    };

    localStorage.setItem(PROMO_STORAGE_KEY, JSON.stringify(promoData));
    setActivePromo(promoData);
    setModalConfig({
      isOpen: true,
      title: 'Happy Hour Activated',
      message: `${promoData.title} (${discount}% OFF ${promoCategory}) is now live on the digital menu for ${hours} hour(s).`,
      type: 'alert',
    });
  };

  const handleStopPromo = () => {
    localStorage.removeItem(PROMO_STORAGE_KEY);
    setActivePromo(null);
  };

  const handleToggleSelectAll = () => {
    if (selectedIds.length === items.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(items.map((i) => i.id));
    }
  };

  const handleToggleSelect = (id: number) => {
    if (selectedIds.includes(id)) {
      setSelectedIds(selectedIds.filter((item) => item !== id));
    } else {
      setSelectedIds([...selectedIds, id]);
    }
  };

  const executeBatchDelete = async () => {
    if (selectedIds.length === 0) return;

    await supabase.from('menu_items').delete().in('id', selectedIds);
    setSelectedIds([]);
    fetchMenuItems();
    setModalConfig({
      isOpen: false,
      title: '',
      message: '',
      type: 'alert',
    });
  };

  const confirmDeleteSelected = () => {
    setModalConfig({
      isOpen: true,
      title: 'Batch Delete Confirmation',
      message: `Are you sure you want to delete ${selectedIds.length} selected item(s) from the digital menu?`,
      type: 'confirm',
      action: executeBatchDelete,
    });
  };

  const lowStockCount = items.filter((i) => (i.stock_quantity ?? 50) <= 5).length;

  return (
    <div className="space-y-6">
      {/* Promo / Happy Hour Countdown Manager */}
      <div className="bg-zinc-950 border border-amber-500/30 p-6 rounded-2xl space-y-4">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
          <div>
            <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider">
              🔥 PROMO / HAPPY HOUR COUNTDOWN
            </h4>
            <p className="text-[11px] text-zinc-400 mt-0.5">
              Automatically applies discounts and displays a live countdown banner on the customer menu.
            </p>
          </div>
          {activePromo?.active && (
            <button
              type="button"
              onClick={handleStopPromo}
              className="bg-red-500/20 hover:bg-red-500/30 text-red-400 border border-red-500/40 px-3 py-1.5 rounded-xl text-[11px] font-bold transition"
            >
              Stop Active Promo
            </button>
          )}
        </div>

        <form onSubmit={handleStartPromo} className="grid grid-cols-1 sm:grid-cols-5 gap-3 text-xs">
          <input
            type="text"
            placeholder="Title (e.g. Friday Happy Hour)"
            value={promoTitle}
            onChange={(e) => setPromoTitle(e.target.value)}
            className="sm:col-span-2 bg-zinc-900 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-amber-500"
          />
          <select
            value={promoCategory}
            onChange={(e) => setPromoCategory(e.target.value)}
            className="bg-zinc-900 border border-zinc-800 text-white rounded-xl px-3 py-2.5 focus:outline-none focus:border-amber-500"
          >
            <option value="All">All Categories</option>
            <option value="Cocktails">Cocktails</option>
            <option value="Beers & Ciders">Beers & Ciders</option>
            <option value="Whiskey & Spirit">Whiskey & Spirit</option>
            <option value="Nyama Choma & Grill">Nyama Choma & Grill</option>
            <option value="Soft Drinks">Soft Drinks</option>
          </select>
          <input
            type="number"
            min="1"
            max="90"
            placeholder="% Off"
            value={promoDiscount}
            onChange={(e) => setPromoDiscount(e.target.value)}
            className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-white font-mono focus:outline-none focus:border-amber-500"
          />
          <div className="flex gap-2">
            <input
              type="number"
              min="1"
              step="0.5"
              placeholder="Hrs"
              value={promoHours}
              onChange={(e) => setPromoHours(e.target.value)}
              className="w-16 bg-zinc-900 border border-zinc-800 rounded-xl px-2.5 py-2.5 text-white font-mono focus:outline-none focus:border-amber-500"
            />
            <button
              type="submit"
              className="flex-1 bg-amber-500 hover:bg-amber-600 text-black font-bold rounded-xl px-3 transition"
            >
              Launch
            </button>
          </div>
        </form>
      </div>

      {/* Form: Add New Menu Item */}
      <div className="bg-zinc-950 border border-zinc-800 p-6 rounded-2xl space-y-4">
        <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider">
          🍔 DIGITAL MENU &amp; INVENTORY MANAGER
        </h4>

        <form onSubmit={handleAddItem} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              placeholder="Item Name (e.g. Chrome Vodka 750ml)"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="bg-zinc-900 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-amber-500"
            />
            <input
              type="text"
              placeholder="Short Description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="bg-zinc-900 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-amber-500"
            />
            <input
              type="number"
              placeholder="Price (KES)"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              className="bg-zinc-900 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-amber-500 font-mono"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="bg-zinc-900 border border-zinc-800 text-white rounded-xl px-3 py-2.5 focus:outline-none focus:border-amber-500"
            >
              <option value="Whiskey & Spirit">Whiskey & Spirit</option>
              <option value="Beers & Ciders">Beers & Ciders</option>
              <option value="Cocktails">Cocktails</option>
              <option value="Nyama Choma & Grill">Nyama Choma & Grill</option>
              <option value="Soft Drinks">Soft Drinks</option>
            </select>

            <input
              type="number"
              placeholder="Stock Quantity (e.g. 50)"
              value={stockQuantity}
              onChange={(e) => setStockQuantity(e.target.value)}
              className="bg-zinc-900 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-amber-500 font-mono"
            />

            <label className="bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-zinc-700 font-bold py-2.5 px-4 rounded-xl cursor-pointer text-center transition flex items-center justify-center gap-2">
              <span>📷</span> Select Photo from Gallery
              <input type="file" accept="image/*" onChange={handleImageFileChange} className="hidden" />
            </label>
          </div>

          {imagePreview && (
            <div className="flex items-center gap-3 bg-zinc-900 p-2.5 rounded-xl border border-zinc-800 max-w-sm">
              <img src={imagePreview} alt="Preview" className="w-12 h-12 rounded-lg object-cover" />
              <span className="text-[10px] text-zinc-400 font-mono">Photo attached &amp; ready</span>
              <button
                type="button"
                onClick={() => setImagePreview('')}
                className="text-red-400 hover:text-red-300 text-xs ml-auto pr-2"
              >
                ✕ Remove
              </button>
            </div>
          )}

          <button
            type="submit"
            className="w-full bg-amber-500 hover:bg-amber-600 text-black font-bold py-3 rounded-xl transition shadow-lg"
          >
            + Save Item to Digital Menu
          </button>
        </form>
      </div>

      {/* Live Menu Table with Quick Controls & Bulk Selection */}
      <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
          <div className="flex items-center gap-3">
            <h4 className="text-xs font-bold text-zinc-300 uppercase tracking-wider">
              LIVE MENU ITEMS ({items.length})
            </h4>
            {lowStockCount > 0 && (
              <span className="text-[10px] font-mono font-bold bg-red-500/15 text-red-400 border border-red-500/30 px-2.5 py-0.5 rounded-full">
                ⚠ {lowStockCount} Low Stock
              </span>
            )}
          </div>

          {selectedIds.length > 0 && (
            <button
              onClick={confirmDeleteSelected}
              className="bg-red-500 hover:bg-red-600 text-white font-bold px-4 py-2 rounded-xl text-xs transition shadow-lg"
            >
              🗑️ Delete Selected ({selectedIds.length})
            </button>
          )}
        </div>

        {loading ? (
          <p className="text-xs text-zinc-500 font-mono text-center py-6">Loading items...</p>
        ) : (
          <div className="space-y-2">
            <div className="flex items-center px-3 py-1.5 text-[10px] text-zinc-500 font-mono uppercase">
              <input
                type="checkbox"
                checked={items.length > 0 && selectedIds.length === items.length}
                onChange={handleToggleSelectAll}
                className="w-4 h-4 rounded border-zinc-800 bg-zinc-900 text-amber-500 mr-3"
              />
              <span className="flex-1">Item &amp; Photo</span>
              <span className="w-28 text-right hidden sm:inline">Price</span>
              <span className="w-44 text-right">Quick Controls</span>
            </div>

            {items.map((item) => {
              const isSelected = selectedIds.includes(item.id);
              const stock = Number(item.stock_quantity ?? 50);
              const isLow = stock <= 5;

              return (
                <div
                  key={item.id}
                  className={`flex flex-wrap sm:flex-nowrap items-center gap-3 p-3 rounded-xl border transition text-xs ${
                    isSelected ? 'bg-amber-500/10 border-amber-500/40' : 'bg-zinc-900/60 border-zinc-800'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => handleToggleSelect(item.id)}
                    className="w-4 h-4 rounded border-zinc-800 bg-zinc-900 text-amber-500 shrink-0"
                  />

                  <div className="flex items-center gap-3 flex-1 min-w-[160px]">
                    <div className="w-10 h-10 rounded-lg bg-zinc-950 border border-zinc-800 overflow-hidden shrink-0 flex items-center justify-center">
                      {item.image_url ? (
                        <img src={item.image_url} alt="" className="w-full h-full object-cover" />
                      ) : (
                        '🍹'
                      )}
                    </div>
                    <div className="min-w-0">
                      <span className="text-[9px] text-amber-400 font-mono uppercase">{item.category}</span>
                      <p className="font-bold text-white truncate">{item.name}</p>
                      <span className={`text-[10px] font-mono ${isLow ? 'text-red-400 font-bold' : 'text-zinc-500'}`}>
                        Qty: {stock} {isLow ? '(Low!)' : ''}
                      </span>
                    </div>
                  </div>

                  {/* Inline Price Edit */}
                  <div className="w-28 text-right shrink-0">
                    {editingPriceId === item.id ? (
                      <div className="flex items-center gap-1 justify-end">
                        <input
                          type="number"
                          value={editingPriceValue}
                          onChange={(e) => setEditingPriceValue(e.target.value)}
                          onKeyDown={(e) => e.key === 'Enter' && handleSaveInlinePrice(item.id)}
                          className="w-16 bg-zinc-950 border border-amber-500 rounded px-1.5 py-1 text-[11px] font-mono text-white"
                          autoFocus
                        />
                        <button
                          type="button"
                          onClick={() => handleSaveInlinePrice(item.id)}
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
                        className="font-mono font-bold text-amber-400 hover:underline"
                      >
                        KES {Number(item.price).toLocaleString()}
                      </button>
                    )}
                  </div>

                  {/* Quick Restock & Status Toggle */}
                  <div className="flex items-center gap-1.5 w-full sm:w-44 justify-end shrink-0">
                    <button
                      type="button"
                      onClick={() => handleQuickRestock(item, 10)}
                      className="px-2 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-mono text-[10px] font-bold"
                    >
                      +10
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleAvailability(item)}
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
              );
            })}
          </div>
        )}
      </div>

      <CustomModal
        isOpen={modalConfig.isOpen}
        title={modalConfig.title}
        message={modalConfig.message}
        type={modalConfig.type}
        onConfirm={modalConfig.action}
        onCancel={() => setModalConfig({ ...modalConfig, isOpen: false })}
      />
    </div>
  );
};