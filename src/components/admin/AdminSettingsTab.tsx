import React, { useState } from 'react';
import { SETTINGS_NAV_ITEMS, type SettingsSection } from './settings/types';
import { useAdminSettings } from './settings/useAdminSettings';
import { ProfileSection } from './settings/ProfileSection';
import { SecuritySection } from './settings/SecuritySection';
import { OperationsSection } from './settings/OperationsSection';
import { AlertsSection, BackupSection } from './settings/AlertsBackupSection';

interface AdminSettingsTabProps {
  userProfile: any;
  onProfileUpdate: () => void;
}

export const AdminSettingsTab: React.FC<AdminSettingsTabProps> = ({
  userProfile,
  onProfileUpdate,
}) => {
  const [activeSection, setActiveSection] = useState<SettingsSection>('profile');
  const s = useAdminSettings(userProfile, onProfileUpdate);

  return (
    <div className="space-y-3 sm:space-y-5">
      <div className="bg-zinc-950 border border-zinc-800 p-2 sm:p-3 rounded-xl sm:rounded-2xl flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar">
        {SETTINGS_NAV_ITEMS.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveSection(tab.key)}
            className={`px-2.5 sm:px-4 py-1.5 sm:py-2 rounded-lg sm:rounded-xl text-[11px] sm:text-xs font-bold transition flex items-center gap-1.5 shrink-0 whitespace-nowrap ${
              activeSection === tab.key
                ? 'bg-amber-500 text-black shadow-lg shadow-amber-500/20'
                : 'bg-zinc-900 text-zinc-400 hover:text-white border border-zinc-800'
            }`}
          >
            <span>{tab.icon}</span>
            <span>{tab.label}</span>
            {tab.key === 'security' && s.totpEnabled && (
              <span className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-emerald-400" />
            )}
          </button>
        ))}
      </div>

      {s.msg && (
        <div
          className={`p-2.5 sm:p-3 rounded-xl text-[11px] sm:text-xs font-bold border text-center ${
            s.msg.type === 'success'
              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
              : 'bg-red-500/15 text-red-300 border-red-500/40'
          }`}
        >
          {s.msg.text}
        </div>
      )}

      <form onSubmit={s.handleSaveAllSettings} className="space-y-3 sm:space-y-5">
        {activeSection === 'profile' && (
          <ProfileSection
            avatarUrl={s.avatarUrl}
            setAvatarUrl={s.setAvatarUrl}
            onAvatarUpload={s.handleAvatarUpload}
            onDeleteAvatar={s.handleDeleteAvatar}
            displayName={s.displayName}
            setDisplayName={s.setDisplayName}
            phone={s.phone}
            setPhone={s.setPhone}
            email={s.email}
            setEmail={s.setEmail}
          />
        )}

        {activeSection === 'security' && (
          <SecuritySection
            totpEnabled={s.totpEnabled}
            setupStep={s.setupStep}
            pendingSecret={s.pendingSecret}
            qrImageUrl={s.qrImageUrl}
            verifyInput={s.verifyInput}
            setVerifyInput={s.setVerifyInput}
            copiedKey={s.copiedKey}
            totpFeedback={s.totpFeedback}
            recoveryCodes={s.recoveryCodes}
            newPassword={s.newPassword}
            setNewPassword={s.setNewPassword}
            onStart2fa={s.start2faSetup}
            onCopySecret={s.handleCopySecret}
            onActivate2fa={s.handleActivate2fa}
            onCancelSetup={() => {
              s.setSetupStep('idle');
              s.setPendingSecret('');
              s.setVerifyInput('');
              s.setTotpFeedback(null);
            }}
            onDisable2fa={s.handleDisable2fa}
            onCopyRecoveryCodes={s.handleCopyRecoveryCodes}
            onRefreshProfile={() => s.refreshProfileFromServer(true)}
          />
        )}

        {activeSection === 'operations' && (
          <OperationsSection
            vibeText={s.vibeText}
            setVibeText={s.setVibeText}
            currency={s.currency}
            setCurrency={s.setCurrency}
            mpesaTill={s.mpesaTill}
            setMpesaTill={s.setMpesaTill}
            mpesaShortcode={s.mpesaShortcode}
            setMpesaShortcode={s.setMpesaShortcode}
            lowStockThreshold={s.lowStockThreshold}
            setLowStockThreshold={s.setLowStockThreshold}
            pollIntervalSec={s.pollIntervalSec}
            setPollIntervalSec={s.setPollIntervalSec}
            vatRate={s.vatRate}
            setVatRate={s.setVatRate}
            receiptFooter={s.receiptFooter}
            setReceiptFooter={s.setReceiptFooter}
          />
        )}

        {activeSection === 'alerts' && (
          <AlertsSection
            lowStockThreshold={s.lowStockThreshold}
            soundNewOrder={s.soundNewOrder}
            setSoundNewOrder={s.setSoundNewOrder}
            soundCashAlert={s.soundCashAlert}
            setSoundCashAlert={s.setSoundCashAlert}
            lowStockAlert={s.lowStockAlert}
            setLowStockAlert={s.setLowStockAlert}
            whatsappSummary={s.whatsappSummary}
            setWhatsappSummary={s.setWhatsappSummary}
          />
        )}

        {activeSection === 'backup' && (
          <BackupSection
            totpEnabled={s.totpEnabled}
            onExportBackup={s.handleExportBackup}
            onResetPreferences={s.handleResetPreferences}
          />
        )}

        <button
          type="submit"
          className="sticky bottom-2 z-20 w-full bg-amber-500 hover:bg-amber-600 text-black font-bold py-2.5 sm:py-3.5 rounded-xl text-[11px] sm:text-xs transition shadow-lg shadow-amber-500/20"
        >
          Save All Settings &amp; Update Profile
        </button>
      </form>
    </div>
  );
};