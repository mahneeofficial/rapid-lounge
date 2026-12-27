export function formatEatTime(dateInput = new Date()) {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  return new Intl.DateTimeFormat('en-KE', {
    timeZone: 'Africa/Nairobi',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(d) + ' EAT';
}

export function formatEatClockOnly(dateInput = new Date()) {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  return new Intl.DateTimeFormat('en-KE', {
    timeZone: 'Africa/Nairobi',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(d) + ' EAT';
}

export function formatDisplayIp(ip = '') {
  const clean = String(ip || '').replace(/^::ffff:/i, '').trim();
  if (!clean || clean === '::1' || clean === '127.0.0.1' || clean === 'localhost') {
    return 'Local Dev (localhost)';
  }
  return clean;
}

export function parseDeviceLabel(ua = '') {
  const s = String(ua || '');
  if (!s) return 'Unknown Device';
  let os = 'Unknown OS';
  if (/iPhone/i.test(s)) os = 'iPhone';
  else if (/iPad/i.test(s)) os = 'iPad';
  else if (/Android/i.test(s)) os = 'Android';
  else if (/Windows/i.test(s)) os = 'Windows';
  else if (/Mac OS X|Macintosh/i.test(s)) os = 'macOS';
  else if (/Linux/i.test(s)) os = 'Linux';

  let browser = 'Browser';
  if (/Edg\//i.test(s)) browser = 'Edge';
  else if (/Brave/i.test(s)) browser = 'Brave';
  else if (/OPR\/|Opera/i.test(s)) browser = 'Opera';
  else if (/Chrome\//i.test(s) && !/Chromium/i.test(s)) browser = 'Chrome';
  else if (/Firefox\//i.test(s)) browser = 'Firefox';
  else if (/Safari\//i.test(s)) browser = 'Safari';

  return `${browser} on ${os}`;
}

export function buildResetEmailHtml({
  brandName,
  logoUrl,
  code,
  expiresAt,
  ip,
  device,
  refId,
  portalUrl,
  cancelUrl,
  totpEnabled,
}) {
  const expiryClock = formatEatClockOnly(expiresAt);
  const requestTime = formatEatTime(new Date());
  const displayIp = formatDisplayIp(ip);
  const preheader = `Valid until ${expiryClock} • ${device} • Ref ${refId} • Do not share this code.`;

  const digitTiles = String(code)
    .split('')
    .map(
      (d) =>
        `<td style="padding:0 4px;"><div style="width:40px;height:48px;line-height:48px;background:#09090b;border:1.5px solid #f59e0b;border-radius:10px;font-family:monospace;font-size:24px;font-weight:bold;color:#ffffff;text-align:center;">${d}</div></td>`
    )
    .join('');

  const twoFaNudge = totpEnabled
    ? ''
    : `<div style="margin-top:16px;padding:10px 12px;background:#f59e0b14;border:1px solid #f59e0b33;border-radius:10px;font-size:11px;color:#fbbf24;">
        🛡️ <strong>Security tip:</strong> Turn on 2FA in <strong>Settings &amp; 2FA</strong> after signing in to protect your dashboard.
      </div>`;

  return `<!doctype html>
<html>
  <body style="margin:0;padding:24px 12px;background:#09090b;font-family:Arial,Helvetica,sans-serif;color:#f4f4f5;">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${preheader}</div>
    <div style="max-width:480px;margin:0 auto;background:#18181b;border:1px solid #27272a;border-radius:18px;overflow:hidden;">
      <div style="height:4px;background:linear-gradient(90deg,#d97706,#fbbf24,#d97706);"></div>
      <div style="padding:28px 26px;text-align:center;">
        <img src="${logoUrl}" alt="${brandName}" style="width:56px;height:56px;border-radius:12px;object-fit:contain;margin-bottom:10px;" />
        <div>
          <span style="display:inline-block;padding:3px 10px;border-radius:999px;background:#f59e0b1a;border:1px solid #f59e0b44;color:#fbbf24;font-size:10px;font-weight:bold;letter-spacing:1.2px;text-transform:uppercase;">
            Security Verification
          </span>
        </div>
        <h2 style="margin:12px 0 4px;color:#ffffff;font-size:20px;">${brandName}</h2>
        <p style="margin:0 0 22px;color:#a1a1aa;font-size:13px;">Enter this 6-digit code to reset your admin password.</p>

        <div style="user-select:all;-webkit-user-select:all;display:inline-block;margin:0 auto 10px;">
          <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 auto;">
            <tr>${digitTiles}</tr>
          </table>
        </div>
        <p style="margin:6px 0 20px;color:#a1a1aa;font-size:11px;">
          Tap code to highlight • Valid until <strong style="color:#fbbf24;">${expiryClock}</strong> (10 min, single use)
        </p>

        <a href="${portalUrl}" style="display:inline-block;background:#f59e0b;color:#09090b;text-decoration:none;font-weight:bold;font-size:13px;padding:12px 24px;border-radius:10px;margin-bottom:22px;">
          Open Reset Screen &rarr;
        </a>

        <div style="background:#09090b;border:1px solid #27272a;border-radius:12px;padding:14px 16px;text-align:left;font-size:12px;color:#d4d4d8;">
          <div style="display:flex;justify-content:space-between;margin-bottom:6px;">
            <span style="color:#71717a;">Time:</span>
            <strong style="margin-left:8px;">${requestTime}</strong>
          </div>
          <div style="display:flex;justify-content:space-between;margin-bottom:6px;">
            <span style="color:#71717a;">Device:</span>
            <strong style="margin-left:8px;">${device}</strong>
          </div>
          <div style="display:flex;justify-content:space-between;margin-bottom:6px;">
            <span style="color:#71717a;">IP Address:</span>
            <strong style="margin-left:8px;font-family:monospace;">${displayIp}</strong>
          </div>
          <div style="display:flex;justify-content:space-between;">
            <span style="color:#71717a;">Reference:</span>
            <strong style="margin-left:8px;font-family:monospace;color:#fbbf24;">${refId}</strong>
          </div>
        </div>

        ${twoFaNudge}

        <div style="margin-top:20px;padding-top:16px;border-top:1px solid #27272a;">
          <p style="margin:0 0 8px;color:#a1a1aa;font-size:11px;">
            Never share this code with anyone—not even staff or support.
          </p>
          <a href="${cancelUrl}" style="color:#f87171;font-size:11px;font-weight:bold;text-decoration:underline;">
            Wasn&apos;t you? Cancel this reset code immediately
          </a>
        </div>
      </div>
      <div style="background:#111113;padding:12px 20px;text-align:center;font-size:10px;color:#52525b;">
        ${brandName} • Automated Security System
      </div>
    </div>
  </body>
</html>`;
}

export function buildPasswordChangedEmailHtml({ brandName, logoUrl, ip, device, refId, timestamp }) {
  const eatTime = formatEatTime(timestamp);
  const displayIp = formatDisplayIp(ip);

  return `<!doctype html>
<html>
  <body style="margin:0;padding:24px 12px;background:#09090b;font-family:Arial,Helvetica,sans-serif;color:#f4f4f5;">
    <div style="max-width:480px;margin:0 auto;background:#18181b;border:1px solid #27272a;border-radius:18px;overflow:hidden;">
      <div style="height:4px;background:linear-gradient(90deg,#059669,#34d399,#059669);"></div>
      <div style="padding:28px 26px;text-align:center;">
        <img src="${logoUrl}" alt="${brandName}" style="width:56px;height:56px;border-radius:12px;object-fit:contain;margin-bottom:10px;" />
        <h2 style="margin:6px 0 6px;color:#34d399;font-size:20px;">Password Changed</h2>
        <p style="margin:0 0 20px;color:#a1a1aa;font-size:13px;">${brandName} Admin Security Alert</p>
        <div style="background:#09090b;border:1px solid #27272a;border-radius:12px;padding:14px 16px;text-align:left;font-size:12px;color:#d4d4d8;margin-bottom:18px;">
          <p style="margin:0 0 6px;"><span style="color:#71717a;">Time:</span> <strong>${eatTime}</strong></p>
          <p style="margin:0 0 6px;"><span style="color:#71717a;">Device:</span> <strong>${device}</strong></p>
          <p style="margin:0 0 6px;"><span style="color:#71717a;">IP Address:</span> <strong style="font-family:monospace;">${displayIp}</strong></p>
          <p style="margin:0;"><span style="color:#71717a;">Reference:</span> <strong style="font-family:monospace;color:#fbbf24;">${refId}</strong></p>
        </div>
        <p style="margin:0 0 8px;color:#d4d4d8;font-size:12px;">All previous admin sessions have been signed out automatically.</p>
        <p style="margin:0;color:#f87171;font-size:11px;">If you did not make this change, reset your password immediately and review your audit logs.</p>
      </div>
    </div>
  </body>
</html>`;
}

export function buildLockoutAlertEmailHtml({ brandName, logoUrl, reason, ip, device, refId, portalUrl, timestamp }) {
  const eatTime = formatEatTime(timestamp);
  const displayIp = formatDisplayIp(ip);

  return `<!doctype html>
<html>
  <body style="margin:0;padding:24px 12px;background:#09090b;font-family:Arial,Helvetica,sans-serif;color:#f4f4f5;">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">Multiple failed login attempts locked your admin account for 5 minutes (${displayIp}).</div>
    <div style="max-width:480px;margin:0 auto;background:#18181b;border:1px solid #27272a;border-radius:18px;overflow:hidden;">
      <div style="height:4px;background:linear-gradient(90deg,#dc2626,#f87171,#dc2626);"></div>
      <div style="padding:28px 26px;text-align:center;">
        <img src="${logoUrl}" alt="${brandName}" style="width:56px;height:56px;border-radius:12px;object-fit:contain;margin-bottom:10px;" />
        <div>
          <span style="display:inline-block;padding:3px 10px;border-radius:999px;background:#ef44441a;border:1px solid #ef444444;color:#f87171;font-size:10px;font-weight:bold;letter-spacing:1.2px;text-transform:uppercase;">
            Security Lockout Alert
          </span>
        </div>
        <h2 style="margin:12px 0 6px;color:#f87171;font-size:20px;">Account Temporarily Locked</h2>
        <p style="margin:0 0 20px;color:#a1a1aa;font-size:13px;">Too many failed <strong>${reason}</strong> attempts. Login is blocked for <strong>5 minutes</strong>.</p>
        <div style="background:#09090b;border:1px solid #27272a;border-radius:12px;padding:14px 16px;text-align:left;font-size:12px;color:#d4d4d8;margin-bottom:20px;">
          <p style="margin:0 0 6px;"><span style="color:#71717a;">Time:</span> <strong>${eatTime}</strong></p>
          <p style="margin:0 0 6px;"><span style="color:#71717a;">Device:</span> <strong>${device}</strong></p>
          <p style="margin:0 0 6px;"><span style="color:#71717a;">IP Address:</span> <strong style="font-family:monospace;">${displayIp}</strong></p>
          <p style="margin:0;"><span style="color:#71717a;">Reference:</span> <strong style="font-family:monospace;color:#fbbf24;">${refId}</strong></p>
        </div>
        <a href="${portalUrl}" style="display:inline-block;background:#f59e0b;color:#09090b;text-decoration:none;font-weight:bold;font-size:13px;padding:12px 24px;border-radius:10px;margin-bottom:14px;">
          Open Admin Portal &rarr;
        </a>
        <p style="margin:0;color:#a1a1aa;font-size:11px;">If this wasn&apos;t you, review your Audit Logs once unlocked and rotate your password.</p>
      </div>
      <div style="background:#111113;padding:12px 20px;text-align:center;font-size:10px;color:#52525b;">
        ${brandName} • Automated Security System
      </div>
    </div>
  </body>
</html>`;
}

export function buildCancelResetPageHtml({ ok, brandName, message, portalUrl }) {
  const accent = ok ? '#34d399' : '#f59e0b';
  const heading = ok ? 'Reset Code Cancelled' : 'Link Expired or Invalid';
  const icon = ok ? '🛡️' : '⚠️';

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>${heading} — ${brandName}</title>
  </head>
  <body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;background:#09090b;font-family:Arial,Helvetica,sans-serif;color:#f4f4f5;">
    <div style="max-width:420px;width:100%;background:#18181b;border:1px solid #27272a;border-radius:20px;padding:32px;text-align:center;">
      <div style="font-size:40px;margin-bottom:12px;">${icon}</div>
      <h1 style="margin:0 0 10px;font-size:20px;color:${accent};">${heading}</h1>
      <p style="margin:0 0 24px;font-size:13px;line-height:1.5;color:#a1a1aa;">${message}</p>
      <a href="${portalUrl}" style="display:inline-block;background:#f59e0b;color:#09090b;text-decoration:none;font-weight:bold;font-size:13px;padding:12px 22px;border-radius:10px;">
        Return to ${brandName}
      </a>
    </div>
  </body>
</html>`;
}