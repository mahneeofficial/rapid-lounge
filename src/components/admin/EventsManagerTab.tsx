import React, { useState, useEffect, useMemo } from 'react';
import { supabase } from '../../supabaseClient';
import { CustomModal } from '../ui/CustomModal';

interface EventItem {
  id: number;
  title: string;
  dj: string;
  event_date: string;
  time_slot: string;
  tag: string;
  description: string;
  image_url: string;
  is_active: boolean;
  ticket_price?: number;
  ticket_cap?: number;
  tickets_sold?: number;
}

export const EventsManagerTab: React.FC = () => {
  const [events, setEvents] = useState<EventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Form State
  const [editingId, setEditingId] = useState<number | null>(null);
  const [title, setTitle] = useState('');
  const [dj, setDj] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [timeSlot, setTimeSlot] = useState('');
  const [tag, setTag] = useState('');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [imagePreview, setImagePreview] = useState('');
  const [ticketPrice, setTicketPrice] = useState('');
  const [ticketCap, setTicketCap] = useState('');
  const [ticketsSold, setTicketsSold] = useState('');

  // View & Filter Controls
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'archived'>('all');
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('cards');
  const [feedbackBanner, setFeedbackBanner] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Confirmation Modal State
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
    fetchEvents();
  }, []);

  const showBanner = (type: 'success' | 'error', message: string) => {
    setFeedbackBanner({ type, message });
    setTimeout(() => setFeedbackBanner(null), 4000);
  };

  const fetchEvents = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('events')
      .select('*')
      .order('id', { ascending: false });

    if (error) {
      showBanner('error', `Failed to load events: ${error.message}`);
    } else if (data) {
      setEvents(data as EventItem[]);
    }
    setLoading(false);
  };

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setDj('');
    setEventDate('');
    setTimeSlot('');
    setTag('');
    setDescription('');
    setImageUrl('');
    setImagePreview('');
    setTicketPrice('');
    setTicketCap('');
    setTicketsSold('');
  };

  const handleImageFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setModalConfig({
        isOpen: true,
        title: 'Invalid File Type',
        message: 'Please choose an image file (JPG, PNG, or WEBP).',
        type: 'alert',
      });
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      setModalConfig({
        isOpen: true,
        title: 'Image Too Large',
        message: 'Please choose a poster image under 2MB for fast loading on mobile.',
        type: 'alert',
      });
      return;
    }

    const reader = new FileReader();
    reader.onloadend = () => {
      const base64 = reader.result as string;
      setImagePreview(base64);
      setImageUrl('');
    };
    reader.readAsDataURL(file);
  };

  const activePosterSrc = imagePreview || imageUrl.trim();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !eventDate.trim() || !timeSlot.trim()) {
      showBanner('error', 'Please fill in Event Title, Event Date, and Time Slot.');
      return;
    }

    setSaving(true);
    const payload = {
      title: title.trim(),
      dj: dj.trim(),
      event_date: eventDate.trim(),
      time_slot: timeSlot.trim(),
      tag: tag.trim(),
      description: description.trim(),
      image_url: activePosterSrc || '',
      ticket_price: Math.max(0, Number(ticketPrice) || 0),
      ticket_cap: Math.max(0, parseInt(ticketCap, 10) || 0),
      tickets_sold: Math.max(0, parseInt(ticketsSold, 10) || 0),
    };

    if (editingId !== null) {
      const { error } = await supabase
        .from('events')
        .update(payload)
        .eq('id', editingId);

      setSaving(false);
      if (error) {
        showBanner('error', `Update failed: ${error.message}`);
        return;
      }
      showBanner('success', `Updated "${payload.title}" successfully.`);
      resetForm();
      fetchEvents();
    } else {
      const { error } = await supabase
        .from('events')
        .insert([{ ...payload, is_active: true }]);

      setSaving(false);
      if (error) {
        showBanner('error', `Could not publish event: ${error.message}`);
        return;
      }
      showBanner('success', `Published "${payload.title}" to the live schedule.`);
      resetForm();
      fetchEvents();
    }
  };

  const handleStartEdit = (evt: EventItem) => {
    setEditingId(evt.id);
    setTitle(evt.title || '');
    setDj(evt.dj || '');
    setEventDate(evt.event_date || '');
    setTimeSlot(evt.time_slot || '');
    setTag(evt.tag || '');
    setDescription(evt.description || '');
    setTicketPrice(evt.ticket_price ? String(evt.ticket_price) : '');
    setTicketCap(evt.ticket_cap ? String(evt.ticket_cap) : '');
    setTicketsSold(evt.tickets_sold ? String(evt.tickets_sold) : '');

    if (evt.image_url && evt.image_url.startsWith('data:image')) {
      setImagePreview(evt.image_url);
      setImageUrl('');
    } else {
      setImageUrl(evt.image_url || '');
      setImagePreview('');
    }

    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleIncrementSold = async (evt: EventItem) => {
    const current = Number(evt.tickets_sold || 0);
    const cap = Number(evt.ticket_cap || 0);
    if (cap > 0 && current >= cap) return;

    const { error } = await supabase
      .from('events')
      .update({ tickets_sold: current + 1 })
      .eq('id', evt.id);

    if (error) {
      showBanner('error', `Could not update ticket count: ${error.message}`);
      return;
    }
    fetchEvents();
  };

  const handleDuplicate = async (evt: EventItem) => {
    const { error } = await supabase.from('events').insert([
      {
        title: `${evt.title} (Copy)`,
        dj: evt.dj,
        event_date: evt.event_date,
        time_slot: evt.time_slot,
        tag: evt.tag,
        description: evt.description,
        image_url: evt.image_url,
        ticket_price: evt.ticket_price || 0,
        ticket_cap: evt.ticket_cap || 0,
        tickets_sold: 0,
        is_active: false,
      },
    ]);

    if (error) {
      showBanner('error', `Could not duplicate event: ${error.message}`);
      return;
    }
    showBanner('success', `Duplicated "${evt.title}" as an Archived draft.`);
    fetchEvents();
  };

  const toggleEventStatus = async (id: number, currentStatus: boolean) => {
    const { error } = await supabase
      .from('events')
      .update({ is_active: !currentStatus })
      .eq('id', id);

    if (error) {
      showBanner('error', `Status change failed: ${error.message}`);
      return;
    }
    showBanner('success', !currentStatus ? 'Event published live!' : 'Event moved to archive.');
    fetchEvents();
  };

  const deleteEvent = async (id: number) => {
    const { error } = await supabase.from('events').delete().eq('id', id);
    setModalConfig({ isOpen: false, title: '', message: '', type: 'alert' });

    if (error) {
      showBanner('error', `Delete failed: ${error.message}`);
      return;
    }
    if (editingId === id) resetForm();
    showBanner('success', 'Event deleted permanently.');
    fetchEvents();
  };

  const confirmDelete = (evt: EventItem) => {
    setModalConfig({
      isOpen: true,
      title: 'Delete Event Permanently',
      message: `Are you sure you want to remove "${evt.title}" from the schedule? This cannot be undone.`,
      type: 'confirm',
      action: () => deleteEvent(evt.id),
    });
  };

  const quickTags = ['Tourist Favorite', 'Ladies Night', 'Live DJ Set', 'VIP Exclusive', 'Weekend Special'];

  const stats = useMemo(() => {
    const active = events.filter((e) => e.is_active).length;
    const archived = events.length - active;
    const withPosters = events.filter((e) => Boolean(e.image_url)).length;
    return { total: events.length, active, archived, withPosters };
  }, [events]);

  const filteredEvents = useMemo(() => {
    return events.filter((evt) => {
      const matchesStatus =
        statusFilter === 'all' ||
        (statusFilter === 'active' && evt.is_active) ||
        (statusFilter === 'archived' && !evt.is_active);

      const q = searchQuery.trim().toLowerCase();
      const matchesQuery =
        !q ||
        evt.title.toLowerCase().includes(q) ||
        (evt.dj || '').toLowerCase().includes(q) ||
        (evt.tag || '').toLowerCase().includes(q) ||
        (evt.event_date || '').toLowerCase().includes(q);

      return matchesStatus && matchesQuery;
    });
  }, [events, statusFilter, searchQuery]);

  const renderCapBadge = (evt: EventItem) => {
    const cap = Number(evt.ticket_cap || 0);
    const sold = Number(evt.tickets_sold || 0);
    if (cap <= 0) return null;
    const left = Math.max(0, cap - sold);
    return (
      <span
        className={`text-[9px] px-2 py-0.5 rounded-full font-mono font-bold ${
          left === 0
            ? 'bg-red-500/20 text-red-400 border border-red-500/40'
            : left <= 15
            ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
            : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
        }`}
      >
        {left === 0 ? 'SOLD OUT' : `${left} / ${cap} left`}
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header + Live Stats */}
      <div className="bg-zinc-950 border border-zinc-800 p-6 rounded-2xl space-y-5">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <h4 className="text-sm font-bold text-amber-400 flex items-center gap-2 uppercase tracking-wider">
              <span>🎉</span> Weekly Vibe &amp; Event Poster Studio
            </h4>
            <p className="text-xs text-zinc-400 mt-1">
              Upload real event posters, set early-bird ticket caps, edit lineups, and duplicate recurring nights.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 w-full md:w-auto text-[10px] font-mono font-bold">
            <div className="bg-zinc-900 border border-zinc-800 px-3 py-2 rounded-xl text-center">
              <p className="text-zinc-500">TOTAL</p>
              <p className="text-white text-sm font-black">{stats.total}</p>
            </div>
            <div className="bg-emerald-500/10 border border-emerald-500/30 px-3 py-2 rounded-xl text-center">
              <p className="text-emerald-400">LIVE</p>
              <p className="text-emerald-300 text-sm font-black">{stats.active}</p>
            </div>
            <div className="bg-red-500/10 border border-red-500/30 px-3 py-2 rounded-xl text-center">
              <p className="text-red-400">ARCHIVED</p>
              <p className="text-red-300 text-sm font-black">{stats.archived}</p>
            </div>
            <div className="bg-amber-500/10 border border-amber-500/30 px-3 py-2 rounded-xl text-center">
              <p className="text-amber-400">POSTERS</p>
              <p className="text-amber-300 text-sm font-black">{stats.withPosters}</p>
            </div>
          </div>
        </div>

        {feedbackBanner && (
          <div
            className={`p-3 rounded-xl text-xs font-bold border ${
              feedbackBanner.type === 'success'
                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                : 'bg-red-500/15 text-red-300 border-red-500/40'
            }`}
          >
            {feedbackBanner.message}
          </div>
        )}

        {/* Create / Edit Form */}
        <form onSubmit={handleSubmit} className="space-y-4 pt-2 border-t border-zinc-900">
          {editingId !== null && (
            <div className="flex justify-between items-center bg-amber-500/10 border border-amber-500/30 px-3.5 py-2 rounded-xl text-xs">
              <span className="font-bold text-amber-400">✏️ Editing Event #{editingId}</span>
              <button
                type="button"
                onClick={resetForm}
                className="text-zinc-300 hover:text-white font-bold underline"
              >
                Cancel Edit
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <input
              type="text"
              placeholder="Event Title (e.g. Friday Afrobeat)"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="bg-zinc-900 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-amber-500"
            />
            <input
              type="text"
              placeholder="DJ / MC Name (e.g. DJ Kalonji)"
              value={dj}
              onChange={(e) => setDj(e.target.value)}
              className="bg-zinc-900 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-amber-500"
            />
            <input
              type="text"
              placeholder="Event Date (e.g. Every Friday)"
              value={eventDate}
              onChange={(e) => setEventDate(e.target.value)}
              className="bg-zinc-900 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-amber-500"
            />
            <input
              type="text"
              placeholder="Time Slot (e.g. 20:00 - 03:00)"
              value={timeSlot}
              onChange={(e) => setTimeSlot(e.target.value)}
              className="bg-zinc-900 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-amber-500"
            />
            <input
              type="text"
              placeholder="Tag (e.g. Tourist Favorite)"
              value={tag}
              onChange={(e) => setTag(e.target.value)}
              className="bg-zinc-900 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-amber-500"
            />
            <input
              type="text"
              placeholder="Or paste Cover Image URL"
              value={imageUrl}
              onChange={(e) => {
                setImageUrl(e.target.value);
                if (e.target.value.trim()) setImagePreview('');
              }}
              className="bg-zinc-900 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-amber-500"
            />
          </div>

          {/* Early-Bird / Ticket Cap Inputs */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-zinc-900/50 border border-zinc-800 p-3.5 rounded-2xl">
            <div className="space-y-1">
              <label className="text-[10px] font-mono text-zinc-400 uppercase font-bold">
                Ticket Price (KES) — 0 = Free Entry
              </label>
              <input
                type="number"
                min={0}
                placeholder="e.g. 500"
                value={ticketPrice}
                onChange={(e) => setTicketPrice(e.target.value)}
                className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-amber-500"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-mono text-zinc-400 uppercase font-bold">
                Guestlist / Ticket Cap (0 = Unlimited)
              </label>
              <input
                type="number"
                min={0}
                placeholder="e.g. 100"
                value={ticketCap}
                onChange={(e) => setTicketCap(e.target.value)}
                className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-amber-500"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-mono text-zinc-400 uppercase font-bold">
                Tickets Sold So Far
              </label>
              <input
                type="number"
                min={0}
                placeholder="e.g. 0"
                value={ticketsSold}
                onChange={(e) => setTicketsSold(e.target.value)}
                className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>

          {/* Quick Tag Chips */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[10px] text-zinc-500 font-mono uppercase">Quick Tags:</span>
            {quickTags.map((qt) => (
              <button
                key={qt}
                type="button"
                onClick={() => setTag(qt)}
                className={`text-[10px] px-2.5 py-1 rounded-full font-bold border transition ${
                  tag === qt
                    ? 'bg-amber-500 text-black border-amber-500'
                    : 'bg-zinc-900 text-zinc-400 border-zinc-800 hover:text-white'
                }`}
              >
                {qt}
              </button>
            ))}
          </div>

          {/* Gallery Upload + Live Poster Preview */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-stretch">
            <label className="bg-zinc-900 hover:bg-zinc-800/80 border-2 border-dashed border-zinc-700 hover:border-amber-500/60 rounded-2xl p-5 cursor-pointer transition flex flex-col items-center justify-center text-center gap-1.5">
              <span className="text-2xl">📷</span>
              <span className="text-xs font-bold text-white">
                Upload Event Poster from Gallery
              </span>
              <span className="text-[10px] text-zinc-500 font-mono">
                JPG, PNG, WEBP • Max 2MB (Shows live on Weekly Vibe)
              </span>
              <input
                type="file"
                accept="image/*"
                onChange={handleImageFileChange}
                className="hidden"
              />
            </label>

            <div className="bg-zinc-900/70 border border-zinc-800 rounded-2xl p-3 flex items-center gap-3">
              <div className="w-24 h-24 rounded-xl bg-zinc-950 border border-zinc-800 overflow-hidden shrink-0 flex items-center justify-center">
                {activePosterSrc ? (
                  <img
                    src={activePosterSrc}
                    alt="Poster preview"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-2xl opacity-40">🎉</span>
                )}
              </div>
              <div className="flex-1 min-w-0 space-y-1">
                <p className="text-[10px] text-amber-400 font-mono uppercase font-bold">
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
                    className="text-[10px] text-red-400 hover:text-red-300 font-bold pt-1"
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
            className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-amber-500 h-20"
          />

          <button
            type="submit"
            disabled={saving}
            className="w-full bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-black font-extrabold px-4 py-3 rounded-xl text-xs transition shadow-lg shadow-amber-500/10"
          >
            {saving
              ? 'Saving...'
              : editingId !== null
              ? '💾 Save Changes to Event'
              : '+ Post Event to Live Schedule'}
          </button>
        </form>
      </div>

      {/* Filter Toolbar & Event List */}
      <div className="bg-zinc-950 border border-zinc-800 p-5 rounded-2xl space-y-4">
        <div className="flex flex-col lg:flex-row justify-between items-stretch lg:items-center gap-3">
          <div className="flex flex-wrap gap-2">
            {[
              { key: 'all', label: `All (${stats.total})` },
              { key: 'active', label: `🟢 Live (${stats.active})` },
              { key: 'archived', label: `🔴 Archived (${stats.archived})` },
            ].map((tab) => (
              <button
                key={tab.key}
                onClick={() => setStatusFilter(tab.key as 'all' | 'active' | 'archived')}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition ${
                  statusFilter === tab.key
                    ? 'bg-amber-500 text-black'
                    : 'bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              placeholder="Search title, DJ, tag..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="bg-zinc-900 border border-zinc-800 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
            />
            <div className="flex bg-zinc-900 border border-zinc-800 rounded-xl p-1">
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                className={`px-3 py-1 rounded-lg text-[11px] font-bold transition ${
                  viewMode === 'cards' ? 'bg-amber-500 text-black' : 'text-zinc-400 hover:text-white'
                }`}
              >
                Cards
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`px-3 py-1 rounded-lg text-[11px] font-bold transition ${
                  viewMode === 'table' ? 'bg-amber-500 text-black' : 'text-zinc-400 hover:text-white'
                }`}
              >
                Table
              </button>
            </div>
          </div>
        </div>

        {loading ? (
          <p className="text-xs text-zinc-500 font-mono text-center py-10">
            Loading live event schedule...
          </p>
        ) : filteredEvents.length === 0 ? (
          <div className="p-10 bg-zinc-900/40 border border-zinc-800 rounded-2xl text-center text-xs text-zinc-500 font-mono">
            No events match your current filter.
          </div>
        ) : viewMode === 'cards' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredEvents.map((evt) => (
              <div
                key={evt.id}
                className={`rounded-2xl border overflow-hidden flex flex-col justify-between transition ${
                  evt.is_active
                    ? 'bg-zinc-900/80 border-zinc-800 hover:border-amber-500/40'
                    : 'bg-zinc-950 border-zinc-900 opacity-75'
                }`}
              >
                <div>
                  <div className="w-full h-40 bg-zinc-950 relative overflow-hidden flex items-center justify-center border-b border-zinc-800">
                    {evt.image_url ? (
                      <img
                        src={evt.image_url}
                        alt={evt.title}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="text-4xl opacity-40">🎉</span>
                    )}
                    <span
                      className={`absolute top-2.5 right-2.5 text-[9px] px-2.5 py-0.5 rounded-full font-bold uppercase ${
                        evt.is_active
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                          : 'bg-red-500/20 text-red-300 border border-red-500/40'
                      }`}
                    >
                      {evt.is_active ? 'Live' : 'Archived'}
                    </span>
                    {evt.tag && (
                      <span className="absolute top-2.5 left-2.5 text-[9px] px-2.5 py-0.5 rounded-full font-bold bg-amber-500 text-black">
                        {evt.tag}
                      </span>
                    )}
                  </div>

                  <div className="p-4 space-y-1.5">
                    <h5 className="font-bold text-white text-sm">{evt.title}</h5>
                    <p className="text-[11px] text-amber-400 font-mono">
                      🎧 {evt.dj || 'Resident DJ'}
                    </p>
                    <p className="text-[11px] text-zinc-400 font-mono">
                      📅 {evt.event_date} • ⏰ {evt.time_slot}
                    </p>

                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <span className="text-[10px] font-mono font-bold text-white bg-zinc-950 border border-zinc-800 px-2 py-0.5 rounded-full">
                        {Number(evt.ticket_price || 0) > 0
                          ? `KES ${Number(evt.ticket_price).toLocaleString()}`
                          : 'FREE ENTRY'}
                      </span>
                      {renderCapBadge(evt)}
                    </div>

                    {evt.description && (
                      <p className="text-[11px] text-zinc-400 line-clamp-2 pt-1">
                        {evt.description}
                      </p>
                    )}
                  </div>
                </div>

                <div className="px-4 py-3 border-t border-zinc-800/80 grid grid-cols-2 gap-1.5 text-[10px] font-bold">
                  {Number(evt.ticket_cap || 0) > 0 && (
                    <button
                      onClick={() => handleIncrementSold(evt)}
                      className="col-span-2 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 py-1.5 rounded-lg transition"
                    >
                      🎟️ +1 Ticket Sold ({evt.tickets_sold || 0} / {evt.ticket_cap})
                    </button>
                  )}
                  <button
                    onClick={() => handleStartEdit(evt)}
                    className="bg-zinc-800 hover:bg-zinc-700 text-white py-1.5 rounded-lg transition"
                  >
                    ✏️ Edit
                  </button>
                  <button
                    onClick={() => handleDuplicate(evt)}
                    className="bg-zinc-800 hover:bg-zinc-700 text-amber-400 py-1.5 rounded-lg transition"
                  >
                    📋 Clone
                  </button>
                  <button
                    onClick={() => toggleEventStatus(evt.id, evt.is_active)}
                    className="bg-zinc-800 hover:bg-zinc-700 text-zinc-300 py-1.5 rounded-lg transition"
                  >
                    {evt.is_active ? 'Archive' : 'Publish'}
                  </button>
                  <button
                    onClick={() => confirmDelete(evt)}
                    className="bg-red-500/20 hover:bg-red-500/30 text-red-400 py-1.5 rounded-lg transition"
                  >
                    🗑️ Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-x-auto">
            <table className="w-full text-left text-xs min-w-[680px]">
              <thead className="bg-zinc-950 text-zinc-400 uppercase text-[10px] border-b border-zinc-800">
                <tr>
                  <th className="p-3">Poster &amp; Event</th>
                  <th className="p-3">Schedule</th>
                  <th className="p-3">Tickets</th>
                  <th className="p-3">Status</th>
                  <th className="p-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800 text-zinc-300">
                {filteredEvents.map((evt) => (
                  <tr key={evt.id} className="hover:bg-zinc-800/40">
                    <td className="p-3">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-lg bg-zinc-950 border border-zinc-800 overflow-hidden shrink-0 flex items-center justify-center">
                          {evt.image_url ? (
                            <img src={evt.image_url} alt="" className="w-full h-full object-cover" />
                          ) : (
                            '🎉'
                          )}
                        </div>
                        <div>
                          <p className="font-bold text-white">{evt.title}</p>
                          <p className="text-[10px] text-amber-400 font-mono">
                            🎧 {evt.dj || 'Resident DJ'} {evt.tag ? `• ${evt.tag}` : ''}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="p-3 font-mono text-zinc-300">
                      {evt.event_date} ({evt.time_slot})
                    </td>
                    <td className="p-3 space-y-1">
                      <div className="text-[10px] font-mono text-white">
                        {Number(evt.ticket_price || 0) > 0
                          ? `KES ${Number(evt.ticket_price).toLocaleString()}`
                          : 'Free'}
                      </div>
                      {renderCapBadge(evt)}
                    </td>
                    <td className="p-3">
                      <span
                        className={`text-[9px] px-2 py-0.5 rounded-full font-bold uppercase ${
                          evt.is_active
                            ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                            : 'bg-red-500/20 text-red-400 border border-red-500/30'
                        }`}
                      >
                        {evt.is_active ? 'Active' : 'Archived'}
                      </span>
                    </td>
                    <td className="p-3 text-right space-x-1.5 whitespace-nowrap">
                      {Number(evt.ticket_cap || 0) > 0 && (
                        <button
                          onClick={() => handleIncrementSold(evt)}
                          className="bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 px-2 py-1 rounded-lg text-[10px] font-bold"
                        >
                          +1 Sold
                        </button>
                      )}
                      <button
                        onClick={() => handleStartEdit(evt)}
                        className="bg-zinc-800 hover:bg-zinc-700 text-white px-2.5 py-1 rounded-lg text-[10px] font-bold"
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => handleDuplicate(evt)}
                        className="bg-zinc-800 hover:bg-zinc-700 text-amber-400 px-2.5 py-1 rounded-lg text-[10px] font-bold"
                      >
                        Clone
                      </button>
                      <button
                        onClick={() => toggleEventStatus(evt.id, evt.is_active)}
                        className="bg-zinc-800 hover:bg-zinc-700 text-zinc-300 px-2.5 py-1 rounded-lg text-[10px] font-bold"
                      >
                        {evt.is_active ? 'Archive' : 'Publish'}
                      </button>
                      <button
                        onClick={() => confirmDelete(evt)}
                        className="bg-red-500/20 hover:bg-red-500/30 text-red-400 px-2.5 py-1 rounded-lg text-[10px] font-bold"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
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