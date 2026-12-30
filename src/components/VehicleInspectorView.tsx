import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { ArrowRight, Pause, Play, Volume2 } from 'lucide-react';
import { formatCurrency, PAINT_FINISHES, type CarModelSpec, type PaintFinish } from '../data/cars';
import type { CarRig } from '../three/types';
import { createUniversalCarRig } from '../three/universalCarLoader';
import { disposeSharedEnv, getGpuProfile, getSharedEnvTexture } from '../three/gpuProfile';
import { exhaustAudio } from '../audio/exhaustSynth';
import { MiniCarSwatch } from './CarIconButtons';
import { BrandBadge, getMarqueDisplayName, getMarqueFromCarId } from './BrandBadges';
import {
  captureCarPhotoBundle,
  getCachedSnapshots,
  hydrateCachedSnapshots,
  type CarSnapshotBundle,
} from '../three/capturePhotoSheet';

interface VehicleInspectorViewProps {
  cars: CarModelSpec[];
  car: CarModelSpec;
  paint: PaintFinish;
  onSelectCar: (carId: string) => void;
  onPaintChange: (paint: PaintFinish) => void;
  onOpenStudio: () => void;
  onOpenVersus: () => void;
  onInitialLoadProgress?: (pct: number) => void;
  onInitialLoadReady?: () => void;
}

type AnglePreset = 'front' | 'side' | 'rear' | 'interior';
type HudTab = 'power' | 'aero' | 'chassis' | 'audio';

const EXTERIOR_ANGLES: Record<
  Exclude<AnglePreset, 'interior'>,
  { pos: [number, number, number]; target: [number, number, number]; fov: number }
> = {
  front: { pos: [4.5, 1.55, 5.45], target: [0, 0.72, 0], fov: 35 },
  side: { pos: [7.5, 1.32, 0.01], target: [0, 0.72, 0], fov: 35 },
  rear: { pos: [-4.4, 1.55, -5.2], target: [0, 0.72, 0], fov: 35 },
};

const RadialGauge: React.FC<{
  valueText: string;
  unit: string;
  label: string;
  pct: number;
  accent: string;
  accentBright: string;
}> = ({ valueText, unit, label, pct, accent, accentBright }) => {
  const clamped = Math.max(0.08, Math.min(1, pct));
  const r = 42;
  const startAngle = -215;
  const sweep = 250;
  const endAngle = startAngle + sweep * clamped;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const polar = (deg: number, rad = r) => ({
    x: 56 + rad * Math.cos(toRad(deg)),
    y: 56 + rad * Math.sin(toRad(deg)),
  });
  const bgStart = polar(startAngle);
  const bgEnd = polar(startAngle + sweep);
  const valEnd = polar(endAngle);
  const largeBg = sweep > 180 ? 1 : 0;
  const largeVal = sweep * clamped > 180 ? 1 : 0;
  const needle = polar(endAngle, r - 6);

  return (
    <div
      style={{
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        padding: '6px 4px 8px',
        borderRadius: 12,
        background: 'rgba(255,255,255,0.025)',
        border: '1px solid rgba(255,255,255,0.065)',
      }}
    >
      <svg width="108" height="92" viewBox="0 0 112 96">
        <defs>
          <linearGradient id={`g-${label}`} x1="0" y1="1" x2="1" y2="0">
            <stop offset="0%" stopColor={accent} />
            <stop offset="100%" stopColor={accentBright} />
          </linearGradient>
        </defs>
        {/* Outer tick dashes */}
        {Array.from({ length: 13 }, (_, i) => {
          const deg = startAngle + (sweep * i) / 12;
          const p1 = polar(deg, r - 8);
          const p2 = polar(deg, r - 3);
          return (
            <line
              key={i}
              x1={p1.x}
              y1={p1.y}
              x2={p2.x}
              y2={p2.y}
              stroke="rgba(255,255,255,0.22)"
              strokeWidth={i % 3 === 0 ? 1.6 : 1}
            />
          );
        })}
        {/* Track arc */}
        <path
          d={`M ${bgStart.x} ${bgStart.y} A ${r} ${r} 0 ${largeBg} 1 ${bgEnd.x} ${bgEnd.y}`}
          fill="none"
          stroke="rgba(255,255,255,0.1)"
          strokeWidth="6.5"
          strokeLinecap="round"
        />
        {/* Glowing progress arc */}
        <path
          d={`M ${bgStart.x} ${bgStart.y} A ${r} ${r} 0 ${largeVal} 1 ${valEnd.x} ${valEnd.y}`}
          fill="none"
          stroke={`url(#g-${label})`}
          strokeWidth="6.5"
          strokeLinecap="round"
          style={{ filter: `drop-shadow(0 0 6px ${accent})` }}
        />
        {/* Indicator dot */}
        <circle cx={needle.x} cy={needle.y} r="3" fill="#fff" style={{ filter: `drop-shadow(0 0 6px ${accentBright})` }} />
        <text x="56" y="56" textAnchor="middle" fill="#f4f1ea" fontFamily="Space Grotesk, sans-serif" fontWeight="700" fontSize="19">
          {valueText}
        </text>
        <text x="56" y="70" textAnchor="middle" fill={accentBright} fontFamily="JetBrains Mono, monospace" fontSize="8.5" letterSpacing="1">
          {unit}
        </text>
        <text x="56" y="86" textAnchor="middle" fill="rgba(200,204,212,0.7)" fontFamily="Inter, sans-serif" fontSize="8.5" letterSpacing="0.5">
          {label}
        </text>
      </svg>
    </div>
  );
};

