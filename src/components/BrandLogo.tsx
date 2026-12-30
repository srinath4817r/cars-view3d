import React, { useState } from 'react';

interface BrandLogoProps {
  compact?: boolean;
  size?: number;
}

/**
 * Loads user-provided high-res Brabus G-Wagon logo from /logos/carsview-brabus.png
 * once uploaded; falls back cleanly to crisp monogram ring until then.
 */
export const BrandLogo: React.FC<BrandLogoProps> = ({ compact = false, size = 40 }) => {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: compact ? 8 : 11,
        userSelect: 'none',
      }}
    >
      {!imgFailed ? (
        <img
          src="/logos/carsview-brabus.png"
          alt="CARSVIEW"
          width={size}
          height={size}
          onError={() => setImgFailed(true)}
          style={{
            width: size,
            height: size,
            borderRadius: '50%',
            objectFit: 'cover',
            display: 'block',
            filter: 'drop-shadow(0 0 10px rgba(245,158,45,0.35))',
          }}
        />
      ) : (
        <div
          style={{
            width: size,
            height: size,
            borderRadius: '50%',
            border: '1.8px solid rgba(255,190,99,0.7)',
            background: 'radial-gradient(circle at 35% 30%, #262930 0%, #0d0f13 78%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontFamily: 'var(--font-display)',
            fontWeight: 700,
            fontSize: Math.max(12, Math.round(size * 0.36)),
            letterSpacing: '-0.04em',
            color: 'var(--amber-bright)',
            boxShadow: '0 0 14px rgba(245,158,45,0.28)',
            flexShrink: 0,
          }}
          aria-label="CARSVIEW monogram"
        >
          CV
        </div>
      )}

      {!compact && (
        <div style={{ display: 'flex', flexDirection: 'column', lineHeight: 1 }}>
          <span
            style={{
              fontFamily: 'var(--font-display)',
              fontWeight: 700,
              fontSize: 18,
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
              letterSpacing: '0.28em',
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
