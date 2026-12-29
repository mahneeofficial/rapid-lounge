import React, { useState, useRef, useEffect } from 'react';
import { supabase } from '../../supabaseClient';

export const PassVerifier: React.FC = () => {
  const [verifyInput, setVerifyInput] = useState('');
  const [scanAlert, setScanAlert] = useState<{
    type: 'success' | 'danger';
    message: string;
  } | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanTimerRef = useRef<number | null>(null);

  const stopCamera = () => {
    if (scanTimerRef.current !== null) {
      window.clearInterval(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  };

  useEffect(() => () => stopCamera(), []);

  const verifyCodeValue = async (rawCode: string) => {
    const query = rawCode.trim().toUpperCase();
    if (!query) return;

    setVerifyInput(query);

    // 1. Check bar/kitchen orders first
    const { data: orderData } = await supabase
      .from('orders')
      .select('*')
      .ilike('ticket_code', query)
      .maybeSingle();

    if (orderData) {
      const statusText = String(orderData.status || '');
      const isUsed = Boolean(orderData.is_redeemed) || statusText.includes('Delivered & Completed');

      if (isUsed) {
        setScanAlert({
          type: 'danger',
          message: `🛑 FRAUD ALERT: Pass ${orderData.ticket_code} was ALREADY REDEEMED by ${orderData.claimed_by || 'Staff'} at ${orderData.delivered_at || 'earlier shift'}! DO NOT SERVE!`,
        });
      } else {
        setScanAlert({
          type: 'success',
          message: `✅ VALID UNUSED ORDER PASS: ${orderData.ticket_code} for ${orderData.customer_name} (${String(orderData.unit_booked || '').split('[')[0]})`,
        });
      }
      return;
    }

    // 2. Check VIP / room / event reservations (by ticket_code, then phone fallback for Kabambe users)
    const { data: resByCode } = await supabase
      .from('reservations')
      .select('*')
      .ilike('ticket_code', query)
      .maybeSingle();

    const reservation =
      resByCode ||
      (
        await supabase
          .from('reservations')
          .select('*')
          .ilike('phone', `%${query.replace(/\D/g, '').slice(-9)}%`)
          .order('id', { ascending: false })
          .limit(1)
          .maybeSingle()
      ).data;

    if (!reservation) {
      setScanAlert({
        type: 'danger',
        message: `🛑 INVALID PASS: Code or phone "${query}" not found in orders or reservations.`,
      });
      return;
    }

    const todayStr = new Date().toISOString().slice(0, 10);
    if (reservation.status === 'Checked-In') {
      setScanAlert({
        type: 'danger',
        message: `🛑 ALREADY CHECKED-IN: ${reservation.ticket_code} (${reservation.customer_name}) was already admitted! Check wristband / UV stamp — DO NOT ADMIT TWICE!`,
      });
    } else if (reservation.date && reservation.date < todayStr) {
      setScanAlert({
        type: 'danger',
        message: `🛑 EXPIRED PASS: ${reservation.ticket_code} (${reservation.customer_name}) was for ${reservation.date}.`,
      });
    } else {
      setScanAlert({
        type: 'success',
        message: `✅ VALID RESERVATION / ENTRY PASS: ${reservation.ticket_code} for ${reservation.customer_name} (${reservation.unit_booked}) • Issue wristband / UV stamp at gate.`,
      });
    }
  };

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    await verifyCodeValue(verifyInput);
  };

  const handleStartCameraScan = async () => {
    if (cameraOpen) {
      stopCamera();
      return;
    }

    const hasBarcodeDetector = typeof window !== 'undefined' && 'BarcodeDetector' in window;
    if (!navigator.mediaDevices?.getUserMedia) {
      setScanAlert({
        type: 'danger',
        message: 'Camera access is not available on this device/browser. Please type the pass code manually.',
      });
      return;
    }

    if (!hasBarcodeDetector) {
      setScanAlert({
        type: 'danger',
        message: 'Live QR scanning is not supported in this browser (works best in Chrome/Edge on Android). Please type or paste the code.',
      });
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setCameraOpen(true);

      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 80);

      const Detector = (window as unknown as {
        BarcodeDetector: new (opts: { formats: string[] }) => {
          detect: (src: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>>;
        };
      }).BarcodeDetector;
      const detector = new Detector({ formats: ['qr_code', 'code_128', 'ean_13'] });

      scanTimerRef.current = window.setInterval(async () => {
        if (!videoRef.current || videoRef.current.readyState < 2) return;
        try {
          const codes = await detector.detect(videoRef.current);
          const raw = codes?.[0]?.rawValue?.trim();
          if (raw) {
            stopCamera();
            await verifyCodeValue(raw);
          }
        } catch {
          // Ignore single-frame detection errors
        }
      }, 350);
    } catch {
      stopCamera();
      setScanAlert({
        type: 'danger',
        message: 'Camera permission was denied. Allow camera access or type the pass code manually.',
      });
    }
  };

  return (
    <div className="bg-zinc-900 border border-zinc-800 p-4 rounded-2xl space-y-3">
      <div className="flex justify-between items-center">
        <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider">
          🔍 LIVE PASS RE-USE VERIFIER
        </h4>
        {cameraOpen && (
          <button
            type="button"
            onClick={stopCamera}
            className="text-[10px] font-bold text-red-400 hover:text-red-300"
          >
            ✕ Stop Camera
          </button>
        )}
      </div>

      <form onSubmit={handleVerifyCode} className="flex gap-2">
        <input
          type="text"
          placeholder="Pass code (RL-BAR / RL-VIP) or phone..."
          value={verifyInput}
          onChange={(e) => setVerifyInput(e.target.value)}
          className="flex-1 bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500 font-mono"
        />
        <button
          type="button"
          onClick={handleStartCameraScan}
          className={`px-3 py-2 rounded-xl text-xs font-bold border transition whitespace-nowrap ${
            cameraOpen
              ? 'bg-red-500/20 text-red-400 border-red-500/40'
              : 'bg-zinc-950 hover:bg-zinc-800 text-zinc-200 border-zinc-700'
          }`}
          title="Scan QR code with camera"
        >
          📷 {cameraOpen ? 'Close' : 'Scan'}
        </button>
        <button
          type="submit"
          className="bg-amber-500 hover:bg-amber-600 text-black font-bold px-4 py-2 rounded-xl text-xs whitespace-nowrap transition"
        >
          Verify Pass Code
        </button>
      </form>

      {cameraOpen && (
        <div className="rounded-2xl overflow-hidden border border-amber-500/40 bg-black aspect-video max-h-60 mx-auto relative">
          <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
          <div className="absolute inset-0 border-2 border-amber-400/50 m-6 rounded-xl pointer-events-none" />
          <span className="absolute bottom-2 left-1/2 -translate-x-1/2 text-[10px] font-mono bg-black/75 text-amber-400 px-3 py-1 rounded-full">
            Point camera at guest QR pass...
          </span>
        </div>
      )}

      {scanAlert && (
        <div
          className={`p-3 rounded-xl text-xs font-bold flex items-center gap-2 ${
            scanAlert.type === 'danger'
              ? 'bg-red-500/20 text-red-400 border border-red-500/40 animate-pulse'
              : 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
          }`}
        >
          {scanAlert.message}
        </div>
      )}
    </div>
  );
};