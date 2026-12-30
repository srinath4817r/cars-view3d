import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { ArrowRight } from 'lucide-react';
import { formatCurrency, PAINT_FINISHES, type CarModelSpec, type PaintFinish } from '../data/cars';
import type { CarRig } from '../three/types';
import { createUniversalCarRig } from '../three/universalCarLoader';
import { getDomeGridFloorTexture, getPlasmaRingTexture } from '../three/textures';
import { disposeSharedEnv, getGpuProfile, getSharedEnvTexture } from '../three/gpuProfile';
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
type HudTab = 'power' | 'aero' | 'chassis';

const EXTERIOR_ANGLES: Record<
  Exclude<AnglePreset, 'interior'>,
  { pos: [number, number, number]; target: [number, number, number]; fov: number }
> = {
  front: { pos: [4.25, 1.34, 5.25], target: [0.0, 0.72, 0], fov: 35 },
  side: { pos: [7.2, 1.24, 0.01], target: [0.0, 0.72, 0], fov: 35 },
  rear: { pos: [-4.2, 1.38, -5.0], target: [0.0, 0.72, 0], fov: 35 },
};

/**
 * Sporty Motorsport Tachometer / Speedometer Dial:
 * - Precision outer ring + 21 sharp graduation ticks + redline warning zone
 * - Glowing color-synced sweep arc + sporty angled needle tip + crisp digital readout
 */
const RadialGauge: React.FC<{
  targetValue: number;
  decimals?: number;
  unit: string;
  label: string;
  pct: number;
  accent: string;
  accentBright: string;
  animT: number;
}> = ({ targetValue, decimals = 0, unit, label, pct, accent, accentBright, animT }) => {
  const eased = Math.max(0, Math.min(1, animT));
  const displayPct = Math.max(0.06, Math.min(1, pct * eased));
  const displayNum = (targetValue * eased).toFixed(decimals);
  const valueText = decimals > 0 ? `${displayNum}s` : `${Math.round(Number(displayNum))}`;
  const r = 41;
  const cx = 56;
  const cy = 54;
  const startAngle = -220;
  const sweep = 260;
  const endAngle = startAngle + sweep * displayPct;
  const redStart = startAngle + sweep * 0.8;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const polar = (deg: number, rad = r) => ({
    x: cx + rad * Math.cos(toRad(deg)),
    y: cy + rad * Math.sin(toRad(deg)),
  });

  const arcPath = (a0: number, a1: number, rad = r) => {
    const p0 = polar(a0, rad);
    const p1 = polar(a1, rad);
    const large = Math.abs(a1 - a0) > 180 ? 1 : 0;
    return `M ${p0.x} ${p0.y} A ${rad} ${rad} 0 ${large} 1 ${p1.x} ${p1.y}`;
  };

  const nTip = polar(endAngle, r - 6);
  const nBase = polar(endAngle, r - 17);
  const gid = label.replace(/\s+/g, '');

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        padding: '4px 4px 5px',
        borderRadius: 12,
        background: 'radial-gradient(circle at 50% 42%, rgba(28,31,38,0.72) 0%, rgba(12,13,17,0.92) 78%)',
        border: '1px solid rgba(255,255,255,0.065)',
        boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.05)',
      }}
    >
      <svg width="112" height="94" viewBox="0 0 112 96">
        <defs>
          <linearGradient id={`sg-${gid}`} x1="0" y1="1" x2="1" y2="0">
            <stop offset="0%" stopColor={accent} />
            <stop offset="100%" stopColor={accentBright} />
          </linearGradient>
        </defs>

        {/* Subtle recessed outer carbon bezel ring */}
        <circle cx={cx} cy={cy} r={r + 5} fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth="1.2" />

        {/* Track groove */}
        <path d={arcPath(startAngle, startAngle + sweep, r)} fill="none" stroke="rgba(255,255,255,0.09)" strokeWidth="5.5" strokeLinecap="round" />

        {/* Sporty redline zone segment */}
        <path d={arcPath(redStart, startAngle + sweep, r)} fill="none" stroke="rgba(239,68,68,0.45)" strokeWidth="5.5" strokeLinecap="round" />

        {/* 21 sharp motorsport tachometer ticks */}
        {Array.from({ length: 21 }, (_, i) => {
          const deg = startAngle + (sweep * i) / 20;
          const isMajor = i % 5 === 0;
          const isRed = i >= 16;
          const p1 = polar(deg, isMajor ? r - 11 : r - 7.5);
          const p2 = polar(deg, r - 3.2);
          return (
            <line
              key={i}
              x1={p1.x}
              y1={p1.y}
              x2={p2.x}
              y2={p2.y}
              stroke={isRed ? 'rgba(248,113,113,0.85)' : isMajor ? 'rgba(255,255,255,0.68)' : 'rgba(255,255,255,0.2)'}
              strokeWidth={isMajor ? 1.8 : 0.9}
            />
          );
        })}

        {/* Glowing progress sweep */}
        <path
          d={arcPath(startAngle, endAngle, r)}
          fill="none"
          stroke={`url(#sg-${gid})`}
          strokeWidth="5.5"
          strokeLinecap="round"
          style={{ filter: `drop-shadow(0 0 6px ${accent})` }}
        />

        {/* Thin inner accent arc */}
        <path d={arcPath(startAngle, endAngle, r - 12)} fill="none" stroke={accentBright} strokeOpacity="0.32" strokeWidth="1.2" />

        {/* Sporty angled needle tip marker */}
        <line
          x1={nBase.x}
          y1={nBase.y}
          x2={nTip.x}
          y2={nTip.y}
          stroke="#ff4b4b"
          strokeWidth="2.4"
          strokeLinecap="round"
          style={{ filter: 'drop-shadow(0 0 5px rgba(255,75,75,0.9))' }}
        />
        <circle cx={nTip.x} cy={nTip.y} r="2.2" fill="#fff" />

        {/* Crisp digital readout */}
        <text x={cx} y={cy + 3} textAnchor="middle" fill="#f4f1ea" fontFamily="Space Grotesk, sans-serif" fontWeight="700" fontSize="19" letterSpacing="-0.5">
          {valueText}
        </text>
        <text x={cx} y={cy + 15.5} textAnchor="middle" fill={accentBright} fontFamily="JetBrains Mono, monospace" fontSize="7.8" fontWeight="600" letterSpacing="1.2">
          {unit}
        </text>
        <text x={cx} y={cy + 31} textAnchor="middle" fill="rgba(195,200,210,0.72)" fontFamily="Inter, sans-serif" fontSize="8.5" letterSpacing="0.4">
          {label.toUpperCase()}
        </text>
      </svg>
    </div>
  );
};

