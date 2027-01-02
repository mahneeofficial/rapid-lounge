import { useState, useEffect, useMemo, useCallback } from 'react';
import { adminFetchTable, adminInsert, adminUpdate, adminDelete } from '../../../utils/adminApi';
import type { EventItem } from './types';

const extractMissingColumn = (message: string): string | null => {
  const singleQuote = message.match(/([^']+)'\s+column/i);
  if (singleQuote?.[1]) return singleQuote[1];
  const doubleQuote = message.match(/column\s+"([^"]+)"/i);
  if (doubleQuote?.[1]) return doubleQuote[1];
  return null;
};

export const useEventsManager = () => {
  const [events, setEvents] = useState<EventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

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

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'archived'>('all');
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('cards');
  const [feedbackBanner, setFeedbackBanner] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const [modalConfig, setModalConfig] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    type: 'confirm' | 'alert';
    action?: () => void;
  }>({ isOpen: false, title: '', message: '', type: 'alert' });

  const showBanner = useCallback((type: 'success' | 'error', message: string) => {
    setFeedbackBanner({ type, message });
    setTimeout(() => setFeedbackBanner(null), 4500);
  }, []);

  const fetchEvents = useCallback(async () => {
    setLoading(true);
    try {
      const data = await adminFetchTable<EventItem>('events', { order: 'id.desc' });
      setEvents(data);
    } catch (err: any) {
      showBanner('error', `Failed to load events: ${err?.message || 'Server error.'}`);
    } finally {
      setLoading(false);
    }
  }, [showBanner]);

  useEffect(() => {
    fetchEvents();
  }, [fetchEvents]);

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

  const runWithColumnFallback = async (
    action: (payload: Record<string, any>) => Promise<unknown>,
    initialPayload: Record<string, any>
  ) => {
    const payload = { ...initialPayload };
    for (let attempt = 0; attempt < 8; attempt++) {
      try {
        await action(payload);
        return;
      } catch (err: any) {
        const msg = String(err?.message || '');
        const lower = msg.toLowerCase();
        if (lower.includes('column') || lower.includes('schema cache')) {
          const missingCol = extractMissingColumn(msg);
          if (missingCol && missingCol !== 'title' && missingCol in payload) {
            delete payload[missingCol];
            continue;
          }
          if (attempt === 0) {
            delete payload.ticket_price;
            delete payload.ticket_cap;
            delete payload.tickets_sold;
            delete payload.event_date;
            delete payload.time_slot;
            continue;
          }
        }
        throw err;
      }
    }
    throw new Error('Could not save event due to schema mismatch.');
  };

  const insertWithFallback = (fullPayload: Record<string, any>) =>
    runWithColumnFallback((p) => adminInsert('events', p), fullPayload);

  const updateWithFallback = (id: number, fullPayload: Record<string, any>) =>
    runWithColumnFallback((p) => adminUpdate('events', id, p), fullPayload);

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
      setImagePreview(reader.result as string);
      setImageUrl('');
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !eventDate.trim() || !timeSlot.trim()) {
      showBanner('error', 'Please fill in Event Title, Event Date, and Time Slot.');
      return;
    }

    setSaving(true);
    const payload = {
      title: title.trim(),
      dj: dj.trim() || 'Resident DJ',
      event_date: eventDate.trim(),
      time_slot: timeSlot.trim(),
      tag: tag.trim(),
      description: description.trim(),
      image_url: imagePreview || imageUrl.trim() || '',
      ticket_price: Math.max(0, Number(ticketPrice) || 0),
      ticket_cap: Math.max(0, parseInt(ticketCap, 10) || 0),
      tickets_sold: Math.max(0, parseInt(ticketsSold, 10) || 0),
    };

    try {
      if (editingId !== null) {
        await updateWithFallback(editingId, payload);
        showBanner('success', `Updated "${payload.title}" successfully.`);
      } else {
        await insertWithFallback({ ...payload, is_active: true });
        showBanner('success', `Published "${payload.title}" to the live schedule.`);
      }
      resetForm();
      fetchEvents();
    } catch (err: any) {
      showBanner(
        'error',
        editingId !== null
          ? `Update failed: ${err?.message || 'Could not update event.'}`
          : `Could not publish event: ${err?.message || 'Server error.'}`
      );
    } finally {
      setSaving(false);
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
    if (evt.image_url?.startsWith('data:image')) {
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

    try {
      await adminUpdate('events', evt.id, { tickets_sold: current + 1 });
      fetchEvents();
    } catch (err: any) {
      showBanner('error', `Could not update ticket count: ${err?.message || 'Server error.'}`);
    }
  };

  const handleDuplicate = async (evt: EventItem) => {
    const payload = {
      title: `${evt.title || 'Event'} (Copy)`,
      dj: evt.dj || 'Resident DJ',
      event_date: evt.event_date || 'TBA',
      time_slot: evt.time_slot || '20:00 - 03:00',
      tag: evt.tag || 'Event',
      description: evt.description || '',
      image_url: evt.image_url || '',
      ticket_price: Number(evt.ticket_price) || 0,
      ticket_cap: Number(evt.ticket_cap) || 0,
      tickets_sold: 0,
      is_active: false,
    };

    try {
      await insertWithFallback(payload);
      showBanner('success', `Cloned "${evt.title}" into the Archived tab (click Archived to view or publish).`);
      setStatusFilter('archived');
      fetchEvents();
    } catch (err: any) {
      showBanner('error', `Could not duplicate event: ${err?.message || 'Server error.'}`);
    }
  };

  const toggleEventStatus = async (id: number, currentStatus: boolean) => {
    const nextActive = !Boolean(currentStatus);
    try {
      await adminUpdate('events', id, { is_active: nextActive });
      showBanner(
        'success',
        nextActive
          ? 'Event restored & published live!'
          : 'Event archived — find it under the Archived tab to restore anytime.'
      );
      fetchEvents();
    } catch (err: any) {
      showBanner('error', `Status change failed: ${err?.message || 'Server error.'}`);
    }
  };

  const deleteEvent = async (id: number) => {
    try {
      await adminDelete('events', id);
      setModalConfig({ isOpen: false, title: '', message: '', type: 'alert' });
      if (editingId === id) resetForm();
      showBanner('success', 'Event deleted permanently.');
      fetchEvents();
    } catch (err: any) {
      setModalConfig({ isOpen: false, title: '', message: '', type: 'alert' });
      showBanner('error', `Delete failed: ${err?.message || 'Server error.'}`);
    }
  };

  const stats = useMemo(() => {
    const active = events.filter((e) => e.is_active !== false).length;
    return {
      total: events.length,
      active,
      archived: events.length - active,
      withPosters: events.filter((e) => Boolean(e.image_url)).length,
    };
  }, [events]);

  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return events.filter((evt) => {
      const isLive = evt.is_active !== false;
      const matchesStatus =
        statusFilter === 'all' ||
        (statusFilter === 'active' && isLive) ||
        (statusFilter === 'archived' && !isLive);
      const matchesQuery =
        !q ||
        evt.title.toLowerCase().includes(q) ||
        (evt.dj || '').toLowerCase().includes(q) ||
        (evt.tag || '').toLowerCase().includes(q) ||
        (evt.event_date || '').toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [events, statusFilter, searchQuery]);

  return {
    loading,
    saving,
    editingId,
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
    searchQuery,
    setSearchQuery,
    statusFilter,
    setStatusFilter,
    viewMode,
    setViewMode,
    feedbackBanner,
    modalConfig,
    setModalConfig,
    stats,
    filteredEvents,
    resetForm,
    handleImageFileChange,
    handleSubmit,
    handleStartEdit,
    handleIncrementSold,
    handleDuplicate,
    toggleEventStatus,
    deleteEvent,
  };
};