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

const createOutputBus = (ctx: AudioContext): AudioNode => {
  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.setValueAtTime(-10, ctx.currentTime);
  compressor.knee.setValueAtTime(12, ctx.currentTime);
  compressor.ratio.setValueAtTime(8, ctx.currentTime);
  compressor.attack.setValueAtTime(0.003, ctx.currentTime);
  compressor.release.setValueAtTime(0.15, ctx.currentTime);

  const master = ctx.createGain();
  master.gain.setValueAtTime(1.0, ctx.currentTime);

  compressor.connect(master);
  master.connect(ctx.destination);
  return compressor;
};

const playTone = (
  ctx: AudioContext,
  destination: AudioNode,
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
  gain.gain.exponentialRampToValueAtTime(volume, now + startOffset + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.001, now + startOffset + duration);
  osc.connect(gain);
  gain.connect(destination);
  osc.start(now + startOffset);
  osc.stop(now + startOffset + duration + 0.03);
};

export const playNotificationSound = (preset?: SoundPresetId): void => {
  const chosen = preset || getSavedSoundPreset();
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const out = createOutputBus(ctx);

    switch (chosen) {
      case 'pop':
        playTone(ctx, out, 660, 0, 0.12, 0.85, 'triangle');
        break;
      case 'ping':
        playTone(ctx, out, 1046.5, 0, 0.22, 0.9, 'triangle');
        break;
      case 'bell':
        playTone(ctx, out, 1318.5, 0, 0.48, 0.9, 'triangle');
        playTone(ctx, out, 2637, 0, 0.26, 0.4, 'sine');
        break;
      case 'double':
        playTone(ctx, out, 987.77, 0, 0.12, 0.85, 'square');
        playTone(ctx, out, 987.77, 0.17, 0.13, 0.85, 'square');
        break;
      case 'soft':
        playTone(ctx, out, 523.25, 0, 0.16, 0.85, 'triangle');
        playTone(ctx, out, 659.25, 0.11, 0.2, 0.8, 'triangle');
        break;
      case 'chime':
      default:
        playTone(ctx, out, 880, 0, 0.24, 0.9, 'triangle');
        playTone(ctx, out, 1174.66, 0.25, 0.36, 0.9, 'triangle');
        break;
    }

    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 950);
  } catch {
    // Ignore audio autoplay blocks
  }
};