/**
 * Redesigned Dome Showroom (Direct Landing View — replaces Arena!):
 * - Horizontal scrollable fleet selector strip with crisp brand crest logos & car names
 * - Sci-fi ribbed dome stage with color-synced concentric energy coil rings & spotlight cone
 * - Giant metallic backlit car name sitting physically BEHIND the rotating 3D car (depth layering!)
 * - Right-hand RACE TELEMETRY / TRACK HUD with 4 radial arc gauges, sub-tabs & real-time audio waveform
 */
export const VehicleInspectorView: React.FC<VehicleInspectorViewProps> = ({
  cars,
  car,
  paint,
  onSelectCar,
  onPaintChange,
  onOpenStudio,
  onOpenVersus,
  onInitialLoadProgress,
  onInitialLoadReady,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const stripRef = useRef<HTMLDivElement>(null);
  const plateRef = useRef<THREE.Group | null>(null);
  const carSlotRef = useRef<THREE.Group | null>(null);
  const rigRef = useRef<CarRig | null>(null);
  const haloMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const coilMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const domeRimMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const cabinLightRef = useRef<THREE.PointLight | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const stagePropsRef = useRef<THREE.Object3D[]>([]);
  const spinRef = useRef(true);
  const dirtyRef = useRef(true);
  const firstReadyFiredRef = useRef(false);

  const [angle, setAngle] = useState<AnglePreset>('front');
  const [hudTab, setHudTab] = useState<HudTab>('power');
  const [spinning, setSpinning] = useState(true);
  const [loadPct, setLoadPct] = useState<number | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [playingAudio, setPlayingAudio] = useState(false);
  const [waveBars, setWaveBars] = useState<number[]>(() => new Array(22).fill(0.18));
  const [snapshotBundle, setSnapshotBundle] = useState<CarSnapshotBundle | null>(null);
  const [thumbMap, setThumbMap] = useState<Record<string, string>>({});

  const allowedPaints = car.factoryColorOnly
    ? []
    : car.availablePaintIds
      ? PAINT_FINISHES.filter((p) => car.availablePaintIds!.includes(p.id))
      : PAINT_FINISHES;

  spinRef.current = spinning;

  useEffect(() => () => exhaustAudio.stop(), []);

  // Hydrate cached mini car thumbnails for the top horizontal selector strip
  useEffect(() => {
    let active = true;
    cars.forEach((c) => {
      const mem = getCachedSnapshots(c.id, c.defaultPaintId);
      if (mem?.sideRightUrl) {
        setThumbMap((prev) => (prev[c.id] ? prev : { ...prev, [c.id]: mem.sideRightUrl }));
      } else {
        hydrateCachedSnapshots(c.id, c.defaultPaintId).then((b) => {
          if (active && b?.sideRightUrl) {
            setThumbMap((prev) => (prev[c.id] ? prev : { ...prev, [c.id]: b.sideRightUrl }));
          }
        });
      }
    });
    return () => {
      active = false;
    };
  }, [cars]);

  // Real-time exhaust waveform animation synced to AnalyserNode
  useEffect(() => {
    if (!playingAudio) {
      setWaveBars(new Array(22).fill(0.16));
      return;
    }
    let raf = 0;
    const tick = () => {
      setWaveBars(exhaustAudio.getWaveformLevels(22).map((v) => Math.max(0.12, v)));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playingAudio]);

  // Auto-scroll active car chip into view inside horizontal strip
  useEffect(() => {
    const el = stripRef.current?.querySelector(`[data-car-chip="${car.id}"]`) as HTMLElement | null;
    el?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  }, [car.id]);

  // Transparent WebGL canvas so the giant backlit metallic car name sits physically BEHIND the 3D car!
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const gpu = getGpuProfile();
    const renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: gpu.antialiasStudio,
      powerPreference: gpu.isLowEnd ? 'low-power' : 'high-performance',
    });
    renderer.setPixelRatio(gpu.studioDpr);
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.setClearColor(0x000000, 0);
    renderer.shadowMap.enabled = false;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.02;
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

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
    scene.environment = getSharedEnvTexture(renderer);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(35, container.clientWidth / container.clientHeight, 0.04, 60);
    camera.position.set(...EXTERIOR_ANGLES.front.pos);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.minDistance = 2.0;
    controls.maxDistance = 12;
    controls.maxPolarAngle = Math.PI / 2 - 0.02;
    controls.target.set(...EXTERIOR_ANGLES.front.target);
    controls.addEventListener('change', () => {
      dirtyRef.current = true;
    });
    controlsRef.current = controls;

    // Clean dome overhead lighting
    scene.add(new THREE.HemisphereLight('#f6eadc', '#181a20', 0.56));
    const key = new THREE.SpotLight('#fff1dc', 82, 28, Math.PI / 3.0, 0.62, 1.12);
    key.position.set(2.4, 8.6, 4.6);
    scene.add(key);
    const rimAmber = new THREE.DirectionalLight('#ffb85c', 0.92);
    rimAmber.position.set(-5.8, 3.2, -4.5);
    scene.add(rimAmber);
    const rimCool = new THREE.DirectionalLight('#c4dcf5', 0.78);
    rimCool.position.set(6.0, 2.8, 3.2);
    scene.add(rimCool);

    const cabinLight = new THREE.PointLight('#fff6ea', 0, 4.5, 2.0);
    cabinLight.position.set(0, 1.15, 0.25);
    scene.add(cabinLight);
    cabinLightRef.current = cabinLight;

    // Glowing Concentric Energy Coil Turntable (color-synced to active paint!)
    const plateGroup = new THREE.Group();
    scene.add(plateGroup);
    plateRef.current = plateGroup;

    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(3.25, 3.48, 0.14, 72),
      new THREE.MeshStandardMaterial({ color: '#14161b', roughness: 0.22, metalness: 0.72 })
    );
    disc.position.y = -0.07;
    plateGroup.add(disc);

    const haloMat = new THREE.MeshBasicMaterial({ color: paint.uiBright, side: THREE.DoubleSide });
    haloMatRef.current = haloMat;
    const halo = new THREE.Mesh(new THREE.RingGeometry(3.22, 3.36, 96), haloMat);
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = 0.006;
    plateGroup.add(halo);

    const coilMat = new THREE.MeshBasicMaterial({
      color: paint.uiAccent,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
    });
    coilMatRef.current = coilMat;
    const innerCoil = new THREE.Mesh(new THREE.RingGeometry(2.68, 2.74, 96), coilMat);
    innerCoil.rotation.x = -Math.PI / 2;
    innerCoil.position.y = 0.006;
    plateGroup.add(innerCoil);

    const outerCoil = new THREE.Mesh(new THREE.RingGeometry(3.54, 3.59, 96), coilMat);
    outerCoil.rotation.x = -Math.PI / 2;
    outerCoil.position.y = 0.004;
    plateGroup.add(outerCoil);

    const tickMat = new THREE.MeshBasicMaterial({ color: '#ffd996', transparent: true, opacity: 0.52 });
    const ticks: THREE.Object3D[] = [];
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      const tick = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.005, i % 9 === 0 ? 0.22 : 0.1), tickMat);
      tick.position.set(Math.sin(a) * 3.0, 0.006, Math.cos(a) * 3.0);
      tick.rotation.y = a;
      plateGroup.add(tick);
      ticks.push(tick);
    }

    // Subtle glowing lower dome coil rim (hugs the floor edge of the dome)
    const domeRimMat = new THREE.MeshBasicMaterial({
      color: paint.uiAccent,
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
    });
    domeRimMatRef.current = domeRimMat;
    const glowSkirt = new THREE.Mesh(
      new THREE.CylinderGeometry(3.26, 3.26, 0.34, 72, 1, true),
      new THREE.MeshBasicMaterial({
        color: paint.uiBright,
        transparent: true,
        opacity: 0.1,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    glowSkirt.position.y = 0.17;
    plateGroup.add(glowSkirt);

    stagePropsRef.current = [disc, halo, innerCoil, outerCoil, glowSkirt, ...ticks];

    const carSlot = new THREE.Group();
    plateGroup.add(carSlot);
    carSlotRef.current = carSlot;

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
    const prevPos = new THREE.Vector3();
    const animate = (now: number) => {
      raf = requestAnimationFrame(animate);
      if (document.hidden || contextLost) return;
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;

      let active = dirtyRef.current;
      if (spinRef.current && plateRef.current) {
        plateRef.current.rotation.y += dt * 0.11;
        active = true;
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
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibility);
      renderer.domElement.removeEventListener('webglcontextlost', onLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onRestored);
      controls.dispose();
      rigRef.current?.dispose();
      disposeSharedEnv(renderer);
      renderer.dispose();
      if (renderer.domElement.parentNode === container) container.removeChild(renderer.domElement);
    };
  }, []);

  // Load selected car model (fast single-model load via Cache API!)
  useEffect(() => {
    const slot = carSlotRef.current;
    if (!slot) return;
    let cancelled = false;

    if (rigRef.current) {
      slot.remove(rigRef.current.group);
      rigRef.current.dispose();
      rigRef.current = null;
    }

    setAngle('front');
    if (controlsRef.current && cameraRef.current) {
      const cfg = EXTERIOR_ANGLES.front;
      if (cabinLightRef.current) cabinLightRef.current.intensity = 0;
      controlsRef.current.enableZoom = true;
      controlsRef.current.rotateSpeed = 0.9;
      controlsRef.current.minDistance = 2.0;
      controlsRef.current.maxDistance = 12;
      controlsRef.current.minPolarAngle = 0;
      controlsRef.current.maxPolarAngle = Math.PI / 2 - 0.02;
      cameraRef.current.fov = cfg.fov;
      cameraRef.current.position.set(...cfg.pos);
      cameraRef.current.updateProjectionMatrix();
      controlsRef.current.target.set(...cfg.target);
      controlsRef.current.update();
    }

    setLoadPct(8);
    setLoadError(null);
    const memSnap = getCachedSnapshots(car.id, paint.id);
    setSnapshotBundle(memSnap);
    if (!memSnap) {
      hydrateCachedSnapshots(car.id, paint.id).then((hydrated) => {
        if (!cancelled && hydrated) {
          setSnapshotBundle(hydrated);
          if (hydrated.sideRightUrl) {
            document.documentElement.style.setProperty('--slider-car-img', `url(${hydrated.sideRightUrl})`);
            setThumbMap((prev) => ({ ...prev, [car.id]: hydrated.sideRightUrl }));
          }
        }
      });
    }

    createUniversalCarRig(car, paint, {
      carbonPackage: true,
      aeroWing: true,
      onProgress: (pct) => {
        if (!cancelled) {
          setLoadPct(pct);
          if (!firstReadyFiredRef.current) onInitialLoadProgress?.(pct);
        }
      },
    })
      .then((rig) => {
        if (cancelled) {
          rig.dispose();
          return;
        }
        slot.add(rig.group);
        rigRef.current = rig;
        setLoadPct(null);
        dirtyRef.current = true;
        if (!firstReadyFiredRef.current) {
          firstReadyFiredRef.current = true;
          onInitialLoadProgress?.(100);
          onInitialLoadReady?.();
        }
        window.requestAnimationFrame(() => {
          if (!cancelled && rendererRef.current && sceneRef.current && rigRef.current === rig) {
            const b = captureCarPhotoBundle(rendererRef.current, sceneRef.current, car, rig, paint, stagePropsRef.current);
            if (b) {
              setSnapshotBundle(b);
              if (b.sideRightUrl) {
                document.documentElement.style.setProperty('--slider-car-img', `url(${b.sideRightUrl})`);
                setThumbMap((prev) => ({ ...prev, [car.id]: b.sideRightUrl }));
              }
            }
            dirtyRef.current = true;
          }
        });
      })
      .catch((err) => {
        if (!cancelled) {
          setLoadPct(null);
          if (!firstReadyFiredRef.current) {
            firstReadyFiredRef.current = true;
            onInitialLoadReady?.();
          }
          const msg = err instanceof Error ? err.message : String(err);
          setLoadError(`3D Model Load Error: ${msg}`);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [car]);

  // Live paint color sync to 3D car + dome energy coil rings
  useEffect(() => {
    rigRef.current?.setPaint(paint);
    if (haloMatRef.current) haloMatRef.current.color.set(paint.uiBright);
    if (coilMatRef.current) coilMatRef.current.color.set(paint.uiAccent);
    if (domeRimMatRef.current) domeRimMatRef.current.color.set(paint.uiAccent);
    dirtyRef.current = true;
  }, [paint]);

  const applyAngle = (preset: AnglePreset) => {
    setAngle(preset);
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;

    if (preset === 'interior') {
      const cfg = car.interiorCamera;
      setSpinning(false);
      if (plateRef.current) plateRef.current.rotation.y = 0;
      ctrl.enableRotate = true;
      ctrl.enableZoom = false;
      ctrl.enablePan = false;
      ctrl.rotateSpeed = -0.48;
      ctrl.minDistance = 0.05;
      ctrl.maxDistance = 0.07;
      ctrl.minPolarAngle = 0.32;
      ctrl.maxPolarAngle = Math.PI - 0.32;
      cam.fov = cfg.fov;
      cam.position.set(cfg.pos[0], cfg.pos[1] + 0.005, cfg.pos[2] - 0.06);
      cam.updateProjectionMatrix();
      ctrl.target.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
      ctrl.update();
      if (cabinLightRef.current) {
        cabinLightRef.current.position.set(cfg.pos[0], cfg.pos[1] + 0.12, cfg.pos[2] + 0.28);
        cabinLightRef.current.intensity = 0.58;
      }
    } else {
      if (cabinLightRef.current) cabinLightRef.current.intensity = 0;
      const cfg = EXTERIOR_ANGLES[preset];
      setSpinning(preset === 'front');
      ctrl.enableRotate = true;
      ctrl.enableZoom = true;
      ctrl.rotateSpeed = 0.9;
      ctrl.minDistance = 2.0;
      ctrl.maxDistance = 12;
      ctrl.minPolarAngle = 0;
      ctrl.maxPolarAngle = Math.PI / 2 - 0.02;
      cam.fov = cfg.fov;
      cam.position.set(...cfg.pos);
      cam.updateProjectionMatrix();
      ctrl.target.set(...cfg.target);
      ctrl.update();
    }
    dirtyRef.current = true;
  };

  const toggleSound = () => {
    if (playingAudio) {
      exhaustAudio.stop();
      setPlayingAudio(false);
    } else {
      setPlayingAudio(true);
      exhaustAudio.playRev(car.exhaustType, `show-${car.id}`, () => setPlayingAudio(false));
    }
  };

  const hudRows =
    hudTab === 'power'
      ? [
          { k: 'ENGINE', v: car.displacement, p: 0.9 },
          { k: 'TRANSMISSION', v: car.transmission, p: 0.78 },
          { k: 'DRIVETRAIN', v: car.drivetrain, p: 0.72 },
          { k: 'CURB WEIGHT', v: `${car.weightKg.toLocaleString()} kg`, p: Math.min(1, car.weightKg / 2640) },
          { k: 'BASE PRICE', v: formatCurrency(car.price), p: Math.min(1, Math.max(0.22, car.price / 3500000)) },
        ]
      : hudTab === 'aero'
        ? [
            { k: 'DRAG COEFF.', v: `${car.dragCd.toFixed(2)} Cd`, p: 1 - car.dragCd },
            { k: 'DOWNFORCE', v: `${car.downforceAt300} kg @ 300`, p: Math.min(1, car.downforceAt300 / 1300) },
            { k: 'AERO BALANCE', v: `${car.frontBalancePct}% / ${100 - car.frontBalancePct}%`, p: car.frontBalancePct / 100 },
            { k: 'COOLING FLOW', v: `${car.coolingKw} kW`, p: Math.min(1, car.coolingKw / 180) },
            { k: 'LAP BENCHMARK', v: car.lapTime, p: 0.84 },
          ]
        : hudTab === 'chassis'
          ? [
              { k: 'LENGTH', v: `${car.dimensions.length.toFixed(2)} m`, p: car.dimensions.length / 5.4 },
              { k: 'WIDTH', v: `${car.dimensions.width.toFixed(2)} m`, p: car.dimensions.width / 2.2 },
              { k: 'WHEELBASE', v: `${car.dimensions.wheelbase.toFixed(2)} m`, p: car.dimensions.wheelbase / 3.2 },
              { k: 'CARGO SPACE', v: `${car.cargoLiters} L`, p: Math.min(1, car.cargoLiters / 1050) },
              { k: 'MODEL FILE', v: car.modelSizeLabel, p: 0.76 },
            ]
          : [
              { k: 'REDLINE', v: car.redline, p: 0.92 },
              { k: 'PEAK TORQUE', v: `${car.torqueNm} Nm @ ${car.torqueRpm}`, p: Math.min(1, car.torqueNm / 1600) },
              { k: 'ARCHITECTURE', v: car.exhaustType.toUpperCase(), p: 0.88 },
              { k: 'ACOUSTICS', v: 'Firing-Order Harmonic Synth', p: 0.94 },
              { k: 'OUTPUT MODE', v: 'Clean No-Smoke Exhaust', p: 1 },
            ];

  const isInterior = angle === 'interior';
  const marqueName = getMarqueDisplayName(getMarqueFromCarId(car.id));

  return (
    <section
      className="responsive-split"
      style={{
        minHeight: '100vh',
        padding: '96px 24px 24px',
        background: `radial-gradient(ellipse 68% 45% at 38% 18%, ${paint.uiAccent}16 0%, #090a0d 55%, #060709 100%)`,
        display: 'grid',
        gridTemplateColumns: 'minmax(360px, 1.24fr) minmax(350px, 0.76fr)',
        gap: 20,
        alignItems: 'stretch',
      }}
    >
      {/* Left Dome Showroom Stage */}
      <div
        style={{
          position: 'relative',
          minHeight: 610,
          borderRadius: 'var(--radius-lg)',
          overflow: 'hidden',
          border: `1px solid ${paint.uiAccent}44`,
          background: '#08090c',
          boxShadow: `0 24px 64px rgba(0,0,0,0.68), 0 0 36px ${paint.uiAccent}1a`,
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        {/* Scrollable Car Selector Strip With Original Brand Logos & Mini Car Thumbnails */}
        <div
          ref={stripRef}
          className="hide-scrollbar"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '10px 12px',
            overflowX: 'auto',
            borderBottom: '1px solid rgba(255,255,255,0.08)',
            background: 'rgba(11,12,16,0.94)',
            zIndex: 14,
          }}
        >
          {cars.map((c) => {
            const active = c.id === car.id;
            return (
              <button
                key={c.id}
                type="button"
                data-car-chip={c.id}
                onClick={() => onSelectCar(c.id)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '6px 12px 6px 8px',
                  borderRadius: 999,
                  flexShrink: 0,
                  background: active ? `${paint.uiAccent}26` : 'rgba(255,255,255,0.04)',
                  border: active ? `1px solid ${paint.uiBright}` : '1px solid rgba(255,255,255,0.09)',
                  boxShadow: active ? `0 0 16px ${paint.uiAccent}44` : 'none',
                  transition: 'all 0.2s ease',
                }}
              >
                <span style={{ display: 'inline-flex', width: 22, height: 22, alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <BrandBadge carId={c.id} size={20} />
                </span>
                {thumbMap[c.id] && (
                  <img
                    src={thumbMap[c.id]}
                    alt=""
                    style={{
                      width: 34,
                      height: 18,
                      borderRadius: 4,
                      objectFit: 'cover',
                      background: '#13151b',
                      border: '1px solid rgba(255,255,255,0.1)',
                    }}
                  />
                )}
                <span
                  style={{
                    fontFamily: 'var(--font-display)',
                    fontSize: 10.5,
                    fontWeight: active ? 700 : 500,
                    letterSpacing: '0.06em',
                    textTransform: 'uppercase',
                    color: active ? '#fff' : 'var(--text-secondary)',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {c.shortPill}
                </span>
              </button>
            );
          })}
        </div>

        {/* Dome Viewport Area — Depth Layered: Dome Ribs -> Backlit Giant Name -> Transparent 3D Car Canvas */}
        <div
          style={{
            position: 'relative',
            flex: 1,
            minHeight: 495,
            overflow: 'hidden',
            background: `radial-gradient(ellipse 72% 48% at 50% 0%, ${paint.uiAccent}24 0%, #14161d 42%, #090a0d 82%)`,
          }}
        >
          {/* Layer 1: Architectural Ribbed Glass Dome SVG + Overhead Spotlight Cones */}
          {!isInterior && (
            <svg
              viewBox="0 0 1200 680"
              preserveAspectRatio="xMidYMid slice"
              style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', zIndex: 1 }}
            >
              <defs>
                <radialGradient id="domeTopLight" cx="50%" cy="6%" r="55%">
                  <stop offset="0%" stopColor="#ffffff" stopOpacity="0.22" />
                  <stop offset="35%" stopColor={paint.uiBright} stopOpacity="0.1" />
                  <stop offset="100%" stopColor="#08090c" stopOpacity="0" />
                </radialGradient>
                <linearGradient id="spotBeam" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#ffffff" stopOpacity="0.18" />
                  <stop offset="65%" stopColor={paint.uiBright} stopOpacity="0.06" />
                  <stop offset="100%" stopColor={paint.uiAccent} stopOpacity="0" />
                </linearGradient>
                <radialGradient id="floorGlow" cx="50%" cy="84%" r="42%">
                  <stop offset="0%" stopColor={paint.uiAccent} stopOpacity="0.32" />
                  <stop offset="55%" stopColor={paint.uiAccent} stopOpacity="0.06" />
                  <stop offset="100%" stopColor="#08090c" stopOpacity="0" />
                </radialGradient>
              </defs>

              {/* Ceiling skylight & ambient fill */}
              <rect width="1200" height="680" fill="url(#domeTopLight)" />
              <rect width="1200" height="680" fill="url(#floorGlow)" />

              {/* Dome overhead glass skylight ellipse */}
              <ellipse cx="600" cy="40" rx="280" ry="70" fill="rgba(220,235,255,0.06)" stroke="rgba(255,255,255,0.16)" strokeWidth="2" />

              {/* Curved radial structural steel dome ribs wrapping over the car */}
              {[-460, -310, -170, 0, 170, 310, 460].map((dx) => (
                <path
                  key={dx}
                  d={`M ${600 + dx * 0.4} 0 Q ${600 + dx * 1.15} 210 ${600 + dx * 1.28} 540`}
                  fill="none"
                  stroke="rgba(160,170,185,0.18)"
                  strokeWidth={Math.abs(dx) === 310 ? 7 : 3}
                />
              ))}

              {/* Subtle color-synced LED accent arch ribs */}
              <path d="M 80 540 Q 140 160 600 42 Q 1060 160 1120 540" fill="none" stroke={paint.uiAccent} strokeOpacity="0.36" strokeWidth="3" />
              <path d="M 185 520 Q 250 185 600 72 Q 950 185 1015 520" fill="none" stroke={paint.uiBright} strokeOpacity="0.22" strokeWidth="2" />
              <line x1="90" y1="455" x2="1110" y2="455" stroke={paint.uiAccent} strokeOpacity="0.24" strokeWidth="2" />

              {/* Overhead volumetric spotlight cones */}
              <polygon points="440,0 760,0 920,560 280,560" fill="url(#spotBeam)" />
              <circle cx="485" cy="18" r="5" fill="#fff5df" opacity="0.7" />
              <circle cx="600" cy="14" r="6" fill="#fff5df" opacity="0.82" />
              <circle cx="715" cy="18" r="5" fill="#fff5df" opacity="0.7" />

              {/* Sci-fi left & right subtle reticle telemetry arcs flanking car */}
              <circle cx="290" cy="390" r="96" fill="none" stroke={paint.uiBright} strokeOpacity="0.22" strokeWidth="1.2" strokeDasharray="10 8" />
              <circle cx="910" cy="390" r="96" fill="none" stroke={paint.uiBright} strokeOpacity="0.22" strokeWidth="1.2" strokeDasharray="10 8" />
            </svg>
          )}

          {/* Layer 2: Giant Metallic Backlit Car Name BEHIND the 3D Car (Depth Effect + Falling Entrance!) */}
          {!isInterior && (
            <div
              key={car.id}
              className="dome-title-drop"
              style={{
                position: 'absolute',
                top: '41%',
                left: '50%',
                zIndex: 2,
                pointerEvents: 'none',
                textAlign: 'center',
                width: '96%',
                userSelect: 'none',
              }}
            >
              <div
                style={{
                  fontFamily: 'var(--font-mono)',
                  fontSize: 10.5,
                  letterSpacing: '0.46em',
                  color: paint.uiBright,
                  opacity: 0.72,
                  marginBottom: 4,
                  textShadow: `0 0 18px ${paint.uiAccent}`,
                }}
              >
                {marqueName}
              </div>
              <div
                style={{
                  fontFamily: 'var(--font-display)',
                  fontSize: 'clamp(52px, 8.8vw, 128px)',
                  fontWeight: 700,
                  lineHeight: 0.88,
                  letterSpacing: '0.07em',
                  textTransform: 'uppercase',
                  whiteSpace: 'nowrap',
                  background: `linear-gradient(180deg, #4b4f58 0%, #262930 56%, #14161a 100%)`,
                  WebkitBackgroundClip: 'text',
                  WebkitTextFillColor: 'transparent',
                  WebkitTextStroke: `1.5px ${paint.uiAccent}cc`,
                  filter: `drop-shadow(0 0 24px ${paint.uiAccent}78) drop-shadow(0 18px 28px rgba(0,0,0,0.85))`,
                }}
              >
                {car.backdropTitle}
              </div>
            </div>
          )}

          {/* Layer 3: Transparent Live 3D Car Canvas (car sits physically IN FRONT of giant text!) */}
          <div ref={containerRef} style={{ position: 'absolute', inset: 0, zIndex: 4, cursor: 'grab' }} />

          {loadError && (
            <div className="glass-panel" style={{ position: 'absolute', top: 16, right: 16, zIndex: 12, padding: '10px 14px', borderRadius: 10, border: '1px solid rgba(225,66,73,0.65)', color: '#fecaca', fontSize: 12, maxWidth: 320 }}>
              {loadError}
            </div>
          )}

          {loadPct !== null && (
            <div className="glass-panel" style={{ position: 'absolute', top: 16, right: 16, zIndex: 12, padding: '9px 14px', borderRadius: 10, border: `1px solid ${paint.uiAccent}88`, minWidth: 210 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontFamily: 'var(--font-mono)', fontSize: 10, color: paint.uiBright }}>
                <span>{loadPct >= 92 ? 'PREPARING MESH...' : `LOADING ${car.shortPill}`}</span>
                <span>{loadPct}%</span>
              </div>
              <div style={{ marginTop: 5, height: 3, borderRadius: 99, background: 'rgba(255,255,255,0.12)', overflow: 'hidden' }}>
                <div style={{ width: `${loadPct}%`, height: '100%', background: `linear-gradient(90deg, ${paint.uiAccent}, ${paint.uiBright})`, transition: 'width 0.14s ease' }} />
              </div>
            </div>
          )}

          {/* Camera angle selector pill */}
          <div style={{ position: 'absolute', bottom: 14, left: '50%', transform: 'translateX(-50%)', zIndex: 10 }}>
            <div className="glass-panel" style={{ display: 'flex', gap: 6, padding: '6px 10px', borderRadius: 12 }}>
              {(['front', 'side', 'rear', 'interior'] as AnglePreset[]).map((a) => (
                <button
                  key={a}
                  type="button"
                  onClick={() => applyAngle(a)}
                  style={{
                    padding: '6px 16px',
                    borderRadius: 8,
                    fontFamily: 'var(--font-display)',
                    fontSize: 10.5,
                    fontWeight: 600,
                    letterSpacing: '0.08em',
                    textTransform: 'uppercase',
                    background: angle === a ? `${paint.uiAccent}26` : 'transparent',
                    color: angle === a ? paint.uiBright : 'var(--text-secondary)',
                    border: angle === a ? `1px solid ${paint.uiAccent}99` : '1px solid transparent',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {a}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Dedicated Clean Paint Swatches Bar BELOW 3D Canvas */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 10,
            padding: '10px 14px',
            borderTop: '1px solid rgba(255,255,255,0.07)',
            background: 'rgba(11,12,16,0.96)',
            zIndex: 12,
            flexWrap: 'wrap',
          }}
        >
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 9.5, letterSpacing: '0.14em', color: 'var(--text-secondary)' }}>
            PAINT:
          </span>
          {car.factoryColorOnly ? (
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: paint.uiBright, letterSpacing: '0.08em' }}>
              FACTORY EDITION &mdash; Only original color is available
            </span>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: `repeat(${allowedPaints.length}, minmax(46px, 60px))`, gap: 6 }}>
              {allowedPaints.map((s) => (
                <MiniCarSwatch
                  key={s.id}
                  silhouette={car.silhouette}
                  color={s.hex}
                  active={s.id === paint.id}
                  title={s.name}
                  snapshotUrl={snapshotBundle?.colorSwatches[s.id] ?? null}
                  onClick={() => onPaintChange(s)}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Right RACE TELEMETRY / TRACK HUD Panel (matching Image 1!) */}
      <aside
        className="glass-panel"
        style={{
          borderRadius: 'var(--radius-lg)',
          border: `1px solid ${paint.uiAccent}78`,
          boxShadow: `0 24px 60px rgba(0,0,0,0.62), 0 0 36px ${paint.uiAccent}26`,
          padding: 22,
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
          overflowY: 'auto',
        }}
      >
        {/* Top Track HUD strip */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontFamily: 'var(--font-mono)', fontSize: 9.5, letterSpacing: '0.16em', color: 'var(--text-secondary)' }}>
          <span>
            <strong style={{ color: paint.uiBright }}>{car.bayNumber}</strong> | RACE TELEMETRY / TRACK HUD
          </span>
          <span style={{ color: '#4ade80' }}>{car.modelSizeLabel}</span>
        </div>

        {/* Manufacturer Logo + Car Title Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            padding: '10px 12px',
            borderRadius: 12,
            background: 'rgba(255,255,255,0.03)',
            border: '1px solid rgba(255,255,255,0.08)',
          }}
        >
          <div
            style={{
              width: 44,
              height: 44,
              borderRadius: 10,
              background: 'rgba(10,12,16,0.9)',
              border: `1px solid ${paint.uiAccent}55`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <BrandBadge carId={car.id} size={32} />
          </div>
          <div style={{ minWidth: 0 }}>
            <h1
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: 19,
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.03em',
                lineHeight: 1.15,
              }}
            >
              {car.name}
            </h1>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: paint.uiBright, marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {car.subtitle}
            </div>
          </div>
        </div>

        {/* 4 Glowing Radial Arc Gauges */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <RadialGauge
            valueText={`${car.horsepower}`}
            unit="HP"
            label="Power"
            pct={car.horsepower / 1500}
            accent={paint.uiAccent}
            accentBright={paint.uiBright}
          />
          <RadialGauge
            valueText={`${car.zeroToHundred.toFixed(1)}s`}
            unit="0-100 KM/H"
            label="Launch"
            pct={2.3 / car.zeroToHundred}
            accent={paint.uiAccent}
            accentBright={paint.uiBright}
          />
          <RadialGauge
            valueText={`${car.topSpeedKmh}`}
            unit="KM/H"
            label="Speedometer"
            pct={car.topSpeedKmh / 440}
            accent={paint.uiAccent}
            accentBright={paint.uiBright}
          />
          <RadialGauge
            valueText={`${car.torqueNm}`}
            unit="NM"
            label="Torque"
            pct={car.torqueNm / 1600}
            accent={paint.uiAccent}
            accentBright={paint.uiBright}
          />
        </div>

        {/* Sub-Tabs: POWER | AERO | CHASSIS | AUDIO */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(4, 1fr)',
            gap: 4,
            padding: 4,
            borderRadius: 10,
            background: 'rgba(255,255,255,0.035)',
            border: '1px solid rgba(255,255,255,0.08)',
          }}
        >
          {(['power', 'aero', 'chassis', 'audio'] as HudTab[]).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setHudTab(t)}
              style={{
                padding: '7px 4px',
                borderRadius: 7,
                fontFamily: 'var(--font-display)',
                fontSize: 10,
                fontWeight: 700,
                letterSpacing: '0.09em',
                textTransform: 'uppercase',
                background: hudTab === t ? `${paint.uiAccent}26` : 'transparent',
                color: hudTab === t ? paint.uiBright : 'var(--text-secondary)',
                border: hudTab === t ? `1px solid ${paint.uiAccent}88` : '1px solid transparent',
                transition: 'all 0.2s ease',
              }}
            >
              {t}
            </button>
          ))}
        </div>

        {/* Glowing Horizontal Progress Bar Telemetry Rows */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
          {hudRows.map((row) => (
            <div key={row.k}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, marginBottom: 4 }}>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 9.5, letterSpacing: '0.1em', color: 'var(--text-muted)' }}>
                  {row.k}:
                </span>
                <strong style={{ fontWeight: 600, fontSize: 11.5 }}>{row.v}</strong>
              </div>
              <div style={{ height: 4, borderRadius: 99, background: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
                <div
                  style={{
                    width: `${Math.round(Math.max(12, Math.min(100, row.p * 100)))}%`,
                    height: '100%',
                    borderRadius: 99,
                    background: `linear-gradient(90deg, ${paint.uiAccent}, ${paint.uiBright})`,
                    boxShadow: `0 0 10px ${paint.uiAccent}88`,
                    transition: 'width 0.35s ease',
                  }}
                />
              </div>
            </div>
          ))}
        </div>

        {/* Real-Time Exhaust Audio Player */}
        <div
          style={{
            padding: '10px 12px',
            borderRadius: 12,
            background: `${paint.uiAccent}12`,
            border: `1px solid ${playingAudio ? paint.uiBright : 'rgba(255,255,255,0.1)'}`,
          }}
        >
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 9, letterSpacing: '0.14em', color: paint.uiBright, marginBottom: 7 }}>
            {car.exhaustType === 'ev' ? 'DUAL-MOTOR EV ACOUSTICS' : `${car.exhaustType.toUpperCase()} EXHAUST AUDIO`}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button
              type="button"
              onClick={toggleSound}
              style={{
                width: 34,
                height: 34,
                borderRadius: '50%',
                background: `linear-gradient(135deg, ${paint.uiBright}, ${paint.uiAccent})`,
                color: '#110c05',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
              aria-label="Play exhaust audio"
            >
              {playingAudio ? <Pause size={15} /> : <Play size={15} style={{ marginLeft: 2 }} />}
            </button>
            <div style={{ display: 'flex', alignItems: 'center', gap: 3, height: 26, flex: 1 }}>
              {waveBars.map((lvl, i) => (
                <div
                  key={i}
                  style={{
                    flex: 1,
                    height: `${Math.round(lvl * 100)}%`,
                    borderRadius: 99,
                    background: playingAudio ? paint.uiBright : paint.uiAccent,
                    opacity: playingAudio ? 0.96 : 0.42,
                    transition: 'height 0.06s linear',
                  }}
                />
              ))}
            </div>
            <Volume2 size={15} color={paint.uiBright} />
          </div>
        </div>

        {/* Bottom CTA Actions */}
        <div style={{ marginTop: 'auto', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <button
            type="button"
            className="amber-btn"
            style={{ borderRadius: 10, padding: '12px 14px', fontSize: 11 }}
            onClick={onOpenStudio}
          >
            Full 360° Studio <ArrowRight size={14} />
          </button>
          <button
            type="button"
            className="ghost-btn"
            style={{ borderRadius: 10, padding: '12px 14px', fontSize: 10.5 }}
            onClick={onOpenVersus}
          >
            Compare Model
          </button>
        </div>

        <div style={{ fontFamily: 'var(--font-mono)', fontSize: 9.5, color: 'var(--text-muted)', display: 'flex', justifyContent: 'space-between' }}>
          <span>STAGE: {spinning ? 'ROTATING 360°' : 'PAUSED'}</span>
          <button type="button" style={{ color: paint.uiBright }} onClick={() => setSpinning((s) => !s)}>
            {spinning ? 'PAUSE SPIN' : 'RESUME SPIN'}
          </button>
        </div>
      </aside>
    </section>
  );
};
