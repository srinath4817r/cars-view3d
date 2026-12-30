import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Activity, Flame, Layers, Pause, Play, RotateCcw, Wind } from 'lucide-react';
import type { CarModelSpec, PaintFinish } from '../data/cars';
import { createUniversalCarRig } from '../three/universalCarLoader';
import { getStudioFloorTexture } from '../three/textures';
import { disposeSharedEnv, getGpuProfile, getSharedEnvTexture } from '../three/gpuProfile';
import { exhaustAudio } from '../audio/exhaustSynth';
import {
  captureCarPhotoBundle,
  getCachedSnapshots,
  hydrateCachedSnapshots,
  SHEET_CELL_POSITIONS,
  type CarSnapshotBundle,
} from '../three/capturePhotoSheet';

interface AeroLabViewProps {
  car: CarModelSpec;
  paint: PaintFinish;
  onToast: (msg: string) => void;
}

type LabTab = 'tunnel' | 'xray' | 'thermal' | 'telemetry';

/**
 * Aero & X-Ray Mechanical Lab:
 * - ONLY Aerodynamics ON by default
 * - Real snapshots inside the 4 mode buttons (hydrated from IndexedDB!)
 * - Pauses rendering when wind tunnel is paused & idle (low GPU on mobile!)
 */
export const AeroLabView: React.FC<AeroLabViewProps> = ({ car, paint }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const rigRef = useRef<Awaited<ReturnType<typeof createUniversalCarRig>> | null>(null);
  const fanRef = useRef<THREE.Group | null>(null);
  const dirtyRef = useRef(true);

  const [labTab, setLabTab] = useState<LabTab>('tunnel');
  const [aeroOn, setAeroOn] = useState(true);
  const [xrayOn, setXrayOn] = useState(false);
  const [thermalOn, setThermalOn] = useState(false);
  const [vortexOn, setVortexOn] = useState(false);
  const [drivetrainOn, setDrivetrainOn] = useState(false);
  const [windSpeed, setWindSpeed] = useState(280);
  const [running, setRunning] = useState(true);
  const [playingAudio, setPlayingAudio] = useState(false);
  const [snapshots, setSnapshots] = useState<CarSnapshotBundle | null>(null);

  const stateRef = useRef({ aeroOn, xrayOn, thermalOn, vortexOn, drivetrainOn, windSpeed, running });
  stateRef.current = { aeroOn, xrayOn, thermalOn, vortexOn, drivetrainOn, windSpeed, running };

  useEffect(() => {
    dirtyRef.current = true;
  }, [aeroOn, xrayOn, thermalOn, vortexOn, drivetrainOn, windSpeed, running]);

  useEffect(() => () => exhaustAudio.stop(), []);

  const speedRatio = windSpeed / 300;
  const liveDownforce = Math.round(car.downforceAt300 * speedRatio * speedRatio);
  const liveCooling = Math.round(car.coolingKw * (0.4 + 0.65 * speedRatio));

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const gpu = getGpuProfile();
    const renderer = new THREE.WebGLRenderer({
      antialias: gpu.antialiasStudio,
      powerPreference: gpu.isLowEnd ? 'low-power' : 'high-performance',
    });
    renderer.setPixelRatio(gpu.studioDpr);
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.shadowMap.enabled = false;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    container.appendChild(renderer.domElement);

    let contextLost = false;
    const onLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
    };
    const onRestored = () => {
      contextLost = false;
      dirtyRef.current = true;
    };
    renderer.domElement.addEventListener('webglcontextlost', onLost, false);
    renderer.domElement.addEventListener('webglcontextrestored', onRestored, false);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#090a0d');
    scene.fog = new THREE.FogExp2('#090a0d', 0.042);
    scene.environment = getSharedEnvTexture(renderer);

    const camera = new THREE.PerspectiveCamera(36, container.clientWidth / container.clientHeight, 0.1, 80);
    camera.position.set(6.8, 2.35, 7.2);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.target.set(0, 0.72, 0);
    controls.maxPolarAngle = Math.PI / 2 - 0.02;
    controls.minDistance = 2.8;
    controls.maxDistance = 12;
    controls.addEventListener('change', () => {
      dirtyRef.current = true;
    });

    scene.add(new THREE.HemisphereLight('#ffe0b8', '#151920', 0.72));
    const spot = new THREE.SpotLight('#ffdfb5', 145, 30, Math.PI / 3.4, 0.5, 1.0);
    spot.position.set(2.5, 7.6, 3.2);
    scene.add(spot);

    const cyan = new THREE.PointLight('#38bdf8', 5.0, 10);
    cyan.position.set(0, 1.2, 2.2);
    scene.add(cyan);

    const floorTex = getStudioFloorTexture();
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(42, 42),
      new THREE.MeshStandardMaterial({ color: '#101216', map: floorTex, roughness: 0.24, metalness: 0.55 })
    );
    floor.rotation.x = -Math.PI / 2;
    scene.add(floor);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(3.18, 3.26, 72),
      new THREE.MeshBasicMaterial({ color: '#f59e2d', transparent: true, opacity: 0.4, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.008;
    scene.add(ring);

    const fanBack = new THREE.Group();
    fanBack.position.set(0, 2.85, -6.5);
    const shroud = new THREE.Mesh(
      new THREE.TorusGeometry(3.2, 0.22, 12, 48),
      new THREE.MeshStandardMaterial({ color: '#202226', metalness: 0.74, roughness: 0.38 })
    );
    fanBack.add(shroud);
    const rotor = new THREE.Group();
    const hub = new THREE.Mesh(
      new THREE.CylinderGeometry(0.54, 0.54, 0.3, 20),
      new THREE.MeshStandardMaterial({ color: '#2b2d32', metalness: 0.85, roughness: 0.28 })
    );
    hub.rotation.x = Math.PI / 2;
    rotor.add(hub);
    const bladeMat = new THREE.MeshStandardMaterial({ color: '#2d2f34', metalness: 0.78, roughness: 0.32 });
    const bladeGeo = new THREE.BoxGeometry(0.3, 2.8, 0.06);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const blade = new THREE.Mesh(bladeGeo, bladeMat);
      blade.position.set(Math.cos(a) * 1.65, Math.sin(a) * 1.65, 0);
      blade.rotation.z = a + Math.PI / 2;
      blade.rotation.y = 0.36;
      rotor.add(blade);
    }
    fanBack.add(rotor);
    scene.add(fanBack);
    fanRef.current = rotor;

    // Lightweight streamline count on low-end/mobile devices
    const lineCount = gpu.isLowEnd ? 12 : 20;
    const cols = gpu.isLowEnd ? 4 : 5;
    const segs = gpu.isLowEnd ? 24 : 36;
    const streamGroup = new THREE.Group();
    scene.add(streamGroup);
    const lines: { line: THREE.Line; yBase: number; phase: number; mat: THREE.LineBasicMaterial }[] = [];
    for (let i = 0; i < lineCount; i++) {
      const row = Math.floor(i / cols);
      const col = i % cols;
      const xOff = (col - (cols - 1) / 2) * (gpu.isLowEnd ? 0.54 : 0.44);
      const yBase = 0.35 + row * 0.38;
      const pts: THREE.Vector3[] = [];
      for (let s = 0; s <= segs; s++) {
        const z = 4.2 - (s / segs) * 8.4;
        const hump = Math.exp(-Math.pow(z * 0.52, 2)) * (car.category === 'SUV' ? 0.65 : 0.45);
        pts.push(new THREE.Vector3(xOff, yBase + hump, z));
      }
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const mat = new THREE.LineBasicMaterial({ color: i % 3 === 0 ? '#ffd894' : '#f59e2d', transparent: true, opacity: 0.72 });
      const line = new THREE.Line(geo, mat);
      streamGroup.add(line);
      lines.push({ line, yBase, phase: i * 0.55, mat });
    }

    const memSnap = getCachedSnapshots(car.id, paint.id);
    setSnapshots(memSnap);
    let disposed = false;
    if (!memSnap) {
      hydrateCachedSnapshots(car.id, paint.id).then((hydrated) => {
        if (!disposed && hydrated) {
          setSnapshots(hydrated);
          if (hydrated.sideRightUrl) {
            document.documentElement.style.setProperty('--slider-car-img', `url(${hydrated.sideRightUrl})`);
          }
        }
      });
    }

    createUniversalCarRig(car, paint, { carbonPackage: true, aeroWing: true })
      .then((rig) => {
        if (disposed) {
          rig.dispose();
          return;
        }
        rig.setXRayFactor(stateRef.current.xrayOn ? 0.65 : 0);
        scene.add(rig.group);
        rigRef.current = rig;
        dirtyRef.current = true;
        window.requestAnimationFrame(() => {
          if (!disposed && rigRef.current === rig) {
            const b = captureCarPhotoBundle(renderer, scene, car, rig, paint, [floor, ring, fanBack, streamGroup]);
            if (b && !disposed) {
              setSnapshots(b);
              if (b.sideRightUrl) {
                document.documentElement.style.setProperty('--slider-car-img', `url(${b.sideRightUrl})`);
              }
            }
            dirtyRef.current = true;
          }
        });
      })
      .catch(() => {});

    const onResize = () => {
      if (!container) return;
      camera.aspect = container.clientWidth / container.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(container.clientWidth, container.clientHeight);
      dirtyRef.current = true;
    };
    const onVisibility = () => {
      if (!document.hidden) dirtyRef.current = true;
    };
    window.addEventListener('resize', onResize);
    document.addEventListener('visibilitychange', onVisibility);

    let raf = 0;
    let prev = performance.now();
    let elapsed = 0;
    const prevPos = new THREE.Vector3();
    const animate = (now: number) => {
      raf = requestAnimationFrame(animate);
      if (document.hidden || contextLost) return;
      const dt = Math.min(0.04, (now - prev) / 1000);
      prev = now;
      const st = stateRef.current;

      let active = dirtyRef.current;
      if (st.running) {
        elapsed += dt * Math.max(0.2, st.windSpeed / 180);
        if (fanRef.current) fanRef.current.rotation.z += dt * (st.windSpeed / 42);
        active = true;
      }

      if (rigRef.current) {
        rigRef.current.setXRayFactor(st.xrayOn || st.drivetrainOn ? 0.68 : 0);
        rigRef.current.setThermalMode(st.thermalOn);
      }

      streamGroup.visible = st.aeroOn;
      if (st.aeroOn && (st.running || dirtyRef.current)) {
        lines.forEach((sl, idx) => {
          sl.mat.color.set(st.thermalOn ? (idx % 2 === 0 ? '#fb923c' : '#38bdf8') : st.vortexOn && idx % 4 === 0 ? '#ffd894' : '#f59e2d');
          const attr = sl.line.geometry.attributes.position as THREE.BufferAttribute;
          for (let s = 0; s <= segs; s++) {
            const z = 4.2 - (s / segs) * 8.4;
            const hump = Math.exp(-Math.pow(z * 0.52, 2)) * (car.category === 'SUV' ? 0.68 : 0.44);
            const flutter = Math.sin(z * 2.5 + elapsed * 4.5 + sl.phase) * (st.vortexOn && z < -1.0 ? 0.09 : 0.025);
            attr.setY(s, Math.max(0.16, sl.yBase + hump + flutter));
          }
          attr.needsUpdate = true;
        });
      }

      prevPos.copy(camera.position);
      controls.update();
      if (camera.position.distanceToSquared(prevPos) > 1e-6) active = true;

      if (active) {
        dirtyRef.current = false;
        renderer.render(scene, camera);
      }
    };
    raf = requestAnimationFrame(animate);

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibility);
      renderer.domElement.removeEventListener('webglcontextlost', onLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onRestored);
      controls.dispose();
      bladeGeo.dispose();
      bladeMat.dispose();
      rigRef.current?.dispose();
      disposeSharedEnv(renderer);
      renderer.dispose();
      if (renderer.domElement.parentNode === container) container.removeChild(renderer.domElement);
    };
  }, [car, paint]);

  const toggleSound = () => {
    if (playingAudio) {
      exhaustAudio.stop();
      setPlayingAudio(false);
    } else {
      setPlayingAudio(true);
      exhaustAudio.playRev(car.exhaustType, `aero-${car.id}`, () => setPlayingAudio(false));
    }
  };

  const callouts = [
    { label: car.engine, top: '26%', left: '37%' },
    { label: 'Active Intercoolers', top: '70%', left: '33%' },
    { label: 'Carbon-Ceramic Brakes', top: '76%', left: '46%' },
    { label: car.drivetrain, top: '69%', left: '60%' },
    { label: 'Rear Aero Diffuser', top: '58%', left: '68%' },
  ];

  const dragPts = Array.from({ length: 12 }, (_, i) => {
    const v = i / 11;
    return `${v * 200},${54 - Math.pow(v, 2) * 46}`;
  }).join(' ');

  return (
    <section style={{ position: 'relative', width: '100%', height: '100vh', minHeight: 720, background: '#090a0d', overflow: 'hidden' }}>
      <div ref={containerRef} style={{ position: 'absolute', inset: 0 }} />

      {(xrayOn || drivetrainOn) &&
        callouts.map((c) => (
          <div
            key={c.label}
            style={{
              position: 'absolute',
              top: c.top,
              left: c.left,
              transform: 'translate(-50%, -50%)',
              zIndex: 9,
              pointerEvents: 'none',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 7,
              padding: '4px 10px',
              borderRadius: 999,
              background: 'rgba(12,14,18,0.78)',
              border: '1px solid rgba(255,190,99,0.45)',
              fontFamily: 'var(--font-sans)',
              fontSize: 10.5,
              fontWeight: 500,
              color: 'var(--text-primary)',
              backdropFilter: 'blur(8px)',
              whiteSpace: 'nowrap',
            }}
          >
            <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--amber-bright)', boxShadow: '0 0 8px var(--amber)' }} />
            {c.label}
          </div>
        ))}

      <div
        style={{
          position: 'absolute',
          top: 96,
          left: 24,
          right: 24,
          zIndex: 14,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          pointerEvents: 'none',
        }}
      >
        <div style={{ fontFamily: 'var(--font-mono)', fontSize: 11, letterSpacing: '0.18em', color: 'var(--amber-bright)' }}>
          ● 03 // AERO &amp; X-RAY MECHANICAL LAB &bull; <strong style={{ color: 'var(--text-primary)' }}>{car.name.toUpperCase()}</strong>
        </div>
        <div className="glass-panel" style={{ display: 'flex', gap: 6, padding: 5, borderRadius: 12, pointerEvents: 'auto' }}>
          {([
            { id: 'tunnel', label: 'Wind Tunnel', cell: 'side' as const },
            { id: 'xray', label: 'X-Ray Structural', cell: 'front' as const },
            { id: 'thermal', label: 'Thermal Flow', cell: 'rear' as const },
            { id: 'telemetry', label: 'Active Telemetry', cell: 'top' as const },
          ] as { id: LabTab; label: string; cell: 'side' | 'front' | 'rear' | 'top' }[]).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setLabTab(t.id);
                if (t.id === 'thermal') setThermalOn(true);
                else if (t.id === 'xray') {
                  setThermalOn(false);
                  setXrayOn(true);
                } else setThermalOn(false);
              }}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 7,
                padding: '5px 11px 5px 5px',
                borderRadius: 9,
                fontFamily: 'var(--font-display)',
                fontSize: 10,
                fontWeight: 600,
                textTransform: 'uppercase',
                background: labTab === t.id ? 'var(--amber-soft)' : 'transparent',
                color: labTab === t.id ? 'var(--amber-bright)' : 'var(--text-secondary)',
                border: labTab === t.id ? '1px solid var(--border-amber)' : '1px solid transparent',
              }}
            >
              {snapshots?.photoSheetUrl && (
                <span
                  style={{
                    width: 34,
                    height: 20,
                    borderRadius: 5,
                    backgroundImage: `url(${snapshots.photoSheetUrl})`,
                    backgroundSize: '300% 200%',
                    backgroundPosition: SHEET_CELL_POSITIONS[t.cell],
                    border: '1px solid rgba(255,255,255,0.14)',
                    flexShrink: 0,
                  }}
                />
              )}
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <aside
        className="glass-panel responsive-panel"
        style={{
          position: 'absolute',
          top: 142,
          left: 22,
          width: 268,
          zIndex: 14,
          borderRadius: 'var(--radius-md)',
          padding: 18,
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
        }}
      >
        <div style={{ fontFamily: 'var(--font-display)', fontSize: 12, fontWeight: 700, letterSpacing: '0.1em' }}>
          SIMULATION LAYERS
        </div>

        {[
          { label: 'Aerodynamics', icon: Wind, val: aeroOn, set: setAeroOn },
          { label: 'X-Ray Chassis', icon: Layers, val: xrayOn, set: setXrayOn },
          { label: 'Thermal Mapping', icon: Flame, val: thermalOn, set: setThermalOn },
          { label: 'Vortex Flow', icon: Activity, val: vortexOn, set: setVortexOn },
          { label: 'Drivetrain', icon: Layers, val: drivetrainOn, set: setDrivetrainOn },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <div key={item.label} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '7px 10px', borderRadius: 9, background: item.val ? 'rgba(245,158,45,0.1)' : 'rgba(255,255,255,0.03)', border: item.val ? '1px solid var(--border-amber)' : '1px solid var(--border-subtle)' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
                <Icon size={14} color={item.val ? '#ffbe63' : '#8a8d94'} />
                {item.label}
              </span>
              <button type="button" className={`studio-toggle ${item.val ? 'on' : ''}`} style={{ transform: 'scale(0.86)' }} onClick={() => item.set(!item.val)} />
            </div>
          );
        })}

        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontFamily: 'var(--font-mono)', fontSize: 9.5, color: 'var(--text-muted)', marginBottom: 5 }}>
            <span>AIRFLOW VELOCITY</span>
            <strong style={{ color: 'var(--amber-bright)' }}>{windSpeed} KM/H</strong>
          </div>
          <input type="range" className="studio-slider" min={40} max={400} value={windSpeed} onChange={(e) => setWindSpeed(Number(e.target.value))} />
        </div>

        <button type="button" className="amber-btn" onClick={() => setRunning((r) => !r)}>
          {running ? <Pause size={14} /> : <Play size={14} />}
          {running ? 'Pause Wind Tunnel' : 'Run Wind Tunnel'}
        </button>
        <button
          type="button"
          className="ghost-btn"
          style={{ padding: '9px 12px', fontSize: 10.5 }}
          onClick={() => {
            setWindSpeed(280);
            setThermalOn(false);
            setAeroOn(true);
            setXrayOn(false);
            setVortexOn(false);
            setDrivetrainOn(false);
          }}
        >
          <RotateCcw size={13} /> Reset Streamlines
        </button>
      </aside>

      <aside
        className="glass-panel responsive-panel"
        style={{
          position: 'absolute',
          top: 142,
          right: 22,
          width: 268,
          zIndex: 14,
          borderRadius: 'var(--radius-md)',
          padding: 18,
          display: 'flex',
          flexDirection: 'column',
          gap: 13,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, letterSpacing: '0.14em', color: 'var(--amber-bright)' }}>
            LIVE TELEMETRY // 04
          </span>
          <span className="live-dot" />
        </div>

        <div style={{ padding: 12, borderRadius: 10, background: 'rgba(255,255,255,0.035)', border: '1px solid var(--border-subtle)' }}>
          <div style={{ fontFamily: 'var(--font-display)', fontSize: 28, fontWeight: 700, lineHeight: 1 }}>
            {liveDownforce} <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>KG</span>
          </div>
          <div style={{ marginTop: 4, fontFamily: 'var(--font-mono)', fontSize: 9, color: 'var(--text-muted)' }}>
            DOWNFORCE @ {windSpeed} KM/H
          </div>
          <div style={{ marginTop: 7, height: 4, borderRadius: 99, background: 'rgba(255,255,255,0.1)', overflow: 'hidden' }}>
            <div style={{ width: `${Math.min(100, (liveDownforce / 1400) * 100)}%`, height: '100%', background: 'linear-gradient(90deg, #e08319, #ffd082)' }} />
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', alignItems: 'center', padding: 12, borderRadius: 10, background: 'rgba(255,255,255,0.035)', border: '1px solid var(--border-subtle)' }}>
          <div>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 24, fontWeight: 700 }}>
              {car.dragCd.toFixed(2)} <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Cd</span>
            </div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 8.5, color: 'var(--text-muted)' }}>DRAG COEFFICIENT</div>
          </div>
          <svg width="56" height="34" viewBox="0 0 56 34">
            <path d="M6 28 A22 22 0 0 1 50 28" fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="5" strokeLinecap="round" />
            <path d="M6 28 A22 22 0 0 1 40 12" fill="none" stroke="#ffbe63" strokeWidth="5" strokeLinecap="round" />
          </svg>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <div style={{ padding: 10, borderRadius: 10, background: 'rgba(255,255,255,0.035)', border: '1px solid var(--border-subtle)' }}>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 14, fontWeight: 700 }}>{car.frontBalancePct}% / {100 - car.frontBalancePct}%</div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 8, color: 'var(--text-muted)', marginTop: 2 }}>BALANCE</div>
          </div>
          <div style={{ padding: 10, borderRadius: 10, background: 'rgba(255,255,255,0.035)', border: '1px solid var(--border-subtle)' }}>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 14, fontWeight: 700 }}>{liveCooling} kW</div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 8, color: 'var(--text-muted)', marginTop: 2 }}>COOLING</div>
          </div>
        </div>

        <div style={{ padding: 10, borderRadius: 10, background: 'rgba(255,255,255,0.035)', border: '1px solid var(--border-subtle)' }}>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 9, color: 'var(--text-muted)', marginBottom: 4 }}>DRAG VS VELOCITY</div>
          <svg viewBox="0 0 200 58" style={{ width: '100%', height: 56 }}>
            <polyline points={dragPts} fill="none" stroke="#ffbe63" strokeWidth="2.2" />
            <circle cx={(windSpeed / 400) * 200} cy={54 - Math.pow(windSpeed / 400, 2) * 46} r="4" fill="#fff" stroke="#f59e2d" strokeWidth="2" />
          </svg>
        </div>

        <button
          type="button"
          onClick={toggleSound}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            padding: '10px 12px',
            borderRadius: 10,
            background: 'rgba(245,158,45,0.08)',
            border: `1px solid ${playingAudio ? 'var(--border-amber-bright)' : 'var(--border-subtle)'}`,
          }}
        >
          <span style={{ width: 28, height: 28, borderRadius: '50%', background: 'linear-gradient(135deg, #ffc46e, #f59e2d)', color: '#120d06', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            {playingAudio ? <Pause size={13} /> : <Play size={13} style={{ marginLeft: 1 }} />}
          </span>
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, letterSpacing: '0.12em', color: 'var(--amber-bright)' }}>
            {playingAudio ? 'PLAYING REV...' : 'ENGINE REV SOUND'}
          </span>
        </button>
      </aside>
    </section>
  );
};
