import * as THREE from 'three';
import { PAINT_FINISHES, type CarModelSpec, type PaintFinish } from '../data/cars';
import type { CarRig } from './types';

export const SHEET_CELL_POSITIONS: Record<
  'front' | 'side' | 'rear' | 'top' | 'wheel' | 'interior',
  string
> = {
  front: '0% 0%',
  side: '50% 0%',
  rear: '100% 0%',
  top: '0% 100%',
  wheel: '50% 100%',
  interior: '100% 100%',
};

export interface CarSnapshotBundle {
  /** Single 3x2 studio photo sheet (960x360) for preset buttons */
  photoSheetUrl: string;
  /** Cropped real side-profile snapshot (facing RIGHT) for sliders & Versus bars */
  sideRightUrl: string;
  /** Cropped real side-profile snapshot (facing LEFT) for Versus right bar & right swatches */
  sideLeftUrl: string;
  /** Real interior cockpit snapshot for Launch Cockpit button */
  interiorUrl: string;
  /** Real painted side-profile snapshots for allowed paint finishes (left half face RIGHT, right half face LEFT) */
  colorSwatches: Record<string, string>;
}

const SNAP_DB_NAME = 'carsview-snapshots-v2';
const SNAP_STORE = 'bundles';

const bundleCache = new Map<string, CarSnapshotBundle>();
const swatchesCache = new Map<string, Record<string, string>>();
let dbPromise: Promise<IDBDatabase | null> | null = null;

