import React, { useMemo } from 'react';

interface LiveStreamModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface StoredLiveLinks {
  youtube?: string;
  instagram?: string;
  facebook?: string;
  tiktok?: string;
}

export const LiveStreamModal: React.FC<LiveStreamModalProps> = ({ isOpen, onClose }) => {
  const customLinks: StoredLiveLinks = useMemo(() => {
    try {
      return JSON.parse(localStorage.getItem('rl_live_links') || '{}');
    } catch {
      return {};
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const socialPlatforms = [
    {
      name: 'YouTube Live',
      desc: 'Watch HD live DJ sets, football nights, and full weekend club highlights.',
      badge: 'HD Stream',
      color: 'from-red-500/20 to-black border-red-500/40 text-red-400',
      btnColor: 'bg-red-600 hover:bg-red-700 text-white',
      url: customLinks.youtube || 'https://www.youtube.com/',
    },
    {
      name: 'Instagram Live',
      desc: 'See real-time crowd energy, VIP booth vibes, and stories before you pull up.',
      badge: 'Daily Stories',
      color: 'from-purple-500/20 to-black border-purple-500/40 text-purple-400',
      btnColor: 'bg-gradient-to-r from-purple-500 to-pink-500 hover:opacity-90 text-white',
      url: customLinks.instagram || 'https://www.instagram.com/',
    },
    {
      name: 'Facebook Live',
      desc: 'Catch full live broadcasts of Sunday brunches and English Premier League matches.',
      badge: 'Broadcasts',
      color: 'from-blue-500/20 to-black border-blue-500/40 text-blue-400',
      btnColor: 'bg-blue-600 hover:bg-blue-700 text-white',
      url: customLinks.facebook || 'https://www.facebook.com/',
    },
    {
      name: 'TikTok Live',
      desc: 'Raw, unedited club floor clips and live resident DJ transitions.',
      badge: 'Trending',
      color: 'from-pink-500/20 to-black border-pink-500/40 text-pink-400',
      btnColor: 'bg-pink-500 hover:bg-pink-600 text-white',
      url: customLinks.tiktok || 'https://www.tiktok.com/',
    },
  ];

  return (
    <div
      className="fixed inset-0 bg-black/90 backdrop-blur-md flex items-center justify-center p-4 z-50"
      onClick={onClose}
    >
      <div
        className="bg-zinc-900 border border-zinc-800 rounded-3xl max-w-lg w-full overflow-hidden flex flex-col shadow-2xl p-6 space-y-6"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex justify-between items-center border-b border-zinc-800 pb-4">
          <div>
            <h3 className="text-lg font-serif font-extrabold text-white flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse" />
              CHOOSE LIVE PLATFORM
            </h3>
            <p className="text-xs text-zinc-400 mt-0.5">
              Tap your preferred app to watch Rapid Lounge Voi live right now.
            </p>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-full flex items-center justify-center text-xs transition"
          >
            ✕
          </button>
        </div>

        {/* Platform Selection Cards */}
        <div className="space-y-3">
          {socialPlatforms.map((platform) => (
            <a
              key={platform.name}
              href={platform.url}
              target="_blank"
              rel="noopener noreferrer"
              className={`p-4 rounded-2xl border bg-gradient-to-r ${platform.color} flex justify-between items-center group hover:scale-[1.01] transition shadow-lg`}
            >
              <div className="space-y-1 pr-4">
                <div className="flex items-center gap-2">
                  <h4 className="text-sm font-bold text-white group-hover:text-amber-400 transition">
                    {platform.name}
                  </h4>
                  <span className="text-[9px] bg-black/50 border border-white/10 px-2 py-0.5 rounded-full font-mono uppercase">
                    {platform.badge}
                  </span>
                </div>
                <p className="text-xs text-zinc-300">{platform.desc}</p>
              </div>
              <span className={`text-xs font-bold px-4 py-2 rounded-xl whitespace-nowrap transition ${platform.btnColor}`}>
                Watch Live ➔
              </span>
            </a>
          ))}
        </div>

        <p className="text-[10px] text-zinc-500 text-center font-mono">
          Manager can customize these links inside Admin → Live Stream.
        </p>
      </div>
    </div>
  );
};