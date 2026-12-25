import { useState, useEffect } from 'react';
import { supabase } from '../../../supabaseClient';
import {
  generateBase32Secret,
  generateRecoveryCodes,
  buildOtpAuthUri,
  verifyTotpCode,
  TOTP_STORAGE_KEY,
  ADMIN_SETTINGS_STORAGE_KEY,
} from '../../../utils/totp';
import { ADMIN_AVATAR_STORAGE_KEY } from './types';

const broadcastAvatar = (url: string) => {
  try {
    if (url) {
      localStorage.setItem(ADMIN_AVATAR_STORAGE_KEY, url);
    } else {
      localStorage.removeItem(ADMIN_AVATAR_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota errors
  }
  window.dispatchEvent(new CustomEvent('rl-admin-avatar-change', { detail: url }));
};

export const useAdminSettings = (userProfile: any, onProfileUpdate: () => void) => {
  // Profile State
  const [displayName, setDisplayName] = useState(userProfile?.username || 'admin');
  const [email, setEmail] = useState(userProfile?.email || 'manager@rapidlounge.co.ke');
  const [phone, setPhone] = useState(userProfile?.phone || '0712345678');
  const [avatarUrl, setAvatarUrl] = useState(() => {
    try {
      return localStorage.getItem(ADMIN_AVATAR_STORAGE_KEY) || userProfile?.avatar_url || '';
    } catch {
      return userProfile?.avatar_url || '';
    }
  });
  const [newPassword, setNewPassword] = useState('');

  // 2FA State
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

  // Alerts State
  const [soundNewOrder, setSoundNewOrder] = useState(true);
  const [soundCashAlert, setSoundCashAlert] = useState(true);
  const [lowStockAlert, setLowStockAlert] = useState(true);
  const [whatsappSummary, setWhatsappSummary] = useState(false);

  const [msg, setMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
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
    reader.onloadend = () => {
      const result = reader.result as string;
      setAvatarUrl(result);
      broadcastAvatar(result);
      flashMsg('success', 'Photo selected! Click Save to sync to Supabase.');
    };
    reader.readAsDataURL(file);
  };

  const handleDeleteAvatar = async () => {
    setAvatarUrl('');
    broadcastAvatar('');
    await supabase
      .from('admin_users')
      .update({ avatar_url: '' })
      .eq('username', userProfile?.username || 'admin');
    flashMsg('success', 'Profile photo deleted.');
    onProfileUpdate();
  };

  const handleSaveAllSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    broadcastAvatar(avatarUrl);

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

    const updateData: any = { email, phone, avatar_url: avatarUrl, totp_enabled: totpEnabled };
    if (newPassword.trim()) updateData.password_hash = newPassword.trim();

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
    setPendingSecret(generateBase32Secret(32));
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
      JSON.stringify({ enabled: true, secret: pendingSecret, recoveryCodes: newRecoveryCodes })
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

  const handleCopyRecoveryCodes = async () => {
    try {
      await navigator.clipboard.writeText(recoveryCodes.join('\n'));
      setTotpFeedback({ type: 'success', text: 'All 8 recovery codes copied to clipboard!' });
    } catch {
      setTotpFeedback({ type: 'error', text: 'Could not copy automatically — please write them down.' });
    }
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

  const handleResetPreferences = () => {
    localStorage.removeItem(ADMIN_SETTINGS_STORAGE_KEY);
    flashMsg('success', 'Local operational preferences reset to defaults.');
  };

  const otpAuthUri = pendingSecret
    ? buildOtpAuthUri(email || 'admin@rapidlounge.co.ke', pendingSecret)
    : '';
  const qrImageUrl = otpAuthUri
    ? `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(otpAuthUri)}`
    : '';

  return {
    displayName,
    setDisplayName,
    email,
    setEmail,
    phone,
    setPhone,
    avatarUrl,
    setAvatarUrl,
    newPassword,
    setNewPassword,
    totpEnabled,
    pendingSecret,
    verifyInput,
    setVerifyInput,
    setupStep,
    setSetupStep,
    recoveryCodes,
    copiedKey,
    totpFeedback,
    setTotpFeedback,
    vibeText,
    setVibeText,
    mpesaTill,
    setMpesaTill,
    mpesaShortcode,
    setMpesaShortcode,
    currency,
    setCurrency,
    lowStockThreshold,
    setLowStockThreshold,
    pollIntervalSec,
    setPollIntervalSec,
    vatRate,
    setVatRate,
    receiptFooter,
    setReceiptFooter,
    soundNewOrder,
    setSoundNewOrder,
    soundCashAlert,
    setSoundCashAlert,
    lowStockAlert,
    setLowStockAlert,
    whatsappSummary,
    setWhatsappSummary,
    msg,
    qrImageUrl,
    handleAvatarUpload,
    handleDeleteAvatar,
    handleSaveAllSettings,
    start2faSetup,
    handleCopySecret,
    handleActivate2fa,
    handleDisable2fa,
    handleCopyRecoveryCodes,
    handleExportBackup,
    handleResetPreferences,
    setPendingSecret,
  };
};