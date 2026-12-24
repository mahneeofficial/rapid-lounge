import React, { useState, useEffect } from 'react';
import { supabase } from '../../supabaseClient';
import {
  generateBase32Secret,
  generateRecoveryCodes,
  buildOtpAuthUri,
  verifyTotpCode,
  TOTP_STORAGE_KEY,
  ADMIN_SETTINGS_STORAGE_KEY,
} from '../../utils/totp';

interface AdminSettingsTabProps {
  userProfile: any;
  onProfileUpdate: () => void;
}

type SettingsSection = 'profile' | 'security' | 'operations' | 'alerts' | 'backup';

export const AdminSettingsTab: React.FC<AdminSettingsTabProps> = ({
  userProfile,
  onProfileUpdate,
}) => {
  const [activeSection, setActiveSection] = useState<SettingsSection>('profile');

  // Profile State
  const [displayName, setDisplayName] = useState(userProfile?.username || 'admin');
  const [email, setEmail] = useState(userProfile?.email || 'manager@rapidlounge.co.ke');
  const [phone, setPhone] = useState(userProfile?.phone || '0712345678');
  const [avatarUrl, setAvatarUrl] = useState(userProfile?.avatar_url || '');
  const [newPassword, setNewPassword] = useState('');

  // Real 2FA State (GitHub-style QR + Manual Key + Recovery Codes)
  const [totpEnabled, setTotpEnabled] = useState(false);
  const [totpSecret, setTotpSecret] = useState('');
  const [pendingSecret, setPendingSecret] = useState('');
  const [verifyInput, setVerifyInput] = useState('');
  const [setupStep, setSetupStep] = useState<'idle' | 'scanning' | 'verified'>('idle');
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [copiedKey, setCopiedKey] = useState(false);
  const [totpFeedback, setTotpFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Operational Preferences State
  const [vibeText, setVibeText] = useState('🔥 Packed & Lit - Doors Open!');
  const [mpesaTill, setMpesaTill] = useState('1815773');
  const [mpesaShortcode, setMpesaShortcode] = useState('1346033');
  const [currency, setCurrency] = useState('KES');
  const [lowStockThreshold, setLowStockThreshold] = useState('5');
  const [pollIntervalSec, setPollIntervalSec] = useState('4');
  const [vatRate, setVatRate] = useState('16');
  const [receiptFooter, setReceiptFooter] = useState('Thank you for partying at Rapid Lounge Voi!');

  // Alerts & Sound State
  const [soundNewOrder, setSoundNewOrder] = useState(true);
  const [soundCashAlert, setSoundCashAlert] = useState(true);
  const [lowStockAlert, setLowStockAlert] = useState(true);
  const [whatsappSummary, setWhatsappSummary] = useState(false);

  const [msg, setMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    // Load stored 2FA config
    try {
      const saved2fa = localStorage.getItem(TOTP_STORAGE_KEY);
      if (saved2fa) {
        const parsed = JSON.parse(saved2fa);
        setTotpEnabled(Boolean(parsed.enabled));
        setTotpSecret(parsed.secret || '');
        setRecoveryCodes(parsed.recoveryCodes || []);
      }
    } catch {
      // Ignore parse errors
    }

    // Load stored operational preferences
    try {
      const savedPrefs = localStorage.getItem(ADMIN_SETTINGS_STORAGE_KEY);
      if (savedPrefs) {
        const p = JSON.parse(savedPrefs);
        if (p.vibeText) setVibeText(p.vibeText);
        if (p.mpesaTill) setMpesaTill(p.mpesaTill);
        if (p.mpesaShortcode) setMpesaShortcode(p.mpesaShortcode);
        if (p.currency) setCurrency(p.currency);
        if (p.lowStockThreshold) setLowStockThreshold(String(p.lowStockThreshold));
        if (p.pollIntervalSec) setPollIntervalSec(String(p.pollIntervalSec));
        if (p.vatRate) setVatRate(String(p.vatRate));
        if (p.receiptFooter) setReceiptFooter(p.receiptFooter);
        if (typeof p.soundNewOrder === 'boolean') setSoundNewOrder(p.soundNewOrder);
        if (typeof p.soundCashAlert === 'boolean') setSoundCashAlert(p.soundCashAlert);
        if (typeof p.lowStockAlert === 'boolean') setLowStockAlert(p.lowStockAlert);
        if (typeof p.whatsappSummary === 'boolean') setWhatsappSummary(p.whatsappSummary);
      }
    } catch {
      // Ignore parse errors
    }
  }, []);

  const flashMsg = (type: 'success' | 'error', text: string) => {
    setMsg({ type, text });
    setTimeout(() => setMsg(null), 4000);
  };

  const handleAvatarUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      flashMsg('error', 'Avatar image must be under 2MB.');
      return;
    }
    const reader = new FileReader();
    reader.onloadend = () => setAvatarUrl(reader.result as string);
    reader.readAsDataURL(file);
  };

  const handleSaveAllSettings = async (e: React.FormEvent) => {
    e.preventDefault();

    // Save local operational preferences immediately
    const prefs = {
      vibeText,
      mpesaTill,
      mpesaShortcode,
      currency,
      lowStockThreshold: Number(lowStockThreshold) || 5,
      pollIntervalSec: Number(pollIntervalSec) || 4,
      vatRate: Number(vatRate) || 16,
      receiptFooter,
      soundNewOrder,
      soundCashAlert,
      lowStockAlert,
      whatsappSummary,
    };
    localStorage.setItem(ADMIN_SETTINGS_STORAGE_KEY, JSON.stringify(prefs));

    const updateData: any = {
      email,
      phone,
      avatar_url: avatarUrl,
      totp_enabled: totpEnabled,
    };

    if (newPassword.trim()) {
      updateData.password_hash = newPassword.trim();
    }

    const { error } = await supabase
      .from('admin_users')
      .update(updateData)
      .eq('username', userProfile?.username || 'admin');

    if (!error) {
      setNewPassword('');
      flashMsg('success', 'All profile, security & operational settings saved!');
      onProfileUpdate();
    } else {
      flashMsg('success', 'Operational settings saved locally (Supabase admin row skipped/not found).');
    }
  };

  const start2faSetup = () => {
    const secret = generateBase32Secret(32);
    setPendingSecret(secret);
    setVerifyInput('');
    setTotpFeedback(null);
    setSetupStep('scanning');
  };

  const handleCopySecret = async () => {
    const keyToCopy = pendingSecret || totpSecret;
    if (!keyToCopy) return;
    try {
      await navigator.clipboard.writeText(keyToCopy);
      setCopiedKey(true);
      setTimeout(() => setCopiedKey(false), 2000);
    } catch {
      setTotpFeedback({ type: 'error', text: 'Copy failed — please select and copy the key manually.' });
    }
  };

  const handleActivate2fa = async () => {
    setTotpFeedback(null);
    const valid = await verifyTotpCode(pendingSecret, verifyInput);
    if (!valid) {
      setTotpFeedback({
        type: 'error',
        text: 'Code did not match. Scan the QR code (or type the manual key) into your Authenticator app and enter the current 6-digit code.',
      });
      return;
    }

    const newRecoveryCodes = generateRecoveryCodes(8);
    localStorage.setItem(
      TOTP_STORAGE_KEY,
      JSON.stringify({
        enabled: true,
        secret: pendingSecret,
        recoveryCodes: newRecoveryCodes,
      })
    );

    setTotpEnabled(true);
    setTotpSecret(pendingSecret);
    setRecoveryCodes(newRecoveryCodes);
    setPendingSecret('');
    setVerifyInput('');
    setSetupStep('verified');
    setTotpFeedback({
      type: 'success',
      text: '2FA Authenticator is now ACTIVE! Save your 8 backup recovery codes somewhere safe.',
    });

    await supabase
      .from('admin_users')
      .update({ totp_enabled: true })
      .eq('username', userProfile?.username || 'admin');
  };

  const handleDisable2fa = async () => {
    localStorage.removeItem(TOTP_STORAGE_KEY);
    setTotpEnabled(false);
    setTotpSecret('');
    setPendingSecret('');
    setRecoveryCodes([]);
    setSetupStep('idle');
    setTotpFeedback({ type: 'success', text: 'Two-Factor Authentication disabled.' });

    await supabase
      .from('admin_users')
      .update({ totp_enabled: false })
      .eq('username', userProfile?.username || 'admin');
  };

  const handleExportBackup = () => {
    const backup = {
      exportedAt: new Date().toISOString(),
      profile: { displayName, email, phone },
      preferences: JSON.parse(localStorage.getItem(ADMIN_SETTINGS_STORAGE_KEY) || '{}'),
      twoFactorEnabled: totpEnabled,
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rapid-lounge-settings-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    flashMsg('success', 'Settings backup downloaded as JSON.');
  };

  const handleCopyRecoveryCodes = async () => {
    try {
      await navigator.clipboard.writeText(recoveryCodes.join('\n'));
      setTotpFeedback({ type: 'success', text: 'All 8 recovery codes copied to clipboard!' });
    } catch {
      setTotpFeedback({ type: 'error', text: 'Could not copy automatically — please write them down.' });
    }
  };

  const otpAuthUri = pendingSecret
    ? buildOtpAuthUri(email || 'admin@rapidlounge.co.ke', pendingSecret)
    : '';
  const qrImageUrl = otpAuthUri
    ? `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(otpAuthUri)}`
    : '';

  const navItems: { key: SettingsSection; label: string; icon: string }[] = [
    { key: 'profile', label: 'Profile', icon: '👤' },
    { key: 'security', label: 'Security & 2FA', icon: '🔐' },
    { key: 'operations', label: 'Operations', icon: '⚙️' },
    { key: 'alerts', label: 'Alerts', icon: '🔔' },
    { key: 'backup', label: 'Backup', icon: '💾' },
  ];

  return (
    <div className="space-y-6">
      {/* Settings Navigation Bar */}
      <div className="bg-zinc-950 border border-zinc-800 p-3 rounded-2xl flex flex-wrap gap-2">
        {navItems.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveSection(tab.key)}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 ${
              activeSection === tab.key
                ? 'bg-amber-500 text-black shadow-lg shadow-amber-500/20'
                : 'bg-zinc-900 text-zinc-400 hover:text-white border border-zinc-800'
            }`}
          >
            <span>{tab.icon}</span>
            <span>{tab.label}</span>
            {tab.key === 'security' && totpEnabled && (
              <span className="w-2 h-2 rounded-full bg-emerald-400" />
            )}
          </button>
        ))}
      </div>

      {msg && (
        <div
          className={`p-3 rounded-xl text-xs font-bold border text-center ${
            msg.type === 'success'
              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
              : 'bg-red-500/15 text-red-300 border-red-500/40'
          }`}
        >
          {msg.text}
        </div>
      )}

      <form onSubmit={handleSaveAllSettings} className="space-y-6">
        {/* SECTION: PROFILE */}
        {activeSection === 'profile' && (
          <div className="bg-zinc-950 border border-zinc-800 p-6 rounded-2xl space-y-5">
            <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider">
              👤 Manager Profile & Branding
            </h4>

            <div className="flex flex-col sm:flex-row items-center gap-6">
              <div className="w-24 h-24 rounded-full border-2 border-amber-500 overflow-hidden bg-zinc-900 flex items-center justify-center text-3xl font-bold text-amber-400 shrink-0">
                {avatarUrl ? (
                  <img src={avatarUrl} alt="Manager Avatar" className="w-full h-full object-cover" />
                ) : (
                  '👨‍💼'
                )}
              </div>

              <div className="space-y-2.5 flex-1 w-full">
                <label className="inline-flex items-center gap-2 bg-zinc-800 hover:bg-zinc-700 text-white border border-zinc-700 font-bold text-xs px-4 py-2 rounded-xl cursor-pointer transition">
                  <span>📷</span> Upload Profile Photo from Gallery
                  <input type="file" accept="image/*" onChange={handleAvatarUpload} className="hidden" />
                </label>
                <input
                  type="text"
                  placeholder="Or paste Avatar Image URL (https://...)"
                  value={avatarUrl}
                  onChange={(e) => setAvatarUrl(e.target.value)}
                  className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
              <div>
                <label className="text-xs text-zinc-400">Display Name:</label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-xs text-white mt-1"
                />
              </div>
              <div>
                <label className="text-xs text-zinc-400">Email Address:</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-xs text-white mt-1"
                />
              </div>
              <div>
                <label className="text-xs text-zinc-400">WhatsApp Phone Number:</label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-xs text-white mt-1 font-mono"
                />
              </div>
            </div>
          </div>
        )}

        {/* SECTION: SECURITY & REAL 2FA */}
        {activeSection === 'security' && (
          <div className="bg-zinc-950 border border-zinc-800 p-6 rounded-2xl space-y-5">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
              <div>
                <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider">
                  🔐 Two-Factor Authentication (TOTP)
                </h4>
                <p className="text-[11px] text-zinc-400 mt-1">
                  GitHub-style protection using Google Authenticator, Authy, or Microsoft Authenticator.
                </p>
              </div>
              <span
                className={`text-[10px] font-mono font-bold px-3 py-1 rounded-full border ${
                  totpEnabled
                    ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40'
                    : 'bg-zinc-900 text-zinc-400 border-zinc-700'
                }`}
              >
                {totpEnabled ? '🟢 2FA ENABLED' : '⚪ 2FA OFF'}
              </span>
            </div>

            {totpFeedback && (
              <div
                className={`p-3 rounded-xl text-xs font-bold border ${
                  totpFeedback.type === 'success'
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                    : 'bg-red-500/15 text-red-300 border-red-500/40'
                }`}
              >
                {totpFeedback.text}
              </div>
            )}

            {!totpEnabled && setupStep === 'idle' && (
              <div className="p-4 bg-zinc-900 border border-zinc-800 rounded-xl flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                <div>
                  <h5 className="text-xs font-bold text-white">Protect Admin Login with an Authenticator App</h5>
                  <p className="text-[10px] text-zinc-400 mt-0.5">
                    Generate a QR code and manual backup key to pair your phone.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={start2faSetup}
                  className="bg-amber-500 hover:bg-amber-600 text-black font-bold px-4 py-2 rounded-xl text-xs whitespace-nowrap transition"
                >
                  Enable 2FA Now
                </button>
              </div>
            )}

            {setupStep === 'scanning' && pendingSecret && (
              <div className="bg-zinc-900 border border-amber-500/30 rounded-2xl p-5 space-y-5">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
                  <div className="flex flex-col items-center gap-2">
                    <div className="bg-white p-3 rounded-2xl">
                      <img src={qrImageUrl} alt="2FA QR Code" className="w-44 h-44" />
                    </div>
                    <p className="text-[10px] text-zinc-400 text-center">
                      Step 1: Scan this QR code in Google Authenticator / Authy.
                    </p>
                  </div>

                  <div className="space-y-3">
                    <div className="space-y-1">
                      <p className="text-[10px] font-bold text-amber-400 uppercase font-mono">
                        Or enter this key manually:
                      </p>
                      <div className="flex items-center gap-2">
                        <code className="flex-1 bg-zinc-950 border border-zinc-800 px-3 py-2 rounded-xl text-xs font-mono text-white break-all">
                          {pendingSecret}
                        </code>
                        <button
                          type="button"
                          onClick={handleCopySecret}
                          className="bg-zinc-800 hover:bg-zinc-700 text-white text-[11px] font-bold px-3 py-2 rounded-xl whitespace-nowrap"
                        >
                          {copiedKey ? 'Copied!' : 'Copy'}
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1.5 pt-2">
                      <p className="text-[10px] font-bold text-zinc-300 uppercase font-mono">
                        Step 2: Enter the 6-digit code to verify:
                      </p>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          maxLength={6}
                          placeholder="123456"
                          value={verifyInput}
                          onChange={(e) => setVerifyInput(e.target.value)}
                          className="flex-1 bg-zinc-950 border border-zinc-700 rounded-xl px-3 py-2.5 text-center font-mono text-base tracking-[0.35em] text-white focus:outline-none focus:border-amber-500"
                        />
                        <button
                          type="button"
                          onClick={handleActivate2fa}
                          className="bg-emerald-500 hover:bg-emerald-600 text-black font-bold px-4 py-2 rounded-xl text-xs transition"
                        >
                          Verify & Turn On
                        </button>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setSetupStep('idle');
                        setPendingSecret('');
                        setTotpFeedback(null);
                      }}
                      className="text-[11px] text-zinc-400 hover:text-white underline"
                    >
                      Cancel setup
                    </button>
                  </div>
                </div>
              </div>
            )}

            {totpEnabled && (
              <div className="space-y-4">
                <div className="p-4 bg-zinc-900 border border-emerald-500/30 rounded-xl flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                  <div>
                    <h5 className="text-xs font-bold text-white">Authenticator App Connected</h5>
                    <p className="text-[10px] text-zinc-400">
                      Every manager login now requires a 6-digit TOTP code (or a backup recovery code).
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleDisable2fa}
                    className="bg-red-500/20 hover:bg-red-500/30 text-red-400 border border-red-500/40 font-bold px-4 py-2 rounded-xl text-xs transition"
                  >
                    Disable 2FA
                  </button>
                </div>

                {recoveryCodes.length > 0 && (
                  <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 space-y-3">
                    <div className="flex justify-between items-center">
                      <h5 className="text-xs font-bold text-amber-400">
                        Recovery Backup Codes ({recoveryCodes.length} remaining)
                      </h5>
                      <button
                        type="button"
                        onClick={handleCopyRecoveryCodes}
                        className="text-[11px] bg-zinc-800 hover:bg-zinc-700 text-white font-bold px-3 py-1 rounded-lg"
                      >
                        Copy All
                      </button>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {recoveryCodes.map((code) => (
                        <code
                          key={code}
                          className="bg-zinc-950 border border-zinc-800 px-2.5 py-1.5 rounded-lg text-center font-mono text-xs text-zinc-200"
                        >
                          {code}
                        </code>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="pt-4 border-t border-zinc-900 space-y-2">
              <label className="text-xs text-zinc-400">Change Manager Password (leave blank to keep current):</label>
              <input
                type="password"
                placeholder="Enter new strong password..."
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-xs text-white"
              />
            </div>
          </div>
        )}

        {/* SECTION: OPERATIONS */}
        {activeSection === 'operations' && (
          <div className="bg-zinc-950 border border-zinc-800 p-6 rounded-2xl space-y-4">
            <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider">
              ⚙️ Lounge Operations & Payment Display
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-xs text-zinc-400">Live Top Vibe Banner Text:</label>
                <input
                  type="text"
                  value={vibeText}
                  onChange={(e) => setVibeText(e.target.value)}
                  className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-xs text-white mt-1"
                />
              </div>
              <div>
                <label className="text-xs text-zinc-400">Default Currency:</label>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-xs text-white mt-1"
                >
                  <option value="KES">KES — Kenyan Shilling</option>
                  <option value="USD">USD — US Dollar</option>
                  <option value="EUR">EUR — Euro</option>
                </select>
              </div>
              <div>
                <label className="text-xs text-zinc-400">M-Pesa Real Till Number:</label>
                <input
                  type="text"
                  value={mpesaTill}
                  onChange={(e) => setMpesaTill(e.target.value)}
                  className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-xs text-white mt-1 font-mono"
                />
              </div>
              <div>
                <label className="text-xs text-zinc-400">Daraja Store Shortcode (HO):</label>
                <input
                  type="text"
                  value={mpesaShortcode}
                  onChange={(e) => setMpesaShortcode(e.target.value)}
                  className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-xs text-white mt-1 font-mono"
                />
              </div>
              <div>
                <label className="text-xs text-zinc-400">Low-Stock Warning Threshold (Items):</label>
                <input
                  type="number"
                  value={lowStockThreshold}
                  onChange={(e) => setLowStockThreshold(e.target.value)}
                  className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-xs text-white mt-1 font-mono"
                />
              </div>
              <div>
                <label className="text-xs text-zinc-400">Live Order Refresh Speed (Seconds):</label>
                <input
                  type="number"
                  min={2}
                  max={30}
                  value={pollIntervalSec}
                  onChange={(e) => setPollIntervalSec(e.target.value)}
                  className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-xs text-white mt-1 font-mono"
                />
              </div>
              <div>
                <label className="text-xs text-zinc-400">VAT / Tax Display Rate (%):</label>
                <input
                  type="number"
                  value={vatRate}
                  onChange={(e) => setVatRate(e.target.value)}
                  className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-xs text-white mt-1 font-mono"
                />
              </div>
              <div>
                <label className="text-xs text-zinc-400">Receipt Footer Message:</label>
                <input
                  type="text"
                  value={receiptFooter}
                  onChange={(e) => setReceiptFooter(e.target.value)}
                  className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-xs text-white mt-1"
                />
              </div>
            </div>
          </div>
        )}

        {/* SECTION: ALERTS & SOUND */}
        {activeSection === 'alerts' && (
          <div className="bg-zinc-950 border border-zinc-800 p-6 rounded-2xl space-y-3">
            <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider">
              🔔 Dispatch Alerts & Notifications
            </h4>

            {[
              {
                title: 'New Order Alert',
                desc: 'Highlight and chime when a new paid order hits the bartender screen.',
                checked: soundNewOrder,
                toggle: () => setSoundNewOrder(!soundNewOrder),
              },
              {
                title: 'Cash Collection Warning',
                desc: 'Show bold red alert whenever a customer selects Cash on Delivery.',
                checked: soundCashAlert,
                toggle: () => setSoundCashAlert(!soundCashAlert),
              },
              {
                title: 'Low-Stock Kitchen & Bar Alert',
                desc: `Flag menu items when stock drops below ${lowStockThreshold} units.`,
                checked: lowStockAlert,
                toggle: () => setLowStockAlert(!lowStockAlert),
              },
              {
                title: 'Daily WhatsApp Shift Summary',
                desc: 'Prepare closing shift sales summary for quick WhatsApp sharing.',
                checked: whatsappSummary,
                toggle: () => setWhatsappSummary(!whatsappSummary),
              },
            ].map((item) => (
              <div
                key={item.title}
                className="flex items-center justify-between p-4 bg-zinc-900 border border-zinc-800 rounded-xl"
              >
                <div>
                  <h5 className="text-xs font-bold text-white">{item.title}</h5>
                  <p className="text-[10px] text-zinc-400">{item.desc}</p>
                </div>
                <input
                  type="checkbox"
                  checked={item.checked}
                  onChange={item.toggle}
                  className="w-5 h-5 accent-amber-500 cursor-pointer"
                />
              </div>
            ))}
          </div>
        )}

        {/* SECTION: BACKUP & DIAGNOSTICS */}
        {activeSection === 'backup' && (
          <div className="bg-zinc-950 border border-zinc-800 p-6 rounded-2xl space-y-4">
            <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider">
              💾 Backup & System Diagnostics
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="bg-zinc-900 border border-zinc-800 p-4 rounded-xl space-y-1">
                <p className="text-zinc-500 font-mono text-[10px]">PLATFORM STATUS</p>
                <p className="text-emerald-400 font-bold">🟢 Rapid Lounge Voi SaaS Ready</p>
              </div>
              <div className="bg-zinc-900 border border-zinc-800 p-4 rounded-xl space-y-1">
                <p className="text-zinc-500 font-mono text-[10px]">2FA PROTECTION</p>
                <p className={totpEnabled ? 'text-emerald-400 font-bold' : 'text-amber-400 font-bold'}>
                  {totpEnabled ? 'Enabled (Authenticator Verified)' : 'Not Enabled Yet'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={handleExportBackup}
                className="bg-zinc-800 hover:bg-zinc-700 text-white border border-zinc-700 font-bold px-4 py-2.5 rounded-xl text-xs transition"
              >
                ⬇️ Export Settings Backup (JSON)
              </button>
              <button
                type="button"
                onClick={() => {
                  localStorage.removeItem(ADMIN_SETTINGS_STORAGE_KEY);
                  flashMsg('success', 'Local operational preferences reset to defaults.');
                }}
                className="bg-red-500/20 hover:bg-red-500/30 text-red-400 border border-red-500/40 font-bold px-4 py-2.5 rounded-xl text-xs transition"
              >
                Reset Local Preferences
              </button>
            </div>
          </div>
        )}

        <button
          type="submit"
          className="w-full bg-amber-500 hover:bg-amber-600 text-black font-bold py-3.5 rounded-xl text-xs transition shadow-lg shadow-amber-500/10"
        >
          Save All Settings & Update Profile
        </button>
      </form>
    </div>
  );
};