import React, { useEffect, useState } from 'react';

interface QrGeneratorSectionProps {
  units: any[];
}

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000').replace(/\/$/, '');

export const QrGeneratorSection: React.FC<QrGeneratorSectionProps> = ({ units }) => {
  const [selectedTableCode, setSelectedTableCode] = useState('VIP-A1');
  const [customTableCode, setCustomTableCode] = useState('');
  const [signedUrl, setSignedUrl] = useState('');
  const [signing, setSigning] = useState(false);

  const activeQrCode = (customTableCode.trim() || selectedTableCode || 'VIP-A1').toUpperCase();
  const fallbackLink = `${window.location.origin}/?table=${encodeURIComponent(activeQrCode)}`;
  const menuLink = signedUrl || fallbackLink;
  const qrImageUrl = `https://api.qrserver.com/v1/create-qr-code/?size=300x300&margin=12&data=${encodeURIComponent(
    menuLink
  )}`;

  useEffect(() => {
    let active = true;
    setSigning(true);
    setSignedUrl('');
    fetch(`${API_BASE_URL}/api/qr/sign`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tableCode: activeQrCode }),
    })
      .then((res) => res.json())
      .then((data) => {
        if (active && data?.ok && data?.url) setSignedUrl(data.url);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setSigning(false);
      });
    return () => {
      active = false;
    };
  }, [activeQrCode]);

  return (
    <div className="bg-zinc-950 border border-zinc-800 p-6 rounded-2xl grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
      <div className="space-y-4 text-xs">
        <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider">
          Printable Table Tent QR Generator
        </h4>
        <p className="text-zinc-400">
          Select a table or type a custom code to generate a signed QR linking straight to your digital menu and Call Waiter button.
        </p>

        <div className="space-y-2">
          <label className="text-[10px] font-mono text-zinc-400 uppercase">Choose Unit</label>
          <select
            value={selectedTableCode}
            onChange={(e) => {
              setSelectedTableCode(e.target.value);
              setCustomTableCode('');
            }}
            className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-white"
          >
            {units.length > 0 ? (
              units.map((u) => (
                <option key={u.unit_id} value={u.unit_id}>
                  {u.unit_id} - {u.name}
                </option>
              ))
            ) : (
              <>
                <option value="VIP-A1">VIP-A1</option>
                <option value="DJ-01">DJ-01</option>
                <option value="MAIN-04">MAIN-04</option>
              </>
            )}
          </select>
        </div>

        <div className="space-y-2">
          <label className="text-[10px] font-mono text-zinc-400 uppercase">
            Or Custom Table Code
          </label>
          <input
            type="text"
            placeholder="e.g. GARDEN-07"
            value={customTableCode}
            onChange={(e) => setCustomTableCode(e.target.value)}
            className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-white font-mono"
          />
        </div>

        <p className="text-[10px] font-mono text-zinc-400">
          Security:{' '}
          {signing ? (
            <span className="text-amber-400">Signing QR link...</span>
          ) : signedUrl ? (
            <span className="text-emerald-400 font-bold">HMAC Signed ✓</span>
          ) : (
            <span className="text-zinc-500">Unsigned fallback</span>
          )}
        </p>

        <div className="flex flex-wrap gap-2 pt-1">
          <a
            href={qrImageUrl}
            download={`RapidLounge_QR_${activeQrCode}.png`}
            target="_blank"
            rel="noopener noreferrer"
            className="bg-amber-500 hover:bg-amber-600 text-black font-bold px-4 py-2.5 rounded-xl"
          >
            Open / Save QR PNG
          </a>
          <button
            onClick={() => window.print()}
            className="bg-zinc-800 hover:bg-zinc-700 text-white font-bold px-4 py-2.5 rounded-xl"
          >
            Print Page
          </button>
        </div>
      </div>

      <div className="bg-white text-black p-6 rounded-3xl flex flex-col items-center text-center space-y-2 shadow-xl">
        <p className="font-serif font-black text-base tracking-wide">RAPID LOUNGE VOI</p>
        <p className="text-[10px] font-mono uppercase tracking-widest text-zinc-600">
          Scan to Order &amp; Pay via M-Pesa
        </p>
        <img src={qrImageUrl} alt={`QR for ${activeQrCode}`} className="w-48 h-48 rounded-xl" />
        <p className="font-mono font-black text-lg bg-black text-amber-400 px-4 py-1 rounded-full">
          TABLE: {activeQrCode}
        </p>
      </div>
    </div>
  );
};