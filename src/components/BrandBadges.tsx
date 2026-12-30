import React from 'react';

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

/**
 * Crisp high-resolution manufacturer crest badges for every marque in the fleet.
 * Pure inline SVG — razor-sharp at every DPR with zero broken external links.
 */
export const BrandBadge: React.FC<{ carId: string; size?: number }> = ({ carId, size = 34 }) => {
  const marque = getMarqueFromCarId(carId);
  const s = size;

  switch (marque) {
    case 'ferrari':
      return (
        <svg width={s} height={s} viewBox="0 0 48 48" aria-label="Ferrari crest">
          <path d="M12 6H36V25C36 34 24 43 24 43C24 43 12 34 12 25V6Z" fill="#ffd11a" stroke="#111" strokeWidth="1.8" />
          <rect x="12" y="6" width="24" height="4.5" fill="#0d9b3b" />
          <rect x="12" y="10.5" width="24" height="3.5" fill="#f7f7f7" />
          <rect x="12" y="14" width="24" height="2.8" fill="#d91e26" />
          <path d="M22 36L20 28L25 22L28 24L25 28L29 33L26 37L24 31L22 36Z" fill="#111" />
        </svg>
      );

    case 'lamborghini':
      return (
        <svg width={s} height={s} viewBox="0 0 48 48" aria-label="Lamborghini crest">
          <path d="M9 7H39L37 28L24 42L11 28L9 7Z" fill="#101114" stroke="#d4af37" strokeWidth="2.2" />
          <path d="M16 14L24 11L32 14" stroke="#d4af37" strokeWidth="1.6" fill="none" />
          <path d="M18 30L23 23L29 22L31 27L25 32L18 30Z" fill="#d4af37" />
          <circle cx="29" cy="21" r="1.5" fill="#fff2b2" />
        </svg>
      );

    case 'mercedes':
      return (
        <svg width={s} height={s} viewBox="0 0 48 48" aria-label="Mercedes-AMG crest">
          <circle cx="24" cy="24" r="20" fill="#101216" stroke="#cfd5de" strokeWidth="2.4" />
          <circle cx="24" cy="24" r="17.5" fill="none" stroke="#808894" strokeWidth="0.9" />
          <path d="M24 6L26.8 22.2L40.5 32.5L24 25.8L7.5 32.5L21.2 22.2L24 6Z" fill="#e6ecf5" />
        </svg>
      );

    case 'porsche':
      return (
        <svg width={s} height={s} viewBox="0 0 48 48" aria-label="Porsche crest">
          <path d="M10 6H38V26C38 35 24 43 24 43C24 43 10 35 10 26V6Z" fill="#d4af37" stroke="#222" strokeWidth="1.6" />
          <rect x="11" y="7" width="13" height="16" fill="#d4af37" />
          <line x1="12" y1="11" x2="23" y2="11" stroke="#111" strokeWidth="1.8" />
          <line x1="12" y1="16" x2="23" y2="16" stroke="#111" strokeWidth="1.8" />
          <rect x="24" y="7" width="13" height="16" fill="#b91c1c" />
          <line x1="25" y1="12" x2="36" y2="12" stroke="#111" strokeWidth="2.6" />
          <line x1="25" y1="18" x2="36" y2="18" stroke="#111" strokeWidth="2.6" />
          <rect x="11" y="23" width="13" height="13" fill="#b91c1c" />
          <rect x="24" y="23" width="13" height="13" fill="#d4af37" />
          <path d="M19 20H29V29C29 33 24 36 24 36C24 36 19 33 19 29V20Z" fill="#f3c63f" stroke="#111" strokeWidth="1.1" />
        </svg>
      );

    case 'mclaren':
      return (
        <svg width={s} height={s} viewBox="0 0 48 48" aria-label="McLaren crest">
          <rect x="3" y="3" width="42" height="42" rx="10" fill="#101216" stroke="#ff8700" strokeOpacity="0.65" strokeWidth="1.4" />
          <path d="M11 31C19 23 30 16 40 16C34 21 29 24 27 31C23 26 17 27 11 31Z" fill="#ff8700" />
        </svg>
      );

    case 'bugatti':
      return (
        <svg width={s} height={s} viewBox="0 0 48 48" aria-label="Bugatti crest">
          <ellipse cx="24" cy="24" rx="20" ry="13" fill="#d91e26" stroke="#e5e7eb" strokeWidth="2.4" />
          <ellipse cx="24" cy="24" rx="17" ry="10.2" fill="none" stroke="#fff" strokeOpacity="0.55" strokeWidth="1" strokeDasharray="2 2" />
          <text x="24" y="28" textAnchor="middle" fill="#fff" fontFamily="Space Grotesk, sans-serif" fontWeight="800" fontSize="11.5" letterSpacing="1.2">EB</text>
        </svg>
      );

    case 'audi':
      return (
        <svg width={s} height={s} viewBox="0 0 56 32" aria-label="Audi crest">
          {[11, 22, 33, 44].map((cx) => (
            <circle key={cx} cx={cx} cy="16" r="8.2" fill="none" stroke="#e5e9f0" strokeWidth="2.6" />
          ))}
        </svg>
      );

    case 'bmw':
      return (
        <svg width={s} height={s} viewBox="0 0 48 48" aria-label="BMW crest">
          <circle cx="24" cy="24" r="20" fill="#0d0f12" stroke="#dce2ea" strokeWidth="2.2" />
          <circle cx="24" cy="24" r="13.5" fill="#fff" stroke="#dce2ea" strokeWidth="1.2" />
          <path d="M24 10.5A13.5 13.5 0 0 0 10.5 24H24V10.5Z" fill="#1c69d4" />
          <path d="M24 37.5A13.5 13.5 0 0 0 37.5 24H24V37.5Z" fill="#1c69d4" />
        </svg>
      );

    case 'aston-martin':
      return (
        <svg width={s} height={s} viewBox="0 0 56 32" aria-label="Aston Martin wings">
          <path d="M2 10L28 7L54 10L46 21H10L2 10Z" fill="#00665e" stroke="#e5e9f0" strokeWidth="1.6" />
          <line x1="7" y1="13" x2="49" y2="13" stroke="#e5e9f0" strokeWidth="1" />
          <line x1="10" y1="16.5" x2="46" y2="16.5" stroke="#e5e9f0" strokeWidth="1" />
          <rect x="20" y="10" width="16" height="8" rx="1" fill="#004d46" />
          <text x="28" y="16" textAnchor="middle" fill="#fff" fontSize="5.2" fontWeight="700" fontFamily="Space Grotesk, sans-serif">AM</text>
        </svg>
      );

    case 'koenigsegg':
      return (
        <svg width={s} height={s} viewBox="0 0 48 48" aria-label="Koenigsegg shield">
          <path d="M11 7H37V25C37 34 24 42 24 42C24 42 11 34 11 25V7Z" fill="#d91e26" stroke="#e5e9f0" strokeWidth="2" />
          <path d="M11 17L24 7L37 17L24 27L11 17Z" fill="#f5c43a" />
          <path d="M18 17L24 12L30 17L24 22L18 17Z" fill="#d91e26" />
          <path d="M11 26L24 36L37 26V29L24 41L11 29V26Z" fill="#f5c43a" />
        </svg>
      );

    case 'toyota':
      return (
        <svg width={s} height={s} viewBox="0 0 48 36" aria-label="Toyota emblem">
          <ellipse cx="24" cy="18" rx="20" ry="13.5" fill="none" stroke="#e5e9f0" strokeWidth="2.4" />
          <ellipse cx="24" cy="13.2" rx="13" ry="5.5" fill="none" stroke="#e5e9f0" strokeWidth="2" />
          <ellipse cx="24" cy="18" rx="5.5" ry="12.5" fill="none" stroke="#e5e9f0" strokeWidth="2" />
        </svg>
      );

    case 'rolls-royce':
    default:
      return (
        <svg width={s} height={s} viewBox="0 0 40 48" aria-label="Rolls-Royce emblem">
          <rect x="6" y="4" width="28" height="40" rx="3" fill="#101216" stroke="#e5e9f0" strokeWidth="2.2" />
          <rect x="9.5" y="10" width="21" height="28" fill="none" stroke="#9aa3b2" strokeWidth="1" />
          <text x="20" y="29.5" textAnchor="middle" fill="#f4f1ea" fontFamily="Space Grotesk, sans-serif" fontWeight="700" fontSize="16" letterSpacing="-2">RR</text>
        </svg>
      );
  }
};
