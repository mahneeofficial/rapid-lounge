import React, { useState, useEffect, useCallback } from 'react';
import { adminFetchTable } from '../../utils/adminApi';

export const LIVE_LINKS_STORAGE_KEY = 'rl_live_links';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000').replace(/\/$/, '');

export interface StoredLiveConfig {
  isLive?: boolean;
  bannerText?: string;
  youtube?: string;
  youtubeLive?: boolean;
  instagram?: string;
  instagramLive?: boolean;
  facebook?: string;
  facebookLive?: boolean;
  tiktok?: string;
  tiktokLive?: boolean;
}

export const LiveSettingsTab: React.FC = () => {
  const [isLive, setIsLive] = useState(false);
  const [settingId, setSettingId] = useState<number | string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const [bannerText, setBannerText] = useState('🔴 LIVE NOW — Watch Rapid Lounge Voi!');
  const [youtubeUrl, setYoutubeUrl] = useState('');
  const [youtubeLive, setYoutubeLive] = useState(false);
  const [instagramUrl, setInstagramUrl] = useState('');
  const [instagramLive, setInstagramLive] = useState(false);
  const [facebookUrl, setFacebookUrl] = useState('');
  const [facebookLive, setFacebookLive] = useState(false);
  const [tiktokUrl, setTiktokUrl] = useState('');
  const [tiktokLive, setTiktokLive] = useState(false);

  const persistConfig = useCallback((next: StoredLiveConfig) => {
    try {
      localStorage.setItem(LIVE_LINKS_STORAGE_KEY, JSON.stringify(next));
      window.dispatchEvent(new CustomEvent('rl-live-status-change', { detail: next }));
    } catch {
      // Ignore storage errors
    }
  }, []);

  const fetchStatus = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await adminFetchTable<{ id: number | string; setting_key: string; setting_value: string }>(
        'lounge_settings',
        { select: 'id,setting_key,setting_value' }
      );
      const data = rows.find((r) => r.setting_key === 'is_live_active');
      if (data) {
        if (data.id !== undefined && data.id !== null) setSettingId(data.id);
        const liveVal = data.setting_value === 'true';
        setIsLive(liveVal);
        try {
          const saved = JSON.parse(localStorage.getItem(LIVE_LINKS_STORAGE_KEY) || '{}');
          persistConfig({ ...saved, isLive: liveVal });
        } catch {
          // Ignore parse errors
        }
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not load live broadcast status.');
    } finally {
      setLoading(false);
    }
  }, [persistConfig]);

  useEffect(() => {
    try {
      const saved: StoredLiveConfig = JSON.parse(
        localStorage.getItem(LIVE_LINKS_STORAGE_KEY) || '{}'
      );
      if (typeof saved.isLive === 'boolean') setIsLive(saved.isLive);
      if (saved.bannerText) setBannerText(saved.bannerText);
      setYoutubeUrl(saved.youtube || '');
      setYoutubeLive(Boolean(saved.youtubeLive));
      setInstagramUrl(saved.instagram || '');
      setInstagramLive(Boolean(saved.instagramLive));
      setFacebookUrl(saved.facebook || '');
      setFacebookLive(Boolean(saved.facebookLive));
      setTiktokUrl(saved.tiktok || '');
      setTiktokLive(Boolean(saved.tiktokLive));
    } catch {
      // Ignore parse errors
    }
    fetchStatus();
  }, [fetchStatus]);

  const buildCurrentConfig = (overrideLive?: boolean): StoredLiveConfig => ({
    isLive: overrideLive ?? isLive,
    bannerText: bannerText.trim(),
    youtube: youtubeUrl.trim(),
    youtubeLive: youtubeLive && Boolean(youtubeUrl.trim()),
    instagram: instagramUrl.trim(),
    instagramLive: instagramLive && Boolean(instagramUrl.trim()),
    facebook: facebookUrl.trim(),
    facebookLive: facebookLive && Boolean(facebookUrl.trim()),
    tiktok: tiktokUrl.trim(),
    tiktokLive: tiktokLive && Boolean(tiktokUrl.trim()),
  });

  const flash = (msg: string) => {
    setErrorMsg('');
    setSuccessMsg(msg);
    setTimeout(() => setSuccessMsg(''), 4000);
  };

  const flashError = (msg: string) => {
    setSuccessMsg('');
    setErrorMsg(msg);
    setTimeout(() => setErrorMsg(''), 5000);
  };

  const toggleLiveStatus = async () => {
    const newValue = !isLive;
    setSaving(true);
    setErrorMsg('');

    try {
      const endpoint = `${API_BASE_URL}/api/admin/table/lounge_settings`;
      const method = settingId !== null ? 'PATCH' : 'POST';
      const payload =
        settingId !== null
          ? { id: settingId, updates: { setting_value: String(newValue) } }
          : { setting_key: 'is_live_active', setting_value: String(newValue) };

      const res = await fetch(endpoint, {
        method,
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const result = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(result?.error || 'Could not update live status on server.');
      }

      const savedRow = Array.isArray(result?.data) ? result.data[0] : result?.data;
      if (savedRow?.id !== undefined && savedRow?.id !== null) {
        setSettingId(savedRow.id);
      }

      setIsLive(newValue);
      persistConfig(buildCurrentConfig(newValue));

      const pushPayload = newValue
        ? {
            title: '🔴 Rapid Lounge Voi is LIVE!',
            body: bannerText.trim() || 'Live stream just started! Tap to watch now.',
            url: '/',
            tag: 'rapid-lounge-live',
          }
        : {
            title: 'Broadcast Ended — Rapid Lounge Voi',
            body: 'Thanks for tuning in! Check our Events lineup for the next live session.',
            url: '/',
            tag: 'rapid-lounge-live',
          };

      const pushRes = await fetch(`${API_BASE_URL}/api/push/send`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(pushPayload),
      }).catch(() => null);

      const pushData = pushRes ? await pushRes.json().catch(() => ({})) : null;
      const stateLabel = newValue ? 'LIVE' : 'OFFLINE';

      if (pushRes?.ok && typeof pushData?.sent === 'number') {
        flash(`Broadcast is now ${stateLabel}! Push sent to ${pushData.sent} device(s).`);
      } else {
        flash(`Broadcast is now ${stateLabel}! (Saved to database; push skipped or not configured.)`);
      }
    } catch (err: any) {
      flashError(err?.message || 'Failed to sync live status with server.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveLinks = (e: React.FormEvent) => {
    e.preventDefault();
    persistConfig(buildCurrentConfig());
    flash('Live platform links saved to this device (DB sync coming next).');
  };

  const platforms = [
    {
      label: 'YouTube Live',
      color: 'text-red-400',
      border: 'focus:border-red-500',
      placeholder: 'https://youtube.com/live/...',
      url: youtubeUrl,
      setUrl: setYoutubeUrl,
      active: youtubeLive,
      setActive: setYoutubeLive,
    },
    {
      label: 'Instagram Live',
      color: 'text-purple-400',
      border: 'focus:border-purple-500',
      placeholder: 'https://instagram.com/rapidloungevoi/live',
      url: instagramUrl,
      setUrl: setInstagramUrl,
      active: instagramLive,
      setActive: setInstagramLive,
    },
    {
      label: 'Facebook Live',
      color: 'text-blue-400',
      border: 'focus:border-blue-500',
      placeholder: 'https://facebook.com/rapidloungevoi/live',
      url: facebookUrl,
      setUrl: setFacebookUrl,
      active: facebookLive,
      setActive: setFacebookLive,
    },
    {
      label: 'TikTok Live',
      color: 'text-pink-400',
      border: 'focus:border-pink-500',
      placeholder: 'https://tiktok.com/@rapidloungevoi/live',
      url: tiktokUrl,
      setUrl: setTiktokUrl,
      active: tiktokLive,
      setActive: setTiktokLive,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="bg-zinc-950 border border-zinc-800 p-6 rounded-2xl space-y-6">
        <div>
          <h4 className="text-sm font-bold text-amber-400 flex items-center gap-2">
            <span>🔴</span> LIVE STREAM BROADCAST CONTROL
          </h4>
          <p className="text-xs text-zinc-400 mt-0.5">
            Turn the master stream ON/OFF and toggle each platform individually so guests only click links that are actually live.
          </p>
        </div>

        {loading ? (
          <p className="text-xs text-zinc-500 font-mono">Loading broadcast status...</p>
        ) : (
          <div className="bg-zinc-900 border border-zinc-800 p-6 rounded-2xl flex flex-col sm:flex-row justify-between items-center gap-4">
            <div className="space-y-1">
              <span className="text-xs text-zinc-400 font-semibold">Current Website Status:</span>
              <div className="flex items-center gap-2">
                <span
                  className={`w-3 h-3 rounded-full ${
                    isLive ? 'bg-red-500 animate-ping' : 'bg-zinc-600'
                  }`}
                />
                <h5 className="text-base font-bold text-white">
                  {isLive ? 'LIVE FEED ACTIVE & STREAMING' : 'BROADCAST IS CURRENTLY OFFLINE'}
                </h5>
              </div>
            </div>

            <button
              type="button"
              disabled={saving}
              onClick={toggleLiveStatus}
              className={`font-bold px-6 py-3 rounded-xl text-xs transition shadow-lg disabled:opacity-50 ${
                isLive
                  ? 'bg-red-500 hover:bg-red-600 text-white shadow-red-500/20'
                  : 'bg-emerald-500 hover:bg-emerald-600 text-black shadow-emerald-500/20'
              }`}
            >
              {saving ? 'Updating...' : isLive ? '🛑 Turn Stream OFF' : '🔴 Turn Stream ON'}
            </button>
          </div>
        )}

        <form onSubmit={handleSaveLinks} className="space-y-4 pt-2 border-t border-zinc-900 text-xs">
          <div className="space-y-1">
            <label className="text-zinc-400 font-semibold">Custom Live Banner Message:</label>
            <input
              type="text"
              value={bannerText}
              onChange={(e) => setBannerText(e.target.value)}
              className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-amber-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {platforms.map((p) => (
              <div key={p.label} className="bg-zinc-900/60 border border-zinc-800 rounded-xl p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <label className={`${p.color} font-semibold`}>{p.label} URL</label>
                  <button
                    type="button"
                    onClick={() => p.setActive(!p.active)}
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border transition ${
                      p.active
                        ? 'bg-red-500/20 text-red-400 border-red-500/40'
                        : 'bg-zinc-950 text-zinc-500 border-zinc-700'
                    }`}
                  >
                    {p.active ? '● LIVE' : 'OFFLINE'}
                  </button>
                </div>
                <input
                  type="url"
                  placeholder={p.placeholder}
                  value={p.url}
                  onChange={(e) => p.setUrl(e.target.value)}
                  className={`w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-white focus:outline-none ${p.border}`}
                />
              </div>
            ))}
          </div>

          <button
            type="submit"
            className="w-full bg-amber-500 hover:bg-amber-600 text-black font-bold py-3 rounded-xl transition"
          >
            Save Live Broadcast Links &amp; Statuses
          </button>
        </form>

        {successMsg && (
          <div className="p-3 bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 text-xs font-bold rounded-xl text-center">
            {successMsg}
          </div>
        )}
        {errorMsg && (
          <div className="p-3 bg-red-500/20 border border-red-500/40 text-red-400 text-xs font-bold rounded-xl text-center">
            {errorMsg}
          </div>
        )}
      </div>
    </div>
  );
};