import React from 'react';

interface BrandLogoProps {
  compact?: boolean;
  size?: number;
}

/**
 * Uses the user's transparent black GT coupe side-profile cutout (/logos/carsview-logo.png)
 * with a subtle champagne-silver rim backlight so it reads crisply on dark obsidian UI.
 */
export const BrandLogo: React.FC<BrandLogoProps> = ({ compact = false, size = 38 }) => {
  const carHeight = compact ? Math.round(size * 0.56) : Math.max(28, Math.round(size * 0.8));

  return (
    <div
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: compact ? 8 : 12,
        userSelect: 'none',
      }}
    >
      <div
        style={{
          position: 'relative',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: compact ? '6px 10px' : '5px 10px',
          borderRadius: 999,
          background:
            'radial-gradient(ellipse 75% 75% at 50% 55%, rgba(255,235,200,0.16) 0%, rgba(16,18,24,0.35) 72%, transparent 100%)',
        }}
      >
        <img
          src="/logos/carsview-logo.png"
          alt="CARSVIEW"
          draggable={false}
          onDragStart={(e) => e.preventDefault()}
          style={{
            height: carHeight,
            width: 'auto',
            objectFit: 'contain',
            display: 'block',
            pointerEvents: 'none',
            filter:
              'brightness(1.22) drop-shadow(0 0 1px rgba(255,255,255,0.75)) drop-shadow(0 0 10px rgba(255,205,130,0.38))',
          }}
        />
      </div>

      {!compact && (
        <div style={{ display: 'flex', flexDirection: 'column', lineHeight: 1 }}>
          <span
            style={{
              fontFamily: 'var(--font-display)',
              fontWeight: 700,
              fontSize: 17,
              letterSpacing: '0.2em',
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
            3D Atelier
          </span>
        </div>
      )}
    </div>
  );
};
