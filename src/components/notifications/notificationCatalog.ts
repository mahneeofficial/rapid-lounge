export type NotificationRole =
  | 'customer'
  | 'admin'
  | 'waiter'
  | 'bartender'
  | 'chef'
  | 'cashier'
  | 'housekeeping'
  | 'bouncer';

export type CustomerNotificationKey =
  | 'mpesa_stk_sent'
  | 'payment_verified'
  | 'payment_failed'
  | 'order_received'
  | 'order_ready'
  | 'waiter_assigned'
  | 'order_delivered'
  | 'order_voided'
  | 'order_no_show_flagged'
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
  | 'room_checkout_reminder'
  | 'bottle_keep_ready'
  | 'dj_song_queued'
  | 'low_stock_cart_item'
  | 'promo_code_applied'
  | 'loyalty_points_earned'
  | 'kitchen_closing_soon'
  | 'lost_and_found_match'
  | 'waiter_call_acknowledged'
  // Admin / Manager
  | 'admin_new_order'
  | 'admin_vip_booking'
  | 'admin_low_stock'
  | 'admin_order_voided'
  | 'admin_no_show_flagged'
  | 'admin_staff_issue'
  | 'admin_security_alert'
  | 'admin_z_report_reminder'
  // Waiter
  | 'waiter_order_assigned'
  | 'waiter_cash_change'
  | 'waiter_order_ready'
  | 'waiter_table_call'
  | 'waiter_shift_reminder'
  // Bartender / Chef
  | 'station_new_ticket'
  | 'station_order_voided'
  | 'station_low_stock'
  // Cashier
  | 'cashier_new_cash_order'
  | 'cashier_manual_till'
  // Housekeeping
  | 'housekeeping_room_checkout'
  // Bouncer / Gate Security
  | 'bouncer_new_booking'
  | 'bouncer_sms_check';

export interface CustomerNotificationItem {
  id: string;
  key: CustomerNotificationKey;
  title: string;
  message: string;
  createdAt: string;
  read: boolean;
  tone: 'info' | 'success' | 'warning' | 'live';
  role?: NotificationRole;
}

export const NOTIFICATION_DEFAULTS: Record<
  CustomerNotificationKey,
  { title: string; tone: 'info' | 'success' | 'warning' | 'live'; icon: string }
> = {
  // Customer
  mpesa_stk_sent: { title: 'M-Pesa PIN Prompt Sent', tone: 'info', icon: '📲' },
  payment_verified: { title: 'Payment Verified!', tone: 'success', icon: '✅' },
  payment_failed: { title: 'Payment Not Completed', tone: 'warning', icon: '⚠️' },
  order_received: { title: 'Order Received by Bar', tone: 'info', icon: '🍹' },
  order_ready: { title: 'Order Ready at Bar', tone: 'success', icon: '🔔' },
  waiter_assigned: { title: 'Waiter On the Way', tone: 'info', icon: '🏃' },
  order_delivered: { title: 'Order Delivered!', tone: 'success', icon: '🎉' },
  order_voided: { title: 'Order Voided / Updated', tone: 'warning', icon: '🧾' },
  order_no_show_flagged: { title: 'Order Flagged as No-Show', tone: 'warning', icon: '🚨' },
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
  room_checkout_reminder: { title: 'Check-Out Time Approaching', tone: 'warning', icon: '⏰' },
  bottle_keep_ready: { title: 'Stored Bottle Ready', tone: 'info', icon: '🍾' },
  dj_song_queued: { title: 'Song Added to DJ Queue', tone: 'info', icon: '🎵' },
  low_stock_cart_item: { title: 'Low Stock Alert', tone: 'warning', icon: '📉' },
  promo_code_applied: { title: 'Discount Unlocked!', tone: 'success', icon: '🏷️' },
  loyalty_points_earned: { title: 'Rapid Points Earned', tone: 'success', icon: '⭐' },
  kitchen_closing_soon: { title: 'Kitchen Last Call', tone: 'warning', icon: '🍳' },
  lost_and_found_match: { title: 'Lost & Found Desk', tone: 'info', icon: '🔎' },
  waiter_call_acknowledged: { title: 'Waiter Heading to You', tone: 'success', icon: '🙋' },
  // Admin / Manager
  admin_new_order: { title: 'New Order Received', tone: 'info', icon: '🛒' },
  admin_vip_booking: { title: 'New VIP / Room Booking', tone: 'success', icon: '👑' },
  admin_low_stock: { title: 'Low Stock Warning', tone: 'warning', icon: '📦' },
  admin_order_voided: { title: 'Order Voided', tone: 'warning', icon: '🚫' },
  admin_no_show_flagged: { title: 'No-Show Needs Check', tone: 'warning', icon: '🚨' },
  admin_staff_issue: { title: 'Staff / Room Issue Reported', tone: 'warning', icon: '📝' },
  admin_security_alert: { title: 'Admin Security Alert', tone: 'warning', icon: '🛡️' },
  admin_z_report_reminder: { title: 'Z-Report Reminder', tone: 'info', icon: '📊' },
  // Waiter
  waiter_order_assigned: { title: 'New Table Assigned', tone: 'info', icon: '🍽️' },
  waiter_cash_change: { title: 'Bring Cash Change!', tone: 'warning', icon: '💵' },
  waiter_order_ready: { title: 'Order Ready for Pickup', tone: 'success', icon: '✅' },
  waiter_table_call: { title: 'Table Calling Waiter', tone: 'live', icon: '🙋' },
  waiter_shift_reminder: { title: 'Shift Cash Handover', tone: 'info', icon: '🧾' },
  // Bartender / Chef
  station_new_ticket: { title: 'New Prep Ticket', tone: 'live', icon: '🔥' },
  station_order_voided: { title: 'Ticket Voided', tone: 'warning', icon: '🛑' },
  station_low_stock: { title: 'Station Low Stock', tone: 'warning', icon: '⚠️' },
  // Cashier
  cashier_new_cash_order: { title: 'Cash Order to Reconcile', tone: 'warning', icon: '💵' },
  cashier_manual_till: { title: 'Manual Till Receipt Submitted', tone: 'info', icon: '🧾' },
  // Housekeeping
  housekeeping_room_checkout: { title: 'Room Ready for Inspection', tone: 'info', icon: '🛏️' },
  // Bouncer / Gate Security
  bouncer_new_booking: { title: 'New Guest Pass Issued', tone: 'info', icon: '🚪' },
  bouncer_sms_check: { title: 'Manual Till SMS Check', tone: 'warning', icon: '⚠️' },
};

export function emitCustomerNotification(
  key: CustomerNotificationKey,
  message: string,
  customTitle?: string,
  role: NotificationRole = 'customer'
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
    role,
  };
  window.dispatchEvent(new CustomEvent<CustomerNotificationItem>('rl-notify', { detail }));
}

export function emitStaffNotification(
  role: Exclude<NotificationRole, 'customer'>,
  key: CustomerNotificationKey,
  message: string,
  customTitle?: string
) {
  emitCustomerNotification(key, message, customTitle, role);
}