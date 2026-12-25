import { useState, useEffect, useMemo } from 'react';
import { supabase } from '../../../supabaseClient';
import type { EventItem } from './types';

export const useEventsManager = () => {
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

  const [modalConfig, setModalConfig] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    type: 'confirm' | 'alert';
    action?: () => void;
  }>({ isOpen: false, title: '', message: '', type: 'alert' });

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

    if (error) showBanner('error', `Failed to load events: ${error.message}`);
    else if (data) setEvents(data as EventItem[]);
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
      dj: dj.trim(),
      event_date: eventDate.trim(),
      time_slot: timeSlot.trim(),
      tag: tag.trim(),
      description: description.trim(),
      image_url: imagePreview || imageUrl.trim() || '',
      ticket_price: Math.max(0, Number(ticketPrice) || 0),
      ticket_cap: Math.max(0, parseInt(ticketCap, 10) || 0),
      tickets_sold: Math.max(0, parseInt(ticketsSold, 10) || 0),
    };

    if (editingId !== null) {
      const { error } = await supabase.from('events').update(payload).eq('id', editingId);
      setSaving(false);
      if (error) return showBanner('error', `Update failed: ${error.message}`);
      showBanner('success', `Updated "${payload.title}" successfully.`);
    } else {
      const { error } = await supabase.from('events').insert([{ ...payload, is_active: true }]);
      setSaving(false);
      if (error) return showBanner('error', `Could not publish event: ${error.message}`);
      showBanner('success', `Published "${payload.title}" to the live schedule.`);
    }
    resetForm();
    fetchEvents();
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
    const { error } = await supabase
      .from('events')
      .update({ tickets_sold: current + 1 })
      .eq('id', evt.id);
    if (error) return showBanner('error', `Could not update ticket count: ${error.message}`);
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
    if (error) return showBanner('error', `Could not duplicate event: ${error.message}`);
    showBanner('success', `Duplicated "${evt.title}" as an Archived draft.`);
    fetchEvents();
  };

  const toggleEventStatus = async (id: number, currentStatus: boolean) => {
    const { error } = await supabase
      .from('events')
      .update({ is_active: !currentStatus })
      .eq('id', id);
    if (error) return showBanner('error', `Status change failed: ${error.message}`);
    showBanner('success', !currentStatus ? 'Event published live!' : 'Event moved to archive.');
    fetchEvents();
  };

  const deleteEvent = async (id: number) => {
    const { error } = await supabase.from('events').delete().eq('id', id);
    setModalConfig({ isOpen: false, title: '', message: '', type: 'alert' });
    if (error) return showBanner('error', `Delete failed: ${error.message}`);
    if (editingId === id) resetForm();
    showBanner('success', 'Event deleted permanently.');
    fetchEvents();
  };

  const stats = useMemo(() => {
    const active = events.filter((e) => e.is_active).length;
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
      const matchesStatus =
        statusFilter === 'all' ||
        (statusFilter === 'active' && evt.is_active) ||
        (statusFilter === 'archived' && !evt.is_active);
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