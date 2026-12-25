import React from 'react';

export type ErrorCode = '401' | '403' | '404' | '429' | '500' | '503';

interface ErrorPageProps {
  code: ErrorCode;
  onPrimary: () => void;
  onSecondary?: () => void;
  /** Set to true temporarily to see red outlines around clickable hotspots */
  debugHotspots?: boolean;
}

interface HotspotConfig {
  src: string;
  alt: string;
  primaryLabel: string;
  secondaryLabel?: string;
  /** Percentage positions relative to the image */
  primaryBox: { top: string; left: string; width: string; height: string };
  secondaryBox?: { top: string; left: string; width: string; height: string };
}

const ERROR_CONFIG: Record<ErrorCode, HotspotConfig> = {
  '401': {
    src: '/401 page.png',
    alt: '401 Unauthorized — Log In Required',
    primaryLabel: 'Log In to Continue',
    secondaryLabel: 'Return Home',
    primaryBox: { top: '69%', left: '20%', width: '60%', height: '15%' },
    secondaryBox: { top: '85%', left: '28%', width: '44%', height: '11%' },
  },
  '403': {
    src: '/403 page.png',
    alt: '403 Forbidden — Access Denied',
    primaryLabel: 'Go Back to the Lounge / Lobby',
    secondaryLabel: 'Return to Main Menu',
    primaryBox: { top: '69%', left: '20%', width: '60%', height: '15%' },
    secondaryBox: { top: '85%', left: '28%', width: '44%', height: '11%' },
  },
  '404': {
    src: '/404 page.png',
    alt: '404 Page Not Found',
    primaryLabel: 'Go Back to the Surface',
    primaryBox: { top: '70%', left: '20%', width: '60%', height: '17%' },
  },
  '429': {
    src: '/429 page.png',
    alt: '429 Too Many Requests',
    primaryLabel: 'Take a Breather & Retry',
    secondaryLabel: 'Or Return to Home',
    primaryBox: { top: '69%', left: '20%', width: '60%', height: '15%' },
    secondaryBox: { top: '85%', left: '28%', width: '44%', height: '11%' },
  },
  '500': {
    src: '/500 page.png',
    alt: '500 Internal Server Error',
    primaryLabel: 'Try Refreshing the Page',
    secondaryLabel: 'Return to Safety (Home)',
    primaryBox: { top: '69%', left: '20%', width: '60%', height: '15%' },
    secondaryBox: { top: '85%', left: '28%', width: '44%', height: '11%' },
  },
  '503': {
    src: '/503 page.png',
    alt: '503 Service Unavailable',
    primaryLabel: 'Check Status Again',
    secondaryLabel: 'Return to Main Page',
    primaryBox: { top: '69%', left: '20%', width: '60%', height: '15%' },
    secondaryBox: { top: '85%', left: '28%', width: '44%', height: '11%' },
  },
};

export const ErrorPage: React.FC<ErrorPageProps> = ({
  code,
  onPrimary,
  onSecondary,
  debugHotspots = false,
}) => {
  const cfg = ERROR_CONFIG[code];

  const hotspotClass = debugHotspots
    ? 'absolute cursor-pointer rounded-2xl border-2 border-red-500 bg-red-500/20'
    : 'absolute cursor-pointer rounded-2xl bg-transparent hover:bg-white/10 active:bg-black/15 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400';

  return (
    <div className="min-h-[70vh] w-full flex flex-col items-center justify-center py-6 px-2">
      <div className="relative w-full max-w-4xl select-none overflow-hidden rounded-3xl border border-zinc-800 shadow-2xl">
        <img
          src={cfg.src}
          alt={cfg.alt}
          draggable={false}
          className="block w-full h-auto"
        />

        {/* Large centered invisible button inside the picture (near bottom) */}
        <button
          type="button"
          onClick={onPrimary}
          aria-label={cfg.primaryLabel}
          title={cfg.primaryLabel}
          style={cfg.primaryBox}
          className={hotspotClass}
        />

        {/* Secondary invisible button inside the picture (below primary) */}
        {cfg.secondaryBox && onSecondary && (
          <button
            type="button"
            onClick={onSecondary}
            aria-label={cfg.secondaryLabel}
            title={cfg.secondaryLabel}
            style={cfg.secondaryBox}
            className={hotspotClass}
          />
        )}
      </div>

      {/* Visible backup buttons outside the picture */}
      <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={onPrimary}
          className="px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-black text-xs font-extrabold transition shadow-md cursor-pointer"
        >
          {cfg.primaryLabel}
        </button>

        {cfg.secondaryLabel && onSecondary && (
          <button
            type="button"
            onClick={onSecondary}
            className="px-5 py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 text-xs font-bold transition cursor-pointer"
          >
            {cfg.secondaryLabel}
          </button>
        )}
      </div>
    </div>
  );
};