/**
 * Full-Bleed Borderless 3D Showroom (refined 918 SPYDER luxury aesthetic):
 * - Real 4K cropped manufacturer logos across top strip & telemetry header
 * - Smooth satin brushed-metallic backdrop title tinted softly by active car paint
 * - Sporty motorsport radial tachometer gauges
 * - Wide, spacious horizontal paint swatch bar below the glowing plasma turntable
 * - Zero exhaust audio, zero outer rectangular card outline, zero hard spotlight cone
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
  const plasmaMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const rimLedMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const domeLedMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const skirtMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const bounceLightRef = useRef<THREE.PointLight | null>(null);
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
  const [gaugeAnim, setGaugeAnim] = useState(0);
  const [loadPct, setLoadPct] = useState<number | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [snapshotBundle, setSnapshotBundle] = useState<CarSnapshotBundle | null>(null);
  const [thumbMap, setThumbMap] = useState<Record<string, string>>({});
  const dragStateRef = useRef<{ down: boolean; startX: number; scrollLeft: number; moved: boolean }>({
    down: false,
    startX: 0,
    scrollLeft: 0,
    moved: false,
  });
  const [isDraggingStrip, setIsDraggingStrip] = useState(false);

  const allowedPaints = car.factoryColorOnly
    ? []
    : car.availablePaintIds
      ? PAINT_FINISHES.filter((p) => car.availablePaintIds!.includes(p.id))
      : PAINT_FINISHES;

  spinRef.current = spinning;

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

  // Smooth sweep-up animation for all 4 sporty tachometer gauges whenever car changes!
  useEffect(() => {
    setGaugeAnim(0);
    let raf = 0;
    const start = performance.now();
    const duration = 720;
    const tick = (now: number) => {
      const raw = Math.min(1, (now - start) / duration);
      // Cubic ease-out for punchy motorsport needle sweep
      const eased = 1 - Math.pow(1 - raw, 3);
      setGaugeAnim(eased);
      if (raw < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [car.id]);

  useEffect(() => {
    const el = stripRef.current?.querySelector(`[data-car-chip="${car.id}"]`) as HTMLElement | null;
    el?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  }, [car.id]);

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
    renderer.toneMappingExposure = 0.86;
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

    const camera = new THREE.PerspectiveCamera(35, container.clientWidth / container.clientHeight, 0.04, 80);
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

    // Clean balanced studio lighting — deep saturated paint, crisp highlights, zero glare hotspot
    scene.add(new THREE.HemisphereLight('#d6dae4', '#0b0c10', 0.34));

    const overheadKey = new THREE.SpotLight('#fff6eb', 46, 26, Math.PI / 3.2, 0.78, 1.45);
    overheadKey.position.set(1.2, 8.2, 3.8);
    scene.add(overheadKey);

    const frontEdge = new THREE.DirectionalLight('#f4f6fa', 0.54);
    frontEdge.position.set(3.8, 2.2, 6.2);
    scene.add(frontEdge);

    const rimBackLeft = new THREE.DirectionalLight('#ffcf96', 0.44);
    rimBackLeft.position.set(-5.8, 2.8, -5.0);
    scene.add(rimBackLeft);

    const rimBackRight = new THREE.DirectionalLight('#bfd7f5', 0.52);
    rimBackRight.position.set(6.0, 2.6, -4.0);
    scene.add(rimBackRight);

    const bounceLight = new THREE.PointLight(paint.uiAccent, 5, 9, 2.0);
    bounceLight.position.set(0, 0.25, 0);
    scene.add(bounceLight);
    bounceLightRef.current = bounceLight;

    const cabinLight = new THREE.PointLight('#fff6ea', 0, 4.5, 2.0);
    cabinLight.position.set(0, 1.15, 0.25);
    scene.add(cabinLight);
    cabinLightRef.current = cabinLight;

    const floorTex = getDomeGridFloorTexture();
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(18, 18),
      new THREE.MeshStandardMaterial({
        color: '#16181e',
        map: floorTex,
        roughness: 0.72,
        metalness: 0.18,
        transparent: true,
        depthWrite: false,
      })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.05;
    scene.add(floor);

    const plateGroup = new THREE.Group();
    scene.add(plateGroup);
    plateRef.current = plateGroup;

    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(2.98, 3.24, 0.08, 72),
      new THREE.MeshStandardMaterial({ color: '#101216', roughness: 0.42, metalness: 0.58 })
    );
    disc.position.y = -0.04;
    plateGroup.add(disc);

    const bezel = new THREE.Mesh(
      new THREE.TorusGeometry(3.22, 0.052, 12, 84),
      new THREE.MeshStandardMaterial({ color: '#2b2e36', roughness: 0.36, metalness: 0.84 })
    );
    bezel.rotation.x = Math.PI / 2;
    bezel.position.y = -0.005;
    plateGroup.add(bezel);

    const plasmaTex = getPlasmaRingTexture();
    const plasmaMat = new THREE.MeshBasicMaterial({
      map: plasmaTex,
      color: new THREE.Color(paint.uiBright),
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    plasmaMatRef.current = plasmaMat;
    const plasmaPlane = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 7.2), plasmaMat);
    plasmaPlane.rotation.x = -Math.PI / 2;
    plasmaPlane.position.y = 0.005;
    plateGroup.add(plasmaPlane);

    const rimLedMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(paint.uiAccent),
      transparent: true,
      opacity: 0.95,
    });
    rimLedMatRef.current = rimLedMat;
    const razorRing = new THREE.Mesh(new THREE.TorusGeometry(2.86, 0.015, 8, 96), rimLedMat);
    razorRing.rotation.x = Math.PI / 2;
    razorRing.position.y = 0.008;
    plateGroup.add(razorRing);

    const skirtMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(paint.uiAccent),
      transparent: true,
      opacity: 0.09,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    skirtMatRef.current = skirtMat;
    const glowSkirt = new THREE.Mesh(new THREE.CylinderGeometry(2.92, 2.96, 0.36, 64, 1, true), skirtMat);
    glowSkirt.position.y = 0.18;
    plateGroup.add(glowSkirt);

    const domeLedMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(paint.uiBright),
      emissive: new THREE.Color(paint.uiAccent),
      emissiveIntensity: 1.4,
      roughness: 0.2,
    });
    domeLedMatRef.current = domeLedMat;

    stagePropsRef.current = [floor, disc, bezel, plasmaPlane, razorRing, glowSkirt];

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
        plateRef.current.rotation.y += dt * 0.1;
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
      domeLedMat.dispose();
      plasmaMat.dispose();
      rimLedMat.dispose();
      skirtMat.dispose();
      rigRef.current?.dispose();
      disposeSharedEnv(renderer);
      renderer.dispose();
      if (renderer.domElement.parentNode === container) container.removeChild(renderer.domElement);
    };
  }, []);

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

  useEffect(() => {
    rigRef.current?.setPaint(paint);
    plasmaMatRef.current?.color.set(paint.uiBright);
    rimLedMatRef.current?.color.set(paint.uiAccent);
    skirtMatRef.current?.color.set(paint.uiAccent);
    if (domeLedMatRef.current) {
      domeLedMatRef.current.color.set(paint.uiBright);
      domeLedMatRef.current.emissive.set(paint.uiAccent);
    }
    bounceLightRef.current?.color.set(paint.uiAccent);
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
        : [
            { k: 'LENGTH', v: `${car.dimensions.length.toFixed(2)} m`, p: car.dimensions.length / 5.4 },
            { k: 'WIDTH', v: `${car.dimensions.width.toFixed(2)} m`, p: car.dimensions.width / 2.2 },
            { k: 'WHEELBASE', v: `${car.dimensions.wheelbase.toFixed(2)} m`, p: car.dimensions.wheelbase / 3.2 },
            { k: 'CARGO SPACE', v: `${car.cargoLiters} L`, p: Math.min(1, car.cargoLiters / 1050) },
            { k: 'REDLINE', v: car.redline, p: 0.88 },
          ];

  const isInterior = angle === 'interior';
  const marqueName = getMarqueDisplayName(getMarqueFromCarId(car.id));

  return (
    <section
      style={{
        position: 'relative',
        width: '100%',
        minHeight: '100vh',
        background: `radial-gradient(ellipse 68% 58% at 38% 12%, ${paint.uiAccent}1a 0%, #101217 44%, #07080a 86%)`,
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      {/* Subtle seamless dome top ambient sheen */}
      {!isInterior && (
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            inset: 0,
            pointerEvents: 'none',
            zIndex: 0,
            background: `
              radial-gradient(ellipse 46% 28% at 36% 0%, rgba(255,255,255,0.09) 0%, transparent 65%),
              radial-gradient(ellipse 52% 40% at 36% 48%, ${paint.uiAccent}1e 0%, transparent 68%)
            `,
          }}
        />
      )}

      {/* Horizontal Draggable + Wheel-Scrollable Fleet Strip With Real 4K Brand Logos */}
      <div
        ref={stripRef}
        className="hide-scrollbar"
        onPointerDown={(e) => {
          const el = stripRef.current;
          if (!el) return;
          dragStateRef.current = {
            down: true,
            startX: e.clientX,
            scrollLeft: el.scrollLeft,
            moved: false,
          };
          setIsDraggingStrip(true);
        }}
        onPointerMove={(e) => {
          const el = stripRef.current;
          const ds = dragStateRef.current;
          if (!el || !ds.down) return;
          const dx = e.clientX - ds.startX;
          if (Math.abs(dx) > 5) ds.moved = true;
          el.scrollLeft = ds.scrollLeft - dx;
        }}
        onPointerUp={() => {
          dragStateRef.current.down = false;
          setIsDraggingStrip(false);
        }}
        onPointerLeave={() => {
          dragStateRef.current.down = false;
          setIsDraggingStrip(false);
        }}
        onWheel={(e) => {
          const el = stripRef.current;
          if (!el) return;
          if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
            el.scrollLeft += e.deltaY * 0.9;
          }
        }}
        style={{
          position: 'relative',
          zIndex: 18,
          marginTop: 84,
          padding: '8px 24px',
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          overflowX: 'auto',
          cursor: isDraggingStrip ? 'grabbing' : 'grab',
          userSelect: 'none',
          WebkitOverflowScrolling: 'touch',
        }}
      >
        {cars.map((c) => {
          const active = c.id === car.id;
          return (
            <button
              key={c.id}
              type="button"
              data-car-chip={c.id}
              onClick={() => {
                if (dragStateRef.current.moved) return;
                onSelectCar(c.id);
              }}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                padding: '6px 14px 6px 8px',
                borderRadius: 999,
                flexShrink: 0,
                background: active
                  ? `linear-gradient(135deg, ${paint.uiBright} 0%, ${paint.uiAccent} 100%)`
                  : 'rgba(14,16,21,0.72)',
                border: active ? `1px solid ${paint.uiBright}` : '1px solid rgba(255,255,255,0.1)',
                boxShadow: active ? `0 0 20px ${paint.uiAccent}66` : 'none',
                backdropFilter: 'blur(12px)',
                transition: 'all 0.2s ease',
              }}
            >
              <BrandBadge carId={c.id} size={22} />
              {thumbMap[c.id] && (
                <img
                  src={thumbMap[c.id]}
                  alt=""
                  draggable={false}
                  onDragStart={(e) => e.preventDefault()}
                  style={{
                    width: 34,
                    height: 18,
                    borderRadius: 4,
                    objectFit: 'cover',
                    background: '#13151b',
                    pointerEvents: 'none',
                  }}
                />
              )}
              <span
                style={{
                  fontFamily: 'var(--font-display)',
                  fontSize: 10.5,
                  fontWeight: 700,
                  letterSpacing: '0.07em',
                  textTransform: 'uppercase',
                  color: active ? '#110d07' : 'var(--text-secondary)',
                  whiteSpace: 'nowrap',
                }}
              >
                {c.shortPill}
              </span>
            </button>
          );
        })}
      </div>

      {/* Main Seamless Borderless Split — Left 3D Stage | Right Sporty Telemetry HUD */}
      <div
        className="responsive-split"
        style={{
          position: 'relative',
          flex: 1,
          display: 'grid',
          gridTemplateColumns: 'minmax(380px, 1.32fr) minmax(336px, 376px)',
          gap: 18,
          padding: '0 24px 22px',
          alignItems: 'stretch',
          minHeight: 560,
        }}
      >
        <div
          style={{
            position: 'relative',
            minHeight: 540,
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          <div style={{ position: 'relative', flex: 1, minHeight: 485 }}>
            {/* Clean Satin Brushed-Metallic Backlit Title (matching 918 SPYDER reference!) */}
            {!isInterior && (
              <div
                key={`${car.id}-${paint.id}`}
                className="dome-title-drop"
                style={{
                  position: 'absolute',
                  top: '27%',
                  left: '50%',
                  zIndex: 2,
                  pointerEvents: 'none',
                  textAlign: 'center',
                  width: '100%',
                  userSelect: 'none',
                }}
              >
                <div
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 8,
                    marginBottom: 4,
                    fontFamily: 'var(--font-mono)',
                    fontSize: 11,
                    letterSpacing: '0.42em',
                    color: paint.uiBright,
                    opacity: 0.9,
                    textShadow: `0 0 14px ${paint.uiAccent}`,
                  }}
                >
                  <BrandBadge carId={car.id} size={20} />
                  <span>{marqueName}</span>
                </div>
                <div
                  style={{
                    fontFamily: 'var(--font-display)',
                    fontSize: 'clamp(56px, 9.6vw, 142px)',
                    fontWeight: 700,
                    lineHeight: 0.88,
                    letterSpacing: '0.07em',
                    textTransform: 'uppercase',
                    whiteSpace: 'nowrap',
                    background: `linear-gradient(180deg, #f6f3ed 0%, ${paint.uiBright} 48%, ${paint.uiAccent} 100%)`,
                    WebkitBackgroundClip: 'text',
                    WebkitTextFillColor: 'transparent',
                    filter: `drop-shadow(0 12px 26px rgba(0,0,0,0.85)) drop-shadow(0 0 28px ${paint.uiAccent}66)`,
                  }}
                >
                  {car.backdropTitle}
                </div>
              </div>
            )}

            {/* Transparent Live 3D Car Canvas */}
            <div ref={containerRef} style={{ position: 'absolute', inset: 0, zIndex: 4, cursor: 'grab' }} />

            {loadError && (
              <div className="glass-panel" style={{ position: 'absolute', top: 12, left: 12, zIndex: 12, padding: '10px 14px', borderRadius: 10, border: '1px solid rgba(225,66,73,0.65)', color: '#fecaca', fontSize: 12, maxWidth: 320 }}>
                {loadError}
              </div>
            )}

            {loadPct !== null && (
              <div
                style={{
                  position: 'absolute',
                  top: '56%',
                  left: '50%',
                  transform: 'translate(-50%, -50%)',
                  zIndex: 16,
                  pointerEvents: 'none',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 8,
                  padding: '14px 24px',
                  borderRadius: 16,
                  background: 'rgba(10,12,16,0.82)',
                  border: `1px solid ${paint.uiBright}88`,
                  backdropFilter: 'blur(14px)',
                  boxShadow: `0 12px 32px rgba(0,0,0,0.7), 0 0 24px ${paint.uiAccent}44`,
                  minWidth: 190,
                }}
              >
                <div style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 700, color: paint.uiBright, lineHeight: 1 }}>
                  {loadPct}%
                </div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: 9.5, letterSpacing: '0.16em', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>
                  {loadPct >= 92 ? 'PREPARING 3D...' : `LOADING ${car.shortPill}`}
                </div>
                <div style={{ width: 150, height: 3.5, borderRadius: 99, background: 'rgba(255,255,255,0.12)', overflow: 'hidden' }}>
                  <div style={{ width: `${loadPct}%`, height: '100%', background: `linear-gradient(90deg, ${paint.uiAccent}, ${paint.uiBright})`, transition: 'width 0.14s ease' }} />
                </div>
              </div>
            )}

            {/* Angle Selector Pill */}
            <div style={{ position: 'absolute', bottom: 8, left: '50%', transform: 'translateX(-50%)', zIndex: 10 }}>
              <div
                style={{
                  display: 'flex',
                  gap: 6,
                  padding: '5px 8px',
                  borderRadius: 999,
                  background: 'rgba(10,12,16,0.74)',
                  backdropFilter: 'blur(14px)',
                  border: '1px solid rgba(255,255,255,0.09)',
                }}
              >
                {(['front', 'side', 'rear', 'interior'] as AnglePreset[]).map((a) => (
                  <button
                    key={a}
                    type="button"
                    onClick={() => applyAngle(a)}
                    style={{
                      padding: '6px 16px',
                      borderRadius: 999,
                      fontFamily: 'var(--font-display)',
                      fontSize: 10,
                      fontWeight: 700,
                      letterSpacing: '0.09em',
                      textTransform: 'uppercase',
                      background: angle === a ? paint.uiBright : 'transparent',
                      color: angle === a ? '#110d07' : 'var(--text-secondary)',
                      border: '1px solid transparent',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {a}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* WIDE, Spacious Horizontal Paint Swatch Bar Filling Available Stage Width */}
          <div
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 14,
              padding: '14px 12px 2px',
              zIndex: 12,
              flexWrap: 'wrap',
            }}
          >
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, letterSpacing: '0.16em', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
              PAINT:
            </span>
            {car.factoryColorOnly ? (
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10.5, color: paint.uiBright, letterSpacing: '0.08em' }}>
                FACTORY EDITION &mdash; Only original color is available
              </span>
            ) : (
              <div
                style={{
                  flex: 1,
                  maxWidth: 920,
                  display: 'grid',
                  gridTemplateColumns: `repeat(${allowedPaints.length}, minmax(78px, 1fr))`,
                  gap: 10,
                }}
              >
                {allowedPaints.map((s) => {
                  const isActive = s.id === paint.id;
                  return (
                    <div key={s.id} style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'stretch' }}>
                      <MiniCarSwatch
                        silhouette={car.silhouette}
                        color={s.hex}
                        active={isActive}
                        title={s.name}
                        snapshotUrl={snapshotBundle?.colorSwatches[s.id] ?? null}
                        onClick={() => onPaintChange(s)}
                      />
                      <span
                        style={{
                          textAlign: 'center',
                          fontFamily: 'var(--font-mono)',
                          fontSize: 8.5,
                          letterSpacing: '0.05em',
                          color: isActive ? paint.uiBright : 'var(--text-muted)',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {s.name}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right Floating Glass Sporty Telemetry HUD */}
        <aside
          className="glass-panel"
          style={{
            borderRadius: 'var(--radius-lg)',
            border: '1px solid rgba(255,255,255,0.08)',
            background: 'linear-gradient(180deg, rgba(16,18,23,0.84) 0%, rgba(10,11,14,0.9) 100%)',
            padding: 20,
            display: 'flex',
            flexDirection: 'column',
            gap: 13,
            alignSelf: 'center',
            width: '100%',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontFamily: 'var(--font-mono)', fontSize: 9.5, letterSpacing: '0.15em', color: 'var(--text-secondary)' }}>
            <span>
              <strong style={{ color: paint.uiBright }}>{car.bayNumber}</strong> | RACE TELEMETRY
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 11, paddingBottom: 10, borderBottom: '1px solid rgba(255,255,255,0.07)' }}>
            <BrandBadge carId={car.id} size={36} />
            <div style={{ minWidth: 0 }}>
              <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 18, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.03em', lineHeight: 1.15 }}>
                {car.name}
              </h1>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: 9.5, color: paint.uiBright, marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {car.subtitle}
              </div>
            </div>
          </div>

          {/* 4 Sporty Motorsport Tachometer Gauges (animated sweep-up on car switch!) */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <RadialGauge targetValue={car.horsepower} unit="HP" label="Power" pct={car.horsepower / 1500} accent={paint.uiAccent} accentBright={paint.uiBright} animT={gaugeAnim} />
            <RadialGauge targetValue={car.zeroToHundred} decimals={1} unit="0-100" label="Launch" pct={2.3 / car.zeroToHundred} accent={paint.uiAccent} accentBright={paint.uiBright} animT={gaugeAnim} />
            <RadialGauge targetValue={car.topSpeedKmh} unit="KM/H" label="Speed" pct={car.topSpeedKmh / 440} accent={paint.uiAccent} accentBright={paint.uiBright} animT={gaugeAnim} />
            <RadialGauge targetValue={car.torqueNm} unit="NM" label="Torque" pct={car.torqueNm / 1600} accent={paint.uiAccent} accentBright={paint.uiBright} animT={gaugeAnim} />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 4, padding: 3, borderRadius: 10, background: 'rgba(255,255,255,0.03)' }}>
            {(['power', 'aero', 'chassis'] as HudTab[]).map((t) => (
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
                  letterSpacing: '0.1em',
                  textTransform: 'uppercase',
                  background: hudTab === t ? `linear-gradient(135deg, ${paint.uiBright}, ${paint.uiAccent})` : 'transparent',
                  color: hudTab === t ? '#110d07' : 'var(--text-secondary)',
                  border: '1px solid transparent',
                }}
              >
                {t}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
            {hudRows.map((row) => (
              <div key={row.k}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, marginBottom: 4 }}>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: 9.5, letterSpacing: '0.1em', color: 'var(--text-muted)' }}>
                    {row.k}:
                  </span>
                  <strong style={{ fontWeight: 600, fontSize: 11.5 }}>{row.v}</strong>
                </div>
                <div style={{ height: 3.5, borderRadius: 99, background: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
                  <div
                    style={{
                      width: `${Math.round(Math.max(12, Math.min(100, row.p * 100)))}%`,
                      height: '100%',
                      borderRadius: 99,
                      background: `linear-gradient(90deg, ${paint.uiAccent}, ${paint.uiBright})`,
                      boxShadow: `0 0 8px ${paint.uiAccent}88`,
                      transition: 'width 0.35s ease',
                    }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 4 }}>
            <button type="button" className="amber-btn" style={{ borderRadius: 10, padding: '12px 12px', fontSize: 10.5 }} onClick={onOpenStudio}>
              Full 360° Studio <ArrowRight size={14} />
            </button>
            <button type="button" className="ghost-btn" style={{ borderRadius: 10, padding: '12px 12px', fontSize: 10.5 }} onClick={onOpenVersus}>
              Compare
            </button>
          </div>

          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 9.5, color: 'var(--text-muted)', display: 'flex', justifyContent: 'space-between' }}>
            <span>STAGE: {spinning ? 'ROTATING 360°' : 'PAUSED'}</span>
            <button type="button" style={{ color: paint.uiBright }} onClick={() => setSpinning((s) => !s)}>
              {spinning ? 'PAUSE SPIN' : 'RESUME SPIN'}
            </button>
          </div>
        </aside>
      </div>
    </section>
  );
};
