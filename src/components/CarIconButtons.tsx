import React from 'react';
import type { CarSilhouetteId } from '../data/cars';

type CamPresetIconId = 'front' | 'side' | 'rear' | 'top' | 'wheel' | 'interior';

/* ============================================================================
   PER-CAR DETAILED SILHOUETTE PATHS
   - 'amggtbs': Mercedes-AMG GT Black Series (long hood, low coupe, tall swan-neck rear GT wing)
   - 'a7':      Audi A7 Sportback (4-door sleek fastback, sharp crease, smooth wingless tail)
   ============================================================================ */

const SIDE_SHAPES: Record<
  CarSilhouetteId,
  {
    body: string;
    glass: string;
    creases: string[];
    wing?: string;
    wheelL: number;
    wheelR: number;
    wheelY: number;
    wheelRds: number;
    roofHighlight: string;
    headlight: string;
    taillight: string;
    doorLine?: string;
  }
> = {
  amggtbs: {
    // Faces RIGHT (front nose on right x~152, tall GT wing on left x~8)
    body: 'M14 39 L16 32 C19 28 28 26 40 24 C50 15 64 11 82 11 C96 11 106 16 114 21 C128 22 141 25 148 31 C152 34 152 38 148 40 L132 41 A11 11 0 0 0 110 41 L52 41 A11 11 0 0 0 30 41 L16 41 Z',
    glass: 'M46 23 C54 15 67 12.5 81 12.8 C92 13 101 16.5 107 21.5 C95 23.2 66 23.8 46 23 Z',
    creases: [
      'M58 31 C76 29 94 29 109 32',
      'M108 24 L117 25',
      'M126 25 L133 27',
    ],
    wing: 'M7 16 L24 14 L25 17 L10 20 Z M16 18 L18 28 L22 27 L20 17 Z',
    wheelL: 41,
    wheelR: 121,
    wheelY: 40.5,
    wheelRds: 9.2,
    roofHighlight: 'M48 19 C60 12 78 10.5 97 14.5',
    headlight: 'M139 28 L149 30 L146 33 L137 31 Z',
    taillight: 'M16 29 L26 28 L24 31 L16 32 Z',
  },
  a7: {
    // Faces RIGHT (4-door Audi A7 Sportback — longer wheelbase, sloping fastback tail, NO GT wing)
    body: 'M8 39 L10 31 C13 26 22 23 36 22 C48 13 65 10 86 10.5 C101 11 111 15 119 21 C132 22 144 25 151 30 C154 33 154 38 150 40 L134 41 A11 11 0 0 0 112 41 L48 41 A11 11 0 0 0 26 41 L12 41 Z',
    glass: 'M42 21.5 C52 13.5 68 11.8 85 12 C98 12.2 108 16 113 21.2 C99 22.8 64 23 42 21.5 Z',
    creases: [
      'M24 28 C58 26.5 104 26.5 142 29',
      'M52 34 L106 34',
    ],
    doorLine: 'M74 12.5 L72 39 M48 22 L47 35',
    wheelL: 37,
    wheelR: 123,
    wheelY: 40.5,
    wheelRds: 9.2,
    roofHighlight: 'M44 18 C60 10.8 86 9.8 107 14.5',
    headlight: 'M137 28 L150 30 L147 33 L135 31 Z',
    taillight: 'M10 28 L24 28 L22 30.5 L10 31 Z',
  },
};

function getSideTransform(face: 'left' | 'right'): string | undefined {
  return face === 'left' ? 'scale(-1,1) translate(-160,0)' : undefined;
}

/**
 * Reusable detailed side-profile SVG body renderer matching the exact vehicle.
 */
