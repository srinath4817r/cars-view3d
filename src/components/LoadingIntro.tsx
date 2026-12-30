import React, { useEffect, useState } from 'react';
import { BrandLogo } from './BrandLogo';

interface LoadingIntroProps {
  progressPct: number;
  ready: boolean;
  onComplete: () => void;
}

/**
 * Fluid liquid-filling loading screen featuring the Brabus G-Wagon crest emblem.
 * Shows "Loading the 3D models" and "Wait for a few seconds to load the 3D models"
 * and smoothly reveals the Dome Showroom once the active model finishes loading.
 */
export const LoadingIntro: React.FC<LoadingIntroProps> = ({
  progressPct,
  ready,
  onComplete,
}) => {
  const [exiting, setExiting] = useState(false);
  const [visualPct, setVisualPct] = useState(8);

  // Smooth fluid liquid climb toward real load progress
  useEffect(() => {
    const target = ready ? 100 : Math.max(12, Math.min(96, progressPct));
    const t = window.setInterval(() => {
      setVisualPct((prev) => {
        if (prev >= target) return prev;
        const step = Math.max(1.2, (target - prev) * 0.22);
        return Math.min(target, prev + step);
      });
    }, 32);
    return () => window.clearInterval(t);
  }, [progressPct, ready]);

  useEffect(() => {
    if (ready && visualPct >= 98 && !exiting) {
      setExiting(true);
      const t = window.setTimeout(onComplete, 420);
      return () => window.clearTimeout(t);
    }
  }, [ready, visualPct, exiting, onComplete]);

  // Safety timeout so users never get stuck even on slow mobile connections
  useEffect(() => {
    const safety = window.setTimeout(() => {
      if (!exiting) {
        setExiting(true);
        window.setTimeout(onComplete, 360);
      }
    }, 9000);
    return () => window.clearTimeout(safety);
  }, [exiting, onComplete]);

  const pctRounded = Math.round(visualPct);
  const liquidTop = 100 - visualPct; // 100 = empty (bottom), 0 = full (top)

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 200,
        background:
          'radial-gradient(ellipse 68% 58% at 50% 42%, rgba(245,158,45,0.16) 0%, rgba(13,14,18,0.99) 55%, #060709 100%)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        opacity: exiting ? 0 : 1,
        pointerEvents: exiting ? 'none' : 'all',
        transition: 'opacity 0.42s cubic-bezier(0.22, 1, 0.36, 1)',
      }}
    >
      {/* Fluid Liquid-Filling Circular Chamber Behind Brabus G-Wagon Crest */}
      <div
        style={{
          position: 'relative',
          width: 176,
          height: 176,
          borderRadius: '50%',
          overflow: 'hidden',
          border: '2px solid rgba(255, 190, 99, 0.52)',
          boxShadow:
            '0 0 42px rgba(245, 158, 45, 0.3), inset 0 0 32px rgba(0, 0, 0, 0.85)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#0b0c10',
          marginBottom: 28,
        }}
      >
        {/* Rising Liquid Wave Layer */}
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 0,
            height: '100%',
            transform: `translateY(${liquidTop}%)`,
            transition: 'transform 0.14s linear',
            pointerEvents: 'none',
          }}
        >
          {/* Back slow amber wave */}
          <svg
            viewBox="0 0 360 40"
            preserveAspectRatio="none"
            className="liquid-wave-back"
            style={{
              position: 'absolute',
              top: -22,
              left: 0,
              width: '200%',
              height: 26,
            }}
          >
            <path
              d="M0 20 Q 45 2, 90 20 T 180 20 T 270 20 T 360 20 V 40 H 0 Z"
              fill="rgba(245, 158, 45, 0.42)"
            />
          </svg>

          {/* Front bright molten-gold wave */}
          <svg
            viewBox="0 0 360 40"
            preserveAspectRatio="none"
            className="liquid-wave-front"
            style={{
              position: 'absolute',
              top: -16,
              left: 0,
              width: '200%',
              height: 22,
            }}
          >
            <path
              d="M0 18 Q 45 34, 90 18 T 180 18 T 270 18 T 360 18 V 40 H 0 Z"
              fill="url(#cvLiquidGrad)"
            />
            <defs>
              <linearGradient id="cvLiquidGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#ffd788" stopOpacity="0.92" />
                <stop offset="100%" stopColor="#d97706" stopOpacity="0.88" />
              </linearGradient>
            </defs>
          </svg>

          {/* Liquid body fill */}
          <div
            style={{
              width: '100%',
              height: '120%',
              background:
                'linear-gradient(180deg, rgba(245,158,45,0.88) 0%, rgba(180,83,9,0.92) 60%, rgba(110,48,6,0.96) 100%)',
            }}
          />
        </div>

        {/* Crisp Brabus G-Wagon Logo Centered Over Rising Fluid */}
        <div style={{ position: 'relative', zIndex: 4, filter: 'drop-shadow(0 6px 18px rgba(0,0,0,0.85))' }}>
          <BrandLogo compact size={92} />
        </div>
      </div>

      {/* Liquid Filling Title */}
      <div
        style={{
          fontFamily: 'var(--font-display)',
          fontSize: 'clamp(24px, 3vw, 34px)',
          fontWeight: 700,
          letterSpacing: '0.24em',
          textTransform: 'uppercase',
          color: 'var(--text-primary)',
        }}
      >
        CARS<span style={{ color: 'var(--amber-bright)' }}>VIEW</span>
      </div>

      <div
        style={{
          marginTop: 12,
          fontFamily: 'var(--font-display)',
          fontSize: 15,
          fontWeight: 600,
          letterSpacing: '0.08em',
          color: 'var(--amber-bright)',
        }}
      >
        Loading the 3D models &bull; {pctRounded}%
      </div>

      <div
        style={{
          marginTop: 6,
          fontFamily: 'var(--font-mono)',
          fontSize: 11,
          letterSpacing: '0.1em',
          color: 'var(--text-secondary)',
        }}
      >
        Wait for a few seconds to load the 3D models
      </div>

      {/* Slim fluid progress bar */}
      <div
        style={{
          marginTop: 16,
          width: 280,
          height: 5,
          borderRadius: 99,
          background: 'rgba(255,255,255,0.08)',
          border: '1px solid rgba(255,190,99,0.22)',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            width: `${pctRounded}%`,
            height: '100%',
            borderRadius: 99,
            background: 'linear-gradient(90deg, #b45309, #f59e2d, #ffe2a1)',
            boxShadow: '0 0 14px rgba(245,158,45,0.85)',
            transition: 'width 0.14s linear',
          }}
        />
      </div>
    </div>
  );
};
