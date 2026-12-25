import React from 'react';
import { QUICK_TAGS } from './types';

interface EventFormProps {
  editingId: number | null;
  saving: boolean;
  title: string;
  setTitle: (v: string) => void;
  dj: string;
  setDj: (v: string) => void;
  eventDate: string;
  setEventDate: (v: string) => void;
  timeSlot: string;
  setTimeSlot: (v: string) => void;
  tag: string;
  setTag: (v: string) => void;
  description: string;
  setDescription: (v: string) => void;
  imageUrl: string;
  setImageUrl: (v: string) => void;
  imagePreview: string;
  setImagePreview: (v: string) => void;
  ticketPrice: string;
  setTicketPrice: (v: string) => void;
  ticketCap: string;
  setTicketCap: (v: string) => void;
  ticketsSold: string;
  setTicketsSold: (v: string) => void;
  onImageFileChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onSubmit: (e: React.FormEvent) => void;
  onCancelEdit: () => void;
}

export const EventForm: React.FC<EventFormProps> = ({
  editingId,
  saving,
  title,
  setTitle,
  dj,
  setDj,
  eventDate,
  setEventDate,
  timeSlot,
  setTimeSlot,
  tag,
  setTag,
  description,
  setDescription,
  imageUrl,
  setImageUrl,
  imagePreview,
  setImagePreview,
  ticketPrice,
  setTicketPrice,
  ticketCap,
  setTicketCap,
  ticketsSold,
  setTicketsSold,
  onImageFileChange,
  onSubmit,
  onCancelEdit,
}) => {
  const activePosterSrc = imagePreview || imageUrl.trim();

  return (
    <form onSubmit={onSubmit} className="space-y-3 pt-2 border-t border-zinc-900">
      {editingId !== null && (
        <div className="flex justify-between items-center bg-amber-500/10 border border-amber-500/30 px-3 py-2 rounded-xl text-xs">
          <span className="font-bold text-amber-400">Editing Event #{editingId}</span>
          <button
            type="button"
            onClick={onCancelEdit}
            className="text-zinc-300 hover:text-white font-bold underline"
          >
            Cancel Edit
          </button>
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-3 gap-2 sm:gap-3 text-[11px] sm:text-xs">
        <input
          type="text"
          placeholder="Event Title (e.g. Friday Afrobeat)"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="col-span-2 lg:col-span-1 bg-zinc-900 border border-zinc-800 rounded-lg sm:rounded-xl px-3 py-2 sm:py-2.5 text-white focus:outline-none focus:border-amber-500"
        />
        <input
          type="text"
          placeholder="DJ / MC Name"
          value={dj}
          onChange={(e) => setDj(e.target.value)}
          className="bg-zinc-900 border border-zinc-800 rounded-lg sm:rounded-xl px-3 py-2 sm:py-2.5 text-white focus:outline-none focus:border-amber-500"
        />
        <input
          type="text"
          placeholder="Date (e.g. Every Friday)"
          value={eventDate}
          onChange={(e) => setEventDate(e.target.value)}
          className="bg-zinc-900 border border-zinc-800 rounded-lg sm:rounded-xl px-3 py-2 sm:py-2.5 text-white focus:outline-none focus:border-amber-500"
        />
        <input
          type="text"
          placeholder="Time (e.g. 20:00 - 03:00)"
          value={timeSlot}
          onChange={(e) => setTimeSlot(e.target.value)}
          className="bg-zinc-900 border border-zinc-800 rounded-lg sm:rounded-xl px-3 py-2 sm:py-2.5 text-white focus:outline-none focus:border-amber-500"
        />
        <input
          type="text"
          placeholder="Tag (e.g. Ladies Night)"
          value={tag}
          onChange={(e) => setTag(e.target.value)}
          className="bg-zinc-900 border border-zinc-800 rounded-lg sm:rounded-xl px-3 py-2 sm:py-2.5 text-white focus:outline-none focus:border-amber-500"
        />
        <input
          type="text"
          placeholder="Or paste Cover Image URL"
          value={imageUrl}
          onChange={(e) => {
            setImageUrl(e.target.value);
            if (e.target.value.trim()) setImagePreview('');
          }}
          className="col-span-2 lg:col-span-1 bg-zinc-900 border border-zinc-800 rounded-lg sm:rounded-xl px-3 py-2 sm:py-2.5 text-white focus:outline-none focus:border-amber-500"
        />
      </div>

      {/* Early-Bird / Ticket Cap Inputs */}
      <div className="grid grid-cols-3 gap-2 sm:gap-3 bg-zinc-900/50 border border-zinc-800 p-2.5 sm:p-3.5 rounded-xl">
        <div className="space-y-1">
          <label className="text-[9px] sm:text-[10px] font-mono text-zinc-400 uppercase font-bold block truncate">
            Price (0 = Free)
          </label>
          <input
            type="number"
            min={0}
            placeholder="500"
            value={ticketPrice}
            onChange={(e) => setTicketPrice(e.target.value)}
            className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-2.5 py-1.5 sm:py-2 text-xs text-white font-mono focus:outline-none focus:border-amber-500"
          />
        </div>
        <div className="space-y-1">
          <label className="text-[9px] sm:text-[10px] font-mono text-zinc-400 uppercase font-bold block truncate">
            Cap (0 = Unlim.)
          </label>
          <input
            type="number"
            min={0}
            placeholder="100"
            value={ticketCap}
            onChange={(e) => setTicketCap(e.target.value)}
            className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-2.5 py-1.5 sm:py-2 text-xs text-white font-mono focus:outline-none focus:border-amber-500"
          />
        </div>
        <div className="space-y-1">
          <label className="text-[9px] sm:text-[10px] font-mono text-zinc-400 uppercase font-bold block truncate">
            Tickets Sold
          </label>
          <input
            type="number"
            min={0}
            placeholder="0"
            value={ticketsSold}
            onChange={(e) => setTicketsSold(e.target.value)}
            className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-2.5 py-1.5 sm:py-2 text-xs text-white font-mono focus:outline-none focus:border-amber-500"
          />
        </div>
      </div>

      {/* Quick Tag Chips */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
        <span className="text-[9px] sm:text-[10px] text-zinc-500 font-mono uppercase shrink-0">
          Tags:
        </span>
        {QUICK_TAGS.map((qt) => (
          <button
            key={qt}
            type="button"
            onClick={() => setTag(qt)}
            className={`text-[10px] px-2.5 py-1 rounded-full font-bold border transition shrink-0 whitespace-nowrap ${
              tag === qt
                ? 'bg-amber-500 text-black border-amber-500'
                : 'bg-zinc-900 text-zinc-400 border-zinc-800 hover:text-white'
            }`}
          >
            {qt}
          </button>
        ))}
      </div>

      {/* Gallery Upload + Compact Poster Preview */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 items-stretch">
        <label className="bg-zinc-900 hover:bg-zinc-800/80 border-2 border-dashed border-zinc-700 hover:border-amber-500/60 rounded-xl p-3 sm:p-4 cursor-pointer transition flex items-center justify-center gap-2.5 text-center">
          <span className="text-xl">📷</span>
          <div className="text-left">
            <span className="text-xs font-bold text-white block">Upload Event Poster</span>
            <span className="text-[10px] text-zinc-500 font-mono">JPG, PNG, WEBP • Max 2MB</span>
          </div>
          <input type="file" accept="image/*" onChange={onImageFileChange} className="hidden" />
        </label>

        <div className="bg-zinc-900/70 border border-zinc-800 rounded-xl p-2.5 flex items-center gap-3">
          <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-lg bg-zinc-950 border border-zinc-800 overflow-hidden shrink-0 flex items-center justify-center">
            {activePosterSrc ? (
              <img src={activePosterSrc} alt="Poster preview" className="w-full h-full object-cover" />
            ) : (
              <span className="text-xl opacity-40">🎉</span>
            )}
          </div>
          <div className="flex-1 min-w-0 space-y-0.5">
            <p className="text-[9px] text-amber-400 font-mono uppercase font-bold truncate">
              {tag || 'Live Poster Preview'}
            </p>
            <p className="text-xs font-bold text-white truncate">
              {title || 'Your Event Title'}
            </p>
            <p className="text-[10px] text-zinc-400 truncate">
              {dj ? `🎧 ${dj}` : 'DJ / MC Name'} • {eventDate || 'Date'}
            </p>
            {activePosterSrc && (
              <button
                type="button"
                onClick={() => {
                  setImagePreview('');
                  setImageUrl('');
                }}
                className="text-[10px] text-red-400 hover:text-red-300 font-bold"
              >
                ✕ Remove Poster
              </button>
            )}
          </div>
        </div>
      </div>

      <textarea
        placeholder="Event Description (dress code, offers, bottle deals, entrance details...)"
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500 h-16 sm:h-20"
      />

      <button
        type="submit"
        disabled={saving}
        className="w-full bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-black font-extrabold px-4 py-2.5 sm:py-3 rounded-xl text-xs transition shadow-lg shadow-amber-500/10"
      >
        {saving
          ? 'Saving...'
          : editingId !== null
          ? 'Save Changes to Event'
          : '+ Post Event to Live Schedule'}
      </button>
    </form>
  );
};