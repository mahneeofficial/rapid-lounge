import React, { useState, useEffect } from 'react';
import { supabase } from '../../supabaseClient';
import { adminInsert, adminDelete } from '../../utils/adminApi';
import { CustomModal } from '../ui/CustomModal';
import { InventoryUnitForm } from './inventory/InventoryUnitForm';
import { InventoryUnitList } from './inventory/InventoryUnitList';

export const InventoryUnitsTab: React.FC = () => {
  const [units, setUnits] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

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

  const handleAddUnit = async (e: React.FormEvent) => {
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

    const addedName = name.trim();
    const newUnit = {
      name: addedName,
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
      await adminInsert('inventory_units', newUnit);
      setName('');
      setUnitId('');
      setPrice('');
      setGalleryUrls([]);
      setVideoUrl('');
      fetchUnits();
      setModalConfig({
        isOpen: true,
        title: 'Unit Added Successfully',
        message: `${addedName} has been published to the VIP booking platform.`,
        type: 'alert',
      });
    } catch (err: any) {
      setModalConfig({
        isOpen: true,
        title: 'Database Error',
        message: err?.message || 'Could not add inventory unit.',
        type: 'alert',
      });
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await adminDelete('inventory_units', id);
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
        onSubmit={handleAddUnit}
      />

      <InventoryUnitList
        units={units}
        loading={loading}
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