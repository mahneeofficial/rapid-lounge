import React, { useState, useEffect, useCallback } from 'react';
import { adminFetchTable, adminInsert, adminUpdate, adminDelete } from '../../utils/adminApi';
import { CustomModal } from '../ui/CustomModal';
import {
  PROMO_STORAGE_KEY,
  type HappyHourPromo,
  type MenuModalConfig,
} from './menu/types';
import { PromoCountdownCard } from './menu/PromoCountdownCard';
import { AddMenuItemForm } from './menu/AddMenuItemForm';
import { MenuItemsList } from './menu/MenuItemsList';

const PROMO_SETTING_KEY = 'happy_hour_promo';

const inferStationFromCategory = (category: string): 'bar' | 'kitchen' => {
  const cat = String(category || '').toLowerCase();
  return cat.includes('food') ||
    cat.includes('grill') ||
    cat.includes('nyama') ||
    cat.includes('snack') ||
    cat.includes('kitchen')
    ? 'kitchen'
    : 'bar';
};

const compressImageFile = (file: File, maxDimension = 900, quality = 0.8): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDimension || height > maxDimension) {
          if (width >= height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result || ''));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const webp = canvas.toDataURL('image/webp', quality);
        resolve(webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/jpeg', quality));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });

export const MenuManagerTab: React.FC = () => {
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('');
  const [category, setCategory] = useState('Whiskey & Spirit');
  const [station, setStation] = useState<'bar' | 'kitchen'>('bar');
  const [stockQuantity, setStockQuantity] = useState('50');
  const [imagePreview, setImagePreview] = useState('');

  const [editingPriceId, setEditingPriceId] = useState<number | null>(null);
  const [editingPriceValue, setEditingPriceValue] = useState('');

  const [promoSettingId, setPromoSettingId] = useState<number | string | null>(null);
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

  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [modalConfig, setModalConfig] = useState<MenuModalConfig>({
    isOpen: false,
    title: '',
    message: '',
    type: 'alert',
  });

  const fetchMenuItems = useCallback(async () => {
    setLoading(true);
    try {
      const data = await adminFetchTable<any>('menu_items', { order: 'id.desc' });
      setItems(data);
    } catch (err: any) {
      setModalConfig({
        isOpen: true,
        title: 'Load Failed',
        message: err?.message || 'Could not load menu items.',
        type: 'alert',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchActivePromo = useCallback(async () => {
    try {
      const rows = await adminFetchTable<{ id: number | string; setting_key: string; setting_value: string }>(
        'lounge_settings',
        { select: 'id,setting_key,setting_value' }
      );
      const data = rows.find((r) => r.setting_key === PROMO_SETTING_KEY);
      if (!data) return;

      if (data.id !== undefined && data.id !== null) setPromoSettingId(data.id);
      if (!data.setting_value) {
        setActivePromo(null);
        localStorage.removeItem(PROMO_STORAGE_KEY);
        return;
      }

      const parsed = JSON.parse(String(data.setting_value)) as HappyHourPromo;
      if (parsed?.active) {
        setActivePromo(parsed);
        localStorage.setItem(PROMO_STORAGE_KEY, JSON.stringify(parsed));
      } else {
        setActivePromo(null);
        localStorage.removeItem(PROMO_STORAGE_KEY);
      }
    } catch {
      // Keep cached promo on transient network errors or malformed JSON
    }
  }, []);

  useEffect(() => {
    fetchMenuItems();
    fetchActivePromo();
  }, [fetchMenuItems, fetchActivePromo]);

  const handleCategoryChange = (nextCategory: string) => {
    setCategory(nextCategory);
    setStation(inferStationFromCategory(nextCategory));
  };

  const syncPromoToSupabase = async (promoData: HappyHourPromo | null) => {
    const valueStr = promoData ? JSON.stringify(promoData) : '';
    if (promoSettingId !== null) {
      await adminUpdate('lounge_settings', promoSettingId, { setting_value: valueStr });
    } else {
      const inserted = await adminInsert<any>('lounge_settings', {
        setting_key: PROMO_SETTING_KEY,
        setting_value: valueStr,
      });
      const row = Array.isArray(inserted) ? inserted[0] : inserted;
      if (row?.id !== undefined && row?.id !== null) setPromoSettingId(row.id);
    }
  };

  const handleImageFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 900, 0.8);
      setImagePreview(compressed);
    } catch (err: any) {
      setModalConfig({
        isOpen: true,
        title: 'Image Error',
        message: err?.message || 'Could not process the selected image.',
        type: 'alert',
      });
    }
  };

  const handleAddItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !price) {
      setModalConfig({ isOpen: true, title: 'Missing Details', message: 'Please enter item name and price.', type: 'alert' });
      return;
    }

    try {
      await adminInsert('menu_items', {
        name: name.trim(),
        description: description.trim(),
        price: parseFloat(price),
        category,
        station,
        stock_quantity: parseInt(stockQuantity, 10) || 50,
        is_available: true,
        image_url: imagePreview || null,
      });

      const addedName = name.trim();
      setName('');
      setDescription('');
      setPrice('');
      setImagePreview('');
      fetchMenuItems();
      setModalConfig({
        isOpen: true,
        title: 'Item Added',
        message: `${addedName} has been added to the live menu (${station.toUpperCase()} station).`,
        type: 'alert',
      });
    } catch (err: any) {
      setModalConfig({ isOpen: true, title: 'Save Failed', message: err?.message || 'Could not add menu item.', type: 'alert' });
    }
  };

  const handleQuickRestock = async (item: any, delta: number) => {
    const updated = Math.max(0, Number(item.stock_quantity ?? 50) + delta);
    try {
      await adminUpdate('menu_items', item.id, { stock_quantity: updated, is_available: updated > 0 });
      fetchMenuItems();
    } catch (err: any) {
      setModalConfig({ isOpen: true, title: 'Update Failed', message: err?.message || 'Could not update stock quantity.', type: 'alert' });
    }
  };

  const handleToggleAvailability = async (item: any) => {
    try {
      await adminUpdate('menu_items', item.id, { is_available: !item.is_available });
      fetchMenuItems();
    } catch (err: any) {
      setModalConfig({ isOpen: true, title: 'Update Failed', message: err?.message || 'Could not toggle item availability.', type: 'alert' });
    }
  };

  const handleSaveInlinePrice = async (id: number) => {
    const parsed = parseFloat(editingPriceValue);
    if (!parsed || parsed <= 0) {
      setEditingPriceId(null);
      return;
    }
    try {
      await adminUpdate('menu_items', id, { price: parsed });
      setEditingPriceId(null);
      setEditingPriceValue('');
      fetchMenuItems();
    } catch (err: any) {
      setModalConfig({ isOpen: true, title: 'Price Update Failed', message: err?.message || 'Could not save new price.', type: 'alert' });
    }
  };

  const handleStartPromo = async (e: React.FormEvent) => {
    e.preventDefault();
    const hours = Math.max(0.5, parseFloat(promoHours) || 3);
    const discount = Math.min(90, Math.max(1, parseInt(promoDiscount, 10) || 20));
    const promoData: HappyHourPromo = {
      active: true,
      title: promoTitle.trim() || 'Happy Hour Special',
      discountPercent: discount,
      category: promoCategory,
      endsAt: new Date(Date.now() + hours * 3600000).toISOString(),
    };

    try {
      await syncPromoToSupabase(promoData);
      localStorage.setItem(PROMO_STORAGE_KEY, JSON.stringify(promoData));
      setActivePromo(promoData);
      window.dispatchEvent(new CustomEvent('rl-promo-change', { detail: promoData }));
      setModalConfig({
        isOpen: true,
        title: 'Happy Hour Synced Live',
        message: `${promoData.title} (${discount}% OFF ${promoCategory}) is now live across all customer devices for ${hours} hour(s).`,
        type: 'alert',
      });
    } catch (err: any) {
      setModalConfig({ isOpen: true, title: 'Promo Sync Failed', message: err?.message || 'Could not activate Happy Hour on server.', type: 'alert' });
    }
  };

  const handleStopPromo = async () => {
    try {
      await syncPromoToSupabase(null);
      localStorage.removeItem(PROMO_STORAGE_KEY);
      setActivePromo(null);
      window.dispatchEvent(new CustomEvent('rl-promo-change', { detail: null }));
    } catch (err: any) {
      setModalConfig({ isOpen: true, title: 'Stop Failed', message: err?.message || 'Could not stop Happy Hour on server.', type: 'alert' });
    }
  };

  const handleToggleSelectAll = () => {
    setSelectedIds(selectedIds.length === items.length ? [] : items.map((i) => i.id));
  };

  const handleToggleSelect = (id: number) => {
    setSelectedIds(selectedIds.includes(id) ? selectedIds.filter((item) => item !== id) : [...selectedIds, id]);
  };

  const executeBatchDelete = async () => {
    if (selectedIds.length === 0) return;
    try {
      await Promise.all(selectedIds.map((id) => adminDelete('menu_items', id)));
      setSelectedIds([]);
      fetchMenuItems();
      setModalConfig({ isOpen: false, title: '', message: '', type: 'alert' });
    } catch (err: any) {
      setModalConfig({ isOpen: true, title: 'Delete Failed', message: err?.message || 'Could not delete selected menu items.', type: 'alert' });
    }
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

  return (
    <div className="space-y-3 sm:space-y-5">
      <PromoCountdownCard
        activePromo={activePromo}
        promoTitle={promoTitle}
        setPromoTitle={setPromoTitle}
        promoCategory={promoCategory}
        setPromoCategory={setPromoCategory}
        promoDiscount={promoDiscount}
        setPromoDiscount={setPromoDiscount}
        promoHours={promoHours}
        setPromoHours={setPromoHours}
        onStartPromo={handleStartPromo}
        onStopPromo={handleStopPromo}
      />

      <AddMenuItemForm
        name={name}
        setName={setName}
        description={description}
        setDescription={setDescription}
        price={price}
        setPrice={setPrice}
        category={category}
        setCategory={handleCategoryChange}
        station={station}
        setStation={setStation}
        stockQuantity={stockQuantity}
        setStockQuantity={setStockQuantity}
        imagePreview={imagePreview}
        onImageFileChange={handleImageFileChange}
        onClearImage={() => setImagePreview('')}
        onSubmit={handleAddItem}
      />

      <MenuItemsList
        items={items}
        loading={loading}
        selectedIds={selectedIds}
        editingPriceId={editingPriceId}
        editingPriceValue={editingPriceValue}
        setEditingPriceId={setEditingPriceId}
        setEditingPriceValue={setEditingPriceValue}
        onToggleSelectAll={handleToggleSelectAll}
        onToggleSelect={handleToggleSelect}
        onConfirmDeleteSelected={confirmDeleteSelected}
        onQuickRestock={handleQuickRestock}
        onToggleAvailability={handleToggleAvailability}
        onSaveInlinePrice={handleSaveInlinePrice}
      />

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