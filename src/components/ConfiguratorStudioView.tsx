import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Bookmark, Minus, Plus, RotateCcw } from 'lucide-react';
import {
  CALIPER_OPTIONS,
  formatCurrency,
  PAINT_FINISHES,
  RIM_OPTIONS,
  type CarModelSpec,
  type PaintFinish,
  type RimOption,
} from '../data/cars';
import type { CarRig, OpenablePartId } from '../three/types';
import { createUniversalCarRig } from '../three/universalCarLoader';
import { getStudioFloorTexture } from '../three/textures';
import { disposeSharedEnv, getGpuProfile, getSharedEnvTexture } from '../three/gpuProfile';
import { CarPresetButton, MiniCarSwatch } from './CarIconButtons';
import { BrandBadge } from './BrandBadges';
import {
  captureCarPhotoBundle,
  getCachedSnapshots,
  hydrateCachedSnapshots,
  type CarSnapshotBundle,
} from '../three/capturePhotoSheet';

interface ConfiguratorStudioViewProps {
  car: CarModelSpec;
  paint: PaintFinish;
  onPaintChange: (paint: PaintFinish) => void;
  rimId: RimOption['id'];
  caliperId: string;
  carbonPackage: boolean;
  aeroWing: boolean;
  onOpenReserve: () => void;
  onSavedToast: (msg: string) => void;
}

type StudioSubTab = 'orbit' | 'exterior' | 'interior';
type CamPreset = 'front' | 'side' | 'rear' | 'top' | 'wheel' | 'interior';

const CAM_PRESETS: Record<Exclude<CamPreset, 'interior'>, { label: string; pos: [number, number, number]; target: [number, number, number]; fov: number }> = {
  front: { label: 'Front (3/4)', pos: [5.0, 1.82, 6.1], target: [0, 0.72, 0], fov: 36 },
  side: { label: 'Side Profile', pos: [7.4, 1.38, 0.01], target: [0, 0.72, 0], fov: 36 },
  rear: { label: 'Rear Wing', pos: [-4.4, 1.62, -5.2], target: [0, 0.74, 0], fov: 36 },
  top: { label: 'Top-Down', pos: [0.01, 7.6, 1.8], target: [0, 0.2, 0], fov: 36 },
  wheel: { label: 'Wheel Close-Up', pos: [2.85, 0.55, 2.25], target: [0.85, 0.4, 1.38], fov: 36 },
};

const PRESET_ORDER: { id: CamPreset; label: string }[] = [
  { id: 'front', label: 'Front (3/4)' },
  { id: 'side', label: 'Side Profile' },
  { id: 'rear', label: 'Rear Wing' },
  { id: 'top', label: 'Top-Down' },
  { id: 'wheel', label: 'Wheel Close-Up' },
  { id: 'interior', label: 'Interior Cockpit' },
];

/**
 * 360° Interactive Orbit Studio:
 * - Side orbit preset thumbnails AND slider car thumbs dynamically sync whenever paint color changes!
 * - IndexedDB snapshot caching per (car.id, paint.id) so repeat switches are instant!
 * - On-demand rendering when paused & idle for low GPU usage
 */
