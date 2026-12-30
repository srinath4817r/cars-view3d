import React, { useEffect, useState } from 'react';
import { Box, Eye, Home, Shuffle, type LucideIcon } from 'lucide-react';
import { CAR_MODELS, getPaintById, type PaintFinish, type RimOption } from './data/cars';
import { warmAllModelCaches } from './three/universalCarLoader';
import { BrandLogo } from './components/BrandLogo';
import { LoadingIntro } from './components/LoadingIntro';
import { VehicleInspectorView } from './components/VehicleInspectorView';
import { ConfiguratorStudioView } from './components/ConfiguratorStudioView';
import { AeroLabView } from './components/AeroLabView';
import { VersusCockpitView } from './components/VersusCockpitView';
import { ReserveModal } from './components/ReserveModal';

type ActiveView = 'showroom' | 'configurator' | 'aerolab' | 'versus';

const NAV_ITEMS: { id: ActiveView; label: string; icon: LucideIcon }[] = [
  { id: 'showroom', label: 'Showroom', icon: Home },
  { id: 'configurator', label: '360° Studio', icon: Box },
  { id: 'aerolab', label: 'Aero & X-Ray Lab', icon: Eye },
  { id: 'versus', label: 'Versus', icon: Shuffle },
];

export const App: React.FC = () => {
  const [introDone, setIntroDone] = useState(false);
  const [firstCarPct, setFirstCarPct] = useState(10);
  const [firstCarReady, setFirstCarReady] = useState(false);
  const [cacheDone, setCacheDone] = useState(0);
  const [cachePct, setCachePct] = useState(0);
  const [cacheReady, setCacheReady] = useState(false);
  const [view, setView] = useState<ActiveView>('showroom');
  const [selectedCarId, setSelectedCarId] = useState<string>(CAR_MODELS[0].id);
  const [paint, setPaint] = useState<PaintFinish>(getPaintById(CAR_MODELS[0].defaultPaintId));
  const [rimId] = useState<RimOption['id']>('aero-carbon');
  const [caliperId] = useState('amber-gold');
  const [carbonPackage] = useState(true);
  const [aeroWing] = useState(true);
  const [reserveOpen, setReserveOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const selectedCar = CAR_MODELS.find((c) => c.id === selectedCarId) ?? CAR_MODELS[0];

  // Pre-cache ALL 18 GLBs into persistent Browser Cache API during the loading screen!
  useEffect(() => {
    let active = true;
    warmAllModelCaches(CAR_MODELS, (done, _total, pct) => {
      if (!active) return;
      setCacheDone(done);
      setCachePct(pct);
    }).then(() => {
      if (active) setCacheReady(true);
    });
    return () => {
      active = false;
    };
  }, []);

  // Prevent native browser ghost-dragging of ANY logo, thumbnail, or UI image across the whole app
  useEffect(() => {
    const blockDrag = (e: DragEvent) => e.preventDefault();
    document.addEventListener('dragstart', blockDrag, true);
    return () => document.removeEventListener('dragstart', blockDrag, true);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.car = selectedCar.silhouette;
    root.style.setProperty('--amber', paint.uiAccent);
    root.style.setProperty('--amber-bright', paint.uiBright);
    root.style.setProperty('--amber-deep', paint.hex);
    root.style.setProperty('--amber-glow', `${paint.uiAccent}48`);
    root.style.setProperty('--amber-soft', `${paint.uiAccent}22`);
    root.style.setProperty('--border-amber', `${paint.uiAccent}78`);
    root.style.setProperty('--border-amber-bright', `${paint.uiBright}c8`);
  }, [paint, selectedCar.silhouette]);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3000);
  };

  const handleSelectCar = (carId: string, navigateTo?: ActiveView) => {
    const next = CAR_MODELS.find((c) => c.id === carId);
    if (!next) return;
    setSelectedCarId(carId);
    setPaint(getPaintById(next.defaultPaintId));
    if (navigateTo) setView(navigateTo);
  };

  const combinedPct = Math.round(firstCarPct * 0.2 + cachePct * 0.8);
  const allReady = firstCarReady && cacheReady;

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg-obsidian)', color: 'var(--text-primary)' }}>
      {!introDone && (
        <LoadingIntro
          progressPct={combinedPct}
          cachedDone={cacheDone}
          cachedTotal={CAR_MODELS.length}
          ready={allReady}
          onComplete={() => setIntroDone(true)}
        />
      )}

      {/* Frameless Bubble Navbar — Brand Open on Left, Glowing Pill Bubbles With Icons */}
      <header className="topbar">
        <button
          type="button"
          onClick={() => setView('showroom')}
          style={{ display: 'flex', alignItems: 'center' }}
          aria-label="CARSVIEW Showroom home"
        >
          <BrandLogo size={38} />
        </button>

        <nav className="topbar-nav" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                className={`nav-bubble ${view === item.id ? 'active' : ''}`}
                onClick={() => setView(item.id)}
              >
                <Icon size={15} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div style={{ width: 42 }} />
      </header>

      <main style={{ background: '#08090c', minHeight: '100vh' }}>
        <div key={view} className="view-transition">
          {view === 'showroom' && (
            <VehicleInspectorView
              cars={CAR_MODELS}
              car={selectedCar}
              paint={paint}
              onSelectCar={(id) => handleSelectCar(id)}
              onPaintChange={setPaint}
              onOpenStudio={() => setView('configurator')}
              onOpenVersus={() => setView('versus')}
              onInitialLoadProgress={setFirstCarPct}
              onInitialLoadReady={() => setFirstCarReady(true)}
            />
          )}

          {view === 'configurator' && (
            <ConfiguratorStudioView
              car={selectedCar}
              paint={paint}
              onPaintChange={setPaint}
              rimId={rimId}
              caliperId={caliperId}
              carbonPackage={carbonPackage}
              aeroWing={aeroWing}
              onOpenReserve={() => setReserveOpen(true)}
              onSavedToast={showToast}
            />
          )}

          {view === 'aerolab' && (
            <AeroLabView car={selectedCar} paint={paint} onToast={showToast} />
          )}

          {view === 'versus' && (
            <VersusCockpitView
              cars={CAR_MODELS}
              onExploreCar={(id) => handleSelectCar(id, 'showroom')}
            />
          )}
        </div>
      </main>

      <ReserveModal
        open={reserveOpen}
        onClose={() => setReserveOpen(false)}
        car={selectedCar}
        paint={paint}
        rimId={rimId}
        caliperId={caliperId}
        carbonPackage={carbonPackage}
        aeroWing={aeroWing}
      />

      {toast && (
        <div
          className="glass-panel animate-fade-up"
          style={{
            position: 'fixed',
            bottom: 24,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 180,
            padding: '11px 20px',
            borderRadius: 'var(--radius-pill)',
            border: '1px solid var(--border-amber-bright)',
            fontSize: 12.5,
            fontWeight: 500,
            color: 'var(--amber-bright)',
            whiteSpace: 'nowrap',
          }}
        >
          {toast}
        </div>
      )}
    </div>
  );
};

export default App;
