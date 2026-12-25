import React, { useState, useMemo, useEffect } from 'react';

interface RoomStayModalProps {
  unit: any;
  todayStr: string;
  checkInDate: string;
  setCheckInDate: (v: string) => void;
  checkOutDate: string;
  setCheckOutDate: (v: string) => void;
  roomGuests: number;
  setRoomGuests: (v: number) => void;
  nightsCount: number;
  totalPayable: number;
  customerName: string;
  setCustomerName: (v: string) => void;
  customerPhone: string;
  setCustomerPhone: (v: string) => void;
  roomNotes: string;
  setRoomNotes: (v: string) => void;
  formatPrice: (kesAmount: number) => string;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

export const RoomStayModal: React.FC<RoomStayModalProps> = ({
  unit,
  todayStr,
  checkInDate,
  setCheckInDate,
  checkOutDate,
  setCheckOutDate,
  roomGuests,
  setRoomGuests,
  nightsCount,
  totalPayable,
  customerName,
  setCustomerName,
  customerPhone,
  setCustomerPhone,
  roomNotes,
  setRoomNotes,
  formatPrice,
  onClose,
  onSubmit,
}) => {
  const maxGuests = Math.max(1, Number(unit.total_seats) || 2);
  const guestOptions = useMemo(
    () => Array.from({ length: maxGuests }, (_, i) => i + 1),
    [maxGuests]
  );

  // Clamp selected guests if user switches from a bigger room to a smaller one
  useEffect(() => {
    if (roomGuests > maxGuests) {
      setRoomGuests(maxGuests);
    } else if (roomGuests < 1) {
      setRoomGuests(1);
    }
  }, [maxGuests, roomGuests, setRoomGuests]);

  const photos = useMemo<string[]>(() => {
    const gallery = Array.isArray(unit.gallery_urls)
      ? unit.gallery_urls.filter(
          (u: unknown): u is string => typeof u === 'string' && u.trim().length > 0
        )
      : [];
    if (gallery.length > 0) return gallery;
    if (unit.image_url) return [unit.image_url];
    return [];
  }, [unit.gallery_urls, unit.image_url]);

  const hasVideo = typeof unit.video_url === 'string' && unit.video_url.trim().length > 0;
  const [mediaTab, setMediaTab] = useState<'photos' | 'video'>('photos');
  const [activeIndex, setActiveIndex] = useState(0);

  const safeIndex = photos.length > 0 ? Math.min(activeIndex, photos.length - 1) : 0;

  const handlePrev = () => {
    if (photos.length <= 1) return;
    setActiveIndex((prev) => (prev - 1 + photos.length) % photos.length);
  };

  const handleNext = () => {
    if (photos.length <= 1) return;
    setActiveIndex((prev) => (prev + 1) % photos.length);
  };

  return (
    <div
      className="fixed inset-0 bg-black/85 backdrop-blur-md z-50 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-zinc-900 border border-zinc-800 rounded-3xl max-w-2xl w-full overflow-hidden shadow-2xl max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-5 border-b border-zinc-800 flex justify-between items-start gap-3">
          <div>
            <span className="text-[10px] font-mono font-bold uppercase text-amber-400 tracking-wider">
              Reserve → Confirm → Pay
            </span>
            <h3 className="text-lg sm:text-xl font-bold text-white mt-0.5">{unit.name}</h3>
            <p className="text-[11px] text-zinc-400">
              📍 {unit.zone} • {unit.unit_id} • Max {maxGuests} guest{maxGuests > 1 ? 's' : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs shrink-0"
          >
            ✕
          </button>
        </div>

        {/* Media Gallery & Optional Video */}
        {(photos.length > 0 || hasVideo) && (
          <div className="bg-zinc-950 border-b border-zinc-800 p-4 space-y-3">
            {photos.length > 0 && hasVideo && (
              <div className="flex gap-1.5 bg-zinc-900 border border-zinc-800 p-1 rounded-xl w-fit text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => setMediaTab('photos')}
                  className={`px-3 py-1.5 rounded-lg transition ${
                    mediaTab === 'photos'
                      ? 'bg-amber-500 text-black'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  📷 Photos ({photos.length})
                </button>
                <button
                  type="button"
                  onClick={() => setMediaTab('video')}
                  className={`px-3 py-1.5 rounded-lg transition ${
                    mediaTab === 'video'
                      ? 'bg-amber-500 text-black'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  🎥 Video Tour
                </button>
              </div>
            )}

            {mediaTab === 'video' && hasVideo ? (
              <div className="w-full aspect-video rounded-2xl overflow-hidden bg-black border border-zinc-800">
                <video
                  src={unit.video_url}
                  controls
                  playsInline
                  preload="metadata"
                  className="w-full h-full object-contain"
                />
              </div>
            ) : (
              photos.length > 0 && (
                <div className="space-y-2.5">
                  <div className="relative w-full h-56 sm:h-72 rounded-2xl overflow-hidden bg-black border border-zinc-800">
                    <img
                      src={photos[safeIndex]}
                      alt={`${unit.name} photo ${safeIndex + 1}`}
                      className="w-full h-full object-cover"
                    />

                    {photos.length > 1 && (
                      <>
                        <button
                          type="button"
                          onClick={handlePrev}
                          aria-label="Previous photo"
                          className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/70 hover:bg-black text-white border border-zinc-700 flex items-center justify-center text-sm transition"
                        >
                          ‹
                        </button>
                        <button
                          type="button"
                          onClick={handleNext}
                          aria-label="Next photo"
                          className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/70 hover:bg-black text-white border border-zinc-700 flex items-center justify-center text-sm transition"
                        >
                          ›
                        </button>
                        <span className="absolute bottom-3 right-3 px-2.5 py-1 rounded-full bg-black/75 text-zinc-200 font-mono text-[10px] border border-zinc-700">
                          {safeIndex + 1} / {photos.length}
                        </span>
                      </>
                    )}
                  </div>

                  {photos.length > 1 && (
                    <div className="flex gap-2 overflow-x-auto pb-1">
                      {photos.map((url, idx) => (
                        <button
                          key={`${idx}-${url.slice(0, 12)}`}
                          type="button"
                          onClick={() => setActiveIndex(idx)}
                          className={`w-14 h-14 rounded-xl overflow-hidden shrink-0 border-2 transition ${
                            idx === safeIndex
                              ? 'border-amber-500 opacity-100'
                              : 'border-zinc-800 opacity-60 hover:opacity-100'
                          }`}
                        >
                          <img src={url} alt="" className="w-full h-full object-cover" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )
            )}
          </div>
        )}

        {/* Booking Form */}
        <form onSubmit={onSubmit} className="p-5 space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label className="text-[10px] font-mono uppercase text-zinc-400 font-bold">
                Check-In
              </label>
              <input
                type="date"
                min={todayStr}
                value={checkInDate}
                onChange={(e) => setCheckInDate(e.target.value)}
                className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-white font-mono"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-mono uppercase text-zinc-400 font-bold">
                Check-Out
              </label>
              <input
                type="date"
                min={checkInDate}
                value={checkOutDate}
                onChange={(e) => setCheckOutDate(e.target.value)}
                className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-white font-mono"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-mono uppercase text-zinc-400 font-bold">
                Guests (Max {maxGuests})
              </label>
              <select
                value={Math.min(roomGuests, maxGuests)}
                onChange={(e) => setRoomGuests(Number(e.target.value))}
                className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-white"
              >
                {guestOptions.map((g) => (
                  <option key={g} value={g}>
                    {g} Guest{g > 1 ? 's' : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="bg-zinc-950 border border-emerald-500/30 rounded-2xl p-4 space-y-1.5">
            <p className="text-[11px] font-bold text-emerald-400">
              ✓ {nightsCount} Night{nightsCount > 1 ? 's' : ''} Selected • Flat Room Rate
            </p>
            <div className="flex justify-between text-zinc-400 font-mono text-[11px]">
              <span>
                KES {Number(unit.price).toLocaleString()} × {nightsCount} night
                {nightsCount > 1 ? 's' : ''}
              </span>
              <span>KES {totalPayable.toLocaleString()}</span>
            </div>
            <div className="flex justify-between items-center pt-1.5 border-t border-zinc-800 font-bold">
              <span className="text-white">Total Payable</span>
              <span className="text-amber-400 font-mono text-sm">{formatPrice(totalPayable)}</span>
            </div>
          </div>

          <div className="space-y-3">
            <input
              type="text"
              placeholder="Full Name *"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-amber-500"
            />
            <input
              type="tel"
              placeholder="M-Pesa / WhatsApp Phone (07XX / 011X) *"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-white font-mono focus:outline-none focus:border-amber-500"
            />
            <textarea
              rows={2}
              placeholder="Arrival notes (optional — e.g. arriving at 8 PM, extra pillow)"
              value={roomNotes}
              onChange={(e) => setRoomNotes(e.target.value)}
              className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-amber-500"
            />
          </div>

          <div className="flex gap-3 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-3 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-bold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex-1 py-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-black font-extrabold transition"
            >
              Pay {formatPrice(totalPayable)} via M-Pesa →
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};