const DetailedSideCar: React.FC<{
  silhouette: CarSilhouetteId;
  fill: string;
  stroke: string;
  strokeWidth?: number;
  face?: 'left' | 'right';
  glow?: boolean;
  glossy?: boolean;
  activeCheck?: boolean;
  darkGlass?: boolean;
}> = ({
  silhouette,
  fill,
  stroke,
  strokeWidth = 1.4,
  face = 'right',
  glossy = true,
  activeCheck = false,
  darkGlass = true,
}) => {
  const s = SIDE_SHAPES[silhouette];
  const uid = React.useId().replace(/:/g, '');
  return (
    <g transform={getSideTransform(face)}>
      <defs>
        <linearGradient id={`sh-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffffff" stopOpacity={glossy ? 0.36 : 0.14} />
          <stop offset="45%" stopColor="#ffffff" stopOpacity="0.03" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0.45" />
        </linearGradient>
      </defs>

      {s.wing && (
        <path d={s.wing} fill={fill} stroke={stroke} strokeWidth={Math.max(1, strokeWidth * 0.8)} strokeLinejoin="round" />
      )}

      {/* Main sculpted body */}
      <path d={s.body} fill={fill} stroke={stroke} strokeWidth={strokeWidth} strokeLinejoin="round" />
      {/* Glossy volumetric top-to-bottom shading */}
      {glossy && <path d={s.body} fill={`url(#sh-${uid})`} pointerEvents="none" />}

      {/* Cabin greenhouse */}
      <path
        d={s.glass}
        fill={darkGlass ? 'rgba(9,11,15,0.86)' : 'rgba(255,255,255,0.12)'}
        stroke={stroke}
        strokeOpacity="0.5"
        strokeWidth="0.9"
      />
      {/* Roofline crisp metallic highlight */}
      <path d={s.roofHighlight} fill="none" stroke="rgba(255,255,255,0.68)" strokeWidth="1.2" strokeLinecap="round" />

      {/* Body creases & door lines */}
      {s.creases.map((d, i) => (
        <path key={i} d={d} fill="none" stroke="rgba(255,255,255,0.34)" strokeWidth="0.9" strokeLinecap="round" />
      ))}
      {s.doorLine && (
        <path d={s.doorLine} fill="none" stroke="rgba(0,0,0,0.45)" strokeWidth="0.9" />
      )}

      {/* Headlight & Taillight accents */}
      <path d={s.headlight} fill="rgba(240,248,255,0.85)" />
      <path d={s.taillight} fill="rgba(235,50,55,0.82)" />

      {/* Detailed Alloy Wheels */}
      {[s.wheelL, s.wheelR].map((cx) => (
        <g key={cx}>
          <circle cx={cx} cy={s.wheelY} r={s.wheelRds} fill="#0c0e12" stroke="rgba(255,255,255,0.52)" strokeWidth="1.6" />
          <circle cx={cx} cy={s.wheelY} r={s.wheelRds * 0.62} fill="none" stroke={stroke} strokeOpacity="0.65" strokeWidth="1.1" />
          <circle cx={cx} cy={s.wheelY} r={s.wheelRds * 0.24} fill="rgba(255,255,255,0.75)" />
          {[0, 60, 120].map((deg) => (
            <line
              key={deg}
              x1={cx - Math.cos((deg * Math.PI) / 180) * (s.wheelRds * 0.62)}
              y1={s.wheelY - Math.sin((deg * Math.PI) / 180) * (s.wheelRds * 0.62)}
              x2={cx + Math.cos((deg * Math.PI) / 180) * (s.wheelRds * 0.62)}
              y2={s.wheelY + Math.sin((deg * Math.PI) / 180) * (s.wheelRds * 0.62)}
              stroke="rgba(255,255,255,0.42)"
              strokeWidth="1"
            />
          ))}
        </g>
      ))}

      {activeCheck && (
        <path
          d="M72 28 L79 34 L94 20"
          fill="none"
          stroke="#ffffff"
          strokeWidth="4.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          style={{ filter: 'drop-shadow(0 1px 4px rgba(0,0,0,0.85))' }}
        />
      )}
    </g>
  );
};

/* ============================================================================
   1. MINIATURE CAR-SHAPED COLOR SWATCHES (matches active car!)
   ============================================================================ */
export const MiniCarSwatch: React.FC<{
  silhouette: CarSilhouetteId;
  color: string;
  active: boolean;
  title: string;
  snapshotUrl?: string | null;
  onClick: () => void;
}> = ({ silhouette, color, active, title, snapshotUrl, onClick }) => (
  <button
    type="button"
    title={title}
    aria-label={title}
    onClick={onClick}
    style={{
      position: 'relative',
      height: 42,
      width: '100%',
      borderRadius: 9,
      overflow: 'hidden',
      background: snapshotUrl ? '#13151b' : active ? 'rgba(255,255,255,0.07)' : 'transparent',
      border: active ? `1.5px solid var(--amber-bright)` : '1px solid rgba(255,255,255,0.12)',
      boxShadow: active ? `0 0 14px ${color}99` : 'none',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: snapshotUrl ? 0 : '2px 2px',
      transition: 'transform 0.16s ease, border-color 0.16s ease, box-shadow 0.16s ease',
    }}
  >
    {snapshotUrl ? (
      <>
        <img
          src={snapshotUrl}
          alt={title}
          draggable={false}
          style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
        />
        {active && (
          <div
            style={{
              position: 'absolute',
              top: 2,
              right: 2,
              width: 11,
              height: 11,
              borderRadius: '50%',
              background: color,
              border: '1.5px solid #fff',
              boxShadow: '0 1px 4px rgba(0,0,0,0.8)',
            }}
          />
        )}
      </>
    ) : (
      <svg viewBox="0 0 160 54" style={{ width: '100%', height: '100%', overflow: 'visible' }}>
        <DetailedSideCar
          silhouette={silhouette}
          fill={color}
          stroke={active ? '#ffffff' : 'rgba(255,255,255,0.34)'}
          strokeWidth={active ? 2.2 : 1.3}
          activeCheck={active}
        />
      </svg>
    )}
  </button>
);

/* ============================================================================
   2. TINY VERSUS BAR-TIP CAR (matches each car, faces INWARD toward VS hub!)
   ============================================================================ */
export const BarTipCar: React.FC<{
  silhouette: CarSilhouetteId;
  color: string;
  face: 'left' | 'right';
}> = ({ silhouette, color, face }) => (
  <svg
    viewBox="0 0 160 54"
    width={38}
    height={14}
    style={{
      filter: `drop-shadow(0 0 6px ${color}cc)`,
      flexShrink: 0,
      display: 'block',
    }}
  >
    <DetailedSideCar
      silhouette={silhouette}
      fill={color}
      stroke="#f4f1ea"
      strokeWidth={1.6}
      face={face}
      glossy
    />
  </svg>
);

/* ============================================================================
   3. DETAILED CAMERA PRESET BUTTONS (label BELOW icon, matching Image 3!)
   ============================================================================ */
const PresetIllustration: React.FC<{
  silhouette: CarSilhouetteId;
  presetId: CamPresetIconId;
  active: boolean;
}> = ({ silhouette, presetId, active }) => {
  const isAmg = silhouette === 'amggtbs';
  const uid = React.useId().replace(/:/g, '');
  const stroke = active ? 'var(--amber-bright)' : 'rgba(215,220,228,0.62)';
  const baseFill = active ? `url(#pf-active-${uid})` : `url(#pf-idle-${uid})`;

  const sharedDefs = (
    <defs>
      <linearGradient id={`pf-active-${uid}`} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="var(--amber-bright)" />
        <stop offset="55%" stopColor="var(--amber)" />
        <stop offset="100%" stopColor="var(--amber-deep)" />
      </linearGradient>
      <linearGradient id={`pf-idle-${uid}`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#6c727e" />
        <stop offset="48%" stopColor="#353942" />
        <stop offset="100%" stopColor="#181b21" />
      </linearGradient>
    </defs>
  );

  if (presetId === 'side') {
    return (
      <svg viewBox="0 0 160 54" style={{ width: '100%', height: 42 }}>
        {sharedDefs}
        <DetailedSideCar
          silhouette={silhouette}
          fill={baseFill}
          stroke={active ? '#fff5dc' : stroke}
          strokeWidth={active ? 2 : 1.5}
        />
      </svg>
    );
  }

  if (presetId === 'front') {
    return (
      <svg viewBox="0 0 140 60" style={{ width: '100%', height: 42 }}>
        {sharedDefs}
        {/* Optional rear GT wing peeking above AMG roof */}
        {isAmg && (
          <path d="M38 10 L102 10 L106 14 L34 14 Z" fill={baseFill} stroke={stroke} strokeWidth="1.2" />
        )}
        {/* Body front view */}
        <path
          d={
            isAmg
              ? 'M18 44 L16 33 C18 26 26 22 36 20 L48 11 C57 9 83 9 92 11 L104 20 C114 22 122 26 124 33 L122 44 L118 52 L102 52 L99 46 L41 46 L38 52 L22 52 Z'
              : 'M16 44 L16 32 C19 25 27 21 38 19 L49 10 C59 8 81 8 91 10 L102 19 C113 21 121 25 124 32 L124 44 L120 52 L104 52 L101 46 L39 46 L36 52 L20 52 Z'
          }
          fill={baseFill}
          stroke={stroke}
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        {/* Windshield */}
        <path d="M40 21 L51 12 C60 10.5 80 10.5 89 12 L100 21 Z" fill="rgba(8,10,14,0.85)" stroke={stroke} strokeWidth="0.9" />
        {/* Headlights */}
        <path d="M22 29 L38 30 L34 34 L21 33 Z" fill="rgba(235,246,255,0.88)" />
        <path d="M118 29 L102 30 L106 34 L119 33 Z" fill="rgba(235,246,255,0.88)" />
        {/* Brand-specific Grille! */}
        {isAmg ? (
          <>
            <path d="M46 31 L94 31 L99 42 L41 42 Z" fill="#0c0e12" stroke={stroke} strokeWidth="1.2" />
            {[54, 62, 70, 78, 86].map((x) => (
              <line key={x} x1={x} y1="32" x2={x} y2="41" stroke="rgba(255,255,255,0.52)" strokeWidth="1.3" />
            ))}
            <circle cx="70" cy="36.5" r="4.2" fill="#181b21" stroke="#f4f1ea" strokeWidth="1.2" />
          </>
        ) : (
          <>
            {/* Audi Singleframe Hexagonal Grille + 4 Rings */}
            <path d="M43 29 L97 29 L104 37 L96 44 L44 44 L36 37 Z" fill="#0c0e12" stroke={stroke} strokeWidth="1.2" />
            <line x1="41" y1="34" x2="99" y2="34" stroke="rgba(255,255,255,0.28)" strokeWidth="0.9" />
            <line x1="40" y1="38" x2="100" y2="38" stroke="rgba(255,255,255,0.28)" strokeWidth="0.9" />
            {[61, 67, 73, 79].map((cx) => (
              <circle key={cx} cx={cx} cy="32.5" r="3" fill="none" stroke="#f4f1ea" strokeWidth="1" />
            ))}
          </>
        )}
      </svg>
    );
  }

  if (presetId === 'rear') {
    return (
      <svg viewBox="0 0 140 60" style={{ width: '100%', height: 42 }}>
        {sharedDefs}
        {/* Tall swan-neck wing ONLY on AMG GT */}
        {isAmg && (
          <>
            <path d="M24 10 C48 8 92 8 116 10 L114 15 L26 15 Z" fill={baseFill} stroke={stroke} strokeWidth="1.4" />
            <line x1="46" y1="15" x2="46" y2="25" stroke={stroke} strokeWidth="2.4" />
            <line x1="94" y1="15" x2="94" y2="25" stroke={stroke} strokeWidth="2.4" />
          </>
        )}
        {/* Wide rear body */}
        <path
          d={
            isAmg
              ? 'M18 44 L19 32 C22 25 32 22 44 20 L52 14 C60 12 80 12 88 14 L96 20 C108 22 118 25 121 32 L122 44 L118 52 L102 52 L99 46 L41 46 L38 52 L22 52 Z'
              : 'M16 44 L18 31 C21 24 31 20 44 19 L54 11 C62 9 78 9 86 11 L96 19 C109 20 119 24 122 31 L124 44 L120 52 L104 52 L101 46 L39 46 L36 52 L20 52 Z'
          }
          fill={baseFill}
          stroke={stroke}
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        {/* Rear glass */}
        <path d="M44 21 L54 13 C62 12 78 12 86 13 L96 21 Z" fill="rgba(8,10,14,0.85)" stroke={stroke} strokeWidth="0.9" />
        {/* Brand-specific Taillights */}
        {isAmg ? (
          <>
            <path d="M24 29 L46 30 L44 33 L24 32 Z" fill="rgba(255,58,64,0.88)" />
            <path d="M116 29 L94 30 L96 33 L116 32 Z" fill="rgba(255,58,64,0.88)" />
            {/* Quad Exhaust */}
            {[46, 54, 86, 94].map((x) => (
              <circle key={x} cx={x} cy="43" r="2.8" fill="#0b0d10" stroke="rgba(255,255,255,0.58)" strokeWidth="1" />
            ))}
          </>
        ) : (
          <>
            {/* Audi A7 Continuous Full-Width LED Lightbar */}
            <rect x="22" y="29" width="96" height="3.2" rx="1.6" fill="rgba(255,58,64,0.9)" />
            <rect x="44" y="40" width="16" height="4.5" rx="1.5" fill="#0b0d10" stroke="rgba(255,255,255,0.45)" strokeWidth="0.9" />
            <rect x="80" y="40" width="16" height="4.5" rx="1.5" fill="#0b0d10" stroke="rgba(255,255,255,0.45)" strokeWidth="0.9" />
          </>
        )}
      </svg>
    );
  }

  if (presetId === 'top') {
    return (
      <svg viewBox="0 0 150 60" style={{ width: '100%', height: 42 }}>
        {sharedDefs}
        {/* Overhead car body (front pointing RIGHT) */}
        <path
          d={
            isAmg
              ? 'M12 18 C14 11 26 9 48 9 L106 9 C126 10 138 16 140 30 C138 44 126 50 106 51 L48 51 C26 51 14 49 12 42 Z'
              : 'M10 19 C14 11 28 9 50 9 L112 9 C130 10 140 17 142 30 C140 43 130 50 112 51 L50 51 C28 51 14 49 10 41 Z'
          }
          fill={baseFill}
          stroke={stroke}
          strokeWidth="1.6"
        />
        {/* Windshield & Roof glass */}
        <path
          d={
            isAmg
              ? 'M42 16 C56 14 78 14 96 17 L96 43 C78 46 56 46 42 44 Z'
              : 'M34 15 C54 13.5 82 13.5 104 17 L104 43 C82 46.5 54 46.5 34 45 Z'
          }
          fill="rgba(10,12,16,0.82)"
          stroke={stroke}
          strokeWidth="1"
        />
        {/* Hood vents on AMG GT vs smooth hood lines on A7 */}
        {isAmg ? (
          <>
            <rect x="108" y="16" width="16" height="6" rx="2" fill="#0d0f13" opacity="0.7" />
            <rect x="108" y="38" width="16" height="6" rx="2" fill="#0d0f13" opacity="0.7" />
            <rect x="10" y="13" width="6" height="34" rx="2" fill={baseFill} stroke={stroke} strokeWidth="1.2" />
          </>
        ) : (
          <>
            <line x1="108" y1="20" x2="134" y2="24" stroke="rgba(255,255,255,0.34)" strokeWidth="1" />
            <line x1="108" y1="40" x2="134" y2="36" stroke="rgba(255,255,255,0.34)" strokeWidth="1" />
          </>
        )}
      </svg>
    );
  }

  if (presetId === 'wheel') {
    return (
      <svg viewBox="0 0 80 60" style={{ width: '100%', height: 42 }}>
        {sharedDefs}
        <circle cx="40" cy="30" r="24" fill="#101216" stroke={stroke} strokeWidth="2.4" />
        <circle cx="40" cy="30" r="18" fill={baseFill} fillOpacity="0.22" stroke={stroke} strokeWidth="1.5" />
        <circle cx="40" cy="30" r="13" fill="none" stroke="rgba(255,255,255,0.2)" strokeWidth="3" />
        {/* Caliper */}
        <path d="M51 20 A16 16 0 0 1 51 40" fill="none" stroke={active ? 'var(--amber-bright)' : 'var(--amber)'} strokeWidth="4.2" strokeLinecap="round" />
        {/* Spokes: 10-spoke AMG forged vs 5-twin-spoke Audi */}
        {(isAmg ? [0, 36, 72, 108, 144] : [0, 72, 144, 216, 288]).map((deg) => (
          isAmg ? (
            <line
              key={deg}
              x1={40 - Math.cos((deg * Math.PI) / 180) * 17.5}
              y1={30 - Math.sin((deg * Math.PI) / 180) * 17.5}
              x2={40 + Math.cos((deg * Math.PI) / 180) * 17.5}
              y2={30 + Math.sin((deg * Math.PI) / 180) * 17.5}
              stroke={stroke}
              strokeWidth="1.8"
            />
          ) : (
            <g key={deg} transform={`rotate(${deg} 40 30)`}>
              <line x1="40" y1="30" x2="36" y2="12.5" stroke={stroke} strokeWidth="1.8" />
              <line x1="40" y1="30" x2="44" y2="12.5" stroke={stroke} strokeWidth="1.8" />
            </g>
          )
        ))}
        <circle cx="40" cy="30" r="4.8" fill="#181b21" stroke={stroke} strokeWidth="1.4" />
      </svg>
    );
  }

  // interior cockpit
  return (
    <svg viewBox="0 0 140 60" style={{ width: '100%', height: 42 }}>
      {sharedDefs}
      {/* Cabin shell */}
      <path d="M12 46 C14 22 30 10 70 10 C110 10 126 22 128 46 Z" fill="rgba(12,14,18,0.85)" stroke={stroke} strokeWidth="1.6" />
      {/* Dashboard cowl */}
      <path d="M16 34 C38 25 102 25 124 34 L126 48 L14 48 Z" fill={baseFill} stroke={stroke} strokeWidth="1.2" />
      {/* Steering wheel */}
      <circle cx="42" cy="36" r="11" fill="none" stroke={stroke} strokeWidth="2.8" />
      <circle cx="42" cy="36" r="3.5" fill={stroke} />
      <line x1="31" y1="36" x2="53" y2="36" stroke={stroke} strokeWidth="1.8" />
      <line x1="42" y1="39.5" x2="42" y2="47" stroke={stroke} strokeWidth="1.8" />
      {/* Brand-specific Dash Layout */}
      {isAmg ? (
        <>
          <rect x="64" y="25" width="28" height="10" rx="2" fill="#0b0d10" stroke={stroke} strokeWidth="1" />
          {[68, 76, 84, 92].map((cx) => (
            <circle key={cx} cx={cx} cy="39" r="3" fill="#0b0d10" stroke={stroke} strokeWidth="1" />
          ))}
        </>
      ) : (
        <>
          <rect x="62" y="27" width="32" height="8" rx="1.5" fill="#0b0d10" stroke={stroke} strokeWidth="1" />
          <rect x="66" y="37" width="24" height="9" rx="1.5" fill="#0b0d10" stroke={stroke} strokeWidth="1" />
        </>
      )}
    </svg>
  );
};

import { SHEET_CELL_POSITIONS } from '../three/capturePhotoSheet';

export const CarPresetButton: React.FC<{
  silhouette: CarSilhouetteId;
  presetId: CamPresetIconId;
  label: string;
  active: boolean;
  photoSheetUrl?: string | null;
  onClick: () => void;
}> = ({ silhouette, presetId, label, active, photoSheetUrl, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    style={{
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 4,
      padding: '5px 5px 5px',
      borderRadius: 12,
      background: active ? 'var(--amber-soft)' : 'rgba(255,255,255,0.03)',
      border: active ? '1.5px solid var(--border-amber-bright)' : '1px solid rgba(255,255,255,0.08)',
      boxShadow: active ? '0 0 16px var(--amber-glow)' : 'none',
      overflow: 'hidden',
      transition: 'transform 0.16s ease, border-color 0.16s ease, box-shadow 0.16s ease',
    }}
  >
    {photoSheetUrl ? (
      <div
        style={{
          width: '100%',
          height: 46,
          borderRadius: 8,
          backgroundImage: `url(${photoSheetUrl})`,
          backgroundSize: '300% 200%',
          backgroundPosition: SHEET_CELL_POSITIONS[presetId],
          backgroundRepeat: 'no-repeat',
          border: active ? '1px solid var(--amber-bright)' : '1px solid rgba(255,255,255,0.06)',
        }}
      />
    ) : (
      <PresetIllustration silhouette={silhouette} presetId={presetId} active={active} />
    )}
    <span
      style={{
        fontFamily: 'var(--font-display)',
        fontSize: 8.6,
        fontWeight: 700,
        letterSpacing: '0.06em',
        textTransform: 'uppercase',
        color: active ? 'var(--amber-bright)' : 'var(--text-secondary)',
        whiteSpace: 'nowrap',
      }}
    >
      {label}
    </span>
  </button>
);

/* ============================================================================
   4. WIDE DETAILED CAR-SHAPED ACTION BUTTON (Reset View, Launch Cockpit, Reserve)
   ============================================================================ */
export const CarSilhouetteActionButton: React.FC<{
  silhouette: CarSilhouetteId;
  label: React.ReactNode;
  variant?: 'outline' | 'amber' | 'cockpit';
  height?: number;
  onClick: () => void;
}> = ({ silhouette, label, variant = 'outline', height = 60, onClick }) => {
  const isAmber = variant === 'amber';
  const uid = React.useId().replace(/:/g, '');
  const fill = isAmber
    ? `url(#ab-${uid})`
    : variant === 'cockpit'
      ? `url(#cp-${uid})`
      : `url(#ol-${uid})`;

  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        position: 'relative',
        width: '100%',
        height,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        filter: isAmber ? 'drop-shadow(0 0 18px var(--amber-glow))' : 'none',
        transition: 'transform 0.16s ease, filter 0.16s ease',
      }}
    >
      <svg
        viewBox="0 0 160 54"
        preserveAspectRatio="xMidYMid meet"
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}
      >
        <defs>
          <linearGradient id={`ab-${uid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="var(--amber-bright)" />
            <stop offset="55%" stopColor="var(--amber)" />
            <stop offset="100%" stopColor="var(--amber-deep)" />
          </linearGradient>
          <linearGradient id={`cp-${uid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#3c414b" />
            <stop offset="50%" stopColor="#1e2228" />
            <stop offset="100%" stopColor="#101216" />
          </linearGradient>
          <linearGradient id={`ol-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#434853" />
            <stop offset="50%" stopColor="#23262d" />
            <stop offset="100%" stopColor="#14161b" />
          </linearGradient>
        </defs>
        <DetailedSideCar
          silhouette={silhouette}
          fill={fill}
          stroke={isAmber ? '#fff3d6' : 'var(--border-amber-bright)'}
          strokeWidth={isAmber ? 1.6 : 1.3}
          glossy
        />
      </svg>
      <span
        style={{
          position: 'relative',
          zIndex: 2,
          marginTop: isAmber ? 2 : 6,
          display: 'inline-flex',
          alignItems: 'center',
          gap: 5,
          padding: '2px 8px',
          borderRadius: 999,
          background: isAmber ? 'transparent' : 'rgba(10,12,16,0.78)',
          fontFamily: 'var(--font-display)',
          fontSize: isAmber ? 8.6 : 9.0,
          fontWeight: 700,
          letterSpacing: '0.05em',
          textTransform: 'uppercase',
          color: isAmber ? 'var(--text-on-amber)' : '#f4f1ea',
          textShadow: isAmber ? 'none' : '0 1px 6px rgba(0,0,0,0.98)',
          whiteSpace: 'nowrap',
        }}
      >
        {label}
      </span>
    </button>
  );
};
