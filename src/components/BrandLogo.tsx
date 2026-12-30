import React from 'react';

interface BrandLogoProps {
  compact?: boolean;
  size?: number;
}

/**
 * High-resolution Brabus G-Wagon automotive crest logo for CARSVIEW.
 * Crisp matte-obsidian G-Class SUV silhouette framed by brushed gold ring,
 * glowing halo LED headlights, roof light bar, and signature 'B' crest mark.
 */
export const BrandLogo: React.FC<BrandLogoProps> = ({ compact = false, size = 40 }) => {
  const uid = React.useId().replace(/:/g, '');
  return (
    <div
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: compact ? 8 : 11,
        userSelect: 'none',
      }}
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 88 88"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        style={{
          overflow: 'visible',
          filter: 'drop-shadow(0 0 12px rgba(245, 158, 45, 0.36))',
        }}
        aria-label="CARSVIEW Brabus G-Wagon crest logo"
      >
        <defs>
          <linearGradient id={`bg-ring-${uid}`} x1="8" y1="8" x2="80" y2="80" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#fff0cc" />
            <stop offset="45%" stopColor="#f59e2d" />
            <stop offset="100%" stopColor="#9c4a06" />
          </linearGradient>
          <radialGradient id={`bg-core-${uid}`} cx="50%" cy="42%" r="58%">
            <stop offset="0%" stopColor="#26282e" />
            <stop offset="68%" stopColor="#121316" />
            <stop offset="100%" stopColor="#08090b" />
          </radialGradient>
          <linearGradient id={`bg-body-${uid}`} x1="20" y1="26" x2="68" y2="62" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#353942" />
            <stop offset="50%" stopColor="#17191d" />
            <stop offset="100%" stopColor="#0a0b0e" />
          </linearGradient>
        </defs>

        {/* Outer brushed-gold Brabus badge ring */}
        <circle cx="44" cy="44" r="40" fill={`url(#bg-core-${uid})`} stroke={`url(#bg-ring-${uid})`} strokeWidth="2.8" />
        <circle cx="44" cy="44" r="35.5" fill="none" stroke={`url(#bg-ring-${uid})`} strokeOpacity="0.38" strokeWidth="1" />

        {/* Subtle Brabus 'B' monogram crown at top */}
        <path
          d="M40.5 14.5H45.2C47.2 14.5 48.2 15.5 48.2 17C48.2 18.1 47.4 18.8 46.4 19C47.8 19.3 48.7 20.1 48.7 21.5C48.7 23.2 47.5 24.3 45.2 24.3H40.5V14.5ZM42.8 18.2H44.9C45.7 18.2 46.1 17.8 46.1 17.2C46.1 16.6 45.7 16.2 44.9 16.2H42.8V18.2ZM42.8 22.5H45.1C46 22.5 46.4 22.1 46.4 21.3C46.4 20.6 45.9 20.1 45.1 20.1H42.8V22.5Z"
          fill={`url(#bg-ring-${uid})`}
        />

        {/* Iconic Boxy Brabus G-Wagon Front Silhouette */}
        {/* Roof & LED bar */}
        <path d="M27.5 31.5L30 27.5H58L60.5 31.5H27.5Z" fill="#1f2228" stroke={`url(#bg-ring-${uid})`} strokeOpacity="0.65" strokeWidth="0.9" />
        <rect x="33" y="29.1" width="22" height="1.5" rx="0.75" fill="#fff2d2" />

        {/* Windshield */}
        <path d="M28.2 32.5H59.8L61.2 41H26.8L28.2 32.5Z" fill="#0d1117" stroke="rgba(255,255,255,0.22)" strokeWidth="0.8" />
        <path d="M31 33.8L38 33.8L34.5 39.8H28.8L31 33.8Z" fill="rgba(255,255,255,0.08)" />

        {/* Side mirrors */}
        <rect x="20.2" y="37.5" width="5.6" height="4.2" rx="1.4" fill="#17191d" stroke={`url(#bg-ring-${uid})`} strokeOpacity="0.7" strokeWidth="0.9" />
        <rect x="62.2" y="37.5" width="5.6" height="4.2" rx="1.4" fill="#17191d" stroke={`url(#bg-ring-${uid})`} strokeOpacity="0.7" strokeWidth="0.9" />

        {/* Widebody G-Wagon hood & fenders */}
        <path
          d="M23.5 41.2H64.5L68.5 45.8V60.2H61.8V65H53.8V60.2H34.2V65H26.2V60.2H19.5V45.8L23.5 41.2Z"
          fill={`url(#bg-body-${uid})`}
          stroke={`url(#bg-ring-${uid})`}
          strokeWidth="1.2"
          strokeLinejoin="round"
        />

        {/* Signature Raised Carbon Hood Power Dome */}
        <path d="M34 41.5H54L56.5 44.8H31.5L34 41.5Z" fill="#0e1013" stroke="rgba(255,198,108,0.45)" strokeWidth="0.8" />

        {/* Vertical-slat Panamericana / Brabus Grille */}
        <rect x="33.5" y="46.2" width="21" height="8.2" rx="1.8" fill="#08090c" stroke={`url(#bg-ring-${uid})`} strokeOpacity="0.7" strokeWidth="0.9" />
        {[37.2, 40.6, 44, 47.4, 50.8].map((x) => (
          <line key={x} x1={x} y1="47.2" x2={x} y2="53.4" stroke="rgba(255,214,148,0.38)" strokeWidth="1" />
        ))}
        {/* Center emblem dot */}
        <circle cx="44" cy="50.3" r="2.7" fill="#15171c" stroke={`url(#bg-ring-${uid})`} strokeWidth="1.1" />

        {/* Iconic Round G-Class Halo Headlights */}
        <circle cx="27.2" cy="50.3" r="4.1" fill="#0b0d12" stroke="#fff3d6" strokeWidth="1.4" />
        <circle cx="27.2" cy="50.3" r="1.8" fill="#ffd991" />
        <circle cx="60.8" cy="50.3" r="4.1" fill="#0b0d12" stroke="#fff3d6" strokeWidth="1.4" />
        <circle cx="60.8" cy="50.3" r="1.8" fill="#ffd991" />

        {/* Corner turn signals on top of fenders */}
        <rect x="22.8" y="42.2" width="4.4" height="1.5" rx="0.7" fill="#f59e2d" />
        <rect x="60.8" y="42.2" width="4.4" height="1.5" rx="0.7" fill="#f59e2d" />

        {/* Lower Brabus bumper air intakes */}
        <rect x="23" y="56.2" width="11" height="2.6" rx="0.8" fill="#07080a" stroke="rgba(245,158,45,0.45)" strokeWidth="0.7" />
        <rect x="37" y="56.2" width="14" height="2.6" rx="0.8" fill="#07080a" stroke="rgba(255,255,255,0.22)" strokeWidth="0.7" />
        <rect x="54" y="56.2" width="11" height="2.6" rx="0.8" fill="#07080a" stroke="rgba(245,158,45,0.45)" strokeWidth="0.7" />

        {/* Subtle golden ground reflection arc */}
        <path d="M22 69.5C32 72.5 56 72.5 66 69.5" stroke={`url(#bg-ring-${uid})`} strokeOpacity="0.65" strokeWidth="1.4" strokeLinecap="round" />
      </svg>

      {!compact && (
        <div style={{ display: 'flex', flexDirection: 'column', lineHeight: 1 }}>
          <span
            style={{
              fontFamily: 'var(--font-display)',
              fontWeight: 700,
              fontSize: 18,
              letterSpacing: '0.18em',
              color: 'var(--text-primary)',
            }}
          >
            CARS<span style={{ color: 'var(--amber-bright)' }}>VIEW</span>
          </span>
          <span
            style={{
              marginTop: 3,
              fontFamily: 'var(--font-mono)',
              fontSize: 8.5,
              letterSpacing: '0.26em',
              color: 'var(--text-muted)',
              textTransform: 'uppercase',
            }}
          >
            Brabus G-Atelier
          </span>
        </div>
      )}
    </div>
  );
};