function openSnapDb(): Promise<IDBDatabase | null> {
  if (dbPromise) return dbPromise;
  if (typeof indexedDB === 'undefined') {
    dbPromise = Promise.resolve(null);
    return dbPromise;
  }
  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(SNAP_DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(SNAP_STORE)) {
          db.createObjectStore(SNAP_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

export async function hydrateCachedSnapshots(carId: string, paintId: string): Promise<CarSnapshotBundle | null> {
  const key = `${carId}:${paintId}`;
  const mem = bundleCache.get(key);
  if (mem) return mem;
  try {
    const db = await openSnapDb();
    if (!db) return null;
    const val = await new Promise<CarSnapshotBundle | null>((resolve) => {
      const tx = db.transaction(SNAP_STORE, 'readonly');
      const req = tx.objectStore(SNAP_STORE).get(key);
      req.onsuccess = () => resolve((req.result as CarSnapshotBundle) ?? null);
      req.onerror = () => resolve(null);
    });
    if (val && val.photoSheetUrl) {
      bundleCache.set(key, val);
      if (val.colorSwatches && Object.keys(val.colorSwatches).length > 0) {
        swatchesCache.set(carId, val.colorSwatches);
      }
      return val;
    }
  } catch {
    // Ignore IndexedDB failures cleanly
  }
  return null;
}

function persistSnapshots(key: string, bundle: CarSnapshotBundle): void {
  openSnapDb()
    .then((db) => {
      if (!db) return;
      const tx = db.transaction(SNAP_STORE, 'readwrite');
      tx.objectStore(SNAP_STORE).put(bundle, key);
    })
    .catch(() => {});
}

export function getCachedSnapshots(carId: string, paintId: string): CarSnapshotBundle | null {
  return bundleCache.get(`${carId}:${paintId}`) ?? null;
}

export function getCachedSideThumb(carId: string, paintId: string, face: 'left' | 'right' = 'right'): string | null {
  const b = bundleCache.get(`${carId}:${paintId}`);
  if (!b) return null;
  return face === 'left' ? b.sideLeftUrl : b.sideRightUrl;
}

function encodeCanvas(c: HTMLCanvasElement, quality = 0.82): string {
  const webp = c.toDataURL('image/webp', quality);
  return webp.startsWith('data:image/webp') ? webp : c.toDataURL('image/jpeg', quality);
}

function flipCanvasHoriz(src: HTMLCanvasElement): string {
  const out = document.createElement('canvas');
  out.width = src.width;
  out.height = src.height;
  const ctx = out.getContext('2d');
  if (!ctx) return encodeCanvas(src);
  ctx.translate(out.width, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(src, 0, 0);
  return encodeCanvas(out, 0.84);
}

/**
 * Generates ALL real live snapshots for a car in one fast pass & persists to IndexedDB:
 * - Single 3x2 studio photo sheet (`front`, `side`, `rear`, `top`, `wheel`, `interior`)
 * - Direct interior cockpit photo
 * - Cropped side-profile thumbnails (facing RIGHT & LEFT) for sliders & Versus bars
 * - Per-car allowed paint-color side-profile swatches (left half face RIGHT, right half face LEFT)
 */
export function captureCarPhotoBundle(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  car: CarModelSpec,
  rig: CarRig | null,
  activePaint: PaintFinish,
  hideDuringCapture: THREE.Object3D[]
): CarSnapshotBundle | null {
  const cacheKey = `${car.id}:${activePaint.id}`;
  const existing = bundleCache.get(cacheKey);
  if (existing) return existing;

  try {
    const cellW = 300;
    const cellH = 168;
    const pad = 4;
    const sheet = document.createElement('canvas');
    sheet.width = cellW * 3;
    sheet.height = cellH * 2;
    const ctx = sheet.getContext('2d');
    if (!ctx) return null;

    ctx.fillStyle = '#12141a';
    ctx.fillRect(0, 0, sheet.width, sheet.height);

    const prevSize = new THREE.Vector2();
    renderer.getSize(prevSize);
    const prevPixelRatio = renderer.getPixelRatio();
    const prevVisibility = hideDuringCapture.map((o) => o.visible);
    const prevBg = scene.background;
    const prevFog = scene.fog;

    hideDuringCapture.forEach((o) => {
      o.visible = false;
    });
    scene.background = new THREE.Color('#13151b');
    scene.fog = null;

    renderer.setPixelRatio(1);
    renderer.setSize(cellW, cellH, false);

    const cam = new THREE.PerspectiveCamera(34, cellW / cellH, 0.04, 50);

    const shots: {
      col: number;
      row: number;
      pos: [number, number, number];
      target: [number, number, number];
      fov: number;
      up?: [number, number, number];
    }[] = [
      { col: 0, row: 0, pos: [0.0, 1.0, 5.2], target: [0, 0.65, 0], fov: 30 },
      { col: 1, row: 0, pos: [-6.2, 0.96, 0.01], target: [0, 0.65, 0], fov: 30 },
      { col: 2, row: 0, pos: [0.0, 1.08, -5.2], target: [0, 0.68, 0], fov: 30 },
      { col: 0, row: 1, pos: [0.01, 7.6, 0.0], target: [0, 0.0, 0], fov: 34, up: [1, 0, 0] },
      { col: 1, row: 1, pos: [2.35, 0.42, 1.48], target: [0.75, 0.36, 1.38], fov: 30 },
      {
        col: 2,
        row: 1,
        pos: car.interiorCamera.pos,
        target: car.interiorCamera.target,
        fov: car.interiorCamera.fov,
      },
    ];

    const cropCanvas = document.createElement('canvas');
    cropCanvas.width = 220;
    cropCanvas.height = 96;
    const cropCtx = cropCanvas.getContext('2d');

    let sideRightUrl = '';
    let sideLeftUrl = '';
    let interiorUrl = '';

    const tempCabinLight = new THREE.PointLight('#fff6ea', 0.65, 4.5, 2.0);
    tempCabinLight.position.set(
      car.interiorCamera.pos[0],
      car.interiorCamera.pos[1] + 0.12,
      car.interiorCamera.pos[2] + 0.28
    );

    for (const s of shots) {
      const isInt = s.col === 2 && s.row === 1;
      if (isInt) scene.add(tempCabinLight);
      cam.fov = s.fov;
      cam.position.set(...s.pos);
      cam.up.set(...(s.up ?? [0, 1, 0]));
      cam.lookAt(...s.target);
      cam.updateProjectionMatrix();
      renderer.render(scene, cam);
      if (isInt) scene.remove(tempCabinLight);
      ctx.drawImage(
        renderer.domElement,
        s.col * cellW + pad,
        s.row * cellH + pad,
        cellW - pad * 2,
        cellH - pad * 2
      );

      if (s.col === 1 && s.row === 0 && cropCtx) {
        cropCtx.fillStyle = '#13151b';
        cropCtx.fillRect(0, 0, cropCanvas.width, cropCanvas.height);
        cropCtx.drawImage(renderer.domElement, 0, 32, cellW, 120, 0, 0, cropCanvas.width, cropCanvas.height);
        sideRightUrl = encodeCanvas(cropCanvas, 0.84);
        sideLeftUrl = flipCanvasHoriz(cropCanvas);
      }

      if (s.col === 2 && s.row === 1) {
        const ic = document.createElement('canvas');
        ic.width = cellW;
        ic.height = cellH;
        ic.getContext('2d')?.drawImage(renderer.domElement, 0, 0);
        interiorUrl = encodeCanvas(ic, 0.82);
      }
    }

    let colorSwatches = swatchesCache.get(car.id) ?? {};
    if (rig && cropCtx && !car.factoryColorOnly && Object.keys(colorSwatches).length === 0) {
      colorSwatches = {};
      const allowedPaints = car.availablePaintIds
        ? PAINT_FINISHES.filter((pf) => car.availablePaintIds!.includes(pf.id))
        : PAINT_FINISHES;
      const swatchW = 180;
      const swatchH = 82;
      const swCanvas = document.createElement('canvas');
      swCanvas.width = swatchW;
      swCanvas.height = swatchH;
      const swCtx = swCanvas.getContext('2d');

      renderer.setSize(cellW, cellH, false);
      cam.fov = 29;
      cam.up.set(0, 1, 0);

      allowedPaints.forEach((pf, idx) => {
        rig.setPaint(pf);
        const half = Math.ceil(allowedPaints.length / 2);
        const faceLeft = idx >= half;
        cam.position.set(faceLeft ? 6.1 : -6.1, 0.94, 0.01);
        cam.lookAt(0, 0.65, 0);
        cam.updateProjectionMatrix();
        renderer.render(scene, cam);

        if (swCtx) {
          swCtx.fillStyle = '#13151b';
          swCtx.fillRect(0, 0, swatchW, swatchH);
          swCtx.drawImage(renderer.domElement, 0, 30, cellW, 122, 0, 0, swatchW, swatchH);
          colorSwatches[pf.id] = encodeCanvas(swCanvas, 0.8);
        }
      });

      rig.setPaint(activePaint);
      swatchesCache.set(car.id, colorSwatches);
    }

    hideDuringCapture.forEach((o, i) => {
      o.visible = prevVisibility[i];
    });
    scene.background = prevBg;
    scene.fog = prevFog;
    renderer.setPixelRatio(prevPixelRatio);
    renderer.setSize(prevSize.x, prevSize.y, false);

    const bundle: CarSnapshotBundle = {
      photoSheetUrl: encodeCanvas(sheet, 0.82),
      sideRightUrl,
      sideLeftUrl,
      interiorUrl,
      colorSwatches,
    };
    bundleCache.set(cacheKey, bundle);
    persistSnapshots(cacheKey, bundle);
    return bundle;
  } catch {
    return null;
  }
}

export function captureSingleSideSnapshot(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  hideDuringCapture: THREE.Object3D[],
  face: 'left' | 'right' = 'right'
): string | null {
  try {
    const w = 220;
    const h = 96;
    const prevSize = new THREE.Vector2();
    renderer.getSize(prevSize);
    const prevPR = renderer.getPixelRatio();
    const prevVis = hideDuringCapture.map((o) => o.visible);
    const prevBg = scene.background;
    const prevFog = scene.fog;

    hideDuringCapture.forEach((o) => {
      o.visible = false;
    });
    scene.background = new THREE.Color('#13151b');
    scene.fog = null;

    renderer.setPixelRatio(1);
    renderer.setSize(300, 168, false);

    const cam = new THREE.PerspectiveCamera(29, 300 / 168, 0.05, 50);
    cam.position.set(face === 'left' ? 6.1 : -6.1, 0.94, 0.01);
    cam.lookAt(0, 0.65, 0);
    cam.updateProjectionMatrix();
    renderer.render(scene, cam);

    const out = document.createElement('canvas');
    out.width = w;
    out.height = h;
    const ctx = out.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#13151b';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(renderer.domElement, 0, 30, 300, 122, 0, 0, w, h);
    }

    hideDuringCapture.forEach((o, i) => {
      o.visible = prevVis[i];
    });
    scene.background = prevBg;
    scene.fog = prevFog;
    renderer.setPixelRatio(prevPR);
    renderer.setSize(prevSize.x, prevSize.y, false);

    return encodeCanvas(out, 0.84);
  } catch {
    return null;
  }
}
