import { useState, useEffect } from 'react';

export type AppLanguage = 'EN' | 'SW' | 'FR' | 'DE';

const TRANSLATIONS: Record<AppLanguage, Record<string, string>> = {
  EN: {
    allTypes: 'All Types',
    tablesBooths: 'Tables & Booths',
    overnightRooms: 'Overnight Rooms',
    zoneFilter: 'Zone Filter',
    allZones: 'All Zones',
    selectTable: 'Select Table',
    selected: 'Selected',
    bookStay: 'View & Book Stay',
    fullyBooked: 'Fully Booked',
    fullName: 'Full Name',
    mpesaPhone: 'M-Pesa Phone Number',
    totalPayable: 'Total Payable',
    reservationPayment: 'Reservation & Payment',
    searchPlaceholder: 'Search table DJ-01, VIP, Suite...',
    addToOrder: 'Add to Order',
    orderNow: 'Order Now',
    vipTagline: 'Executive Suites & VIP Tables',
    vipHeading: 'VIP BOOTH, TABLE & ROOM RESERVATIONS',
    vipSubtitle:
      'Explore real venue photos, check overnight stay availability, and book VIP booths with live M-Pesa Till verification.',
    liveBlueprint: 'LIVE VENUE BLUEPRINT',
    selectLocation: 'SELECT TABLE OR ROOM LOCATION',
    activeUnitsSynced: 'active units • synced live',
    selectToBegin: 'Select a table section or overnight room on the left to begin.',
    reservationDate: 'Reservation Date (Today or Future):',
    loadingInventory: 'Loading inventory from Supabase...',
    noUnitsMatch: 'No rooms or tables match your filter.',
    digitalWaiterOrder: 'Digital Waiter Order',
    emptyOrderList: 'Your order list is empty.',
    selectMenuItems: 'Select drinks or food items from the menu.',
    paymentMethod: 'Payment Method',
    payCash: 'Pay Cash',
    mpesaStk: 'M-Pesa STK',
  },
  SW: {
    allTypes: 'Aina Zote',
    tablesBooths: 'Meza na Booths',
    overnightRooms: 'Vyumba vya Kulala',
    zoneFilter: 'Chuja Eneo',
    allZones: 'Maeneo Yote',
    selectTable: 'Chagua Meza',
    selected: 'Imechaguliwa',
    bookStay: 'Tazama na Weka Chumba',
    fullyBooked: 'Imejaa',
    fullName: 'Jina Kamili',
    mpesaPhone: 'Namba ya M-Pesa',
    totalPayable: 'Jumla ya Kulipa',
    reservationPayment: 'Uhifadhi na Malipo',
    searchPlaceholder: 'Tafuta meza DJ-01, VIP, Chumba...',
    addToOrder: 'Ongeza kwenye Oda',
    orderNow: 'Agiza Sasa',
    vipTagline: 'Vyumba vya Kifahari na Meza za VIP',
    vipHeading: 'UHIFADHI WA VIP, MEZA NA VYUMBA',
    vipSubtitle:
      'Angalia picha halisi za ukumbi, vyumba vya kulala, na uweke nafasi ya VIP kwa uthibitisho wa M-Pesa Till.',
    liveBlueprint: 'RAMANI YA UKUMBI MOJA KWA MOJA',
    selectLocation: 'CHAGUA MEZA AU CHUMBA',
    activeUnitsSynced: 'nafasi wazi • zimesawazishwa',
    selectToBegin: 'Chagua meza au chumba upande wa kushoto ili kuanza.',
    reservationDate: 'Tarehe ya Uhifadhi (Leo au Baadaye):',
    loadingInventory: 'Inapakia nafasi kutoka Supabase...',
    noUnitsMatch: 'Hakuna meza au vyumba vinavyolingana na utafutaji wako.',
    digitalWaiterOrder: 'Oda ya Mhudumu wa Kidijitali',
    emptyOrderList: 'Orodha yako ya oda haina kitu.',
    selectMenuItems: 'Chagua vinywaji au chakula kutoka kwenye menyu.',
    paymentMethod: 'Njia ya Malipo',
    payCash: 'Lipa Taslimu',
    mpesaStk: 'M-Pesa STK',
  },
  FR: {
    allTypes: 'Tous Types',
    tablesBooths: 'Tables & Booths',
    overnightRooms: 'Chambres',
    zoneFilter: 'Zone',
    allZones: 'Toutes Zones',
    selectTable: 'Choisir Table',
    selected: 'Sélectionné',
    bookStay: 'Voir & Réserver',
    fullyBooked: 'Complet',
    fullName: 'Nom Complet',
    mpesaPhone: 'Numéro M-Pesa',
    totalPayable: 'Total à Payer',
    reservationPayment: 'Réservation & Paiement',
    searchPlaceholder: 'Rechercher DJ-01, VIP, Suite...',
    addToOrder: 'Ajouter',
    orderNow: 'Commander',
    vipTagline: 'Suites Exécutives & Tables VIP',
    vipHeading: 'RÉSERVATION VIP, TABLES & CHAMBRES',
    vipSubtitle:
      'Découvrez les photos réelles, vérifiez les chambres et réservez vos booths VIP avec M-Pesa.',
    liveBlueprint: 'PLAN DU LIEU EN DIRECT',
    selectLocation: 'CHOISIR UNE TABLE OU CHAMBRE',
    activeUnitsSynced: 'unités actives • synchronisées',
    selectToBegin: 'Sélectionnez une table ou chambre à gauche pour commencer.',
    reservationDate: 'Date de réservation :',
    loadingInventory: 'Chargement de l’inventaire...',
    noUnitsMatch: 'Aucune table ou chambre ne correspond.',
    digitalWaiterOrder: 'Commande Serveur Numérique',
    emptyOrderList: 'Votre panier est vide.',
    selectMenuItems: 'Choisissez des boissons ou plats.',
    paymentMethod: 'Mode de paiement',
    payCash: 'Espèces',
    mpesaStk: 'M-Pesa STK',
  },
  DE: {
    allTypes: 'Alle Typen',
    tablesBooths: 'Tische & Booths',
    overnightRooms: 'Zimmer',
    zoneFilter: 'Bereich',
    allZones: 'Alle Bereiche',
    selectTable: 'Tisch wählen',
    selected: 'Ausgewählt',
    bookStay: 'Ansehen & Buchen',
    fullyBooked: 'Ausgebucht',
    fullName: 'Vollständiger Name',
    mpesaPhone: 'M-Pesa Nummer',
    totalPayable: 'Gesamtbetrag',
    reservationPayment: 'Reservierung & Zahlung',
    searchPlaceholder: 'Suche DJ-01, VIP, Suite...',
    addToOrder: 'Hinzufügen',
    orderNow: 'Jetzt bestellen',
    vipTagline: 'Executive Suites & VIP-Tische',
    vipHeading: 'VIP-BOOTH, TISCH & ZIMMER BUCHUNG',
    vipSubtitle:
      'Echte Fotos ansehen, Zimmer prüfen und VIP-Booths live per M-Pesa Till buchen.',
    liveBlueprint: 'LIVE-RAUMPLAN',
    selectLocation: 'TISCH ODER ZIMMER WÄHLEN',
    activeUnitsSynced: 'aktive Einheiten • live',
    selectToBegin: 'Wählen Sie links einen Tisch oder ein Zimmer.',
    reservationDate: 'Reservierungsdatum:',
    loadingInventory: 'Lade Inventar...',
    noUnitsMatch: 'Keine passenden Tische oder Zimmer gefunden.',
    digitalWaiterOrder: 'Digitale Kellner-Bestellung',
    emptyOrderList: 'Ihre Bestellung ist leer.',
    selectMenuItems: 'Wählen Sie Getränke oder Speisen.',
    paymentMethod: 'Zahlungsmethode',
    payCash: 'Bar zahlen',
    mpesaStk: 'M-Pesa STK',
  },
};

export function useAppLanguage() {
  const [language, setLanguage] = useState<AppLanguage>(() => {
    try {
      const saved = localStorage.getItem('rl_language');
      if (saved === 'EN' || saved === 'SW' || saved === 'FR' || saved === 'DE') return saved;
    } catch {
      // Ignore storage errors
    }
    return 'EN';
  });

  useEffect(() => {
    const onLangChange = (e: Event) => {
      const custom = e as CustomEvent<AppLanguage>;
      if (custom.detail) setLanguage(custom.detail);
    };
    window.addEventListener('rl-language-change', onLangChange);
    return () => window.removeEventListener('rl-language-change', onLangChange);
  }, []);

  const t = (key: string, fallback?: string) =>
    TRANSLATIONS[language]?.[key] || TRANSLATIONS.EN[key] || fallback || key;

  return { language, t };
}