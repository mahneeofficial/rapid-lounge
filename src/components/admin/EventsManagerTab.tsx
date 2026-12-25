import React from 'react';
import { CustomModal } from '../ui/CustomModal';
import { EventForm } from './events/EventForm';
import { EventList } from './events/EventList';
import { useEventsManager } from './events/useEventsManager';

export const EventsManagerTab: React.FC = () => {
  const m = useEventsManager();

  return (
    <div className="space-y-3 sm:space-y-5">
      <div className="bg-zinc-950 border border-zinc-800 p-3.5 sm:p-6 rounded-xl sm:rounded-2xl space-y-3 sm:space-y-4">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3">
          <div>
            <h4 className="text-xs sm:text-sm font-bold text-amber-400 uppercase tracking-wider">
              🎉 Weekly Vibe &amp; Event Poster Studio
            </h4>
            <p className="text-[10px] sm:text-xs text-zinc-400 mt-0.5">
              Upload posters, set ticket caps, edit lineups, and clone recurring nights.
            </p>
          </div>
          <div className="grid grid-cols-4 gap-1.5 w-full md:w-auto text-[9px] sm:text-[10px] font-mono font-bold">
            <div className="bg-zinc-900 border border-zinc-800 px-2 py-1.5 rounded-lg text-center">
              <p className="text-zinc-500">TOTAL</p>
              <p className="text-white text-xs sm:text-sm font-black">{m.stats.total}</p>
            </div>
            <div className="bg-emerald-500/10 border border-emerald-500/30 px-2 py-1.5 rounded-lg text-center">
              <p className="text-emerald-400">LIVE</p>
              <p className="text-emerald-300 text-xs sm:text-sm font-black">{m.stats.active}</p>
            </div>
            <div className="bg-red-500/10 border border-red-500/30 px-2 py-1.5 rounded-lg text-center">
              <p className="text-red-400">ARCH.</p>
              <p className="text-red-300 text-xs sm:text-sm font-black">{m.stats.archived}</p>
            </div>
            <div className="bg-amber-500/10 border border-amber-500/30 px-2 py-1.5 rounded-lg text-center">
              <p className="text-amber-400">POSTER</p>
              <p className="text-amber-300 text-xs sm:text-sm font-black">{m.stats.withPosters}</p>
            </div>
          </div>
        </div>

        {m.feedbackBanner && (
          <div
            className={`p-2.5 rounded-xl text-xs font-bold border ${
              m.feedbackBanner.type === 'success'
                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                : 'bg-red-500/15 text-red-300 border-red-500/40'
            }`}
          >
            {m.feedbackBanner.message}
          </div>
        )}

        <EventForm
          editingId={m.editingId}
          saving={m.saving}
          title={m.title}
          setTitle={m.setTitle}
          dj={m.dj}
          setDj={m.setDj}
          eventDate={m.eventDate}
          setEventDate={m.setEventDate}
          timeSlot={m.timeSlot}
          setTimeSlot={m.setTimeSlot}
          tag={m.tag}
          setTag={m.setTag}
          description={m.description}
          setDescription={m.setDescription}
          imageUrl={m.imageUrl}
          setImageUrl={m.setImageUrl}
          imagePreview={m.imagePreview}
          setImagePreview={m.setImagePreview}
          ticketPrice={m.ticketPrice}
          setTicketPrice={m.setTicketPrice}
          ticketCap={m.ticketCap}
          setTicketCap={m.setTicketCap}
          ticketsSold={m.ticketsSold}
          setTicketsSold={m.setTicketsSold}
          onImageFileChange={m.handleImageFileChange}
          onSubmit={m.handleSubmit}
          onCancelEdit={m.resetForm}
        />
      </div>

      {/* Filter Toolbar & Event List */}
      <div className="bg-zinc-950 border border-zinc-800 p-3.5 sm:p-5 rounded-xl sm:rounded-2xl space-y-3">
        <div className="flex flex-col lg:flex-row justify-between items-stretch lg:items-center gap-2.5">
          <div className="flex gap-1.5 overflow-x-auto">
            {[
              { key: 'all', label: `All (${m.stats.total})` },
              { key: 'active', label: `Live (${m.stats.active})` },
              { key: 'archived', label: `Archived (${m.stats.archived})` },
            ].map((tab) => (
              <button
                key={tab.key}
                onClick={() => m.setStatusFilter(tab.key as 'all' | 'active' | 'archived')}
                className={`px-3 py-1.5 rounded-lg sm:rounded-xl text-[11px] sm:text-xs font-bold transition shrink-0 whitespace-nowrap ${
                  m.statusFilter === tab.key
                    ? 'bg-amber-500 text-black'
                    : 'bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              placeholder="Search title, DJ, tag..."
              value={m.searchQuery}
              onChange={(e) => m.setSearchQuery(e.target.value)}
              className="flex-1 min-w-0 bg-zinc-900 border border-zinc-800 rounded-lg sm:rounded-xl px-3 py-1.5 sm:py-2 text-xs text-white focus:outline-none focus:border-amber-500"
            />
            <div className="flex bg-zinc-900 border border-zinc-800 rounded-lg sm:rounded-xl p-0.5 shrink-0">
              <button
                type="button"
                onClick={() => m.setViewMode('cards')}
                className={`px-2.5 py-1 rounded-md text-[10px] sm:text-[11px] font-bold transition ${
                  m.viewMode === 'cards' ? 'bg-amber-500 text-black' : 'text-zinc-400 hover:text-white'
                }`}
              >
                Cards
              </button>
              <button
                type="button"
                onClick={() => m.setViewMode('table')}
                className={`px-2.5 py-1 rounded-md text-[10px] sm:text-[11px] font-bold transition ${
                  m.viewMode === 'table' ? 'bg-amber-500 text-black' : 'text-zinc-400 hover:text-white'
                }`}
              >
                Table
              </button>
            </div>
          </div>
        </div>

        {m.loading ? (
          <p className="text-xs text-zinc-500 font-mono text-center py-8">
            Loading live event schedule...
          </p>
        ) : (
          <EventList
            events={m.filteredEvents}
            viewMode={m.viewMode}
            onIncrementSold={m.handleIncrementSold}
            onEdit={m.handleStartEdit}
            onDuplicate={m.handleDuplicate}
            onToggleStatus={m.toggleEventStatus}
            onDelete={(evt) =>
              m.setModalConfig({
                isOpen: true,
                title: 'Delete Event Permanently',
                message: `Are you sure you want to remove "${evt.title}" from the schedule? This cannot be undone.`,
                type: 'confirm',
                action: () => m.deleteEvent(evt.id),
              })
            }
          />
        )}
      </div>

      <CustomModal
        isOpen={m.modalConfig.isOpen}
        title={m.modalConfig.title}
        message={m.modalConfig.message}
        type={m.modalConfig.type}
        onConfirm={m.modalConfig.action}
        onCancel={() => m.setModalConfig({ ...m.modalConfig, isOpen: false })}
      />
    </div>
  );
};