import React, { useState } from 'react';

interface SecuritySectionProps {
  totpEnabled: boolean;
  setupStep: 'idle' | 'scanning' | 'verified';
  pendingSecret: string;
  qrImageUrl: string;
  verifyInput: string;
  setVerifyInput: (val: string) => void;
  copiedKey: boolean;
  totpFeedback: { type: 'success' | 'error'; text: string } | null;
  recoveryCodes: string[];
  newPassword: string;
  setNewPassword: (val: string) => void;
  onStart2fa: () => void;
  onCopySecret: () => void;
  onActivate2fa: (codeOverride?: string) => void;
  onCancelSetup: () => void;
  onDisable2fa: () => void;
  onCopyRecoveryCodes: () => void;
  onRefreshProfile?: () => void;
}

const generateStrongPassword = (length = 20): string => {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '0123456789';
  const symbols = "!@#$%^&*()-_=+[]{}|;:',.<>?";
  const all = upper + lower + digits + symbols;

  const pick = (charset: string) => {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    return charset[buf[0] % charset.length];
  };

  // Guarantee at least one of each character class
  const chars = [pick(upper), pick(lower), pick(digits), pick(symbols)];
  while (chars.length < length) {
    chars.push(pick(all));
  }

  // Fisher-Yates shuffle with crypto RNG
  for (let i = chars.length - 1; i > 0; i--) {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    const j = buf[0] % (i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
};

export const SecuritySection: React.FC<SecuritySectionProps> = ({
  totpEnabled,
  setupStep,
  pendingSecret,
  qrImageUrl,
  verifyInput,
  setVerifyInput,
  copiedKey,
  totpFeedback,
  recoveryCodes,
  newPassword,
  setNewPassword,
  onStart2fa,
  onCopySecret,
  onActivate2fa,
  onCancelSetup,
  onDisable2fa,
  onCopyRecoveryCodes,
  onRefreshProfile,
}) => {
  const [showPassword, setShowPassword] = useState(false);
  const [copiedPw, setCopiedPw] = useState(false);

  const handleGenerate = () => {
    const generated = generateStrongPassword(20);
    setNewPassword(generated);
    setShowPassword(true);
    setCopiedPw(false);
  };

  const handleCopyPassword = async () => {
    if (!newPassword) return;
    try {
      await navigator.clipboard.writeText(newPassword);
      setCopiedPw(true);
      setTimeout(() => setCopiedPw(false), 2500);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleVerifyChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const next = e.target.value.replace(/\D/g, '').slice(0, 6);
    setVerifyInput(next);
    if (next.length === 6) {
      onActivate2fa(next);
    }
  };

  return (
    <div className="bg-zinc-950 border border-zinc-800 p-3.5 sm:p-6 rounded-xl sm:rounded-2xl space-y-3 sm:space-y-5">
      <div className="flex justify-between items-start gap-2">
        <div className="min-w-0">
          <h4 className="text-[11px] sm:text-xs font-bold text-amber-400 uppercase tracking-wider">
            Two-Factor Authentication (TOTP)
          </h4>
          <p className="text-[10px] sm:text-[11px] text-zinc-400 mt-0.5">
            Protect logins with Google Authenticator, Authy, or Microsoft Authenticator.
          </p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {onRefreshProfile && (
            <button
              type="button"
              onClick={onRefreshProfile}
              className="text-[9px] sm:text-[10px] font-mono font-bold px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full border border-zinc-700 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 transition"
              title="Re-fetch profile and 2FA status from Supabase"
            >
              ↻ Sync
            </button>
          )}
          <span
            className={`text-[9px] sm:text-[10px] font-mono font-bold px-2 sm:px-3 py-0.5 sm:py-1 rounded-full border ${
              totpEnabled
                ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40'
                : 'bg-zinc-900 text-zinc-400 border-zinc-700'
            }`}
          >
            {totpEnabled ? 'ON' : 'OFF'}
          </span>
        </div>
      </div>

      {totpFeedback && (
        <div
          className={`p-2.5 sm:p-3 rounded-xl text-[11px] sm:text-xs font-bold border ${
            totpFeedback.type === 'success'
              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
              : 'bg-red-500/15 text-red-300 border-red-500/40'
          }`}
        >
          {totpFeedback.text}
        </div>
      )}

      {!totpEnabled && setupStep === 'idle' && (
        <div className="p-3 sm:p-4 bg-zinc-900 border border-zinc-800 rounded-xl flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h5 className="text-[11px] sm:text-xs font-bold text-white">Authenticator App</h5>
            <p className="text-[10px] text-zinc-400 mt-0.5">
              Generate a QR code &amp; backup key.
            </p>
          </div>
          <button
            type="button"
            onClick={onStart2fa}
            className="bg-amber-500 hover:bg-amber-600 text-black font-bold px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg sm:rounded-xl text-[11px] sm:text-xs whitespace-nowrap transition shrink-0"
          >
            Enable 2FA
          </button>
        </div>
      )}

      {setupStep === 'scanning' && pendingSecret && (
        <div className="bg-zinc-900 border border-amber-500/30 rounded-xl sm:rounded-2xl p-3 sm:p-5 space-y-3 sm:space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-6 items-center">
            <div className="flex flex-col items-center gap-1.5">
              <div className="bg-white p-2 sm:p-3 rounded-xl sm:rounded-2xl">
                <img src={qrImageUrl} alt="2FA QR Code" className="w-32 h-32 sm:w-44 sm:h-44" />
              </div>
              <p className="text-[10px] text-zinc-400 text-center">
                Step 1: Scan QR in Authenticator app.
              </p>
            </div>

            <div className="space-y-2.5 sm:space-y-3">
              <div className="space-y-1">
                <p className="text-[10px] font-bold text-amber-400 uppercase font-mono">
                  Or enter key manually:
                </p>
                <div className="flex items-center gap-1.5 sm:gap-2">
                  <code className="flex-1 bg-zinc-950 border border-zinc-800 px-2.5 py-1.5 sm:py-2 rounded-lg sm:rounded-xl text-[10px] sm:text-xs font-mono text-white break-all">
                    {pendingSecret}
                  </code>
                  <button
                    type="button"
                    onClick={onCopySecret}
                    className="bg-zinc-800 hover:bg-zinc-700 text-white text-[10px] sm:text-[11px] font-bold px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-lg sm:rounded-xl whitespace-nowrap"
                  >
                    {copiedKey ? 'Copied!' : 'Copy'}
                  </button>
                </div>
              </div>

              <div className="space-y-2 pt-1">
                <p className="text-[10px] font-bold text-zinc-300 uppercase font-mono">
                  Step 2: 6-digit code (auto-verifies):
                </p>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  placeholder="123456"
                  value={verifyInput}
                  onChange={handleVerifyChange}
                  className="w-full bg-zinc-950 border border-zinc-700 rounded-lg sm:rounded-xl px-2.5 sm:px-3 py-2 sm:py-2.5 text-center font-mono text-sm sm:text-base tracking-[0.25em] sm:tracking-[0.35em] text-white focus:outline-none focus:border-amber-500"
                />
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={onCancelSetup}
                    className="bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-200 font-bold px-3 sm:px-4 py-2 sm:py-2.5 rounded-lg sm:rounded-xl text-[11px] sm:text-xs transition whitespace-nowrap"
                  >
                    ← Cancel &amp; Go Back
                  </button>
                  <button
                    type="button"
                    onClick={() => onActivate2fa()}
                    className="bg-emerald-500 hover:bg-emerald-600 text-black font-bold px-3 sm:px-4 py-2 sm:py-2.5 rounded-lg sm:rounded-xl text-[11px] sm:text-xs transition whitespace-nowrap"
                  >
                    Verify &amp; Enable
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {totpEnabled && (
        <div className="space-y-2.5 sm:space-y-4">
          <div className="p-3 sm:p-4 bg-zinc-900 border border-emerald-500/30 rounded-xl flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h5 className="text-[11px] sm:text-xs font-bold text-white">
                Authenticator Connected
              </h5>
              <p className="text-[10px] text-zinc-400">
                Login requires a 6-digit TOTP or recovery code.
              </p>
            </div>
            <button
              type="button"
              onClick={onDisable2fa}
              className="bg-red-500/20 hover:bg-red-500/30 text-red-400 border border-red-500/40 font-bold px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg sm:rounded-xl text-[11px] sm:text-xs transition shrink-0"
            >
              Disable
            </button>
          </div>

          {recoveryCodes.length > 0 && (
            <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-3 sm:p-4 space-y-2">
              <div className="flex justify-between items-center gap-2">
                <h5 className="text-[11px] sm:text-xs font-bold text-amber-400">
                  Recovery Codes ({recoveryCodes.length})
                </h5>
                <button
                  type="button"
                  onClick={onCopyRecoveryCodes}
                  className="text-[10px] sm:text-[11px] bg-zinc-800 hover:bg-zinc-700 text-white font-bold px-2.5 py-1 rounded-lg"
                >
                  Copy All
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 sm:gap-2">
                {recoveryCodes.map((code) => (
                  <code
                    key={code}
                    className="bg-zinc-950 border border-zinc-800 px-2 py-1 sm:py-1.5 rounded-lg text-center font-mono text-[10px] sm:text-xs text-zinc-200"
                  >
                    {code}
                  </code>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      <div className="pt-2.5 sm:pt-4 border-t border-zinc-900 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="text-[10px] sm:text-xs text-zinc-400">
            Change Manager Password (optional):
          </label>
          <button
            type="button"
            onClick={handleGenerate}
            className="px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-400 text-[10px] sm:text-[11px] font-bold transition"
          >
            ⚡ Generate Strong Password
          </button>
        </div>

        <div className="flex gap-1.5 sm:gap-2">
          <input
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            placeholder="Enter or generate a strong password..."
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="flex-1 bg-zinc-900 border border-zinc-800 rounded-lg sm:rounded-xl px-2.5 sm:px-3 py-1.5 sm:py-2.5 text-[11px] sm:text-xs font-mono text-white focus:outline-none focus:border-amber-500"
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            className="px-2.5 sm:px-3 rounded-lg sm:rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 text-[11px] font-bold shrink-0"
            title={showPassword ? 'Hide password' : 'Show password'}
          >
            {showPassword ? 'Hide' : 'Show'}
          </button>
          <button
            type="button"
            disabled={!newPassword}
            onClick={handleCopyPassword}
            className="px-2.5 sm:px-3 rounded-lg sm:rounded-xl bg-zinc-800 hover:bg-zinc-700 disabled:opacity-40 text-white text-[10px] sm:text-[11px] font-bold shrink-0"
          >
            {copiedPw ? 'Copied!' : 'Copy'}
          </button>
        </div>
        <p className="text-[10px] text-zinc-500">
          Copy and save your new password in your browser or password manager before clicking Save.
        </p>
      </div>
    </div>
  );
};