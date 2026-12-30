import React, { useState } from 'react';

export type MarqueId =
  | 'mercedes'
  | 'lamborghini'
  | 'ferrari'
  | 'mclaren'
  | 'porsche'
  | 'bugatti'
  | 'aston-martin'
  | 'koenigsegg'
  | 'audi'
  | 'toyota'
  | 'bmw'
  | 'rolls-royce';

export function getMarqueFromCarId(carId: string): MarqueId {
  if (carId.includes('mercedes') || carId.includes('amg')) return 'mercedes';
  if (carId.includes('lamborghini')) return 'lamborghini';
  if (carId.includes('ferrari')) return 'ferrari';
  if (carId.includes('mclaren')) return 'mclaren';
  if (carId.includes('porsche')) return 'porsche';
  if (carId.includes('bugatti')) return 'bugatti';
  if (carId.includes('aston')) return 'aston-martin';
  if (carId.includes('koenigsegg')) return 'koenigsegg';
  if (carId.includes('audi')) return 'audi';
  if (carId.includes('toyota')) return 'toyota';
  if (carId.includes('bmw')) return 'bmw';
  return 'rolls-royce';
}

export function getMarqueDisplayName(marque: MarqueId): string {
  const map: Record<MarqueId, string> = {
    mercedes: 'MERCEDES-AMG',
    lamborghini: 'LAMBORGHINI',
    ferrari: 'FERRARI',
    mclaren: 'MCLAREN',
    porsche: 'PORSCHE',
    bugatti: 'BUGATTI',
    'aston-martin': 'ASTON MARTIN',
    koenigsegg: 'KOENIGSEGG',
    audi: 'AUDI SPORT',
    toyota: 'TOYOTA',
    bmw: 'BMW',
    'rolls-royce': 'ROLLS-ROYCE',
  };
  return map[marque];
}

const MARQUE_MONOGRAM: Record<MarqueId, string> = {
  mercedes: 'MB',
  lamborghini: 'L',
  ferrari: 'F',
  mclaren: 'MC',
  porsche: 'P',
  bugatti: 'EB',
  'aston-martin': 'AM',
  koenigsegg: 'K',
  audi: 'RS',
  toyota: 'T',
  bmw: 'BMW',
  'rolls-royce': 'RR',
};

/**
 * Loads user-uploaded 4K PNG manufacturer logos from /logos/<marque>.png
 * (no hand-drawn SVG fake logos!). Clean minimal monogram pill until uploaded.
 */
export const BrandBadge: React.FC<{ carId: string; size?: number }> = ({ carId, size = 32 }) => {
  const marque = getMarqueFromCarId(carId);
  const [failed, setFailed] = useState(false);

  if (!failed) {
    return (
      <img
        src={`/logos/${marque}.png`}
        alt={getMarqueDisplayName(marque)}
        width={size}
        height={size}
        draggable={false}
        onDragStart={(e) => e.preventDefault()}
        onError={() => setFailed(true)}
        style={{
          width: size,
          height: size,
          objectFit: 'contain',
          display: 'block',
          pointerEvents: 'none',
        }}
      />
    );
  }

  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: size,
        height: size,
        borderRadius: 6,
        border: '1px solid rgba(255,255,255,0.18)',
        background: 'rgba(255,255,255,0.04)',
        fontFamily: 'var(--font-mono)',
        fontSize: Math.max(8, Math.round(size * 0.32)),
        fontWeight: 600,
        letterSpacing: '0.02em',
        color: 'rgba(244,241,234,0.88)',
        flexShrink: 0,
      }}
      title={getMarqueDisplayName(marque)}
    >
      {MARQUE_MONOGRAM[marque]}
    </span>
  );
};
