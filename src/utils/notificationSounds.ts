export type SoundPresetId = 'ping' | 'pop' | 'chime' | 'bell' | 'double' | 'soft';

export interface SoundPreset {
  id: SoundPresetId;
  label: string;
  duration: string;
}

export const SOUND_PRESETS: SoundPreset[] = [
  { id: 'ping', label: 'Short Ping', duration: '0.18s' },
  { id: 'pop', label: 'Soft Pop', duration: '0.10s' },
  { id: 'chime', label: 'Two-Tone Chime', duration: '0.58s' },
  { id: 'bell', label: 'Counter Bell', duration: '0.45s' },
  { id: 'double', label: 'Urgent Double-Beep', duration: '0.32s' },
  { id: 'soft', label: 'Soft Marimba', duration: '0.28s' },
];

const SOUND_PREF_KEY = 'rl_notification_sound';
const SOUND_ENABLED_KEY = 'rl_notification_sound_enabled';

export const getSavedSoundPreset = (): SoundPresetId => {
  try {
    const saved = localStorage.getItem(SOUND_PREF_KEY) as SoundPresetId | null;
    if (saved && SOUND_PRESETS.some((p) => p.id === saved)) return saved;
  } catch {
    // Ignore storage errors
  }
  return 'ping';
};

export const saveSoundPreset = (preset: SoundPresetId): void => {
  try {
    localStorage.setItem(SOUND_PREF_KEY, preset);
  } catch {
    // Ignore storage errors
  }
};

export const getSavedSoundEnabled = (): boolean => {
  try {
    const saved = localStorage.getItem(SOUND_ENABLED_KEY);
    return saved === null ? true : saved === 'true';
  } catch {
    return true;
  }
};

export const saveSoundEnabled = (enabled: boolean): void => {
  try {
    localStorage.setItem(SOUND_ENABLED_KEY, String(enabled));
  } catch {
    // Ignore storage errors
  }
};

const playTone = (
  ctx: AudioContext,
  freq: number,
  startOffset: number,
  duration: number,
  volume: number,
  type: OscillatorType = 'sine'
) => {
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now + startOffset);
  gain.gain.setValueAtTime(0.001, now + startOffset);
  gain.gain.exponentialRampToValueAtTime(volume, now + startOffset + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.001, now + startOffset + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now + startOffset);
  osc.stop(now + startOffset + duration + 0.02);
};

export const playNotificationSound = (preset?: SoundPresetId): void => {
  const chosen = preset || getSavedSoundPreset();
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    switch (chosen) {
      case 'pop':
        playTone(ctx, 660, 0, 0.1, 0.2, 'sine');
        break;
      case 'ping':
        playTone(ctx, 1046.5, 0, 0.18, 0.2, 'sine');
        break;
      case 'bell':
        playTone(ctx, 1318.5, 0, 0.42, 0.2, 'triangle');
        playTone(ctx, 2637, 0, 0.22, 0.08, 'sine');
        break;
      case 'double':
        playTone(ctx, 987.77, 0, 0.11, 0.22, 'square');
        playTone(ctx, 987.77, 0.16, 0.12, 0.22, 'square');
        break;
      case 'soft':
        playTone(ctx, 523.25, 0, 0.14, 0.18, 'triangle');
        playTone(ctx, 659.25, 0.1, 0.16, 0.16, 'triangle');
        break;
      case 'chime':
      default:
        playTone(ctx, 880, 0, 0.22, 0.22, 'sine');
        playTone(ctx, 1174.66, 0.24, 0.34, 0.22, 'sine');
        break;
    }

    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 900);
  } catch {
    // Ignore audio autoplay blocks
  }
};