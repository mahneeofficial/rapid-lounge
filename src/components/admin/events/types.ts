export interface EventItem {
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

export const QUICK_TAGS = [
  'Tourist Favorite',
  'Ladies Night',
  'Live DJ Set',
  'VIP Exclusive',
  'Weekend Special',
];