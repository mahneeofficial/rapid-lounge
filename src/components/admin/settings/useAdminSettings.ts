import { useState, useEffect, useCallback } from 'react';
import { adminFetchTable, adminInsert, adminUpdate } from '../../../utils/adminApi';
import {
  generateBase32Secret,
  generateRecoveryCodes,
  buildOtpAuthUri,
  verifyTotpCode,
  TOTP_STORAGE_KEY,
  ADMIN_SETTINGS_STORAGE_KEY,
} from '../../../utils/totp';
import { ADMIN_AVATAR_STORAGE_KEY } from './types';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000').replace(/\/$/, '');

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

const patchAdminProfile = async (payload: Record<string, unknown>) => {
  const res = await fetch(`${API_BASE_URL}/api/admin/profile`, {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || 'Could not save admin settings.');
  return data;
};

export const useAdminSettings = (userProfile: any, onProfileUpdate: () => void) => {
  const [displayName, setDisplayName] = useState(userProfile?.username || 'admin');
  const [email, setEmail] = useState(userProfile?.email || '');
  const [phone, setPhone] = useState(userProfile?.phone || '');
  const [avatarUrl, setAvatarUrl] = useState(() => {
    try {
      return userProfile?.avatar_url || localStorage.getItem(ADMIN_AVATAR_STORAGE_KEY) || '';
    } catch {
      return userProfile?.avatar_url || '';
    }
  });
  const [newPassword, setNewPassword] = useState('');

  // 2FA State (strictly synced to server, never localStorage)
  const [totpEnabled, setTotpEnabled] = useState(Boolean(userProfile?.totp_enabled));
  const [pendingSecret, setPendingSecret] = useState('');
  const [verifyInput, setVerifyInput] = useState('');
  const [setupStep, setSetupStep] = useState<'idle' | 'scanning' | 'verified'>('idle');
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [copiedKey, setCopiedKey] = useState(false);
  const [totpFeedback, setTotpFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Operational Preferences State
  const [vibeText, setVibeText] = useState('Packed & Lit - Doors Open');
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

  const flashMsg = (type: 'success' | 'error', text: string) => {
    setMsg({ type, text });
    setTimeout(() => setMsg(null), 4000);
  };

  const applyServerUser = useCallback((user: any) => {
    if (!user) return;
    if (user.username) setDisplayName(String(user.username));
    if (typeof user.email === 'string') setEmail(user.email);
    if (typeof user.phone === 'string') setPhone(user.phone);
    if (typeof user.totp_enabled === 'boolean') {
      setTotpEnabled(user.totp_enabled);
    } else if (typeof user.totpEnabled === 'boolean') {
      setTotpEnabled(user.totpEnabled);
    }
    if (typeof user.avatar_url === 'string') {
      setAvatarUrl(user.avatar_url);
      broadcastAvatar(user.avatar_url);
    }
  }, []);

  const refreshProfileFromServer = useCallback(async (showFeedback = false) => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/admin/me`, { credentials: 'include' });
      if (!res.ok) {
        if (showFeedback) flashMsg('error', 'Could not refresh profile from server. Please log in again.');
        return;
      }
      const data = await res.json().catch(() => null);
      if (!data) return;
      applyServerUser(data.user || data.admin || data);
      if (showFeedback) flashMsg('success', 'Profile & 2FA synced from server.');
    } catch {
      if (showFeedback) flashMsg('error', 'Server offline. Could not refresh profile.');
    }
  }, [applyServerUser]);

  useEffect(() => {
    if (!userProfile) return;
    applyServerUser(userProfile);
  }, [userProfile, applyServerUser]);

  useEffect(() => {
    let active = true;

    try {
      localStorage.removeItem(TOTP_STORAGE_KEY);
    } catch {
      // Ignore storage errors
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

    refreshProfileFromServer(false);

    adminFetchTable<{ id: number; status_text?: string }>('lounge_status', {
      select: 'id,status_text',
    })
      .then((rows) => {
        const row = rows.find((r) => Number(r.id) === 1);
        if (active && row?.status_text) setVibeText(row.status_text);
      })
      .catch(() => {
        // Keep local vibe text on transient error
      });

    return () => {
      active = false;
    };
  }, [refreshProfileFromServer]);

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
      flashMsg('success', 'Photo selected! Click Save to sync securely.');
    };
    reader.readAsDataURL(file);
  };

  const handleDeleteAvatar = async () => {
    setAvatarUrl('');
    broadcastAvatar('');
    try {
      await patchAdminProfile({ avatar_url: '' });
      flashMsg('success', 'Profile photo deleted.');
      onProfileUpdate();
    } catch (err: any) {
      flashMsg('error', err?.message || 'Could not delete profile photo.');
    }
  };

  const syncLiveVibeBanner = async (text: string) => {
    const clean = text.trim();
    if (!clean) return;
    try {
      const updated = await adminUpdate('lounge_status', 1, { status_text: clean });
      if (!Array.isArray(updated) || updated.length === 0) {
        await adminInsert('lounge_status', { id: 1, status_text: clean });
      }
    } catch {
      try {
        await adminInsert('lounge_status', { id: 1, status_text: clean });
      } catch {
        // Keep UI event dispatch even if server sync fails
      }
    }
    window.dispatchEvent(new CustomEvent('rl-vibe-change', { detail: clean }));
  };

  const handleSaveAllSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    broadcastAvatar(avatarUrl);

    const prefs = {
      vibeText: vibeText.trim(),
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

    await syncLiveVibeBanner(vibeText);

    const payload: Record<string, unknown> = {
      email,
      phone,
      avatar_url: avatarUrl,
    };
    if (newPassword.trim()) payload.newPassword = newPassword.trim();

    try {
      const result = await patchAdminProfile(payload);
      setNewPassword('');
      flashMsg(
        'success',
        result?.rotatedPassword
          ? 'Settings saved, live vibe updated & password hashed securely!'
          : 'All profile, live vibe banner & operational settings saved!'
      );
      await refreshProfileFromServer(false);
      onProfileUpdate();
    } catch (err: any) {
      flashMsg('error', err?.message || 'Live vibe & prefs saved, but server profile update failed.');
    }
  };

  const start2faSetup = () => {
    setPendingSecret(generateBase32Secret(32));
    setVerifyInput('');
    setTotpFeedback(null);
    setSetupStep('scanning');
  };

  const handleCopySecret = async () => {
    if (!pendingSecret) return;
    try {
      await navigator.clipboard.writeText(pendingSecret);
      setCopiedKey(true);
      setTimeout(() => setCopiedKey(false), 2000);
    } catch {
      setTotpFeedback({
        type: 'error',
        text: 'Copy failed - please select and copy the key manually.',
      });
    }
  };

  const handleActivate2fa = async (codeOverride?: string) => {
    setTotpFeedback(null);
    const cleanCode = String(codeOverride ?? verifyInput).replace(/\D/g, '');
    if (cleanCode.length !== 6) {
      setTotpFeedback({
        type: 'error',
        text: 'Please enter the 6-digit code from your Authenticator app first.',
      });
      return;
    }

    const valid = await verifyTotpCode(pendingSecret, cleanCode);
    if (!valid) {
      setTotpFeedback({
        type: 'error',
        text: 'Code did not match. Scan the QR code (or type the manual key) into your Authenticator app and enter the current 6-digit code.',
      });
      return;
    }

    try {
      await patchAdminProfile({ totp_enabled: true, totp_secret: pendingSecret });
      const newRecoveryCodes = generateRecoveryCodes(8);
      setTotpEnabled(true);
      setRecoveryCodes(newRecoveryCodes);
      setPendingSecret('');
      setVerifyInput('');
      setSetupStep('verified');
      setTotpFeedback({
        type: 'success',
        text: '2FA Authenticator is now ACTIVE on the server! Save your 8 backup recovery codes somewhere safe.',
      });
      await refreshProfileFromServer(false);
      onProfileUpdate();
    } catch (err: any) {
      setTotpFeedback({ type: 'error', text: err?.message || 'Could not enable 2FA on the server.' });
    }
  };

  const handleDisable2fa = async () => {
    try {
      await patchAdminProfile({ totp_enabled: false, totp_secret: '' });
      setTotpEnabled(false);
      setPendingSecret('');
      setRecoveryCodes([]);
      setSetupStep('idle');
      setTotpFeedback({ type: 'success', text: 'Two-Factor Authentication disabled.' });
      await refreshProfileFromServer(false);
      onProfileUpdate();
    } catch (err: any) {
      setTotpFeedback({ type: 'error', text: err?.message || 'Could not disable 2FA on the server.' });
    }
  };

  const handleCopyRecoveryCodes = async () => {
    try {
      await navigator.clipboard.writeText(recoveryCodes.join('\n'));
      setTotpFeedback({ type: 'success', text: 'All 8 recovery codes copied to clipboard!' });
    } catch {
      setTotpFeedback({
        type: 'error',
        text: 'Could not copy automatically - please write them down.',
      });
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
    refreshProfileFromServer,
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