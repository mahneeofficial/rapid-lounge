import React from 'react';

interface ProfileSectionProps {
  avatarUrl: string;
  setAvatarUrl: (val: string) => void;
  onAvatarUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onDeleteAvatar: () => void;
  displayName: string;
  setDisplayName: (val: string) => void;
  phone: string;
  setPhone: (val: string) => void;
  email: string;
  setEmail: (val: string) => void;
}

export const ProfileSection: React.FC<ProfileSectionProps> = ({
  avatarUrl,
  setAvatarUrl,
  onAvatarUpload,
  onDeleteAvatar,
  displayName,
  setDisplayName,
  phone,
  setPhone,
  email,
  setEmail,
}) => {
  return (
    <div className="bg-zinc-950 border border-zinc-800 p-3.5 sm:p-6 rounded-xl sm:rounded-2xl space-y-3.5 sm:space-y-5">
      <h4 className="text-[11px] sm:text-xs font-bold text-amber-400 uppercase tracking-wider">
        Manager Profile &amp; Branding
      </h4>

      <div className="flex items-center gap-3 sm:gap-6">
        <div className="w-14 h-14 sm:w-24 sm:h-24 rounded-full border-2 border-amber-500 overflow-hidden bg-zinc-900 flex items-center justify-center text-xl sm:text-3xl font-bold text-amber-400 shrink-0">
          {avatarUrl ? (
            <img src={avatarUrl} alt="Manager Avatar" className="w-full h-full object-cover" />
          ) : (
            <span>🛡️</span>
          )}
        </div>

        <div className="space-y-1.5 sm:space-y-2.5 flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 bg-zinc-800 hover:bg-zinc-700 text-white border border-zinc-700 font-bold text-[10px] sm:text-xs px-2.5 sm:px-4 py-1.5 sm:py-2 rounded-lg sm:rounded-xl cursor-pointer transition">
              <span>📷</span> Upload Photo
              <input
                type="file"
                accept="image/*"
                onChange={onAvatarUpload}
                className="hidden"
              />
            </label>

            {avatarUrl && (
              <button
                type="button"
                onClick={onDeleteAvatar}
                className="inline-flex items-center gap-1.5 bg-red-500/15 hover:bg-red-500/25 text-red-400 border border-red-500/40 font-bold text-[10px] sm:text-xs px-2.5 sm:px-4 py-1.5 sm:py-2 rounded-lg sm:rounded-xl transition"
              >
                <span>🗑️</span> Delete Photo
              </button>
            )}
          </div>

          <input
            type="text"
            placeholder="Or paste Avatar URL (https://...)"
            value={avatarUrl}
            onChange={(e) => setAvatarUrl(e.target.value)}
            className="w-full bg-zinc-900 border border-zinc-800 rounded-lg sm:rounded-xl px-2.5 sm:px-3 py-1.5 sm:py-2 text-[11px] sm:text-xs text-white"
          />
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-4 pt-1">
        <div>
          <label className="text-[10px] sm:text-xs text-zinc-400">Display Name:</label>
          <input
            type="text"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            className="w-full bg-zinc-900 border border-zinc-800 rounded-lg sm:rounded-xl px-2.5 sm:px-3 py-1.5 sm:py-2.5 text-[11px] sm:text-xs text-white mt-0.5 sm:mt-1"
          />
        </div>
        <div>
          <label className="text-[10px] sm:text-xs text-zinc-400">WhatsApp Phone:</label>
          <input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="w-full bg-zinc-900 border border-zinc-800 rounded-lg sm:rounded-xl px-2.5 sm:px-3 py-1.5 sm:py-2.5 text-[11px] sm:text-xs text-white mt-0.5 sm:mt-1 font-mono"
          />
        </div>
        <div className="col-span-2 sm:col-span-1">
          <label className="text-[10px] sm:text-xs text-zinc-400">Email Address:</label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full bg-zinc-900 border border-zinc-800 rounded-lg sm:rounded-xl px-2.5 sm:px-3 py-1.5 sm:py-2.5 text-[11px] sm:text-xs text-white mt-0.5 sm:mt-1"
          />
        </div>
      </div>
    </div>
  );
};