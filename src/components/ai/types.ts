export interface AiMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  imagePreview?: string;
  createdAt: string; // ISO string for WhatsApp-style timestamps & date headers
}

export interface AiThread {
  id: string;
  title: string;
  updatedAt: string;
  messages: AiMessage[];
}

export const AI_STORAGE_KEY = 'rl_rapid_ai_threads_v1';
export const AI_POS_STORAGE_KEY = 'rl_rapid_ai_pos_v1';

export const QUICK_PROMPTS = [
  { label: "🎉 Tonight's DJ", prompt: "What events and DJs are playing tonight at Rapid Lounge Voi?" },
  { label: '💳 Till 1815773', prompt: 'How do I pay using M-Pesa Till 1815773?' },
  { label: '🥂 VIP & Rooms', prompt: 'What are your VIP booth and overnight room prices?' },
  { label: '🥩 Pairings', prompt: 'What drinks pair best with nyama choma?' },
  { label: '💰 Budget Plan', prompt: 'I have KES 3,000 for 3 friends. What should we order?' },
  { label: '🍹 Sweet / Zero', prompt: 'Recommend a sweet drink or a non-alcoholic mocktail.' },
  { label: '📍 Directions', prompt: 'Where is Rapid Lounge Voi located and is there parking?' },
  { label: '🎂 Shoutout', prompt: 'Help me write a short birthday shoutout for the DJ queue.' },
  { label: '👔 Dress Code', prompt: 'What is the dress code and entry info?' },
  { label: '🔑 Lost & Found', prompt: 'I lost an item at the lounge. How do I check Lost & Found?' },
];

export const formatMsgTime = (iso: string) => {
  try {
    return new Date(iso).toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return '';
  }
};

export const formatDateDivider = (iso: string) => {
  const d = new Date(iso);
  const now = new Date();
  const isSameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate();

  if (isSameDay(d, now)) return 'Today';
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (isSameDay(d, yesterday)) return 'Yesterday';
  return d.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
};