import React, { useState, useMemo } from 'react';
import { PaymentModal } from './booking/PaymentModal';
import { WhatsAppPassModal } from './booking/WhatsAppPassModal';
import { InteractiveFloorMap } from './booking/InteractiveFloorMap';
import { BookingFilterToolbar } from './booking/BookingFilterToolbar';
import { BookingCheckoutForm } from './booking/BookingCheckoutForm';
import { UnitCard } from './booking/UnitCard';
import { RoomStayModal } from './booking/RoomStayModal';
import { useBookingData } from './booking/useBookingData';
import { useMpesaBooking } from './booking/useMpesaBooking';
import { BOOKING_ZONES } from './booking/types';
import { useAppLanguage } from '../utils/i18n';
import type { CartItem } from './menu/types';

interface VipBookingProps {
  cart: CartItem[];
  addToCart: (name: string, price: number, image_url?: string, id?: number) => void;
  removeFromCart: (name: string) => void;
}

const GUEST_PROFILE_STORAGE_KEY = 'rl_guest_profile_v1';

const readGuestProfile = (): { name: string; phone: string } => {
  try {
    const raw = localStorage.getItem(GUEST_PROFILE_STORAGE_KEY);
    if (!raw) return { name: '', phone: '' };
    const parsed = JSON.parse(raw);
    return {
      name: typeof parsed?.name === 'string' ? parsed.name : '',
      phone: typeof parsed?.phone === 'string' ? parsed.phone : '',
    };
  } catch {
    return { name: '', phone: '' };
  }
};

