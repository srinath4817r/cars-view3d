import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Eye, Pause, Play, RotateCcw } from 'lucide-react';
import { getPaintById, type CarModelSpec } from '../data/cars';
import { createUniversalCarRig } from '../three/universalCarLoader';
import type { CarRig } from '../three/types';
import { getStudioFloorTexture } from '../three/textures';
import { disposeSharedEnv, getGpuProfile, getSharedEnvTexture } from '../three/gpuProfile';
import { exhaustAudio } from '../audio/exhaustSynth';
import { BarTipCar } from './CarIconButtons';
import {
  captureSingleSideSnapshot,
  getCachedSideThumb,
  hydrateCachedSnapshots,
} from '../three/capturePhotoSheet';
import { ArrowRight } from 'lucide-react';

interface VersusCockpitViewProps {
  cars: CarModelSpec[];
  onExploreCar: (carId: string) => void;
}

const LEFT_BASE_YAW = 1.05;
const RIGHT_BASE_YAW = -1.05;
const CAM_DEFAULT_POS = new THREE.Vector3(0, 2.08, 7.8);
const CAM_DEFAULT_TARGET = new THREE.Vector3(0, 0.7, 0);
const CAM_TOP_POS = new THREE.Vector3(0, 9.8, 0.4);
const CAM_TOP_TARGET = new THREE.Vector3(0, 0.0, 0);

/**
 * Dual Synced 3D Exterior Comparison Studio:
 * - On-demand rendering on BOTH stages (0% idle GPU!)
 * - Left & Right cars face inward toward center VS hub
 * - Center-outward stat bars with real cropped side-profile snapshots
 * - ONLY bottom-left Sync 3D Rotation toggle, 0°–360° slider, Reset View, and Top View toggle
 */
