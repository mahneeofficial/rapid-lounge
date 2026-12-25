import React, { useEffect, useState } from 'react';
import { supabase } from '../supabaseClient';
import {
  LIVE_LINKS_STORAGE_KEY,
  type StoredLiveConfig,
} from './admin/LiveSettingsTab';

interface LiveStreamModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const LiveStreamModal: React.FC<LiveStreamModalProps> = ({ isOpen, onClose }) => {
  const [config, setConfig] = useState<StoredLiveConfig>({});

  useEffect(() => {
    if (!isOpen) return;

    const loadConfig = async () => {
      let local: StoredLiveConfig = {};
      try {
        local = JSON.parse(localStorage.getItem(LIVE_LINKS_STORAGE_KEY) || '{}');
      } catch {
        local = {};
      }
      setConfig(local);

      const { data } = await supabase
        .from('lounge_settings')
        .select('setting_value')
        .eq('setting_key', 'is_live_active')
        .maybeSingle();

      if (data) {
        setConfig((prev) => ({ ...prev, isLive: data.setting_value === 'true' }));
      }
    };

    loadConfig();

    const onSync = (e: Event) => {
      const custom = e as CustomEvent<StoredLiveConfig>;
      if (custom.detail) setConfig(custom.detail);
    };
    window.addEventListener('rl-live-status-change', onSync);
    return () => window.removeEventListener('rl-live-status-change', onSync);
  }, [isOpen]);

  if (!isOpen) return null;

  const masterLive = Boolean(config.isLive);

  const socialPlatforms = [
    {
      name: 'YouTube Live',
      desc: 'Watch HD live DJ sets, football nights, and full weekend club highlights.',
      color: 'from-red-500/20 to-black border-red-500/40 text-red-400',
      btnColor: 'bg-red-600 hover:bg-red-700 text-white',
      url: config.youtube || '',
      isPlatformLive: masterLive && Boolean(config.youtubeLive) && Boolean(config.youtube),
    },
    {
      name: 'Instagram Live',
      desc: 'See real-time crowd energy, VIP booth vibes, and stories before you pull up.',
      color: 'from-purple-500/20 to-black border-purple-500/40 text-purple-400',
      btnColor: 'bg-gradient-to-r from-purple-500 to-pink-500 hover:opacity-90 text-white',
      url: config.instagram || '',
      isPlatformLive: masterLive && Boolean(config.instagramLive) && Boolean(config.instagram),
    },
    {
      name: 'Facebook Live',
      desc: 'Catch full live broadcasts of Sunday brunches and English Premier League matches.',
      color: 'from-blue-500/20 to-black border-blue-500/40 text-blue-400',
      btnColor: 'bg-blue-600 hover:bg-blue-700 text-white',
      url: config.facebook || '',
      isPlatformLive: masterLive && Boolean(config.facebookLive) && Boolean(config.facebook),
    },
    {
      name: 'TikTok Live',
      desc: 'Raw, unedited club floor clips and live resident DJ transitions.',
      color: 'from-pink-500/20 to-black border-pink-500/40 text-pink-400',
      btnColor: 'bg-pink-500 hover:bg-pink-600 text-white',
      url: config.tiktok || '',
      isPlatformLive: masterLive && Boolean(config.tiktokLive) && Boolean(config.tiktok),
    },
  ];

  const anyLive = socialPlatforms.some((p) => p.isPlatformLive);

  return (
    <div
      className="fixed inset-0 bg-black/90 backdrop-blur-md flex items-center justify-center p-4 z-50"
      onClick={onClose}
    >
      <div
        className="bg-zinc-900 border border-zinc-800 rounded-3xl max-w-lg w-full overflow-hidden flex flex-col shadow-2xl p-6 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-between items-center border-b border-zinc-800 pb-4">
          <div>
            <h3 className="text-lg font-serif font-extrabold text-white flex items-center gap-2">
              <span
                className={`w-2.5 h-2.5 rounded-full ${
                  anyLive ? 'bg-red-500 animate-pulse' : 'bg-zinc-500'
                }`}
              />
              {anyLive ? 'CHOOSE LIVE PLATFORM' : 'BROADCAST OFFLINE'}
            </h3>
            <p className="text-xs text-zinc-400 mt-0.5">
              {anyLive
                ? config.bannerText || 'Tap an active platform below to watch Rapid Lounge Voi live.'
                : 'No live stream is running right now. Check back during tonight’s DJ set!'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-full flex items-center justify-center text-xs transition"
          >
            ✕
          </button>
        </div>

        <div className="space-y-3">
          {socialPlatforms.map((platform) =>
            platform.isPlatformLive ? (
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
                    <span className="text-[9px] bg-red-500/20 text-red-300 border border-red-500/40 px-2 py-0.5 rounded-full font-mono uppercase">
                      ● Live Now
                    </span>
                  </div>
                  <p className="text-xs text-zinc-300">{platform.desc}</p>
                </div>
                <span
                  className={`text-xs font-bold px-4 py-2 rounded-xl whitespace-nowrap transition ${platform.btnColor}`}
                >
                  Watch Live ➔
                </span>
              </a>
            ) : (
              <div
                key={platform.name}
                className="p-4 rounded-2xl border border-zinc-800 bg-zinc-950/60 flex justify-between items-center opacity-60"
              >
                <div className="space-y-1 pr-4">
                  <div className="flex items-center gap-2">
                    <h4 className="text-sm font-bold text-zinc-400">{platform.name}</h4>
                    <span className="text-[9px] bg-zinc-800 text-zinc-500 border border-zinc-700 px-2 py-0.5 rounded-full font-mono uppercase">
                      Not Live
                    </span>
                  </div>
                  <p className="text-xs text-zinc-500">{platform.desc}</p>
                </div>
                <span className="text-xs font-bold px-4 py-2 rounded-xl whitespace-nowrap bg-zinc-800 text-zinc-500 cursor-not-allowed">
                  Offline
                </span>
              </div>
            )
          )}
        </div>

        <p className="text-[10px] text-zinc-500 text-center font-mono">
          Follow @rapidloungevoi on social media for live DJ set alerts &amp; weekend highlights.
        </p>
      </div>
    </div>
  );
};