export const VipBooking: React.FC<VipBookingProps> = () => {
  const { t } = useAppLanguage();
  const todayStr = new Date().toISOString().slice(0, 10);
  const tomorrowStr = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const initialProfile = readGuestProfile();

  const [bookingDate, setBookingDate] = useState(todayStr);
  const { units, loading, fetchInventory, formatPrice } = useBookingData(bookingDate, todayStr);

  const [selectedCategory, setSelectedCategory] = useState<'all' | 'table' | 'room'>('all');
  const [selectedZone, setSelectedZone] = useState('All Zones');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedUnit, setSelectedUnit] = useState<any | null>(null);
  const [customerName, setCustomerNameState] = useState(initialProfile.name);
  const [customerPhone, setCustomerPhoneState] = useState(initialProfile.phone);
  const [seatsToBook, setSeatsToBook] = useState(1);
  const [pricingMode, setPricingMode] = useState<'per-table' | 'per-seat'>('per-table');

  const [roomModalUnit, setRoomModalUnit] = useState<any | null>(null);
  const [checkInDate, setCheckInDate] = useState(todayStr);
  const [checkOutDate, setCheckOutDate] = useState(tomorrowStr);
  const [roomGuests, setRoomGuests] = useState(2);
  const [roomNotes, setRoomNotes] = useState('');

  const [confirmedPassCode, setConfirmedPassCode] = useState<string | null>(null);
  const [showShareModal, setShowShareModal] = useState(false);

  const setCustomerName = (name: string) => {
    setCustomerNameState(name);
    try {
      localStorage.setItem(
        GUEST_PROFILE_STORAGE_KEY,
        JSON.stringify({ name, phone: customerPhone })
      );
    } catch {
      // Ignore storage errors
    }
  };

  const setCustomerPhone = (phone: string) => {
    setCustomerPhoneState(phone);
    try {
      localStorage.setItem(
        GUEST_PROFILE_STORAGE_KEY,
        JSON.stringify({ name: customerName, phone })
      );
    } catch {
      // Ignore storage errors
    }
  };

  const nightsCount = useMemo(() => {
    const start = new Date(checkInDate).getTime();
    const end = new Date(checkOutDate).getTime();
    if (!start || !end || end <= start) return 1;
    return Math.max(1, Math.round((end - start) / 86400000));
  }, [checkInDate, checkOutDate]);

  const matchesZoneLoose = (unitZone = '', filterZone: string) => {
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

  const payment = useMpesaBooking({
    activeBookingUnit,
    roomModalUnit,
    bookingDate,
    checkInDate,
    todayStr,
    seatsToBook,
    roomGuests,
    nightsCount,
    roomNotes,
    totalPayable,
    customerName,
    customerPhone,
    onSuccess: (ticketCode) => {
      setRoomModalUnit(null);
      setConfirmedPassCode(ticketCode);
      setShowShareModal(true);
      fetchInventory();
    },
  });

  const openPaymentPrompt = (e: React.FormEvent, forRoom: boolean) => {
    e.preventDefault();
    if (!forRoom && (!selectedUnit || selectedUnit.is_full)) {
      payment.setErrorMessage('Please select an available table or room.');
      payment.setPaymentStep('error');
      payment.setShowPaymentModal(true);
      return;
    }
    if (!customerName.trim() || !customerPhone.trim()) {
      payment.setErrorMessage('Please enter your full name and M-Pesa phone number.');
      payment.setPaymentStep('error');
      payment.setShowPaymentModal(true);
      return;
    }
    if (forRoom) {
      setSelectedUnit(roomModalUnit);
      setBookingDate(checkInDate);
    }
    payment.setPaymentStep('prompt');
    payment.setShowPaymentModal(true);
  };

  return (
    <div className="py-8 space-y-8 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
      <div className="text-center space-y-2">
        <span className="text-[10px] text-amber-400 font-mono font-bold tracking-widest uppercase">
          {t('vipTagline', 'Executive Suites & VIP Tables')}
        </span>
        <h2 className="text-3xl font-serif font-black text-white">
          {t('vipHeading', 'VIP BOOTH, TABLE & ROOM RESERVATIONS')}
        </h2>
        <p className="text-xs text-zinc-400 max-w-xl mx-auto">
          {t(
            'vipSubtitle',
            'Explore real venue photos, check overnight stay availability, and book VIP booths with live M-Pesa Till verification.'
          )}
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
        zones={BOOKING_ZONES}
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-4">
          {loading ? (
            <p className="text-xs text-zinc-500 font-mono text-center py-12">
              {t('loadingInventory', 'Loading inventory from Supabase...')}
            </p>
          ) : filteredUnits.length === 0 ? (
            <div className="p-12 bg-zinc-950/80 border border-zinc-800 rounded-3xl text-center">
              <p className="text-xs text-zinc-400 font-bold">
                {t('noUnitsMatch', 'No rooms or tables match your filter.')}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              {filteredUnits.map((unit) => (
                <UnitCard
                  key={unit.id}
                  unit={unit}
                  isSelected={selectedUnit?.id === unit.id}
                  formatPrice={formatPrice}
                  onSelect={(u) => {
                    setSelectedUnit(u);
                    setSeatsToBook(1);
                  }}
                  onBookRoom={(u) => {
                    setSelectedUnit(u);
                    setRoomModalUnit(u);
                  }}
                />
              ))}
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
          onSubmit={(e) => openPaymentPrompt(e, false)}
        />
      </div>

      {roomModalUnit && (
        <RoomStayModal
          unit={roomModalUnit}
          todayStr={todayStr}
          checkInDate={checkInDate}
          setCheckInDate={setCheckInDate}
          checkOutDate={checkOutDate}
          setCheckOutDate={setCheckOutDate}
          roomGuests={roomGuests}
          setRoomGuests={setRoomGuests}
          nightsCount={nightsCount}
          totalPayable={totalPayable}
          customerName={customerName}
          setCustomerName={setCustomerName}
          customerPhone={customerPhone}
          setCustomerPhone={setCustomerPhone}
          roomNotes={roomNotes}
          setRoomNotes={setRoomNotes}
          formatPrice={formatPrice}
          onClose={() => setRoomModalUnit(null)}
          onSubmit={(e) => openPaymentPrompt(e, true)}
        />
      )}

      {payment.showPaymentModal && (
        <PaymentModal
          resPhone={customerPhone}
          totalPayable={totalPayable}
          paymentStep={payment.paymentStep}
          errorMessage={payment.errorMessage}
          onCancel={() => {
            payment.stopPolling();
            payment.setShowPaymentModal(false);
          }}
          onConfirm={(overridePhone) => payment.confirmMpesaPayment(overridePhone)}
          onRetry={() => payment.setPaymentStep('prompt')}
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