export const ConfiguratorStudioView: React.FC<ConfiguratorStudioViewProps> = ({
  car,
  paint,
  onPaintChange,
  rimId,
  caliperId,
  carbonPackage,
  aeroWing,
  onOpenReserve,
  onSavedToast,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const rigRef = useRef<CarRig | null>(null);
  const carSlotRef = useRef<THREE.Group | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const targetCamRef = useRef<{ pos: THREE.Vector3; target: THREE.Vector3 } | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const stagePropsRef = useRef<THREE.Object3D[]>([]);
  const cabinLightRef = useRef<THREE.PointLight | null>(null);
  const ringMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const dirtyRef = useRef(true);
  const spinActiveRef = useRef(true);

  const [subTab, setSubTab] = useState<StudioSubTab>('orbit');
  const [preset, setPreset] = useState<CamPreset>('front');
  const [autoSpin, setAutoSpin] = useState(true);
  const [rotSpeed, setRotSpeed] = useState(0.45);
  const [zoomPct, setZoomPct] = useState(72);
  const [loadPct, setLoadPct] = useState<number | null>(null);
  const [snapshotBundle, setSnapshotBundle] = useState<CarSnapshotBundle | null>(null);
  const [availableParts, setAvailableParts] = useState<OpenablePartId[]>([]);
  const [openTargets, setOpenTargets] = useState<Partial<Record<OpenablePartId, boolean>>>({});
  const openTargetsRef = useRef<Partial<Record<OpenablePartId, boolean>>>({});
  const openCurrentRef = useRef<Partial<Record<OpenablePartId, number>>>({});
  openTargetsRef.current = openTargets;

  spinActiveRef.current = autoSpin && preset !== 'interior';

  const selectedRim = RIM_OPTIONS.find((r) => r.id === rimId) ?? RIM_OPTIONS[0];
  const selectedCaliper = CALIPER_OPTIONS.find((c) => c.id === caliperId) ?? CALIPER_OPTIONS[0];
  const allowedPaints = car.factoryColorOnly
    ? []
    : car.availablePaintIds
      ? PAINT_FINISHES.filter((p) => car.availablePaintIds!.includes(p.id))
      : PAINT_FINISHES;
  const totalPrice =
    car.price + (car.factoryColorOnly ? 0 : paint.priceDelta) + selectedRim.priceDelta + (carbonPackage ? 6500 : 0) + (aeroWing ? 3800 : 0);

  const refreshPaintSnapshots = (activeRig: CarRig, activePaint: PaintFinish) => {
    const renderer = rendererRef.current;
    const scene = sceneRef.current;
    if (!renderer || !scene) return;
    const mem = getCachedSnapshots(car.id, activePaint.id);
    if (mem) {
      setSnapshotBundle(mem);
      if (mem.sideRightUrl) {
        document.documentElement.style.setProperty('--slider-car-img', `url(${mem.sideRightUrl})`);
      }
      return;
    }
    hydrateCachedSnapshots(car.id, activePaint.id).then((hydrated) => {
      if (hydrated) {
        setSnapshotBundle(hydrated);
        if (hydrated.sideRightUrl) {
          document.documentElement.style.setProperty('--slider-car-img', `url(${hydrated.sideRightUrl})`);
        }
        return;
      }
      window.requestAnimationFrame(() => {
        if (rigRef.current !== activeRig || !rendererRef.current || !sceneRef.current) return;
        const fresh = captureCarPhotoBundle(
          rendererRef.current,
          sceneRef.current,
          car,
          activeRig,
          activePaint,
          stagePropsRef.current
        );
        if (fresh) {
          setSnapshotBundle(fresh);
          if (fresh.sideRightUrl) {
            document.documentElement.style.setProperty('--slider-car-img', `url(${fresh.sideRightUrl})`);
          }
        }
        dirtyRef.current = true;
      });
    });
  };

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
    renderer.toneMappingExposure = 0.98;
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
    scene.background = new THREE.Color('#0c0d10');
    scene.fog = new THREE.FogExp2('#0c0d10', 0.044);
    scene.environment = getSharedEnvTexture(renderer);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(36, container.clientWidth / container.clientHeight, 0.04, 80);
    camera.position.set(...CAM_PRESETS.front.pos);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.minDistance = 1.4;
    controls.maxDistance = 12;
    controls.maxPolarAngle = Math.PI / 2 - 0.02;
    controls.target.set(...CAM_PRESETS.front.target);
    controls.autoRotate = true;
    controls.autoRotateSpeed = 0.45;
    controls.addEventListener('start', () => {
      targetCamRef.current = null;
      dirtyRef.current = true;
    });
    controls.addEventListener('change', () => {
      dirtyRef.current = true;
    });
    controlsRef.current = controls;

    scene.add(new THREE.HemisphereLight('#f2e6d5', '#171920', 0.46));

    const spot = new THREE.SpotLight('#ffefd6', 74, 30, Math.PI / 3.2, 0.65, 1.15);
    spot.position.set(2.8, 8.2, 4.2);
    scene.add(spot);

    const rimWarm = new THREE.DirectionalLight('#ffb85c', 0.95);
    rimWarm.position.set(-5.8, 3.4, -4);
    scene.add(rimWarm);

    const rimCool = new THREE.DirectionalLight('#c4dcf8', 0.72);
    rimCool.position.set(5.8, 2.8, 4);
    scene.add(rimCool);

    const cabinLight = new THREE.PointLight('#fff6ea', 0, 4.5, 2.0);
    cabinLight.position.set(0, 1.15, 0.25);
    scene.add(cabinLight);
    cabinLightRef.current = cabinLight;

    const softbox = new THREE.Mesh(
      new THREE.TorusGeometry(3.4, 0.075, 12, 72),
      new THREE.MeshBasicMaterial({ color: '#f4f0e8' })
    );
    softbox.rotation.x = Math.PI / 2;
    softbox.position.y = 4.75;
    scene.add(softbox);

    const floorTex = getStudioFloorTexture();
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(44, 44),
      new THREE.MeshStandardMaterial({ color: '#0d0e12', map: floorTex, roughness: 0.72, metalness: 0.14, envMapIntensity: 0.22 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.1;
    scene.add(floor);

    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(3.3, 3.46, 0.1, 72),
      new THREE.MeshStandardMaterial({ color: '#1a1c22', roughness: 0.22, metalness: 0.65 })
    );
    disc.position.y = -0.05;
    scene.add(disc);

    const outerGlowMat = new THREE.MeshBasicMaterial({ color: paint.uiBright, side: THREE.DoubleSide });
    ringMatRef.current = outerGlowMat;
    const outerGlow = new THREE.Mesh(new THREE.RingGeometry(3.31, 3.42, 96), outerGlowMat);
    outerGlow.rotation.x = -Math.PI / 2;
    outerGlow.position.y = 0.005;
    scene.add(outerGlow);

    const tickMat = new THREE.MeshBasicMaterial({ color: '#ffd082', transparent: true, opacity: 0.62 });
    const ticks: THREE.Object3D[] = [];
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      const tick = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.005, i % 9 === 0 ? 0.24 : 0.11), tickMat);
      tick.position.set(Math.sin(a) * 3.12, 0.005, Math.cos(a) * 3.12);
      tick.rotation.y = a;
      scene.add(tick);
      ticks.push(tick);
    }
    stagePropsRef.current = [softbox, floor, disc, outerGlow, ...ticks];

    const carSlot = new THREE.Group();
    scene.add(carSlot);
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
    const prevPos = new THREE.Vector3();
    const animate = () => {
      raf = requestAnimationFrame(animate);
      if (document.hidden || contextLost) return;

      let active = dirtyRef.current || spinActiveRef.current;
      if (targetCamRef.current) {
        camera.position.lerp(targetCamRef.current.pos, 0.14);
        controls.target.lerp(targetCamRef.current.target, 0.14);
        active = true;
        if (
          camera.position.distanceTo(targetCamRef.current.pos) < 0.03 &&
          controls.target.distanceTo(targetCamRef.current.target) < 0.03
        ) {
          targetCamRef.current = null;
        }
      }
      prevPos.copy(camera.position);
      controls.update();
      if (camera.position.distanceToSquared(prevPos) > 1e-6) active = true;

      // Smoothly animate articulated doors / bonnet / boot hinges!
      if (rigRef.current && rigRef.current.openableParts.length > 0) {
        for (const pid of rigRef.current.openableParts) {
          const tgt = openTargetsRef.current[pid] ? 1 : 0;
          const cur = openCurrentRef.current[pid] ?? 0;
          if (Math.abs(tgt - cur) > 0.004) {
            const next = cur + (tgt - cur) * 0.14;
            openCurrentRef.current[pid] = next;
            rigRef.current.setPartOpen(pid, next);
            active = true;
          } else if (cur !== tgt) {
            openCurrentRef.current[pid] = tgt;
            rigRef.current.setPartOpen(pid, tgt);
            active = true;
          }
        }
      }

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

  useEffect(() => {
    const slot = carSlotRef.current;
    if (!slot) return;
    let cancelled = false;

    if (rigRef.current) {
      slot.remove(rigRef.current.group);
      rigRef.current.dispose();
      rigRef.current = null;
    }

    setLoadPct(5);
    createUniversalCarRig(car, paint, {
      rimStyle: rimId,
      caliperHex: selectedCaliper.hex,
      carbonPackage,
      aeroWing,
      onProgress: (pct) => {
        if (!cancelled) setLoadPct(pct);
      },
    })
      .then((rig) => {
        if (cancelled) {
          rig.dispose();
          return;
        }
        slot.add(rig.group);
        rigRef.current = rig;
        setAvailableParts(rig.openableParts);
        setOpenTargets({});
        openCurrentRef.current = {};
        setLoadPct(null);
        dirtyRef.current = true;
        refreshPaintSnapshots(rig, paint);
      })
      .catch(() => {
        if (!cancelled) setLoadPct(null);
      });

    return () => {
      cancelled = true;
    };
  }, [car]);

  // Dynamically re-render / fetch color-matched side orbit preset photos & slider thumbs on paint change!
  useEffect(() => {
    const rig = rigRef.current;
    ringMatRef.current?.color.set(paint.uiBright);
    if (!rig) return;
    rig.setPaint(paint);
    dirtyRef.current = true;
    refreshPaintSnapshots(rig, paint);
  }, [paint, car]);

  useEffect(() => {
    rigRef.current?.setRimStyle(rimId);
    dirtyRef.current = true;
  }, [rimId]);

  useEffect(() => {
    rigRef.current?.setCaliperColor(selectedCaliper.hex);
    dirtyRef.current = true;
  }, [selectedCaliper.hex]);

  useEffect(() => {
    rigRef.current?.setCarbonPackage(carbonPackage);
    dirtyRef.current = true;
  }, [carbonPackage]);

  useEffect(() => {
    rigRef.current?.setAeroWing(aeroWing);
    dirtyRef.current = true;
  }, [aeroWing]);

  useEffect(() => {
    if (controlsRef.current) {
      controlsRef.current.autoRotate = autoSpin && preset !== 'interior';
      controlsRef.current.autoRotateSpeed = rotSpeed;
      dirtyRef.current = true;
    }
  }, [autoSpin, rotSpeed, preset]);

  const applyPreset = (p: CamPreset) => {
    setPreset(p);
    targetCamRef.current = null;
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;

    if (p === 'interior') {
      const cfg = car.interiorCamera;
      setSubTab('interior');
      setAutoSpin(false);
      ctrl.autoRotate = false;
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
      const cfg = CAM_PRESETS[p];
      setSubTab(p === 'front' ? 'orbit' : 'exterior');
      ctrl.enableRotate = true;
      ctrl.enableZoom = true;
      ctrl.rotateSpeed = 0.9;
      ctrl.minDistance = 1.4;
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

  const applyZoom = (pct: number) => {
    const clamped = Math.max(25, Math.min(100, pct));
    setZoomPct(clamped);
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;
    const dist = 10.5 - ((clamped - 25) / 75) * 7.2;
    const dir = new THREE.Vector3().subVectors(cam.position, ctrl.target).setLength(dist);
    targetCamRef.current = { pos: ctrl.target.clone().add(dir), target: ctrl.target.clone() };
    dirtyRef.current = true;
  };

  return (
    <section style={{ position: 'relative', width: '100%', height: '100vh', minHeight: 720, background: '#0c0d10', overflow: 'hidden' }}>
      <div ref={containerRef} style={{ position: 'absolute', inset: 0 }} />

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
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 10, fontFamily: 'var(--font-mono)', fontSize: 11, letterSpacing: '0.18em', color: 'var(--amber-bright)' }}>
          <BrandBadge carId={car.id} size={24} />
          <span>
            360° INTERACTIVE ORBIT STUDIO &bull; <strong style={{ color: 'var(--text-primary)' }}>{car.name.toUpperCase()}</strong>
          </span>
        </div>
        <div className="glass-panel" style={{ display: 'flex', gap: 6, padding: '5px 8px', borderRadius: '18px 6px 18px 6px', pointerEvents: 'auto' }}>
          {([
            { id: 'orbit', label: 'Orbit 360°' },
            { id: 'exterior', label: 'Exterior Presets' },
            { id: 'interior', label: 'Interior Panorama' },
          ] as { id: StudioSubTab; label: string }[]).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setSubTab(t.id);
                if (t.id === 'interior') applyPreset('interior');
                else if (t.id === 'exterior') applyPreset('side');
                else applyPreset('front');
              }}
              style={{
                padding: '7px 14px',
                borderRadius: '14px 4px 14px 4px',
                fontFamily: 'var(--font-display)',
                fontSize: 10.5,
                fontWeight: 600,
                letterSpacing: '0.07em',
                textTransform: 'uppercase',
                background: subTab === t.id ? 'var(--amber-soft)' : 'transparent',
                color: subTab === t.id ? 'var(--amber-bright)' : 'var(--text-secondary)',
                border: subTab === t.id ? '1px solid var(--border-amber)' : '1px solid transparent',
                whiteSpace: 'nowrap',
              }}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Left Panel: ORBIT & VIEWPORT CONTROLS (Thumbnails dynamically update with active paint!) */}
      <aside
        className="glass-panel responsive-panel"
        style={{
          position: 'absolute',
          top: 142,
          left: 22,
          width: 274,
          zIndex: 14,
          borderRadius: 'var(--radius-md)',
          padding: 18,
          display: 'flex',
          flexDirection: 'column',
          gap: 15,
        }}
      >
        <div style={{ fontFamily: 'var(--font-display)', fontSize: 12.5, fontWeight: 700, letterSpacing: '0.1em' }}>
          ORBIT &amp; VIEWPORT CONTROLS
        </div>

        <div>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 9.5, letterSpacing: '0.16em', color: 'var(--text-muted)', marginBottom: 8 }}>
            CAMERA PRESETS
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            {PRESET_ORDER.map((item) => (
              <CarPresetButton
                key={`${item.id}-${paint.id}`}
                silhouette={car.silhouette}
                presetId={item.id}
                label={item.label}
                active={preset === item.id}
                photoSheetUrl={snapshotBundle?.photoSheetUrl ?? null}
                onClick={() => applyPreset(item.id)}
              />
            ))}
          </div>
          <button
            type="button"
            className="ghost-btn"
            style={{ marginTop: 10, width: '100%', padding: '10px 14px', fontSize: 10.5, borderRadius: 10 }}
            onClick={() => {
              setAutoSpin(true);
              setRotSpeed(0.45);
              setZoomPct(72);
              applyPreset('front');
            }}
          >
            <RotateCcw size={13} /> Reset View
          </button>
        </div>

        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 9.5, letterSpacing: '0.14em', color: 'var(--text-muted)' }}>
              ROTATION SPEED
            </span>
            <button
              type="button"
              className={`studio-toggle ${autoSpin ? 'on' : ''}`}
              style={{ transform: 'scale(0.86)' }}
              onClick={() => setAutoSpin((v) => !v)}
              aria-label="Toggle auto spin"
            />
          </div>
          <input
            type="range"
            className="studio-slider"
            min={0.2}
            max={4.0}
            step={0.1}
            value={rotSpeed}
            onChange={(e) => setRotSpeed(Number(e.target.value))}
          />
          <div style={{ textAlign: 'right', fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--amber-bright)', marginTop: 4 }}>
            {rotSpeed.toFixed(1)}x
          </div>
        </div>

        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 9.5, letterSpacing: '0.14em', color: 'var(--text-muted)' }}>
              ZOOM
            </span>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--text-primary)' }}>{zoomPct}%</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button type="button" className="icon-btn" style={{ width: 24, height: 24 }} onClick={() => applyZoom(zoomPct - 12)}>
              <Minus size={12} />
            </button>
            <input
              type="range"
              className="studio-slider"
              min={25}
              max={100}
              value={zoomPct}
              onChange={(e) => applyZoom(Number(e.target.value))}
            />
            <button type="button" className="icon-btn" style={{ width: 24, height: 24 }} onClick={() => applyZoom(zoomPct + 12)}>
              <Plus size={12} />
            </button>
          </div>
        </div>

        {/* Doors, Bonnet & Boot / Dickey Controls (only shown for GLBs with real movable parts!) */}
        <div style={{ borderTop: '1px solid rgba(255,255,255,0.08)', paddingTop: 12 }}>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 9.5, letterSpacing: '0.16em', color: 'var(--text-muted)', marginBottom: 8 }}>
            DOORS &amp; BONNET
          </div>
          {availableParts.length === 0 ? (
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 9.5, color: 'var(--text-muted)', lineHeight: 1.45 }}>
              Sealed body mesh on this model. Try <strong style={{ color: 'var(--amber-bright)' }}>LaFerrari</strong>, <strong style={{ color: 'var(--amber-bright)' }}>Revuelto</strong>, <strong style={{ color: 'var(--amber-bright)' }}>911 GT3 RS</strong>, <strong style={{ color: 'var(--amber-bright)' }}>M5 F90</strong>, or <strong style={{ color: 'var(--amber-bright)' }}>McLaren P1</strong>.
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
              {availableParts.some((p) => p.startsWith('door')) && (
                <button
                  type="button"
                  onClick={() => {
                    const doors = availableParts.filter((p) => p.startsWith('door'));
                    const allOpen = doors.every((d) => openTargets[d]);
                    const next: Partial<Record<OpenablePartId, boolean>> = { ...openTargets };
                    doors.forEach((d) => {
                      next[d] = !allOpen;
                    });
                    setOpenTargets(next);
                    dirtyRef.current = true;
                  }}
                  style={{
                    gridColumn: '1 / -1',
                    padding: '8px 10px',
                    borderRadius: 9,
                    fontFamily: 'var(--font-display)',
                    fontSize: 10,
                    fontWeight: 700,
                    letterSpacing: '0.08em',
                    textTransform: 'uppercase',
                    background: availableParts.filter((p) => p.startsWith('door')).every((d) => openTargets[d])
                      ? 'var(--amber-soft)'
                      : 'rgba(255,255,255,0.04)',
                    color: availableParts.filter((p) => p.startsWith('door')).every((d) => openTargets[d])
                      ? 'var(--amber-bright)'
                      : 'var(--text-primary)',
                    border: availableParts.filter((p) => p.startsWith('door')).every((d) => openTargets[d])
                      ? '1px solid var(--border-amber-bright)'
                      : '1px solid rgba(255,255,255,0.1)',
                  }}
                >
                  {availableParts.filter((p) => p.startsWith('door')).every((d) => openTargets[d])
                    ? 'Close All Doors'
                    : 'Open All Doors'}
                </button>
              )}
              {availableParts.map((pid) => {
                const labels: Record<OpenablePartId, string> = {
                  doorLeft: 'Left Door',
                  doorRight: 'Right Door',
                  doorRearLeft: 'Rear L Door',
                  doorRearRight: 'Rear R Door',
                  hood: 'Engine Bonnet',
                  trunk: 'Boot / Dickey',
                };
                const isOpen = Boolean(openTargets[pid]);
                return (
                  <button
                    key={pid}
                    type="button"
                    onClick={() => {
                      setOpenTargets((prev) => ({ ...prev, [pid]: !prev[pid] }));
                      dirtyRef.current = true;
                    }}
                    style={{
                      padding: '7px 8px',
                      borderRadius: 8,
                      fontFamily: 'var(--font-display)',
                      fontSize: 9.5,
                      fontWeight: 600,
                      letterSpacing: '0.06em',
                      textTransform: 'uppercase',
                      background: isOpen ? 'var(--amber-soft)' : 'rgba(255,255,255,0.03)',
                      color: isOpen ? 'var(--amber-bright)' : 'var(--text-secondary)',
                      border: isOpen ? '1px solid var(--border-amber)' : '1px solid rgba(255,255,255,0.08)',
                    }}
                  >
                    {labels[pid]}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </aside>

      {/* Right Panel: 3D CONFIGURATION */}
      <aside
        className="glass-panel responsive-panel"
        style={{
          position: 'absolute',
          top: 142,
          right: 22,
          width: 288,
          zIndex: 14,
          borderRadius: 'var(--radius-md)',
          padding: 18,
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
        }}
      >
        <div style={{ fontFamily: 'var(--font-display)', fontSize: 12.5, fontWeight: 700, letterSpacing: '0.08em' }}>
          3D CONFIGURATION // {car.shortPill}
        </div>

        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 7 }}>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 9.5, letterSpacing: '0.14em', color: 'var(--text-muted)' }}>
              BODY COLOR
            </span>
            <span style={{ fontSize: 11, color: 'var(--amber-bright)', fontWeight: 600 }}>
              {car.factoryColorOnly ? 'Factory Original' : paint.name}
            </span>
          </div>
          {car.factoryColorOnly ? (
            <div
              style={{
                padding: '10px 12px',
                borderRadius: 10,
                background: 'rgba(255,255,255,0.035)',
                border: '1px solid rgba(255,255,255,0.1)',
                fontFamily: 'var(--font-mono)',
                fontSize: 9.5,
                lineHeight: 1.5,
                letterSpacing: '0.06em',
                color: 'var(--text-secondary)',
                textAlign: 'center',
              }}
            >
              FACTORY EDITION<br />
              <span style={{ color: 'var(--amber-bright)' }}>Only original color is available</span>
            </div>
          ) : (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: `repeat(${Math.min(4, Math.max(2, Math.ceil(allowedPaints.length / 2)))}, 1fr)`,
                gap: 6,
              }}
            >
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

        <button
          type="button"
          onClick={() => applyPreset('interior')}
          style={{
            position: 'relative',
            width: '100%',
            height: 86,
            borderRadius: 10,
            overflow: 'hidden',
            border: '1px solid var(--border-amber-bright)',
            boxShadow: '0 0 18px var(--amber-glow)',
            background: '#12141a',
          }}
        >
          <img
            src={snapshotBundle?.interiorUrl || car.cockpitImage}
            alt={`${car.name} cockpit`}
            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
          />
          <div
            style={{
              position: 'absolute',
              inset: 0,
              background: 'linear-gradient(180deg, rgba(8,10,14,0.22) 0%, rgba(8,10,14,0.72) 100%)',
              display: 'flex',
              alignItems: 'flex-end',
              justifyContent: 'center',
              paddingBottom: 10,
              fontFamily: 'var(--font-display)',
              fontSize: 10.5,
              fontWeight: 700,
              letterSpacing: '0.12em',
              color: '#fff',
              textShadow: '0 2px 8px rgba(0,0,0,0.95)',
            }}
          >
            LAUNCH COCKPIT 360°
          </div>
        </button>

        <div style={{ marginTop: 'auto', display: 'grid', gridTemplateColumns: '1fr auto', gap: 8, alignItems: 'center' }}>
          <button
            type="button"
            className="amber-btn"
            style={{ width: '100%', padding: '12px 16px', fontSize: 10.5, borderRadius: 10 }}
            onClick={onOpenReserve}
          >
            Reserve &bull; {formatCurrency(totalPrice)}
          </button>
          <button
            type="button"
            className="ghost-btn"
            style={{ padding: '11px 12px', fontSize: 10.5 }}
            onClick={() => onSavedToast(`Saved ${car.name} (${paint.name}) spec`)}
            title="Save 3D Spec"
          >
            <Bookmark size={14} />
          </button>
        </div>
      </aside>

      {loadPct !== null && (
        <div className="glass-panel" style={{ position: 'absolute', top: 146, left: '50%', transform: 'translateX(-50%)', zIndex: 18, padding: '8px 16px', borderRadius: 999, border: '1px solid var(--border-amber)', fontFamily: 'var(--font-mono)', fontSize: 10.5, color: 'var(--amber-bright)' }}>
          LOADING {car.name.toUpperCase()} &bull; {loadPct}%
        </div>
      )}
    </section>
  );
};
