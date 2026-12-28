import React, { useState, useEffect } from 'react';
import { supabase } from '../../supabaseClient';
import { adminInsert, adminUpdate, adminDelete } from '../../utils/adminApi';
import { CustomModal } from '../ui/CustomModal';
import { InventoryUnitForm } from './inventory/InventoryUnitForm';
import { InventoryUnitList } from './inventory/InventoryUnitList';

export const InventoryUnitsTab: React.FC = () => {
  const [units, setUnits] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<number | null>(null);

  const [name, setName] = useState('');
  const [unitId, setUnitId] = useState('');
  const [zone, setZone] = useState('DJ Deck Zone');
  const [category, setCategory] = useState<'table' | 'room'>('table');
  const [price, setPrice] = useState('');
  const [totalSeats, setTotalSeats] = useState('4');
  const [galleryUrls, setGalleryUrls] = useState<string[]>([]);
  const [videoUrl, setVideoUrl] = useState('');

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
    fetchUnits();
  }, []);

  const fetchUnits = async () => {
    setLoading(true);
    const { data } = await supabase
      .from('inventory_units')
      .select('*')
      .order('id', { ascending: false });
    if (data) setUnits(data);
    setLoading(false);
  };

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setUnitId('');
    setZone('DJ Deck Zone');
    setCategory('table');
    setPrice('');
    setTotalSeats('4');
    setGalleryUrls([]);
    setVideoUrl('');
  };

  const handleStartEdit = (unit: any) => {
    setEditingId(Number(unit.id));
    setName(unit.name || '');
    setUnitId(unit.unit_id || '');
    setZone(unit.zone || 'DJ Deck Zone');
    setCategory(unit.category === 'room' ? 'room' : 'table');
    setPrice(unit.price !== undefined && unit.price !== null ? String(unit.price) : '');
    setTotalSeats(
      unit.total_seats !== undefined && unit.total_seats !== null ? String(unit.total_seats) : '4'
    );
    const existingGallery = Array.isArray(unit.gallery_urls)
      ? unit.gallery_urls
      : unit.image_url
      ? [unit.image_url]
      : [];
    setGalleryUrls(existingGallery);
    setVideoUrl(unit.video_url || '');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleImageFilesChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    const oversized = files.find((f) => f.size > 2 * 1024 * 1024);
    if (oversized) {
      setModalConfig({
        isOpen: true,
        title: 'Image Too Large',
        message: 'Each image file must be under 2MB.',
        type: 'alert',
      });
      return;
    }

    files.forEach((file) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        if (typeof reader.result === 'string') {
          setGalleryUrls((prev) => [...prev, reader.result as string]);
        }
      };
      reader.readAsDataURL(file);
    });
    e.target.value = '';
  };

  const handleSubmitUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !price) {
      setModalConfig({
        isOpen: true,
        title: 'Missing Information',
        message: 'Please provide a unit name and price.',
        type: 'alert',
      });
      return;
    }

    const cleanName = name.trim();
    const payload = {
      name: cleanName,
      unit_id: unitId.trim() || `UNIT-${Math.floor(100 + Math.random() * 900)}`,
      zone,
      category,
      price: parseFloat(price),
      total_seats: parseInt(totalSeats, 10) || 4,
      image_url: galleryUrls[0] || null,
      gallery_urls: galleryUrls,
      video_url: videoUrl.trim() || null,
    };

    try {
      if (editingId !== null) {
        await adminUpdate('inventory_units', editingId, payload);
        resetForm();
        fetchUnits();
        setModalConfig({
          isOpen: true,
          title: 'Unit Updated Successfully',
          message: `${cleanName} has been updated on the VIP booking platform.`,
          type: 'alert',
        });
      } else {
        await adminInsert('inventory_units', payload);
        resetForm();
        fetchUnits();
        setModalConfig({
          isOpen: true,
          title: 'Unit Added Successfully',
          message: `${cleanName} has been published to the VIP booking platform.`,
          type: 'alert',
        });
      }
    } catch (err: any) {
      setModalConfig({
        isOpen: true,
        title: 'Database Error',
        message: err?.message || 'Could not save inventory unit.',
        type: 'alert',
      });
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await adminDelete('inventory_units', id);
      if (editingId === id) resetForm();
      fetchUnits();
      setModalConfig({ isOpen: false, title: '', message: '', type: 'alert' });
    } catch (err: any) {
      setModalConfig({
        isOpen: true,
        title: 'Delete Failed',
        message: err?.message || 'Could not delete unit.',
        type: 'alert',
      });
    }
  };

  const confirmDelete = (id: number, unitName: string) => {
    setModalConfig({
      isOpen: true,
      title: 'Delete Unit Confirmation',
      message: `Are you sure you want to remove ${unitName} from the booking catalog?`,
      type: 'confirm',
      action: () => handleDelete(id),
    });
  };

  return (
    <div className="space-y-3 sm:space-y-5">
      <InventoryUnitForm
        editingId={editingId}
        name={name}
        setName={setName}
        unitId={unitId}
        setUnitId={setUnitId}
        zone={zone}
        setZone={setZone}
        category={category}
        setCategory={setCategory}
        price={price}
        setPrice={setPrice}
        totalSeats={totalSeats}
        setTotalSeats={setTotalSeats}
        galleryUrls={galleryUrls}
        setGalleryUrls={setGalleryUrls}
        videoUrl={videoUrl}
        setVideoUrl={setVideoUrl}
        onImageFilesChange={handleImageFilesChange}
        onSubmit={handleSubmitUnit}
        onCancelEdit={resetForm}
      />

      <InventoryUnitList
        units={units}
        loading={loading}
        onEdit={handleStartEdit}
        onConfirmDelete={confirmDelete}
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