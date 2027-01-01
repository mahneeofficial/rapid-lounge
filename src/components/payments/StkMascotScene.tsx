import React from 'react';
import type { StkErrorKind } from './stkErrorClassifier';

interface StkMascotSceneProps {
  status: 'waiting' | 'success' | 'failed';
  mode: 'chase' | 'buddies' | 'shapeshift';
  isUrgent: boolean;
  speed: string;
  errorKind: StkErrorKind;
}

export const StkMascotScene: React.FC<StkMascotSceneProps> = ({
  status,
  mode,
  isUrgent,
  speed,
  errorKind,
}) => {
  if (status === 'success') {
    return (
      <svg
        viewBox="0 0 240 120"
        className="w-56 h-28 relative z-10 rl-anim"
        style={{ animation: 'rl-pop 0.65s ease-out forwards' }}
      >
        <circle cx="120" cy="60" r="34" fill="#10b981" fillOpacity="0.2" stroke="#10b981" strokeWidth="3" />
        <path
          d="M104 60 L115 71 L138 47"
          fill="none"
          stroke="#10b981"
          strokeWidth="6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="84" cy="28" r="3.5" fill="#f59e0b" />
        <circle cx="156" cy="28" r="3.5" fill="#10b981" />
        <circle cx="92" cy="96" r="2.8" fill="#fef3c7" />
        <circle cx="150" cy="94" r="2.8" fill="#f59e0b" />

        <g className="rl-anim" style={{ animation: 'rl-jump 0.55s ease-in-out infinite' }}>
          <circle cx="52" cy="62" r="14" fill="#f59e0b" />
          <circle cx="48" cy="59" r="2" fill="#09090b" />
          <circle cx="56" cy="59" r="2" fill="#09090b" />
          <path d="M46 66 Q52 72 58 66" fill="none" stroke="#09090b" strokeWidth="2.2" strokeLinecap="round" />
        </g>

        <g className="rl-anim" style={{ animation: 'rl-jump 0.55s ease-in-out infinite 0.15s' }}>
          <circle cx="188" cy="62" r="14" fill="#10b981" />
          <circle cx="184" cy="59" r="2" fill="#09090b" />
          <circle cx="192" cy="59" r="2" fill="#09090b" />
          <path d="M182 66 Q188 72 194 66" fill="none" stroke="#09090b" strokeWidth="2.2" strokeLinecap="round" />
        </g>
      </svg>
    );
  }

  if (status === 'failed') {
    const strokeColor =
      errorKind === 'wrong_pin'
        ? '#ef4444'
        : errorKind === 'invalid_phone'
        ? '#38bdf8'
        : errorKind === 'offline'
        ? '#a855f7'
        : errorKind === 'insufficient'
        ? '#fb923c'
        : errorKind === 'cancelled'
        ? '#a1a1aa'
        : '#f59e0b';

    return (
      <svg viewBox="0 0 240 120" className="w-56 h-28 relative z-10">
        {/* Center icon changes for every error kind */}
        {errorKind === 'timeout' ? (
          <g className="rl-anim" style={{ transformOrigin: '120px 62px', animation: 'rl-bob 1.8s ease-in-out infinite' }}>
            <circle cx="120" cy="62" r="24" fill="#18181b" stroke={strokeColor} strokeWidth="3" />
            <line x1="120" y1="62" x2="120" y2="48" stroke={strokeColor} strokeWidth="3" strokeLinecap="round" />
            <line x1="120" y1="62" x2="132" y2="66" stroke={strokeColor} strokeWidth="3" strokeLinecap="round" />
            <text x="150" y="36" fontSize="11" fontWeight="900" fill="#f59e0b">Z</text>
            <text x="159" y="28" fontSize="9" fontWeight="900" fill="#f59e0b" opacity="0.7">z</text>
          </g>
        ) : errorKind === 'insufficient' ? (
          <g className="rl-anim" style={{ transformOrigin: '120px 62px', animation: 'rl-shake 0.9s ease-in-out infinite' }}>
            <rect x="94" y="42" width="52" height="38" rx="8" fill="#18181b" stroke={strokeColor} strokeWidth="3" />
            <circle cx="120" cy="61" r="7" fill="none" stroke={strokeColor} strokeWidth="2" strokeDasharray="3 2" />
            <text x="120" y="64" textAnchor="middle" fontSize="8" fontWeight="900" fill={strokeColor}>0</text>
          </g>
        ) : errorKind === 'wrong_pin' ? (
          <g className="rl-anim" style={{ transformOrigin: '120px 62px', animation: 'rl-shake 0.35s ease-in-out infinite' }}>
            <path d="M108 54 V46 A12 12 0 0 1 132 46 V54" fill="none" stroke={strokeColor} strokeWidth="3.5" />
            <rect x="100" y="54" width="40" height="30" rx="6" fill="#18181b" stroke={strokeColor} strokeWidth="3" />
            <circle cx="120" cy="68" r="3.5" fill={strokeColor} />
          </g>
        ) : errorKind === 'invalid_phone' ? (
          <g className="rl-anim" style={{ animation: 'rl-bob 1s ease-in-out infinite' }}>
            <rect x="98" y="34" width="44" height="58" rx="8" fill="#18181b" stroke={strokeColor} strokeWidth="2.5" />
            <text x="120" y="70" textAnchor="middle" fontSize="22" fontWeight="900" fill={strokeColor}>?</text>
          </g>
        ) : errorKind === 'offline' ? (
          <g className="rl-anim" style={{ animation: 'rl-blink 1.2s ease-in-out infinite' }}>
            <rect x="100" y="72" width="7" height="14" rx="2" fill={strokeColor} />
            <rect x="112" y="62" width="7" height="24" rx="2" fill={strokeColor} opacity="0.4" />
            <rect x="124" y="52" width="7" height="34" rx="2" fill="#27272a" />
            <line x1="96" y1="42" x2="142" y2="86" stroke="#ef4444" strokeWidth="3" strokeLinecap="round" />
          </g>
        ) : (
          <g>
            <rect x="98" y="34" width="44" height="58" rx="8" fill="#18181b" stroke={strokeColor} strokeWidth="2.5" />
            <line x1="112" y1="54" x2="128" y2="70" stroke={strokeColor} strokeWidth="3" strokeLinecap="round" />
            <line x1="128" y1="54" x2="112" y2="70" stroke={strokeColor} strokeWidth="3" strokeLinecap="round" />
          </g>
        )}

        {/* Babu reaction */}
        <g
          className="rl-anim"
          style={{
            transformOrigin: '54px 64px',
            animation:
              errorKind === 'cancelled'
                ? 'rl-shrug 1.2s ease-in-out infinite'
                : errorKind === 'wrong_pin'
                ? 'rl-shake 0.6s ease-in-out infinite'
                : undefined,
          }}
        >
          <circle cx="54" cy="64" r="14" fill="#f59e0b" opacity="0.9" />
          <circle cx="50" cy="61" r="2" fill="#09090b" />
          <circle cx="58" cy="61" r="2" fill="#09090b" />
          <path
            d={errorKind === 'cancelled' ? 'M48 68 Q54 70 60 68' : 'M48 70 Q54 66 60 70'}
            fill="none"
            stroke="#09090b"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </g>

        {/* Kofi reaction */}
        <g
          className="rl-anim"
          style={{
            transformOrigin: '186px 64px',
            animation: errorKind === 'insufficient' ? 'rl-bob 1.1s ease-in-out infinite' : undefined,
          }}
        >
          <circle cx="186" cy="64" r="14" fill="#10b981" opacity="0.75" />
          <circle cx="182" cy="61" r="2" fill="#09090b" />
          <circle cx="190" cy="61" r="2" fill="#09090b" />
          <path d="M180 70 Q186 65 192 70" fill="none" stroke="#09090b" strokeWidth="2" strokeLinecap="round" />
        </g>
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 260 130" className="w-64 h-32 relative z-10">
      <g className="rl-anim" style={{ animation: `rl-bob ${speed} ease-in-out infinite` }}>
        <circle cx="48" cy="66" r="16" fill="#f59e0b" />
        <circle cx="43" cy="62" r="2.2" fill="#09090b" />
        <circle cx="53" cy="62" r="2.2" fill="#09090b" />
        <path d="M41 70 Q48 76 55 70" fill="none" stroke="#09090b" strokeWidth="2.2" strokeLinecap="round" />
        {mode === 'chase' && (
          <g transform="translate(64,44)">
            <rect x="0" y="0" width="24" height="14" rx="4" fill="#10b981" />
            <text x="12" y="10" textAnchor="middle" fontSize="7" fontWeight="900" fill="#09090b">
              PIN!
            </text>
          </g>
        )}
        <text x="48" y="96" textAnchor="middle" fontSize="8" fill="#a1a1aa" fontFamily="monospace">
          Babu
        </text>
      </g>

      <g
        className="rl-anim"
        style={{
          transformOrigin: '130px 64px',
          animation: mode === 'buddies' ? `rl-shake ${speed} ease-in-out infinite` : undefined,
        }}
      >
        <rect x="108" y="30" width="44" height="68" rx="9" fill="#09090b" stroke="#10b981" strokeWidth="3" />
        <circle cx="130" cy="87" r="3" fill="#10b981" />
        <circle cx="122" cy="56" r="2.4" fill="#10b981" />
        <circle cx="138" cy="56" r="2.4" fill="#10b981" />
        <path d="M121 66 Q130 74 139 66" fill="none" stroke="#10b981" strokeWidth="2.4" strokeLinecap="round" />
      </g>

      <g
        className="rl-anim"
        style={{
          transformOrigin: '130px 64px',
          animation:
            mode === 'shapeshift'
              ? `rl-orbit ${speed} linear infinite`
              : `rl-zip ${speed} ease-in-out infinite`,
        }}
      >
        <circle cx="130" cy="64" r="10" fill="#f59e0b" stroke="#fef3c7" strokeWidth="1.5" />
        <text x="130" y="67" textAnchor="middle" fontSize="6.5" fontWeight="900" fill="#09090b">
          KSh
        </text>
      </g>

      <g className="rl-anim" style={{ animation: `rl-bob ${speed} ease-in-out infinite 0.25s` }}>
        <circle cx="212" cy="66" r="16" fill="#10b981" />
        <circle cx="207" cy="62" r="2.2" fill="#09090b" />
        <circle cx="217" cy="62" r="2.2" fill="#09090b" />
        <path d="M206 71 Q212 69 218 71" fill="none" stroke="#09090b" strokeWidth="2.2" strokeLinecap="round" />
        <text x="212" y="96" textAnchor="middle" fontSize="8" fill="#a1a1aa" fontFamily="monospace">
          Kofi
        </text>
      </g>

      {isUrgent && <circle cx="156" cy="36" r="4" fill="#f59e0b" opacity="0.9" />}
    </svg>
  );
};