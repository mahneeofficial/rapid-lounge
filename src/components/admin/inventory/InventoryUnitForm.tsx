import React, { useState } from 'react';

interface InventoryUnitFormProps {
  editingId: number | null;
  name: string;
  setName: (val: string) => void;
  unitId: string;
  setUnitId: (val: string) => void;
  zone: string;
  setZone: (val: string) => void;
  category: 'table' | 'room';
  setCategory: (val: 'table' | 'room') => void;
  price: string;
  setPrice: (val: string) => void;
  totalSeats: string;
  setTotalSeats: (val: string) => void;
  galleryUrls: string[];
  setGalleryUrls: (urls: string[]) => void;
  videoUrl: string;
  setVideoUrl: (val: string) => void;
  onImageFilesChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onSubmit: (e: React.FormEvent) => void;
  onCancelEdit: () => void;
}

export const InventoryUnitForm: React.FC<InventoryUnitFormProps> = ({
  editingId,
  name,
  setName,
  unitId,
  setUnitId,
  zone,
  setZone,
  category,
  setCategory,
  price,
  setPrice,
  totalSeats,
  setTotalSeats,
  galleryUrls,
  setGalleryUrls,
  videoUrl,
  setVideoUrl,
  onImageFilesChange,
  onSubmit,
  onCancelEdit,
}) => {
  const [photoUrlInput, setPhotoUrlInput] = useState('');

  const handleAddPhotoUrl = () => {
    const clean = photoUrlInput.trim();
    if (!clean) return;
    setGalleryUrls([...galleryUrls, clean]);
    setPhotoUrlInput('');
  };

  const handleRemovePhoto = (index: number) => {
    setGalleryUrls(galleryUrls.filter((_, i) => i !== index));
  };

  return (
    <div className="bg-zinc-950 border border-zinc-800 p-3.5 sm:p-6 rounded-xl sm:rounded-2xl space-y-3 sm:space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-[11px] sm:text-xs font-bold text-amber-400 uppercase tracking-wider">
          {editingId !== null
            ? '✏️ Edit Room, VIP Booth or Table'
            : '🏢 Room, VIP Booth & Table Creator'}
        </h4>
        {editingId !== null && (
          <button
            type="button"
            onClick={onCancelEdit}
            className="text-[10px] sm:text-xs font-bold text-zinc-400 hover:text-white bg-zinc-900 border border-zinc-700 px-2.5 py-1 rounded-lg transition"
          >
            Cancel Edit
          </button>
        )}
      </div>

      <form onSubmit={onSubmit} className="space-y-2.5 sm:space-y-3.5 text-[11px] sm:text-xs">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 sm:gap-3">
          <input
            type="text"
            placeholder="Unit Name (e.g. Executive Suite 101)"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="col-span-2 sm:col-span-1 bg-zinc-900 border border-zinc-800 rounded-lg sm:rounded-xl px-3 py-2 sm:py-2.5 text-white focus:outline-none focus:border-amber-500"
          />
          <input
            type="text"
            placeholder="Code (e.g. DJ-01)"
            value={unitId}
            onChange={(e) => setUnitId(e.target.value)}
            className="bg-zinc-900 border border-zinc-800 rounded-lg sm:rounded-xl px-3 py-2 sm:py-2.5 text-white focus:outline-none focus:border-amber-500 font-mono"
          />
          <input
            type="number"
            placeholder="Price KES"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            className="bg-zinc-900 border border-zinc-800 rounded-lg sm:rounded-xl px-3 py-2 sm:py-2.5 text-white focus:outline-none focus:border-amber-500 font-mono"
          />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 sm:gap-3 items-center">
          <select
            value={zone}
            onChange={(e) => setZone(e.target.value)}
            className="col-span-2 sm:col-span-1 bg-zinc-900 border border-zinc-800 text-white rounded-lg sm:rounded-xl px-3 py-2 sm:py-2.5 focus:outline-none focus:border-amber-500"
          >
            <option value="DJ Deck Zone">DJ Deck Zone</option>
            <option value="VIP Booths">VIP Booths</option>
            <option value="Main Floor">Main Floor</option>
            <option value="Verandah Garden">Verandah Garden</option>
            <option value="SGR Transit">SGR Transit</option>
            <option value="Overnight Rooms">Overnight Rooms</option>
          </select>

          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as 'table' | 'room')}
            className="bg-zinc-900 border border-zinc-800 text-white rounded-lg sm:rounded-xl px-3 py-2 sm:py-2.5 focus:outline-none focus:border-amber-500"
          >
            <option value="table">Table / Booth</option>
            <option value="room">Overnight Room</option>
          </select>

          <input
            type="number"
            placeholder="Seats (e.g. 4)"
            value={totalSeats}
            onChange={(e) => setTotalSeats(e.target.value)}
            className="bg-zinc-900 border border-zinc-800 rounded-lg sm:rounded-xl px-3 py-2 sm:py-2.5 text-white focus:outline-none focus:border-amber-500 font-mono"
          />
        </div>

        {/* Multi-Photo Upload + Optional URL */}
        <div className="space-y-2 pt-0.5">
          <div className="flex flex-col sm:flex-row gap-2">
            <label className="flex-1 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-zinc-700 font-bold py-2 sm:py-2.5 px-3 sm:px-4 rounded-lg sm:rounded-xl cursor-pointer text-center transition flex items-center justify-center gap-2">
              <span>📷</span> Upload Room / Booth Photos (Multiple)
              <input
                type="file"
                accept="image/*"
                multiple
                onChange={onImageFilesChange}
                className="hidden"
              />
            </label>

            <div className="flex flex-1 gap-1.5">
              <input
                type="url"
                placeholder="Or paste photo URL..."
                value={photoUrlInput}
                onChange={(e) => setPhotoUrlInput(e.target.value)}
                className="flex-1 bg-zinc-900 border border-zinc-800 rounded-lg sm:rounded-xl px-3 py-2 text-white focus:outline-none focus:border-amber-500"
              />
              <button
                type="button"
                onClick={handleAddPhotoUrl}
                className="bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-amber-400 font-bold px-3 rounded-lg sm:rounded-xl shrink-0"
              >
                + Add
              </button>
            </div>
          </div>

          {galleryUrls.length > 0 && (
            <div className="flex flex-wrap gap-2 bg-zinc-900/70 p-2 rounded-xl border border-zinc-800">
              {galleryUrls.map((url, idx) => (
                <div
                  key={`${idx}-${url.slice(0, 12)}`}
                  className="relative w-14 h-14 rounded-lg overflow-hidden border border-zinc-700 group"
                >
                  <img src={url} alt={`Photo ${idx + 1}`} className="w-full h-full object-cover" />
                  {idx === 0 && (
                    <span className="absolute bottom-0 inset-x-0 bg-black/75 text-[8px] text-amber-400 text-center font-mono">
                      Cover
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => handleRemovePhoto(idx)}
                    className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-red-600 text-white text-[9px] flex items-center justify-center"
                    title="Remove photo"
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Optional Video URL */}
        <input
          type="url"
          placeholder="Optional Room Video URL (MP4 / Supabase Storage link)"
          value={videoUrl}
          onChange={(e) => setVideoUrl(e.target.value)}
          className="w-full bg-zinc-900 border border-zinc-800 rounded-lg sm:rounded-xl px-3 py-2 sm:py-2.5 text-white focus:outline-none focus:border-amber-500"
        />

        <div className="flex gap-2">
          <button
            type="submit"
            className="flex-1 bg-amber-500 hover:bg-amber-600 text-black font-extrabold py-2.5 sm:py-3 rounded-xl transition shadow-lg"
          >
            {editingId !== null
              ? 'Save Changes to Room / Table'
              : '+ Publish Room or Table to Booking Platform'}
          </button>
          {editingId !== null && (
            <button
              type="button"
              onClick={onCancelEdit}
              className="px-4 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 font-bold rounded-xl transition"
            >
              Cancel
            </button>
          )}
        </div>
      </form>
    </div>
  );
};