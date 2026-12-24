import React, { useState, useEffect } from 'react';
import { supabase } from '../../supabaseClient';

export const LiveSettingsTab: React.FC = () => {
  const [isLive, setIsLive] = useState(false);
  const [loading, setLoading] = useState(true);
  const [successMsg, setSuccessMsg] = useState('');

  // Custom links synced with LiveStreamModal
  const [youtubeUrl, setYoutubeUrl] = useState('');
  const [instagramUrl, setInstagramUrl] = useState('');
  const [facebookUrl, setFacebookUrl] = useState('');
  const [tiktokUrl, setTiktokUrl] = useState('');
  const [bannerText, setBannerText] = useState('🔴 LIVE NOW — Watch Rapid Lounge Voi!');

  useEffect(() => {
    fetchStatus();
    try {
      const saved = JSON.parse(localStorage.getItem('rl_live_links') || '{}');
      setYoutubeUrl(saved.youtube || '');
      setInstagramUrl(saved.instagram || '');
      setFacebookUrl(saved.facebook || '');
      setTiktokUrl(saved.tiktok || '');
      if (saved.bannerText) setBannerText(saved.bannerText);
    } catch {
      // Ignore parse errors
    }
  }, []);

  const fetchStatus = async () => {
    setLoading(true);
    const { data } = await supabase
      .from('lounge_settings')
      .select('setting_value')
      .eq('setting_key', 'is_live_active')
      .maybeSingle();

    if (data) {
      setIsLive(data.setting_value === 'true');
    }
    setLoading(false);
  };

  const toggleLiveStatus = async () => {
    const newValue = !isLive;
    const { error } = await supabase
      .from('lounge_settings')
      .update({ setting_value: String(newValue) })
      .eq('setting_key', 'is_live_active');

    if (!error) {
      setIsLive(newValue);
      setSuccessMsg(`Successfully updated! Stream is now ${newValue ? 'LIVE' : 'OFFLINE'}.`);
      setTimeout(() => setSuccessMsg(''), 4000);
    }
  };

  const handleSaveLinks = (e: React.FormEvent) => {
    e.preventDefault();
    localStorage.setItem(
      'rl_live_links',
      JSON.stringify({
        youtube: youtubeUrl.trim(),
        instagram: instagramUrl.trim(),
        facebook: facebookUrl.trim(),
        tiktok: tiktokUrl.trim(),
        bannerText: bannerText.trim(),
      })
    );
    setSuccessMsg('Live platform links saved! Customers will now open your exact URLs.');
    setTimeout(() => setSuccessMsg(''), 4000);
  };

  return (
    <div className="space-y-6">
      <div className="bg-zinc-950 border border-zinc-800 p-6 rounded-2xl space-y-6">
        <div>
          <h4 className="text-sm font-bold text-amber-400 flex items-center gap-2">
            <span>🔴</span> LIVE STREAM BROADCAST CONTROL
          </h4>
          <p className="text-xs text-zinc-400 mt-0.5">
            Turn the live badge on or off and set your exact YouTube, Instagram, Facebook, and TikTok Live links.
          </p>
        </div>

        {loading ? (
          <p className="text-xs text-zinc-500 font-mono">Loading broadcast status...</p>
        ) : (
          <div className="bg-zinc-900 border border-zinc-800 p-6 rounded-2xl flex flex-col sm:flex-row justify-between items-center gap-4">
            <div className="space-y-1">
              <span className="text-xs text-zinc-400 font-semibold">Current Website Status:</span>
              <div className="flex items-center gap-2">
                <span className={`w-3 h-3 rounded-full ${isLive ? 'bg-red-500 animate-ping' : 'bg-zinc-600'}`} />
                <h5 className="text-base font-bold text-white">
                  {isLive ? 'LIVE FEED ACTIVE & STREAMING' : 'BROADCAST IS CURRENTLY OFFLINE'}
                </h5>
              </div>
            </div>

            <button
              onClick={toggleLiveStatus}
              className={`font-bold px-6 py-3 rounded-xl text-xs transition shadow-lg ${
                isLive
                  ? 'bg-red-500 hover:bg-red-600 text-white shadow-red-500/20'
                  : 'bg-emerald-500 hover:bg-emerald-600 text-black shadow-emerald-500/20'
              }`}
            >
              {isLive ? '🛑 Turn Stream OFF' : '🔴 Turn Stream ON'}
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
            <div className="space-y-1">
              <label className="text-red-400 font-semibold">YouTube Live URL:</label>
              <input
                type="url"
                placeholder="https://youtube.com/live/..."
                value={youtubeUrl}
                onChange={(e) => setYoutubeUrl(e.target.value)}
                className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-red-500"
              />
            </div>

            <div className="space-y-1">
              <label className="text-purple-400 font-semibold">Instagram Live URL:</label>
              <input
                type="url"
                placeholder="https://instagram.com/rapidloungevoi/live"
                value={instagramUrl}
                onChange={(e) => setInstagramUrl(e.target.value)}
                className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-purple-500"
              />
            </div>

            <div className="space-y-1">
              <label className="text-blue-400 font-semibold">Facebook Live URL:</label>
              <input
                type="url"
                placeholder="https://facebook.com/rapidloungevoi/live"
                value={facebookUrl}
                onChange={(e) => setFacebookUrl(e.target.value)}
                className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-blue-500"
              />
            </div>

            <div className="space-y-1">
              <label className="text-pink-400 font-semibold">TikTok Live URL:</label>
              <input
                type="url"
                placeholder="https://tiktok.com/@rapidloungevoi/live"
                value={tiktokUrl}
                onChange={(e) => setTiktokUrl(e.target.value)}
                className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-pink-500"
              />
            </div>
          </div>

          <button
            type="submit"
            className="w-full bg-amber-500 hover:bg-amber-600 text-black font-bold py-3 rounded-xl transition"
          >
            Save Live Broadcast Links
          </button>
        </form>

        {successMsg && (
          <div className="p-3 bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 text-xs font-bold rounded-xl text-center">
            {successMsg}
          </div>
        )}
      </div>
    </div>
  );
};