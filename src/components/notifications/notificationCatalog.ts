export type CustomerNotificationKey =
  | 'mpesa_stk_sent'
  | 'payment_verified'
  | 'payment_failed'
  | 'order_received'
  | 'order_ready'
  | 'waiter_assigned'
  | 'order_delivered'
  | 'order_voided'
  | 'group_pay_progress'
  | 'group_pay_complete'
  | 'manual_till_submitted'
  | 'tab_item_added'
  | 'tab_over_limit'
  | 'tab_settled'
  | 'lounge_went_live'
  | 'vibe_banner_updated'
  | 'happy_hour_started'
  | 'happy_hour_ending'
  | 'new_event_posted'
  | 'event_almost_sold_out'
  | 'vip_booth_confirmed'
  | 'room_booking_confirmed'
  | 'bottle_keep_ready'
  | 'dj_song_queued'
  | 'low_stock_cart_item'
  | 'promo_code_applied'
  | 'loyalty_points_earned'
  | 'kitchen_closing_soon'
  | 'lost_and_found_match'
  | 'waiter_call_acknowledged';

export interface CustomerNotificationItem {
  id: string;
  key: CustomerNotificationKey;
  title: string;
  message: string;
  createdAt: string;
  read: boolean;
  tone: 'info' | 'success' | 'warning' | 'live';
}

export const NOTIFICATION_DEFAULTS: Record<
  CustomerNotificationKey,
  { title: string; tone: 'info' | 'success' | 'warning' | 'live'; icon: string }
> = {
  mpesa_stk_sent: { title: 'M-Pesa PIN Prompt Sent', tone: 'info', icon: '📲' },
  payment_verified: { title: 'Payment Verified!', tone: 'success', icon: '✅' },
  payment_failed: { title: 'Payment Not Completed', tone: 'warning', icon: '⚠️' },
  order_received: { title: 'Order Received by Bar', tone: 'info', icon: '🍹' },
  order_ready: { title: 'Order Ready at Bar', tone: 'success', icon: '🔔' },
  waiter_assigned: { title: 'Waiter On the Way', tone: 'info', icon: '🏃' },
  order_delivered: { title: 'Order Delivered!', tone: 'success', icon: '🎉' },
  order_voided: { title: 'Order Voided / Updated', tone: 'warning', icon: '🧾' },
  group_pay_progress: { title: 'Group Split Pay Update', tone: 'info', icon: '👥' },
  group_pay_complete: { title: 'Group Split Pay Complete!', tone: 'success', icon: '✅' },
  manual_till_submitted: { title: 'Manual Till Code Received', tone: 'info', icon: '🧾' },
  tab_item_added: { title: 'Added to Table Tab', tone: 'info', icon: '📋' },
  tab_over_limit: { title: 'Tab Confirmation Needed', tone: 'warning', icon: '🛡️' },
  tab_settled: { title: 'Table Tab Settled!', tone: 'success', icon: '💚' },
  lounge_went_live: { title: 'Rapid Lounge is LIVE!', tone: 'live', icon: '🔴' },
  vibe_banner_updated: { title: 'Live Vibe Updated', tone: 'live', icon: '🔥' },
  happy_hour_started: { title: 'Happy Hour Started!', tone: 'success', icon: '🍻' },
  happy_hour_ending: { title: 'Happy Hour Ending Soon', tone: 'warning', icon: '⏳' },
  new_event_posted: { title: 'New Event Tonight', tone: 'live', icon: '🎉' },
  event_almost_sold_out: { title: 'Tickets Almost Sold Out', tone: 'warning', icon: '🎟️' },
  vip_booth_confirmed: { title: 'VIP Booth Confirmed', tone: 'success', icon: '👑' },
  room_booking_confirmed: { title: 'Room Booking Confirmed', tone: 'success', icon: '🛏️' },
  bottle_keep_ready: { title: 'Stored Bottle Ready', tone: 'info', icon: '🍾' },
  dj_song_queued: { title: 'Song Added to DJ Queue', tone: 'info', icon: '🎵' },
  low_stock_cart_item: { title: 'Low Stock Alert', tone: 'warning', icon: '📉' },
  promo_code_applied: { title: 'Discount Unlocked!', tone: 'success', icon: '🏷️' },
  loyalty_points_earned: { title: 'Rapid Points Earned', tone: 'success', icon: '⭐' },
  kitchen_closing_soon: { title: 'Kitchen Last Call', tone: 'warning', icon: '🍳' },
  lost_and_found_match: { title: 'Lost & Found Desk', tone: 'info', icon: '🔎' },
  waiter_call_acknowledged: { title: 'Waiter Heading to You', tone: 'success', icon: '🙋' },
};

export function emitCustomerNotification(
  key: CustomerNotificationKey,
  message: string,
  customTitle?: string
) {
  const meta = NOTIFICATION_DEFAULTS[key];
  const detail: CustomerNotificationItem = {
    id: `ntf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    key,
    title: customTitle || meta.title,
    message,
    createdAt: new Date().toISOString(),
    read: false,
    tone: meta.tone,
  };
  window.dispatchEvent(new CustomEvent<CustomerNotificationItem>('rl-notify', { detail }));
}