import React from 'react';
import { MENU_MANAGER_CATEGORIES } from './types';

interface AddMenuItemFormProps {
  name: string;
  setName: (val: string) => void;
  description: string;
  setDescription: (val: string) => void;
  price: string;
  setPrice: (val: string) => void;
  category: string;
  setCategory: (val: string) => void;
  station: 'bar' | 'kitchen';
  setStation: (val: 'bar' | 'kitchen') => void;
  stockQuantity: string;
  setStockQuantity: (val: string) => void;
  imagePreview: string;
  onImageFileChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onClearImage: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

export const AddMenuItemForm: React.FC<AddMenuItemFormProps> = ({
  name,
  setName,
  description,
  setDescription,
  price,
  setPrice,
  category,
  setCategory,
  station,
  setStation,
  stockQuantity,
  setStockQuantity,
  imagePreview,
  onImageFileChange,
  onClearImage,
  onSubmit,
}) => {
  return (
    <div className="bg-zinc-950 border border-zinc-800 p-3.5 sm:p-6 rounded-xl sm:rounded-2xl space-y-2.5 sm:space-y-4">
      <h4 className="text-[11px] sm:text-xs font-bold text-amber-400 uppercase tracking-wider">
        🍔 Digital Menu &amp; Inventory Manager
      </h4>

      <form onSubmit={onSubmit} className="space-y-2.5 sm:space-y-3.5 text-[11px] sm:text-xs">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 sm:gap-3">
          <input
            type="text"
            placeholder="Item Name (e.g. Chrome Vodka 750ml)"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="col-span-2 sm:col-span-1 bg-zinc-900 border border-zinc-800 rounded-lg sm:rounded-xl px-3 py-2 sm:py-2.5 text-white focus:outline-none focus:border-amber-500"
          />
          <input
            type="text"
            placeholder="Short Description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="col-span-2 sm:col-span-1 bg-zinc-900 border border-zinc-800 rounded-lg sm:rounded-xl px-3 py-2 sm:py-2.5 text-white focus:outline-none focus:border-amber-500"
          />
          <input
            type="number"
            placeholder="Price (KES)"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            className="bg-zinc-900 border border-zinc-800 rounded-lg sm:rounded-xl px-3 py-2 sm:py-2.5 text-white focus:outline-none focus:border-amber-500 font-mono"
          />
          <input
            type="number"
            placeholder="Stock (e.g. 50)"
            value={stockQuantity}
            onChange={(e) => setStockQuantity(e.target.value)}
            className="sm:hidden bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-amber-500 font-mono"
          />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3 items-center">
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="bg-zinc-900 border border-zinc-800 text-white rounded-lg sm:rounded-xl px-2.5 sm:px-3 py-2 sm:py-2.5 focus:outline-none focus:border-amber-500"
          >
            {MENU_MANAGER_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <select
            value={station}
            onChange={(e) => setStation(e.target.value as 'bar' | 'kitchen')}
            title="Station routing for KDS & KOT printing"
            className="bg-zinc-900 border border-zinc-800 text-amber-400 font-bold rounded-lg sm:rounded-xl px-2.5 sm:px-3 py-2 sm:py-2.5 focus:outline-none focus:border-amber-500"
          >
            <option value="bar">🍹 Bar / Drinks</option>
            <option value="kitchen">🍳 Kitchen / Food</option>
          </select>

          <input
            type="number"
            placeholder="Stock Quantity (e.g. 50)"
            value={stockQuantity}
            onChange={(e) => setStockQuantity(e.target.value)}
            className="hidden sm:block bg-zinc-900 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-amber-500 font-mono"
          />

          <label className="col-span-2 sm:col-span-1 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-zinc-700 font-bold py-2 sm:py-2.5 px-2.5 sm:px-4 rounded-lg sm:rounded-xl cursor-pointer text-center transition flex items-center justify-center gap-1.5 whitespace-nowrap">
            <span>📷</span>
            <span className="sm:hidden">Photo</span>
            <span className="hidden sm:inline">Select Photo</span>
            <input
              type="file"
              accept="image/*"
              onChange={onImageFileChange}
              className="hidden"
            />
          </label>
        </div>

        {imagePreview && (
          <div className="flex items-center gap-2.5 bg-zinc-900 p-2 rounded-lg sm:rounded-xl border border-zinc-800 max-w-sm">
            <img
              src={imagePreview}
              alt="Preview"
              className="w-9 h-9 sm:w-12 sm:h-12 rounded-lg object-cover"
            />
            <span className="text-[10px] text-zinc-400 font-mono">Photo attached</span>
            <button
              type="button"
              onClick={onClearImage}
              className="text-red-400 hover:text-red-300 text-xs ml-auto pr-2"
            >
              ✕
            </button>
          </div>
        )}

        <button
          type="submit"
          className="w-full bg-amber-500 hover:bg-amber-600 text-black font-bold py-2.5 sm:py-3 rounded-xl transition shadow-lg"
        >
          + Save Item to Digital Menu
        </button>
      </form>
    </div>
  );
};