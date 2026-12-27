import React, { useState, useEffect } from 'react';
import { supabase } from '../../supabaseClient';
import { CustomModal } from '../ui/CustomModal';
import {
  PROMO_STORAGE_KEY,
  type HappyHourPromo,
  type MenuModalConfig,
} from './menu/types';
import { PromoCountdownCard } from './menu/PromoCountdownCard';
import { AddMenuItemForm } from './menu/AddMenuItemForm';
import { MenuItemsList } from './menu/MenuItemsList';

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

  useEffect(() => {
    fetchMenuItems();
  }, []);

  const handleCategoryChange = (nextCategory: string) => {
    setCategory(nextCategory);
    setStation(inferStationFromCategory(nextCategory));
  };

  const fetchMenuItems = async () => {
    setLoading(true);
    const { data } = await supabase
      .from('menu_items')
      .select('*')
      .order('id', { ascending: false });
    if (data) setItems(data);
    setLoading(false);
  };

  const handleImageFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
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
    reader.onloadend = () => setImagePreview(reader.result as string);
    reader.readAsDataURL(file);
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

    const { error } = await supabase.from('menu_items').insert([
      {
        name: name.trim(),
        description: description.trim(),
        price: parseFloat(price),
        category,
        station,
        stock_quantity: parseInt(stockQuantity, 10) || 50,
        is_available: true,
        image_url: imagePreview || null,
      },
    ]);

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
        message: `${addedName} has been added to the live menu (${station.toUpperCase()} station).`,
        type: 'alert',
      });
    } else {
      setModalConfig({
        isOpen: true,
        title: 'Save Failed',
        message: error.message || 'Could not add menu item.',
        type: 'alert',
      });
    }
  };

  const handleQuickRestock = async (item: any, delta: number) => {
    const updated = Math.max(0, Number(item.stock_quantity ?? 50) + delta);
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

  const handleStartPromo = (e: React.FormEvent) => {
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
    setSelectedIds(selectedIds.length === items.length ? [] : items.map((i) => i.id));
  };

  const handleToggleSelect = (id: number) => {
    setSelectedIds(
      selectedIds.includes(id)
        ? selectedIds.filter((item) => item !== id)
        : [...selectedIds, id]
    );
  };

  const executeBatchDelete = async () => {
    if (selectedIds.length === 0) return;
    await supabase.from('menu_items').delete().in('id', selectedIds);
    setSelectedIds([]);
    fetchMenuItems();
    setModalConfig({ isOpen: false, title: '', message: '', type: 'alert' });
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