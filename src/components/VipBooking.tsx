import React, { useState, useEffect, useMemo } from 'react';
import { supabase } from '../supabaseClient';
import { PaymentModal } from './booking/PaymentModal';
import { WhatsAppPassModal } from './booking/WhatsAppPassModal';
import { InteractiveFloorMap } from './booking/InteractiveFloorMap';
import { BookingFilterToolbar } from './booking/BookingFilterToolbar';
import { BookingCheckoutForm } from './booking/BookingCheckoutForm';

interface VipBookingProps {
  cart: { name: string; price: number; qty: number; image_url?: string }[];
  addToCart: (name: string, price: number, image_url?: string) => void;
  removeFromCart: (name: string) => void;
}

type AppCurrency = 'KES' | 'USD' | 'EUR' | 'GBP';

const CURRENCY_RATES: Record<AppCurrency, { rate: number; symbol: string }> = {
  KES: { rate: 1, symbol: 'KES' },
  USD: { rate: 0.0077, symbol: '$' },
  EUR: { rate: 0.0071, symbol: '€' },
  GBP: { rate: 0.0061, symbol: '£' },
};

const VENUE_WHATSAPP = '254788652156';

export const VipBooking: React.FC<VipBookingProps> = () => {
  const [units, setUnits] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [currency, setCurrency] = useState<AppCurrency>(() => {
    try {
      const saved = localStorage.getItem('rl_currency');
      if (saved === 'KES' || saved === 'USD' || saved === 'EUR' || saved === 'GBP') return saved;
    } catch {
      // Ignore storage errors
    }
    return 'KES';
  });

  const [selectedCategory, setSelectedCategory] = useState<'all' | 'table' | 'room'>('all');
  const [selectedZone, setSelectedZone] = useState<string>('All Zones');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedUnit, setSelectedUnit] = useState<any | null>(null);

  const todayStr = new Date().toISOString().slice(0, 10);
  const tomorrowStr = new Date(Date.now() + 86400000).toISOString().slice(0, 10);

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [seatsToBook, setSeatsToBook] = useState(1);
  const [bookingDate, setBookingDate] = useState(todayStr);
  const [pricingMode, setPricingMode] = useState<'per-table' | 'per-seat'>('per-table');

  // Room Stay Modal State (Check-In / Check-Out)
  const [roomModalUnit, setRoomModalUnit] = useState<any | null>(null);
  const [checkInDate, setCheckInDate] = useState(todayStr);
  const [checkOutDate, setCheckOutDate] = useState(tomorrowStr);
  const [roomGuests, setRoomGuests] = useState(2);
  const [roomNotes, setRoomNotes] = useState('');

  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [paymentStep, setPaymentStep] = useState<'prompt' | 'processing' | 'error'>('prompt');
  const [errorMessage, setErrorMessage] = useState('');
  const [confirmedPassCode, setConfirmedPassCode] = useState<string | null>(null);
  const [showShareModal, setShowShareModal] = useState(false);

  const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000';

  useEffect(() => {
    fetchInventory();

    const handleCurrencyChange = (e: Event) => {
      const custom = e as CustomEvent<AppCurrency>;
      if (custom.detail) setCurrency(custom.detail);
    };
    window.addEventListener('rl-currency-change', handleCurrencyChange);
    return () => window.removeEventListener('rl-currency-change', handleCurrencyChange);
  }, [bookingDate]);

  const fetchInventory = async () => {
    setLoading(true);
    const activeDate =
      bookingDate && /^\d{4}-\d{2}-\d{2}$/.test(bookingDate) ? bookingDate : todayStr;

    const { data: unitData } = await supabase
      .from('inventory_units')
      .select('*')
      .order('id', { ascending: true });

    const { data: resData } = await supabase
      .from('reservations')
      .select('*')
      .eq('date', activeDate);

    if (unitData) {
      const computedUnits = unitData.map((unit) => {
        const bookedForUnit = resData
          ? resData
              .filter((r) => (r.unit_booked || '').includes(unit.name) && r.status !== 'Cancelled')
              .reduce(
                (sum, r) =>
                  sum + (r.guests ? parseInt(r.guests, 10) || unit.total_seats : unit.total_seats),
                0
              )
          : 0;

        const remaining = Math.max(0, unit.total_seats - bookedForUnit);
        return { ...unit, remaining_seats: remaining, is_full: remaining <= 0 };
      });
      setUnits(computedUnits);
    } else {
      setUnits([]);
    }
    setLoading(false);
  };

  const formatPrice = (kesAmount: number) => {
    const { rate, symbol } = CURRENCY_RATES[currency];
    if (currency === 'KES') {
      return `KES ${Math.round(kesAmount).toLocaleString()}`;
    }
    return `${symbol}${(kesAmount * rate).toFixed(2)} (~KES ${Math.round(kesAmount).toLocaleString()})`;
  };

  const nightsCount = useMemo(() => {
    const start = new Date(checkInDate).getTime();
    const end = new Date(checkOutDate).getTime();
    if (!start || !end || end <= start) return 1;
    return Math.max(1, Math.round((end - start) / 86400000));
  }, [checkInDate, checkOutDate]);

  const zones = [
    'All Zones',
    'DJ Deck Zone',
    'VIP Booths',
    'Main Floor',
    'Verandah Garden',
    'SGR Transit',
    'Overnight Rooms',
  ];

  const matchesZoneLoose = (unitZone: string = '', filterZone: string) => {
    if (filterZone === 'All Zones') return true;
    const u = unitZone.toLowerCase().trim();
    const f = filterZone.toLowerCase().trim();
    return u === f || f.includes(u) || u.includes(f);
  };

  const filteredUnits = units.filter((u) => {
    const matchesCat = selectedCategory === 'all' || u.category === selectedCategory;
    const matchesZone = matchesZoneLoose(u.zone, selectedZone);
    const matchesSearch =
      u.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (u.zone || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (u.unit_id || '').toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCat && matchesZone && matchesSearch;
  });

  const activeBookingUnit = roomModalUnit || selectedUnit;

  const totalPayable = activeBookingUnit
    ? activeBookingUnit.category === 'room'
      ? Number(activeBookingUnit.price) * (roomModalUnit ? nightsCount : 1)
      : pricingMode === 'per-seat'
      ? Number(activeBookingUnit.price) * seatsToBook
      : Number(activeBookingUnit.price)
    : 0;

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUnit || selectedUnit.is_full) {
      setErrorMessage('Please select an available table or room.');
      setPaymentStep('error');
      setShowPaymentModal(true);
      return;
    }
    if (!customerName.trim() || !customerPhone.trim()) {
      setErrorMessage('Please enter your full name and M-Pesa phone number.');
      setPaymentStep('error');
      setShowPaymentModal(true);
      return;
    }
    setPaymentStep('prompt');
    setShowPaymentModal(true);
  };

  const handleRoomModalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim() || !customerPhone.trim()) {
      setErrorMessage('Please enter your full name and M-Pesa phone number.');
      setPaymentStep('error');
      setShowPaymentModal(true);
      return;
    }
    setSelectedUnit(roomModalUnit);
    setBookingDate(checkInDate);
    setPaymentStep('prompt');
    setShowPaymentModal(true);
  };

  const confirmMpesaPayment = async (phoneToUse?: string) => {
    const activePhone = phoneToUse || customerPhone;
    const safeDate =
      (roomModalUnit ? checkInDate : bookingDate) &&
      /^\d{4}-\d{2}-\d{2}$/.test(roomModalUnit ? checkInDate : bookingDate)
        ? roomModalUnit
          ? checkInDate
          : bookingDate
        : todayStr;
    setPaymentStep('processing');
    setErrorMessage('');

    try {
      const response = await fetch(`${API_BASE_URL}/api/stk-push`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: activePhone,
          amount: totalPayable,
          table: activeBookingUnit?.unit_id || 'RapidLoungeVoi',
        }),
      });

      const data = await response.json();

      if (response.ok && data.ResponseCode === '0') {
        const checkoutReqId = data.CheckoutRequestID;
        let attempts = 0;

        const pollInterval = setInterval(async () => {
          attempts++;
          try {
            const queryRes = await fetch(`${API_BASE_URL}/api/stk-query`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ checkoutRequestId: checkoutReqId }),
            });

            const queryData = await queryRes.json();
            const resultCode = String(queryData.ResultCode ?? '');

            if (resultCode === '0') {
              clearInterval(pollInterval);
              const ticketCode = 'RL-VIP-' + Math.floor(100000 + Math.random() * 900000);

              await supabase.from('reservations').insert([
                {
                  customer_name: customerName.trim(),
                  phone: activePhone,
                  date: safeDate,
                  time: activeBookingUnit?.category === 'room' ? '14:00' : '21:00',
                  guests:
                    activeBookingUnit?.category === 'table'
                      ? `${seatsToBook} Seats`
                      : `${roomGuests} Guests (${nightsCount} Night${nightsCount > 1 ? 's' : ''})`,
                  unit_booked: `${activeBookingUnit?.name} [${activeBookingUnit?.zone}]${
                    roomNotes.trim() ? ` • Note: ${roomNotes.trim()}` : ''
                  }`,
                  total_amount: totalPayable,
                  ticket_code: ticketCode,
                  payment_status: `Verified KES ${totalPayable} via Till 1815773`,
                  status: 'Confirmed',
                  checkout_request_id: checkoutReqId,
                },
              ]);

              setShowPaymentModal(false);
              setRoomModalUnit(null);
              setConfirmedPassCode(ticketCode);
              setShowShareModal(true);
              fetchInventory();
            } else if (resultCode === '1032' || resultCode === '1037' || resultCode === '1') {
              clearInterval(pollInterval);
              setErrorMessage(
                queryData.ResultDesc || 'Payment canceled or insufficient balance on M-Pesa.'
              );
              setPaymentStep('error');
            } else if (attempts >= 20) {
              clearInterval(pollInterval);
              setErrorMessage('M-Pesa payment prompt timed out before PIN was entered.');
              setPaymentStep('error');
            }
          } catch {
            // Continue polling until timeout
          }
        }, 3000);
      } else {
        const detailedReason =
          data?.details?.errorMessage ||
          data?.details?.ResponseDescription ||
          data?.errorMessage ||
          data?.error ||
          'M-Pesa STK push failed.';
        setErrorMessage(detailedReason);
        setPaymentStep('error');
      }
    } catch {
      setErrorMessage('Backend payment server offline. Start node server.js on port 5000.');
      setPaymentStep('error');
    }
  };

  return (
    <div className="py-8 space-y-8 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
      <div className="text-center space-y-2">
        <span className="text-[10px] text-amber-400 font-mono font-bold tracking-widest uppercase">
          Executive Suites &amp; VIP Tables
        </span>
        <h2 className="text-3xl font-serif font-black text-white">
          VIP BOOTH, TABLE &amp; ROOM RESERVATIONS
        </h2>
        <p className="text-xs text-zinc-400 max-w-xl mx-auto">
          Explore real venue photos, check overnight stay availability, and book VIP booths with live M-Pesa Till verification.
        </p>
      </div>

      <InteractiveFloorMap
        selectedTable={selectedUnit?.unit_id || null}
        onSelectTable={(unitId) => {
          const match = units.find((u) => u.unit_id === unitId || u.name.includes(unitId));
          if (match && !match.is_full) {
            setSelectedUnit(match);
            setSeatsToBook(1);
            if (match.category === 'room') setRoomModalUnit(match);
          }
        }}
      />

      <BookingFilterToolbar
        selectedCategory={selectedCategory}
        setSelectedCategory={setSelectedCategory}
        selectedZone={selectedZone}
        setSelectedZone={setSelectedZone}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        zones={zones}
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-4">
          {loading ? (
            <p className="text-xs text-zinc-500 font-mono text-center py-12">
              Loading inventory from Supabase...
            </p>
          ) : filteredUnits.length === 0 ? (
            <div className="p-12 bg-zinc-950/80 border border-zinc-800 rounded-3xl text-center space-y-2">
              <p className="text-xs text-zinc-400 font-bold">
                No rooms or tables match your filter.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              {filteredUnits.map((unit) => {
                const isSelected = selectedUnit?.id === unit.id;
                const isFull = unit.is_full;
                const isRoom = unit.category === 'room';
                const whatsappMsg = encodeURIComponent(
                  `Hello Rapid Lounge Voi! I would like to inquire about ${unit.name} (${unit.unit_id}) priced at KES ${Number(unit.price).toLocaleString()}.`
                );

                return (
                  <div
                    key={unit.id}
                    onClick={() => {
                      if (!isFull) {
                        setSelectedUnit(unit);
                        setSeatsToBook(1);
                      }
                    }}
                    className={`rounded-3xl border transition-all duration-200 overflow-hidden flex flex-col justify-between ${
                      isFull
                        ? 'bg-zinc-950/40 border-zinc-900 opacity-50 cursor-not-allowed'
                        : isSelected
                        ? 'bg-zinc-900 border-amber-500 shadow-xl shadow-amber-500/10 ring-2 ring-amber-500 cursor-pointer'
                        : 'bg-zinc-900/80 border-zinc-800 hover:border-zinc-700 cursor-pointer'
                    }`}
                  >
                    <div className="w-full h-48 bg-zinc-950 relative overflow-hidden flex items-center justify-center border-b border-zinc-800/80">
                      {unit.image_url ? (
                        <img
                          src={unit.image_url}
                          alt={unit.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="text-center space-y-1">
                          <span className="text-4xl">{isRoom ? '🏨' : '🥂'}</span>
                          <p className="text-[10px] text-zinc-500 font-mono">
                            Rapid Lounge Voi {isRoom ? 'Suite' : 'VIP'}
                          </p>
                        </div>
                      )}

                      <span
                        className={`absolute top-3 left-3 text-[9px] px-2.5 py-1 rounded-full font-bold uppercase font-mono tracking-wider backdrop-blur-md ${
                          isFull
                            ? 'bg-red-500/80 text-white'
                            : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                        }`}
                      >
                        {isFull ? 'Booked' : '✓ Verified'}
                      </span>

                      <span className="absolute top-3 right-3 text-[9px] px-2.5 py-1 rounded-full font-bold uppercase font-mono tracking-wider bg-black/70 text-amber-400 border border-amber-500/30">
                        {isRoom ? 'Overnight Stay' : 'VIP Table'}
                      </span>
                    </div>

                    <div className="p-5 space-y-3 flex-1 flex flex-col justify-between">
                      <div className="space-y-1.5">
                        <span className="text-[9px] uppercase tracking-wider text-amber-400 font-mono font-bold block">
                          📍 {unit.zone} • {unit.unit_id}
                        </span>
                        <h5 className="text-base font-bold text-white">{unit.name}</h5>

                        <div>
                          <span className="font-black text-amber-400 font-mono text-lg">
                            {formatPrice(Number(unit.price))}
                          </span>
                          <span className="text-[10px] text-zinc-500 ml-1">
                            {isRoom ? '/ night' : '/ table'}
                          </span>
                        </div>

                        {/* Feature Chips */}
                        <div className="flex flex-wrap gap-1.5 pt-1 text-[10px] text-zinc-300 font-mono">
                          {isRoom ? (
                            <>
                              <span className="px-2 py-0.5 rounded-lg bg-zinc-950 border border-zinc-800">
                                🛏️ En-Suite
                              </span>
                              <span className="px-2 py-0.5 rounded-lg bg-zinc-950 border border-zinc-800">
                                👥 Up to {unit.total_seats || 2}
                              </span>
                              <span className="px-2 py-0.5 rounded-lg bg-zinc-950 border border-zinc-800">
                                🛡️ 24/7 Security
                              </span>
                            </>
                          ) : (
                            <>
                              <span className="px-2 py-0.5 rounded-lg bg-zinc-950 border border-zinc-800">
                                👥 {unit.remaining_seats} / {unit.total_seats} Seats
                              </span>
                              <span className="px-2 py-0.5 rounded-lg bg-zinc-950 border border-zinc-800">
                                🍸 Waiter Service
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 pt-3 border-t border-zinc-800">
                        {isRoom && !isFull ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedUnit(unit);
                              setRoomModalUnit(unit);
                            }}
                            className="flex-1 bg-amber-500 hover:bg-amber-600 text-black font-bold py-2.5 px-3 rounded-xl text-xs transition"
                          >
                            📅 Book Stay
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={isFull}
                            className="flex-1 bg-amber-500 hover:bg-amber-600 disabled:bg-zinc-800 disabled:text-zinc-500 text-black font-bold py-2.5 px-3 rounded-xl text-xs transition"
                          >
                            {isFull ? 'Fully Booked' : isSelected ? '✓ Selected' : 'Select Table'}
                          </button>
                        )}

                        <a
                          href={`https://wa.me/${VENUE_WHATSAPP}?text=${whatsappMsg}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          title="Ask on WhatsApp"
                          className="w-10 h-10 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-400 flex items-center justify-center text-sm shrink-0 transition"
                        >
                          💬
                        </a>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <BookingCheckoutForm
          selectedUnit={selectedUnit}
          bookingDate={bookingDate}
          setBookingDate={setBookingDate}
          todayStr={todayStr}
          seatsToBook={seatsToBook}
          setSeatsToBook={setSeatsToBook}
          pricingMode={pricingMode}
          setPricingMode={setPricingMode}
          customerName={customerName}
          setCustomerName={setCustomerName}
          customerPhone={customerPhone}
          setCustomerPhone={setCustomerPhone}
          totalPayable={totalPayable}
          onSubmit={handleFormSubmit}
        />
      </div>

      {/* Overnight Room Check-In / Check-Out Modal */}
      {roomModalUnit && (
        <div
          className="fixed inset-0 bg-black/85 backdrop-blur-md z-50 flex items-center justify-center p-4"
          onClick={() => setRoomModalUnit(null)}
        >
          <div
            className="bg-zinc-900 border border-zinc-800 rounded-3xl max-w-lg w-full overflow-hidden shadow-2xl max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 border-b border-zinc-800 flex justify-between items-start gap-3">
              <div>
                <span className="text-[10px] font-mono font-bold uppercase text-amber-400 tracking-wider">
                  Reserve → Confirm → Pay
                </span>
                <h3 className="text-lg font-bold text-white mt-0.5">{roomModalUnit.name}</h3>
                <p className="text-[11px] text-zinc-400">
                  📍 {roomModalUnit.zone} • Max {roomModalUnit.total_seats || 2} guests
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRoomModalUnit(null)}
                className="w-8 h-8 rounded-full bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleRoomModalSubmit} className="p-5 space-y-4 text-xs">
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
                    Guests
                  </label>
                  <select
                    value={roomGuests}
                    onChange={(e) => setRoomGuests(Number(e.target.value))}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-white"
                  >
                    {[1, 2, 3, 4].map((g) => (
                      <option key={g} value={g}>
                        {g} Guest{g > 1 ? 's' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="bg-zinc-950 border border-emerald-500/30 rounded-2xl p-4 space-y-1.5">
                <p className="text-[11px] font-bold text-emerald-400">
                  ✓ {nightsCount} Night{nightsCount > 1 ? 's' : ''} Selected
                </p>
                <div className="flex justify-between text-zinc-400 font-mono text-[11px]">
                  <span>
                    KES {Number(roomModalUnit.price).toLocaleString()} × {nightsCount}
                  </span>
                  <span>KES {totalPayable.toLocaleString()}</span>
                </div>
                <div className="flex justify-between items-center pt-1.5 border-t border-zinc-800 font-bold">
                  <span className="text-white">Estimated Total</span>
                  <span className="text-amber-400 font-mono text-sm">
                    {formatPrice(totalPayable)}
                  </span>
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
                  placeholder="M-Pesa / WhatsApp Phone (07XX / 01XX) *"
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
                  onClick={() => setRoomModalUnit(null)}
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
      )}

      {showPaymentModal && (
        <PaymentModal
          resPhone={customerPhone}
          totalPayable={totalPayable}
          paymentStep={paymentStep}
          errorMessage={errorMessage}
          onCancel={() => setShowPaymentModal(false)}
          onConfirm={(overridePhone) => confirmMpesaPayment(overridePhone)}
          onRetry={() => setPaymentStep('prompt')}
        />
      )}

      {confirmedPassCode && (
        <WhatsAppPassModal
          isOpen={showShareModal}
          ticketCode={confirmedPassCode}
          customerName={customerName}
          phone={customerPhone}
          unitBooked={activeBookingUnit?.name || 'VIP Section'}
          amount={totalPayable}
          onClose={() => setShowShareModal(false)}
        />
      )}
    </div>
  );
};