export const VersusCockpitView: React.FC<VersusCockpitViewProps> = ({ cars, onExploreCar }) => {
  const [leftId, setLeftId] = useState(cars[0].id);
  const [rightId, setRightId] = useState(
    cars.find((c) => c.id === 'porsche-gt3-rs')?.id ??
      cars.find((c) => c.id === 'lamborghini-revuelto')?.id ??
      cars[1]?.id ??
      cars[0].id
  );
  const [syncRotation, setSyncRotation] = useState(true);
  const [syncDeg, setSyncDeg] = useState(0);
  const [topView, setTopView] = useState(false);
  const [playingSide, setPlayingSide] = useState<'left' | 'right' | null>(null);
  const [leftThumb, setLeftThumb] = useState<string | null>(null);
  const [rightThumb, setRightThumb] = useState<string | null>(null);

  const leftCanvasRef = useRef<HTMLDivElement>(null);
  const rightCanvasRef = useRef<HTMLDivElement>(null);
  const leftRendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const rightRendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const leftSceneRef = useRef<THREE.Scene | null>(null);
  const rightSceneRef = useRef<THREE.Scene | null>(null);
  const leftHideRef = useRef<THREE.Object3D[]>([]);
  const rightHideRef = useRef<THREE.Object3D[]>([]);
  const leftPlateRef = useRef<THREE.Group | null>(null);
  const rightPlateRef = useRef<THREE.Group | null>(null);
  const leftSlotRef = useRef<THREE.Group | null>(null);
  const rightSlotRef = useRef<THREE.Group | null>(null);
  const leftHaloRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const rightHaloRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const leftRigRef = useRef<CarRig | null>(null);
  const rightRigRef = useRef<CarRig | null>(null);
  const leftGoalRef = useRef<{ pos: THREE.Vector3; target: THREE.Vector3 } | null>(null);
  const rightGoalRef = useRef<{ pos: THREE.Vector3; target: THREE.Vector3 } | null>(null);
  const leftDirtyRef = useRef(true);
  const rightDirtyRef = useRef(true);
  const syncRef = useRef(true);
  syncRef.current = syncRotation;

  const left = cars.find((c) => c.id === leftId) ?? cars[0];
  const right = cars.find((c) => c.id === rightId) ?? cars[1] ?? cars[0];
  const leftPaint = getPaintById(left.defaultPaintId);
  const rightPaint = getPaintById(right.defaultPaintId);
  const leftAccent = leftPaint.uiBright;
  const rightAccent = rightPaint.uiBright;

  useEffect(() => () => exhaustAudio.stop(), []);

  const mountStage = (
    container: HTMLDivElement,
    baseYaw: number,
    haloColor: string,
    plateOut: React.MutableRefObject<THREE.Group | null>,
    slotOut: React.MutableRefObject<THREE.Group | null>,
    haloOut: React.MutableRefObject<THREE.MeshBasicMaterial | null>,
    goalRef: React.MutableRefObject<{ pos: THREE.Vector3; target: THREE.Vector3 } | null>,
    dirtyRef: React.MutableRefObject<boolean>,
    rendOut: React.MutableRefObject<THREE.WebGLRenderer | null>,
    sceneOut: React.MutableRefObject<THREE.Scene | null>,
    hideOut: React.MutableRefObject<THREE.Object3D[]>,
    onDragDelta?: (deltaRad: number) => void
  ) => {
    const gpu = getGpuProfile();
    const renderer = new THREE.WebGLRenderer({
      antialias: gpu.antialiasStudio,
      powerPreference: gpu.isLowEnd ? 'low-power' : 'high-performance',
    });
    renderer.setPixelRatio(gpu.studioDpr);
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.shadowMap.enabled = false;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.02;
    container.appendChild(renderer.domElement);
    rendOut.current = renderer;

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
    scene.background = new THREE.Color('#0a0b0e');
    scene.fog = new THREE.FogExp2('#0a0b0e', 0.088);
    scene.environment = getSharedEnvTexture(renderer);
    sceneOut.current = scene;

    const camera = new THREE.PerspectiveCamera(36, container.clientWidth / container.clientHeight, 0.1, 50);
    camera.position.copy(CAM_DEFAULT_POS);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enableZoom = false;
    controls.enablePan = false;
    controls.maxPolarAngle = Math.PI / 2 - 0.04;
    controls.target.copy(CAM_DEFAULT_TARGET);
    controls.addEventListener('start', () => {
      goalRef.current = null;
      dirtyRef.current = true;
    });

    scene.add(new THREE.HemisphereLight('#f2e6d5', '#171920', 0.56));
    const key = new THREE.SpotLight('#ffefd6', 78, 28, Math.PI / 3.0, 0.65, 1.12);
    key.position.set(2.5, 7.5, 4.5);
    scene.add(key);
    const rim = new THREE.DirectionalLight('#c4d8ee', 0.72);
    rim.position.set(-5, 3, -4);
    scene.add(rim);

    const floorTex = getStudioFloorTexture();
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 24),
      new THREE.MeshStandardMaterial({ color: '#0c0d11', map: floorTex, roughness: 0.72, metalness: 0.14, envMapIntensity: 0.2 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.1;
    scene.add(floor);

    const plate = new THREE.Group();
    plate.rotation.y = baseYaw;
    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(2.85, 3.02, 0.1, 56),
      new THREE.MeshStandardMaterial({ color: '#17191f', roughness: 0.24, metalness: 0.6 })
    );
    disc.position.y = -0.05;
    plate.add(disc);
    const haloMat = new THREE.MeshBasicMaterial({ color: haloColor, side: THREE.DoubleSide });
    haloOut.current = haloMat;
    const halo = new THREE.Mesh(new THREE.RingGeometry(2.87, 3.0, 72), haloMat);
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = 0.005;
    plate.add(halo);
    const innerRing = new THREE.Mesh(
      new THREE.RingGeometry(2.45, 2.5, 72),
      new THREE.MeshBasicMaterial({ color: haloColor, transparent: true, opacity: 0.35, side: THREE.DoubleSide })
    );
    innerRing.rotation.x = -Math.PI / 2;
    innerRing.position.y = 0.005;
    plate.add(innerRing);
    scene.add(plate);
    plateOut.current = plate;
    hideOut.current = [floor, disc, halo, innerRing];

    const slot = new THREE.Group();
    plate.add(slot);
    slotOut.current = slot;

    let prevAz = controls.getAzimuthalAngle();
    controls.addEventListener('change', () => {
      const curAz = controls.getAzimuthalAngle();
      const d = curAz - prevAz;
      prevAz = curAz;
      dirtyRef.current = true;
      onDragDelta?.(d);
    });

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

      let active = dirtyRef.current;
      if (goalRef.current) {
        camera.position.lerp(goalRef.current.pos, 0.14);
        controls.target.lerp(goalRef.current.target, 0.14);
        active = true;
        if (
          camera.position.distanceTo(goalRef.current.pos) < 0.04 &&
          controls.target.distanceTo(goalRef.current.target) < 0.04
        ) {
          goalRef.current = null;
        }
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
      disposeSharedEnv(renderer);
      renderer.dispose();
      if (renderer.domElement.parentNode === container) container.removeChild(renderer.domElement);
    };
  };

  useEffect(() => {
    if (!leftCanvasRef.current || !rightCanvasRef.current) return;
    const cleanL = mountStage(
      leftCanvasRef.current,
      LEFT_BASE_YAW,
      leftAccent,
      leftPlateRef,
      leftSlotRef,
      leftHaloRef,
      leftGoalRef,
      leftDirtyRef,
      leftRendererRef,
      leftSceneRef,
      leftHideRef,
      (d) => {
        if (syncRef.current && rightPlateRef.current) {
          rightPlateRef.current.rotation.y += d;
          rightDirtyRef.current = true;
        }
      }
    );
    const cleanR = mountStage(
      rightCanvasRef.current,
      RIGHT_BASE_YAW,
      rightAccent,
      rightPlateRef,
      rightSlotRef,
      rightHaloRef,
      rightGoalRef,
      rightDirtyRef,
      rightRendererRef,
      rightSceneRef,
      rightHideRef,
      (d) => {
        if (syncRef.current && leftPlateRef.current) {
          leftPlateRef.current.rotation.y += d;
          leftDirtyRef.current = true;
        }
      }
    );
    return () => {
      cleanL();
      cleanR();
      leftRigRef.current?.dispose();
      rightRigRef.current?.dispose();
    };
  }, []);

  useEffect(() => {
    leftHaloRef.current?.color.set(leftAccent);
    leftDirtyRef.current = true;
  }, [leftAccent]);

  useEffect(() => {
    rightHaloRef.current?.color.set(rightAccent);
    rightDirtyRef.current = true;
  }, [rightAccent]);

  useEffect(() => {
    const slot = leftSlotRef.current;
    if (!slot) return;
    let cancelled = false;
    if (leftRigRef.current) {
      slot.remove(leftRigRef.current.group);
      leftRigRef.current.dispose();
      leftRigRef.current = null;
    }
    const memThumb = getCachedSideThumb(left.id, leftPaint.id, 'right');
    setLeftThumb(memThumb);
    if (!memThumb) {
      hydrateCachedSnapshots(left.id, leftPaint.id).then((b) => {
        if (!cancelled && b?.sideRightUrl) setLeftThumb(b.sideRightUrl);
      });
    }
    createUniversalCarRig(left, leftPaint, { carbonPackage: true, aeroWing: true })
      .then((rig) => {
        if (cancelled) {
          rig.dispose();
          return;
        }
        slot.add(rig.group);
        leftRigRef.current = rig;
        leftDirtyRef.current = true;
        if (!memThumb && leftRendererRef.current && leftSceneRef.current && leftPlateRef.current) {
          const prevY = leftPlateRef.current.rotation.y;
          leftPlateRef.current.rotation.y = 0;
          const snap = captureSingleSideSnapshot(leftRendererRef.current, leftSceneRef.current, leftHideRef.current, 'right');
          leftPlateRef.current.rotation.y = prevY;
          if (snap) {
            setLeftThumb(snap);
            document.documentElement.style.setProperty('--slider-car-img', `url(${snap})`);
          }
          leftDirtyRef.current = true;
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [left]);

  useEffect(() => {
    const slot = rightSlotRef.current;
    if (!slot) return;
    let cancelled = false;
    if (rightRigRef.current) {
      slot.remove(rightRigRef.current.group);
      rightRigRef.current.dispose();
      rightRigRef.current = null;
    }
    const memThumb = getCachedSideThumb(right.id, rightPaint.id, 'left');
    setRightThumb(memThumb);
    if (!memThumb) {
      hydrateCachedSnapshots(right.id, rightPaint.id).then((b) => {
        if (!cancelled && b?.sideLeftUrl) setRightThumb(b.sideLeftUrl);
      });
    }
    createUniversalCarRig(right, rightPaint, { carbonPackage: true, aeroWing: true })
      .then((rig) => {
        if (cancelled) {
          rig.dispose();
          return;
        }
        slot.add(rig.group);
        rightRigRef.current = rig;
        rightDirtyRef.current = true;
        if (!memThumb && rightRendererRef.current && rightSceneRef.current && rightPlateRef.current) {
          const prevY = rightPlateRef.current.rotation.y;
          rightPlateRef.current.rotation.y = 0;
          const snap = captureSingleSideSnapshot(rightRendererRef.current, rightSceneRef.current, rightHideRef.current, 'left');
          rightPlateRef.current.rotation.y = prevY;
          if (snap) setRightThumb(snap);
          rightDirtyRef.current = true;
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [right]);

  const applySyncSlider = (deg: number) => {
    setSyncDeg(deg);
    const rad = (deg * Math.PI) / 180;
    if (leftPlateRef.current) leftPlateRef.current.rotation.y = LEFT_BASE_YAW + rad;
    if (rightPlateRef.current && syncRotation) {
      rightPlateRef.current.rotation.y = RIGHT_BASE_YAW + rad;
    }
    leftDirtyRef.current = true;
    rightDirtyRef.current = true;
  };

  const handleResetView = () => {
    setTopView(false);
    setSyncDeg(0);
    if (leftPlateRef.current) leftPlateRef.current.rotation.y = LEFT_BASE_YAW;
    if (rightPlateRef.current) rightPlateRef.current.rotation.y = RIGHT_BASE_YAW;
    leftGoalRef.current = { pos: CAM_DEFAULT_POS.clone(), target: CAM_DEFAULT_TARGET.clone() };
    rightGoalRef.current = { pos: CAM_DEFAULT_POS.clone(), target: CAM_DEFAULT_TARGET.clone() };
    leftDirtyRef.current = true;
    rightDirtyRef.current = true;
  };

  const handleToggleTopView = () => {
    const next = !topView;
    setTopView(next);
    const targetPos = next ? CAM_TOP_POS : CAM_DEFAULT_POS;
    const targetLook = next ? CAM_TOP_TARGET : CAM_DEFAULT_TARGET;
    leftGoalRef.current = { pos: targetPos.clone(), target: targetLook.clone() };
    rightGoalRef.current = { pos: targetPos.clone(), target: targetLook.clone() };
    leftDirtyRef.current = true;
    rightDirtyRef.current = true;
  };

  const toggleSound = (side: 'left' | 'right', car: CarModelSpec) => {
    if (playingSide === side) {
      exhaustAudio.stop();
      setPlayingSide(null);
    } else {
      setPlayingSide(side);
      exhaustAudio.playRev(car.exhaustType, `vs-${side}-${car.id}`, () => setPlayingSide(null));
    }
  };

  const metrics = [
    {
      label: '0-100 KM/H',
      l: `${left.zeroToHundred.toFixed(1)}s`,
      r: `${right.zeroToHundred.toFixed(1)}s`,
      lp: Math.max(18, Math.min(88, (2.2 / left.zeroToHundred) * 100)),
      rp: Math.max(18, Math.min(88, (2.2 / right.zeroToHundred) * 100)),
    },
    {
      label: 'HORSEPOWER',
      l: `${left.horsepower} HP`,
      r: `${right.horsepower} HP`,
      lp: Math.max(18, Math.min(88, (left.horsepower / 1500) * 100)),
      rp: Math.max(18, Math.min(88, (right.horsepower / 1500) * 100)),
    },
    {
      label: 'TOP SPEED',
      l: `${left.topSpeedKmh} KM/H`,
      r: `${right.topSpeedKmh} KM/H`,
      lp: Math.max(18, Math.min(88, (left.topSpeedKmh / 440) * 100)),
      rp: Math.max(18, Math.min(88, (right.topSpeedKmh / 440) * 100)),
    },
    {
      label: 'CURB WEIGHT',
      l: `${left.weightKg.toLocaleString()} KG`,
      r: `${right.weightKg.toLocaleString()} KG`,
      lp: Math.max(18, Math.min(88, (left.weightKg / 2640) * 100)),
      rp: Math.max(18, Math.min(88, (right.weightKg / 2640) * 100)),
    },
    {
      label: 'CARGO CAPACITY',
      l: `${left.cargoLiters} L`,
      r: `${right.cargoLiters} L`,
      lp: Math.max(18, Math.min(88, (left.cargoLiters / 1050) * 100)),
      rp: Math.max(18, Math.min(88, (right.cargoLiters / 1050) * 100)),
    },
  ];

  return (
    <section
      style={{
        minHeight: '100vh',
        padding: '100px 24px 28px',
        background: `radial-gradient(ellipse 65% 48% at 50% 12%, ${leftAccent}18 0%, #0a0b0e 58%, #07080a 100%)`,
        display: 'flex',
        flexDirection: 'column',
        gap: 16,
      }}
    >
      <div style={{ maxWidth: 1480, width: '100%', margin: '0 auto', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div style={{ fontFamily: 'var(--font-mono)', fontSize: 11, letterSpacing: '0.18em', color: 'var(--amber-bright)' }}>
          ● 04 // 3D VERSUS COMPARISON STUDIO &bull; HEAD-TO-HEAD
        </div>
      </div>

      <div
        className="responsive-split"
        style={{
          maxWidth: 1480,
          width: '100%',
          margin: '0 auto',
          display: 'grid',
          gridTemplateColumns: 'minmax(280px, 1fr) 390px minmax(280px, 1fr)',
          gap: 18,
          alignItems: 'stretch',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div>
            <select
              value={leftId}
              onChange={(e) => setLeftId(e.target.value)}
              style={{ fontFamily: 'var(--font-display)', fontSize: 21, fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-primary)', cursor: 'pointer', background: 'transparent' }}
            >
              {cars.map((c) => (
                <option key={c.id} value={c.id} style={{ background: '#111317', fontSize: 14 }}>01 // {c.name}</option>
              ))}
            </select>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10.5, color: 'var(--text-secondary)' }}>
              {left.engine} &bull; {left.horsepower} HP
            </div>
            <button
              type="button"
              className="ghost-btn"
              onClick={() => onExploreCar(left.id)}
              style={{ marginTop: 8, padding: '6px 14px', fontSize: 10, borderColor: `${leftAccent}99`, color: leftAccent }}
            >
              INSPECT MODEL 01 <ArrowRight size={12} />
            </button>
          </div>
          <div ref={leftCanvasRef} style={{ flex: 1, minHeight: 370, borderRadius: 16, overflow: 'hidden', border: `1px solid ${leftAccent}44`, cursor: 'grab' }} />
        </div>

        <div className="glass-panel" style={{ borderRadius: 'var(--radius-lg)', padding: '20px 18px', border: '1px solid rgba(255,255,255,0.14)', display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
            <div style={{ width: 52, height: 52, borderRadius: 14, transform: 'rotate(45deg)', background: `radial-gradient(circle, ${leftAccent}38, rgba(16,18,22,0.96))`, border: `2px solid ${leftAccent}`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <span style={{ transform: 'rotate(-45deg)', fontFamily: 'var(--font-display)', fontSize: 18, fontWeight: 700, color: '#fff' }}>VS</span>
            </div>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 12, fontWeight: 700, letterSpacing: '0.16em' }}>3D COMPARISON HUB</div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {metrics.map((m) => (
              <div key={m.label}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr', alignItems: 'center', marginBottom: 5 }}>
                  <strong style={{ fontSize: 11.5, color: leftAccent }}>{m.l}</strong>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: 8.5, letterSpacing: '0.12em', color: 'var(--text-muted)' }}>{m.label}</span>
                  <strong style={{ fontSize: 11.5, textAlign: 'right', color: rightAccent }}>{m.r}</strong>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 2px 1fr', gap: 4, alignItems: 'center' }}>
                  <div style={{ position: 'relative', height: 6, borderRadius: 99, background: 'rgba(255,255,255,0.08)', display: 'flex', justifyContent: 'flex-end', alignItems: 'center' }}>
                    <div
                      style={{
                        position: 'relative',
                        width: `${m.lp}%`,
                        height: '100%',
                        borderRadius: 99,
                        background: `linear-gradient(270deg, ${leftAccent}, ${leftPaint.hex})`,
                        boxShadow: `0 0 10px ${leftAccent}66`,
                        transition: 'width 0.35s ease',
                      }}
                    >
                      <div style={{ position: 'absolute', left: -22, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }}>
                        {leftThumb ? (
                          <img
                            src={leftThumb}
                            alt={left.shortPill}
                            style={{ width: 44, height: 20, objectFit: 'cover', borderRadius: 5, border: `1px solid ${leftAccent}`, boxShadow: `0 0 10px ${leftAccent}88`, display: 'block', background: '#13151b' }}
                          />
                        ) : (
                          <BarTipCar silhouette={left.silhouette} color={leftAccent} face="right" />
                        )}
                      </div>
                    </div>
                  </div>

                  <div style={{ width: 2, height: 12, borderRadius: 99, background: 'rgba(255,255,255,0.28)' }} />

                  <div style={{ position: 'relative', height: 6, borderRadius: 99, background: 'rgba(255,255,255,0.08)', display: 'flex', justifyContent: 'flex-start', alignItems: 'center' }}>
                    <div
                      style={{
                        position: 'relative',
                        width: `${m.rp}%`,
                        height: '100%',
                        borderRadius: 99,
                        background: `linear-gradient(90deg, ${rightAccent}, ${rightPaint.hex})`,
                        boxShadow: `0 0 10px ${rightAccent}66`,
                        transition: 'width 0.35s ease',
                      }}
                    >
                      <div style={{ position: 'absolute', right: -22, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }}>
                        {rightThumb ? (
                          <img
                            src={rightThumb}
                            alt={right.shortPill}
                            style={{ width: 44, height: 20, objectFit: 'cover', borderRadius: 5, border: `1px solid ${rightAccent}`, boxShadow: `0 0 10px ${rightAccent}88`, display: 'block', background: '#13151b' }}
                          />
                        ) : (
                          <BarTipCar silhouette={right.silhouette} color={rightAccent} face="left" />
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div style={{ marginTop: 'auto', borderTop: '1px solid var(--border-subtle)', paddingTop: 12, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            {([
              { side: 'left' as const, target: left, accent: leftAccent },
              { side: 'right' as const, target: right, accent: rightAccent },
            ]).map(({ side, target, accent }) => {
              const active = playingSide === side;
              return (
                <button
                  key={side}
                  type="button"
                  onClick={() => toggleSound(side, target)}
                  style={{
                    padding: '9px 10px',
                    borderRadius: 999,
                    background: active ? `${accent}26` : `${accent}12`,
                    border: `1px solid ${active ? accent : `${accent}77`}`,
                    boxShadow: active ? `0 0 16px ${accent}55` : 'none',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    fontSize: 9.5,
                    fontWeight: 700,
                    letterSpacing: '0.05em',
                    color: '#fff',
                  }}
                >
                  {active ? <Pause size={11} color={accent} /> : <Play size={11} color={accent} />}
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{target.shortPill}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, textAlign: 'right' }}>
          <div>
            <select
              value={rightId}
              onChange={(e) => setRightId(e.target.value)}
              style={{ fontFamily: 'var(--font-display)', fontSize: 21, fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-primary)', cursor: 'pointer', background: 'transparent', textAlign: 'right' }}
            >
              {cars.map((c) => (
                <option key={c.id} value={c.id} style={{ background: '#111317', fontSize: 14 }}>02 // {c.name}</option>
              ))}
            </select>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10.5, color: 'var(--text-secondary)' }}>
              {right.engine} &bull; {right.horsepower} HP
            </div>
            <button
              type="button"
              className="ghost-btn"
              onClick={() => onExploreCar(right.id)}
              style={{ marginTop: 8, padding: '6px 14px', fontSize: 10, borderColor: `${rightAccent}99`, color: rightAccent }}
            >
              INSPECT MODEL 02 <ArrowRight size={12} />
            </button>
          </div>
          <div ref={rightCanvasRef} style={{ flex: 1, minHeight: 370, borderRadius: 16, overflow: 'hidden', border: `1px solid ${rightAccent}44`, cursor: 'grab' }} />
        </div>
      </div>

      {/* ONLY bottom-left Sync 3D Rotation toggle + slider + Top View */}
      <div
        className="glass-panel"
        style={{
          maxWidth: 1480,
          width: '100%',
          margin: '0 auto',
          padding: '14px 20px',
          borderRadius: 'var(--radius-md)',
          display: 'grid',
          gridTemplateColumns: 'auto 1fr auto',
          gap: 22,
          alignItems: 'center',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 9.5, letterSpacing: '0.12em', color: 'var(--text-secondary)' }}>
              SYNC 3D ROTATION
            </span>
            <button
              type="button"
              className={`studio-toggle ${syncRotation ? 'on' : ''}`}
              style={{ transform: 'scale(0.84)' }}
              onClick={() => setSyncRotation((v) => !v)}
            />
          </div>
          <button type="button" className="ghost-btn" style={{ padding: '7px 14px', fontSize: 10 }} onClick={handleResetView}>
            <RotateCcw size={12} /> Reset View
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ textAlign: 'center', fontFamily: 'var(--font-mono)', fontSize: 9.5, letterSpacing: '0.14em', color: 'var(--text-secondary)' }}>
            DRAG SLIDER TO ROTATE BOTH MODELS IN SYNC &bull; 360° HEAD-TO-HEAD
          </div>
          <input
            type="range"
            className="studio-slider"
            min={0}
            max={360}
            step={1}
            value={syncDeg}
            onChange={(e) => applySyncSlider(Number(e.target.value))}
          />
          <div style={{ display: 'flex', justifyContent: 'space-between', fontFamily: 'var(--font-mono)', fontSize: 9, color: 'var(--text-muted)' }}>
            <span>0°</span>
            <span>90°</span>
            <span>180°</span>
            <span>270°</span>
            <span>360°</span>
          </div>
        </div>

        <button
          type="button"
          className={topView ? 'amber-btn' : 'ghost-btn'}
          style={{ padding: '11px 18px', fontSize: 10.5 }}
          onClick={handleToggleTopView}
        >
          <Eye size={14} /> {topView ? 'Front View' : 'Top View'}
        </button>
      </div>
    </section>
  );
};
