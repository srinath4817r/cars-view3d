import React, { useState } from 'react';
import { CheckCircle2, X } from 'lucide-react';
import {
  CALIPER_OPTIONS,
  formatCurrency,
  RIM_OPTIONS,
  type CarModelSpec,
  type PaintFinish,
  type RimOption,
} from '../data/cars';

interface ReserveModalProps {
  open: boolean;
  onClose: () => void;
  car: CarModelSpec;
  paint: PaintFinish;
  rimId: RimOption['id'];
  caliperId: string;
  carbonPackage: boolean;
  aeroWing: boolean;
}

export const ReserveModal: React.FC<ReserveModalProps> = ({
  open,
  onClose,
  car,
  paint,
  rimId,
  caliperId,
  carbonPackage,
  aeroWing,
}) => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [submitted, setSubmitted] = useState(false);

  if (!open) return null;

  const rim = RIM_OPTIONS.find((r) => r.id === rimId) ?? RIM_OPTIONS[0];
  const caliper = CALIPER_OPTIONS.find((c) => c.id === caliperId) ?? CALIPER_OPTIONS[0];
  const total = car.price + paint.priceDelta + rim.priceDelta + (carbonPackage ? 42000 : 0) + (aeroWing ? 18000 : 0);

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 150,
        background: 'rgba(6, 7, 9, 0.8)',
        backdropFilter: 'blur(12px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
      }}
      onClick={onClose}
    >
      <div
        className="glass-panel"
        style={{
          width: '100%',
          maxWidth: 480,
          borderRadius: 'var(--radius-lg)',
          padding: 26,
          border: '1px solid rgba(245, 158, 45, 0.35)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10, letterSpacing: '0.2em', color: 'var(--amber-bright)' }}>
              PRIVATE ALLOCATION
            </div>
            <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 21, fontWeight: 700, marginTop: 2 }}>
              Reserve {car.name}
            </h2>
          </div>
          <button type="button" className="icon-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        {submitted ? (
          <div style={{ textAlign: 'center', padding: '18px 0' }}>
            <CheckCircle2 size={46} color="#4ade80" style={{ margin: '0 auto 12px' }} />
            <h3 style={{ fontFamily: 'var(--font-display)', fontSize: 19, fontWeight: 700 }}>Build Dossier Locked</h3>
            <p style={{ marginTop: 8, fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
              Thank you{name ? `, ${name}` : ''}. Your bespoke {car.name} allocation in <strong>{paint.name}</strong> has
              been queued for concierge preview.
            </p>
            <button
              type="button"
              className="amber-btn"
              style={{ marginTop: 20, width: '100%' }}
              onClick={() => {
                setSubmitted(false);
                onClose();
              }}
            >
              Return To Atelier
            </button>
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setSubmitted(true);
            }}
            style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
          >
            <div
              style={{
                borderRadius: 12,
                padding: 14,
                background: 'rgba(255,255,255,0.035)',
                border: '1px solid var(--border-subtle)',
                fontSize: 12.5,
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-muted)' }}>Exterior Finish</span>
                <span>{paint.name}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-muted)' }}>Wheels</span>
                <span>{rim.name}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-muted)' }}>Calipers</span>
                <span>{caliper.name}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-muted)' }}>Packages</span>
                <span>{[carbonPackage && 'Carbon Fiber', aeroWing && 'Aero Wing'].filter(Boolean).join(' + ') || 'Standard'}</span>
              </div>
              <div style={{ borderTop: '1px solid var(--border-subtle)', marginTop: 6, paddingTop: 8, display: 'flex', justifyContent: 'space-between', fontWeight: 700, fontSize: 14 }}>
                <span>Estimated Total</span>
                <span style={{ color: 'var(--amber-bright)' }}>{formatCurrency(total)}</span>
              </div>
            </div>

            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Full Name"
              style={{
                padding: '11px 14px',
                borderRadius: 10,
                background: 'rgba(255,255,255,0.05)',
                border: '1px solid var(--border-subtle)',
                fontSize: 13,
              }}
            />
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email Address"
              style={{
                padding: '11px 14px',
                borderRadius: 10,
                background: 'rgba(255,255,255,0.05)',
                border: '1px solid var(--border-subtle)',
                fontSize: 13,
              }}
            />
            <button type="submit" className="amber-btn" style={{ width: '100%', marginTop: 4 }}>
              Confirm Build Reservation
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
