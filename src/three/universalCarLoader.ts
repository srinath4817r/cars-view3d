import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { CarModelSpec, PaintFinish, RimOption } from '../data/cars';
import { getCarbonFiberTexture } from './textures';
import { getGpuProfile } from './gpuProfile';
import type { CarRig, OpenablePartId } from './types';

const MODEL_CACHE_NAME = 'carsview-models-v2';

const sceneCache = new Map<string, THREE.Group>();
const promiseCache = new Map<string, Promise<THREE.Group>>();
let sharedDraco: DRACOLoader | null = null;
let cachedCount = 0;

function getDracoLoader(): DRACOLoader {
  if (!sharedDraco) {
    sharedDraco = new DRACOLoader();
    sharedDraco.setDecoderPath('/draco/gltf/');
  }
  return sharedDraco;
}

export function getCachedModelCount(): number {
  return cachedCount;
}

export function isModelInMemory(url: string): boolean {
  return sceneCache.has(url);
}

/**
 * Fetches binary model data with persistent Browser Cache API storage so subsequent
 * visits/reloads load instantaneously from local storage with zero re-download!
 */
async function fetchModelBufferWithCache(
  url: string,
  onProgress?: (pct: number) => void
): Promise<ArrayBuffer> {
  const canCache = typeof window !== 'undefined' && 'caches' in window;

  if (canCache) {
    try {
      const cache = await caches.open(MODEL_CACHE_NAME);
      const hit = await cache.match(url);
      if (hit) {
        const buf = await hit.arrayBuffer();
        if (buf.byteLength > 10_000) {
          cachedCount += 1;
          onProgress?.(92);
          return buf;
        }
        await cache.delete(url);
      }
    } catch {
      // Cache API unavailable (e.g. private browsing) — continue with direct fetch
    }
  }

  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} loading ${url}`);
  }

  const total = Number(res.headers.get('content-length') || 0);
  let arrayBuffer: ArrayBuffer;

  if (res.body && typeof res.body.getReader === 'function') {
    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let loaded = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        loaded += value.byteLength;
        if (total > 0) {
          onProgress?.(Math.min(90, Math.round((loaded / total) * 90)));
        }
      }
    }
    const merged = new Uint8Array(loaded);
    let offset = 0;
    for (const c of chunks) {
      merged.set(c, offset);
      offset += c.byteLength;
    }
    arrayBuffer = merged.buffer;
  } else {
    arrayBuffer = await res.arrayBuffer();
    onProgress?.(90);
  }

  if (arrayBuffer.byteLength < 10_000) {
    throw new Error(`Invalid model payload (${arrayBuffer.byteLength} bytes) for ${url}`);
  }

  if (canCache) {
    try {
      const cache = await caches.open(MODEL_CACHE_NAME);
      await cache.put(
        url,
        new Response(arrayBuffer.slice(0), {
          headers: {
            'Content-Type': url.endsWith('.fbx') ? 'application/octet-stream' : 'model/gltf-binary',
            'Cache-Control': 'public, max-age=31536000, immutable',
          },
        })
      );
    } catch {
      // Storage quota full — silently keep in-memory cache working
    }
  }

  return arrayBuffer;
}

/** Pre-warms Cache API & in-memory sceneCache for fast navigation */
export function preloadCarModels(specs: Pick<CarModelSpec, 'modelUrl' | 'modelFormat'>[]): void {
  specs.forEach((s) => {
    loadBaseModel(s.modelUrl, s.modelFormat).catch(() => {});
  });
}

/**
 * Downloads & stores ALL model binaries into persistent Browser Cache API (disk)
 * WITHOUT parsing all 18 into WebGL VRAM — keeping GPU cool while making car switches instant!
 */
export async function warmAllModelCaches(
  specs: Pick<CarModelSpec, 'modelUrl'>[],
  onProgress?: (done: number, total: number, pct: number) => void
): Promise<void> {
  const canCache = typeof window !== 'undefined' && 'caches' in window;
  const total = specs.length;
  if (!total) return;

  let done = 0;
  let cursor = 0;
  const concurrency = getGpuProfile().isLowEnd ? 3 : 4;

  const report = () => {
    onProgress?.(done, total, Math.min(100, Math.round((done / total) * 100)));
  };

  const worker = async () => {
    while (cursor < total) {
      const idx = cursor++;
      const url = specs[idx].modelUrl;
      try {
        if (canCache) {
          const cache = await caches.open(MODEL_CACHE_NAME);
          const hit = await cache.match(url);
          if (hit) {
            cachedCount += 1;
            continue;
          }
          const res = await fetch(url);
          if (res.ok) {
            const clone = res.clone();
            const size = Number(res.headers.get('content-length') || 0);
            if (size === 0 || size > 10_000) {
              await cache.put(url, clone);
            }
          }
        }
      } catch {
        // Silently continue so offline/quota errors never block startup
      } finally {
        done += 1;
        report();
      }
    }
  };

  await Promise.all(Array.from({ length: Math.min(concurrency, total) }, () => worker()));
}

function optimizeBaseTextures(root: THREE.Group, maxAniso: number): void {
  const seenTex = new Set<THREE.Texture>();
  root.traverse((obj) => {
    if (!(obj as THREE.Mesh).isMesh) return;
    const mesh = obj as THREE.Mesh;
    const mats = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
    mats.forEach((mat) => {
      const std = mat as THREE.MeshStandardMaterial;
      const texKeys: (keyof THREE.MeshStandardMaterial)[] = [
        'map',
        'normalMap',
        'roughnessMap',
        'metalnessMap',
        'emissiveMap',
        'aoMap',
      ];
      texKeys.forEach((k) => {
        const tex = std[k] as THREE.Texture | null | undefined;
        if (tex && tex.isTexture && !seenTex.has(tex)) {
          seenTex.add(tex);
          tex.anisotropy = Math.min(maxAniso, tex.anisotropy || maxAniso);
          tex.generateMipmaps = true;
          tex.minFilter = THREE.LinearMipmapLinearFilter;
        }
      });
    });
  });
}

function loadBaseModel(
  url: string,
  format: 'fbx' | 'glb',
  onProgress?: (pct: number) => void
): Promise<THREE.Group> {
  const cached = sceneCache.get(url);
  if (cached) {
    onProgress?.(100);
    return Promise.resolve(cached);
  }
  const existing = promiseCache.get(url);
  if (existing) {
    existing.then(() => onProgress?.(100)).catch(() => {});
    return existing;
  }

  const maxAniso = getGpuProfile().maxAnisotropy;

  const p = (async () => {
    try {
      const buffer = await fetchModelBufferWithCache(url, onProgress);

      if (format === 'glb') {
        const loader = new GLTFLoader();
        loader.setDRACOLoader(getDracoLoader());
        const gltf = await new Promise<{ scene: THREE.Group }>((resolve, reject) => {
          loader.parse(
            buffer,
            '/models/',
            (parsed) => resolve(parsed),
            (err) => reject(err)
          );
        });
        optimizeBaseTextures(gltf.scene, maxAniso);
        sceneCache.set(url, gltf.scene);
        onProgress?.(100);
        return gltf.scene;
      }

      const fbxLoader = new FBXLoader();
      const group = fbxLoader.parse(buffer, '/models/');
      optimizeBaseTextures(group, maxAniso);
      sceneCache.set(url, group);
      onProgress?.(100);
      return group;
    } catch (err) {
      promiseCache.delete(url);
      throw err;
    }
  })();

  promiseCache.set(url, p);
  return p;
}

/**
 * Converts heavy MeshPhysicalMaterial (clearcoat/transmission) into fast MeshStandardMaterial
 * for mobile & low-end GPU performance in the multi-car Arena.
 */
function downgradeToStandard(mat: THREE.Material): THREE.Material {
  if (!(mat as THREE.MeshPhysicalMaterial).isMeshPhysicalMaterial) return mat;
  const p = mat as THREE.MeshPhysicalMaterial;
  const hasTransmission = p.transmission > 0.05;
  const s = new THREE.MeshStandardMaterial({
    name: p.name,
    color: p.color.clone(),
    map: p.map,
    normalMap: p.normalMap,
    roughnessMap: p.roughnessMap,
    metalnessMap: p.metalnessMap,
    emissive: p.emissive.clone(),
    emissiveMap: p.emissiveMap,
    emissiveIntensity: p.emissiveIntensity,
    roughness: Math.max(0.24, p.roughness),
    metalness: p.metalness,
    transparent: hasTransmission || p.transparent,
    opacity: hasTransmission ? 0.36 : p.opacity,
    depthWrite: hasTransmission ? false : p.depthWrite,
    alphaTest: p.alphaTest,
    side: THREE.DoubleSide,
    envMapIntensity: 0.6,
  });
  return s;
}

/**
 * Universal showroom rig loader for ALL verified GLB vehicles in /public/models/.
 * - Persistent Browser Cache API + in-memory sceneCache (zero re-download on reload!)
 * - Replaces heavy KHR_materials_transmission multi-pass glass shaders to eliminate GPU spikes!
 * - Lightweight MeshStandardMaterial mode in multi-car Arena for mobile & low-end GPUs
 * - Zero ground shadows app-wide
 * - SkeletonUtils.clone() preserves bone bindings on rigged models like Rolls-Royce Dawn
 */
export async function createUniversalCarRig(
  spec: CarModelSpec,
  initialPaint: PaintFinish,
  options?: {
    rimStyle?: RimOption['id'];
    caliperHex?: string;
    carbonPackage?: boolean;
    aeroWing?: boolean;
    quality?: 'hero' | 'arena';
    onProgress?: (pct: number) => void;
  }
): Promise<CarRig & { setExplodeFactor: (factor: number) => void }> {
  const url = spec.modelUrl ?? '/models/amg-gt-black-series.glb';
  const format = spec.modelFormat ?? (url.endsWith('.fbx') ? 'fbx' : 'glb');
  const isArena = options?.quality === 'arena';
  const gpu = getGpuProfile();
  const useLightMaterials = isArena || gpu.isLowEnd;

  const base = await loadBaseModel(url, format, options?.onProgress);

  // SkeletonUtils.clone preserves bone bindings on rigged models like Rolls-Royce Dawn!
  let hasSkinned = false;
  base.traverse((o) => {
    if ((o as THREE.SkinnedMesh).isSkinnedMesh) hasSkinned = true;
  });
  const cloned = hasSkinned ? (cloneSkeleton(base) as THREE.Group) : base.clone(true);
  const carbonTex = useLightMaterials ? null : getCarbonFiberTexture();

  // Strip embedded cameras, lights, and stray studio Floor/Plane helpers
  const toRemove: THREE.Object3D[] = [];
  cloned.traverse((obj) => {
    const nm = (obj.name || '').toLowerCase();
    if (
      (obj as THREE.Camera).isCamera ||
      (obj as THREE.Light).isLight ||
      nm === 'floor' ||
      nm === 'ground' ||
      nm === 'plane' ||
      nm === 'plane__0' ||
      nm === 'coronacamera001' ||
      nm.startsWith('backdrop') ||
      nm.startsWith('shadow')
    ) {
      toRemove.push(obj);
    }
  });
  toRemove.forEach((obj) => obj.parent?.remove(obj));

  // Ensure visibility, double-sided safety, and disable costly frustum bounds recomputation glitches
  cloned.traverse((obj) => {
    obj.visible = true;
    if ((obj as THREE.Mesh).isMesh) {
      const m = obj as THREE.Mesh;
      m.castShadow = false;
      m.receiveShadow = false;
      m.frustumCulled = true;
      const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
      mats.forEach((mat) => {
        if (mat && (mat as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
          mat.side = THREE.DoubleSide;
        }
      });
    }
  });

  if (spec.modelYawOffset) {
    cloned.rotation.y = spec.modelYawOffset;
  }
  cloned.updateMatrixWorld(true);

  const rawBox = new THREE.Box3();
  const meshBox = new THREE.Box3();
  let meshCount = 0;
  cloned.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh && (obj as THREE.Mesh).geometry) {
      const m = obj as THREE.Mesh;
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
      if (m.geometry.boundingBox) {
        meshBox.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld);
        if (meshBox.min.x > -1e5 && meshBox.max.x < 1e5) {
          rawBox.union(meshBox);
          meshCount += 1;
        }
      }
    }
  });
  if (meshCount === 0) rawBox.setFromObject(cloned);

  const rawSize = new THREE.Vector3();
  rawBox.getSize(rawSize);
  const maxHoriz = Math.max(rawSize.x, rawSize.z, 0.001);
  const targetLen = spec.dimensions.length || 4.75;
  cloned.scale.setScalar(targetLen / maxHoriz);

  if (!spec.modelYawOffset && rawSize.x > rawSize.z * 1.15) {
    cloned.rotation.y = Math.PI / 2;
  }
  cloned.updateMatrixWorld(true);

  const scaledBox = new THREE.Box3();
  cloned.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh && (obj as THREE.Mesh).geometry) {
      const m = obj as THREE.Mesh;
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
      if (m.geometry.boundingBox) {
        meshBox.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld);
        if (meshBox.min.x > -1e5 && meshBox.max.x < 1e5) scaledBox.union(meshBox);
      }
    }
  });
  if (scaledBox.isEmpty()) scaledBox.setFromObject(cloned);
  const scaledCenter = new THREE.Vector3();
  const scaledSize = new THREE.Vector3();
  scaledBox.getCenter(scaledCenter);
  scaledBox.getSize(scaledSize);

  // Seat tires flush at y = 0
  cloned.position.set(-scaledCenter.x, -scaledBox.min.y, -scaledCenter.z);

  const container = new THREE.Group();
  container.name = `real_${spec.id}`;
  container.add(cloned);

  // ---- Balanced Showroom Materials (ultra-fast Standard in Arena / low-end devices) ----
  const bodyPaintMat: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial = useLightMaterials
    ? new THREE.MeshStandardMaterial({
        color: new THREE.Color(initialPaint.hex),
        metalness: initialPaint.metalness,
        roughness: Math.max(0.28, initialPaint.roughness),
        envMapIntensity: 0.65,
        side: THREE.DoubleSide,
      })
    : new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(initialPaint.hex),
        metalness: initialPaint.metalness,
        roughness: initialPaint.roughness,
        clearcoat: initialPaint.clearcoat,
        clearcoatRoughness: initialPaint.clearcoatRoughness,
        reflectivity: 0.55,
        envMapIntensity: 0.7,
        side: THREE.DoubleSide,
      });

  const carbonMat = new THREE.MeshStandardMaterial({
    color: options?.carbonPackage ? new THREE.Color('#23262c') : new THREE.Color('#16181d'),
    map: !useLightMaterials && options?.carbonPackage && carbonTex ? carbonTex.map : null,
    bumpMap: !useLightMaterials && options?.carbonPackage && carbonTex ? carbonTex.bump : null,
    bumpScale: 0.012,
    metalness: 0.35,
    roughness: 0.38,
    envMapIntensity: 0.55,
  });

  // Lightweight transparent tinted glass (replaces costly KHR_materials_transmission pass!)
  const glassMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#0c1016'),
    metalness: 0.25,
    roughness: 0.12,
    transparent: true,
    opacity: 0.54,
    depthWrite: false,
    side: THREE.DoubleSide,
    envMapIntensity: 0.7,
  });

  const mirrorMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#bfc5cf'),
    metalness: 0.85,
    roughness: 0.16,
    envMapIntensity: 0.78,
  });

  const tireMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#141518'),
    roughness: 0.94,
    metalness: 0.04,
    envMapIntensity: 0.25,
  });

  const diskMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#6f747e'),
    roughness: 0.42,
    metalness: 0.78,
    envMapIntensity: 0.55,
  });

  const rimMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(
      options?.rimStyle === 'v-spoke'
        ? '#aeb4be'
        : options?.rimStyle === 'turbine'
          ? '#9e8868'
          : options?.rimStyle === 'split-dark'
            ? '#1d2026'
            : '#383c45'
    ),
    roughness: 0.3,
    metalness: 0.8,
    envMapIntensity: 0.7,
  });

  const matteTrimMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#191b20'),
    roughness: 0.7,
    metalness: 0.2,
  });

  const headlightMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#f7faff'),
    emissive: new THREE.Color('#e8f2ff'),
    emissiveIntensity: isArena ? 1.8 : 2.8,
    roughness: 0.08,
  });

  const tailLightMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#ff2230'),
    emissive: new THREE.Color('#ff1826'),
    emissiveIntensity: isArena ? 1.8 : 2.8,
    roughness: 0.12,
  });

  const caliperMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(options?.caliperHex ?? '#f59e2d'),
    metalness: 0.55,
    roughness: 0.26,
  });

  const exteriorMeshes: THREE.Mesh[] = [];
  const downgradedMats: THREE.Material[] = [];
  const downgradeMap = new Map<THREE.Material, THREE.Material>();

  const mapMat = (orig: THREE.Material, meshName: string): THREE.Material => {
    const n = (orig.name || '').toLowerCase();
    const mn = meshName.toLowerCase();
    const combined = `${n} ${mn}`;

    if (
      !spec.factoryColorOnly &&
      !n.includes('interior') &&
      !n.startsWith('int_') &&
      !n.includes('_int_') &&
      !n.includes('trim') &&
      !n.includes('plastic') &&
      !n.includes('normal') &&
      !n.includes('secondary') &&
      !n.includes('livery') &&
      !n.includes('painted_metal') &&
      !n.includes('black') &&
      !n.includes('nero') &&
      (n === 'paint' ||
        n === 'car paint' ||
        n === 'carpaint' ||
        n === 'oempaint' ||
        n === 'primary_paint' ||
        n === 'ext_carpaint' ||
        n === 'm_carpaint_max' ||
        n === 'body' ||
        n === 'fordm_carpaint_max_016' ||
        n.includes('twixer_992_carpaint') ||
        n.includes('body_paint') ||
        n.includes('paint_material1') ||
        n.includes('painttnr_material1') ||
        n.startsWith('carpaint__native_uv') ||
        n.includes('ceramic_matrix'))
    ) {
      return bodyPaintMat;
    }

    // Eliminate ALL costly KHR_materials_transmission multi-pass render stalls!
    const hasTransmission =
      (orig as THREE.MeshPhysicalMaterial).isMeshPhysicalMaterial &&
      (orig as THREE.MeshPhysicalMaterial).transmission > 0.05;

    if (
      hasTransmission ||
      n.includes('glass') ||
      n.includes('window') ||
      (n.includes('transperent') && !n.includes('red'))
    ) {
      return glassMat;
    }
    if (n.includes('fibre') || n.includes('carbon_65') || n.includes('gloss_carbon') || n.includes('carbon')) {
      return carbonMat;
    }
    if (n.includes('tire') || n.includes('tyre') || n.includes('rubber')) {
      return tireMat;
    }
    if (n.includes('caliper') || n === 'brakes' || mn.includes('caliper')) {
      return caliperMat;
    }
    if (n.includes('disk') || n.includes('disc') || n.includes('rotor') || n.includes('brakedisc')) {
      return diskMat;
    }
    if (n.includes('tail') || n.includes('back light') || n.includes('red transperent') || n.includes('rearlight') || n.includes('lights_red')) {
      return tailLightMat;
    }
    if (
      n.includes('headlights_emission') ||
      n.includes('square_headlights') ||
      n.includes('headlight emission') ||
      n.includes('lights_emission') ||
      n.includes('laser') ||
      n === 'headlights' ||
      n === 'light_max'
    ) {
      return headlightMat;
    }
    if (n.includes('mirror') || n.includes('chrome')) {
      return mirrorMat;
    }
    if (n.includes('rim') || n.includes('metal') || n === 'grey' || n.includes('silver') || n.includes('darker') || n.includes('aluminium')) {
      return rimMat;
    }
    if (n.includes('matte') || n.includes('black') || n.includes('grille') || n.includes('net')) {
      return matteTrimMat;
    }
    if (useLightMaterials && (orig as THREE.MeshPhysicalMaterial).isMeshPhysicalMaterial) {
      let cached = downgradeMap.get(orig);
      if (!cached) {
        cached = downgradeToStandard(orig);
        downgradeMap.set(orig, cached);
        downgradedMats.push(cached);
      }
      return cached;
    }
    if (combined.includes('leather') || combined.includes('salon') || combined.includes('seat') || combined.includes('interior')) {
      return orig;
    }
    return orig;
  };

  cloned.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      const mesh = child as THREE.Mesh;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      if (Array.isArray(mesh.material)) {
        mesh.material = mesh.material.map((m) => mapMat(m, mesh.name));
      } else if (mesh.material) {
        mesh.material = mapMat(mesh.material, mesh.name);
      }
      exteriorMeshes.push(mesh);
    }
  });

  // ---- Optional Sculpted Wing (only mounted in single-car views to save Arena draw calls) ----
  const wingGroup = new THREE.Group();
  const isLowSport = spec.category !== 'SUV';
  wingGroup.visible = false;
  container.add(wingGroup);

  // ---- Real Geometric Hinge Pivots for Articulated Doors / Hood / Boot (only on non-skinned multi-part GLBs!) ----
  type HingeEntry = {
    pivot: THREE.Group;
    axis: 'x' | 'y' | 'z';
    maxAngle: number;
  };
  const hinges = new Map<OpenablePartId, HingeEntry>();
  const openableParts: OpenablePartId[] = [];

  if (!isArena && !hasSkinned) {
    const classifyPart = (mesh: THREE.Mesh): OpenablePartId | null => {
      const chain: string[] = [];
      let cur: THREE.Object3D | null = mesh;
      while (cur && cur !== cloned) {
        if (cur.name) chain.push(cur.name.toLowerCase());
        cur = cur.parent;
      }
      const full = chain.join(' ');
      if (
        full.includes('shifter') ||
        full.includes('steering') ||
        full.includes('seat') ||
        full.includes('caliper') ||
        full.includes('wheel') ||
        full.includes('sill') ||
        full.includes('dash') ||
        full.includes('latch') ||
        full.includes('frame')
      ) {
        return null;
      }
      if (/door[_ ]?left[_ ]?rear|door[_ ]?bl\b|door[_ ]?rl\b/.test(full)) return 'doorRearLeft';
      if (/door[_ ]?right[_ ]?rear|door[_ ]?br\b|door[_ ]?rr\b/.test(full)) return 'doorRearRight';
      if (/door[_ ]?left|door[_ ]?l\b|doorl\d*|door_lf|door[_ ]?fl/.test(full)) return 'doorLeft';
      if (/door[_ ]?right|door[_ ]?r\b|doorr\d*|door_rf|door[_ ]?fr/.test(full)) return 'doorRight';
      if (/motorhood|carbon_hood|lod_a_hood|\bhood\b|hood_\d|hoodcarbon|bonnet/.test(full) && !full.includes('int_bonnet')) return 'hood';
      if (/lod_a_boot|tailgate|\btrunk\b|enginetrunk/.test(full) && !full.includes('boot_plastic')) return 'trunk';
      return null;
    };

    const buckets = new Map<OpenablePartId, THREE.Mesh[]>();
    container.updateMatrixWorld(true);
    cloned.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        const pid = classifyPart(m);
        if (pid) {
          const arr = buckets.get(pid) ?? [];
          arr.push(m);
          buckets.set(pid, arr);
        }
      }
    });

    const pBox = new THREE.Box3();
    const tmpBox = new THREE.Box3();
    const partSize = new THREE.Vector3();

    buckets.forEach((meshes, pid) => {
      if (meshes.length === 0) return;
      pBox.makeEmpty();
      meshes.forEach((m) => {
        if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
        if (m.geometry.boundingBox) {
          tmpBox.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld);
          pBox.union(tmpBox);
        }
      });
      if (pBox.isEmpty()) return;
      pBox.getSize(partSize);
      // Skip tiny stray decorative fragments (must be meaningful movable panel!)
      const maxDim = Math.max(partSize.x, partSize.y, partSize.z);
      if (maxDim < 0.35 || maxDim > 3.2) return;

      const hingePos = new THREE.Vector3();
      let axis: 'x' | 'y' | 'z' = 'y';
      let maxAngle = 0.85;

      if (pid === 'doorLeft' || pid === 'doorRearLeft') {
        const centerX = (pBox.min.x + pBox.max.x) * 0.5;
        const outerX = centerX < 0 ? pBox.min.x : pBox.max.x;
        hingePos.set(outerX, (pBox.min.y + pBox.max.y) * 0.5, pBox.max.z);
        axis = 'y';
        // Right-hand rule around +Y: vector (0,0,-L) rotates to x' = -L*sin(theta)
        // To swing OUTWARD to -X (left side), theta must be POSITIVE!
        maxAngle = centerX < 0 ? 0.88 : -0.88;
      } else if (pid === 'doorRight' || pid === 'doorRearRight') {
        const centerX = (pBox.min.x + pBox.max.x) * 0.5;
        const outerX = centerX > 0 ? pBox.max.x : pBox.min.x;
        hingePos.set(outerX, (pBox.min.y + pBox.max.y) * 0.5, pBox.max.z);
        axis = 'y';
        // To swing OUTWARD to +X (right side), theta must be NEGATIVE!
        maxAngle = centerX > 0 ? -0.88 : 0.88;
      } else if (pid === 'hood') {
        // Front engine bonnet opens from windshield edge (min Z if in front, max Z if rear-engine)
        const centerZ = (pBox.min.z + pBox.max.z) * 0.5;
        const hingeZ = centerZ >= 0 ? pBox.min.z : pBox.max.z;
        hingePos.set((pBox.min.x + pBox.max.x) * 0.5, pBox.max.y, hingeZ);
        axis = 'x';
        maxAngle = centerZ >= 0 ? -0.68 : 0.68;
      } else if (pid === 'trunk') {
        const centerZ = (pBox.min.z + pBox.max.z) * 0.5;
        const hingeZ = centerZ <= 0 ? pBox.max.z : pBox.min.z;
        hingePos.set((pBox.min.x + pBox.max.x) * 0.5, pBox.max.y, hingeZ);
        axis = 'x';
        maxAngle = centerZ <= 0 ? 0.72 : -0.72;
      }

      const pivot = new THREE.Group();
      pivot.position.copy(hingePos);
      container.add(pivot);
      container.updateMatrixWorld(true);

      meshes.forEach((m) => {
        pivot.attach(m);
      });

      hinges.set(pid, { pivot, axis, maxAngle });
      openableParts.push(pid);
    });
  }

  // ---- Holographic Internal X-Ray Powertrain Skeleton (skipped in Arena!) ----
  const xrayGroup = new THREE.Group();
  const xrayWireMat = new THREE.MeshBasicMaterial({
    color: '#57c5e6',
    wireframe: true,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const xrayCoreMat = new THREE.MeshStandardMaterial({
    color: '#ffbe63',
    emissive: '#f59e2d',
    emissiveIntensity: 2.2,
    metalness: 0.78,
    roughness: 0.2,
    transparent: true,
    opacity: 0,
  });
  const xrayCyanMat = new THREE.MeshStandardMaterial({
    color: '#7dd3fc',
    emissive: '#38bdf8',
    emissiveIntensity: 1.9,
    metalness: 0.8,
    roughness: 0.2,
    transparent: true,
    opacity: 0,
  });

  const extraGeos: THREE.BufferGeometry[] = [];
  if (!isArena) {
    const isRearMid = spec.category === 'Hypercar';
    const engZ = isRearMid ? -1.1 : 1.25;
    const engY = spec.category === 'SUV' ? 0.72 : 0.56;

    const engGeo = new THREE.BoxGeometry(0.68, 0.36, 0.86);
    const engineBlock = new THREE.Mesh(engGeo, xrayCoreMat);
    engineBlock.position.set(0, engY, engZ);
    xrayGroup.add(engineBlock);
    extraGeos.push(engGeo);

    const shaftGeo = new THREE.CylinderGeometry(0.055, 0.055, 2.35, 10);
    const shaft = new THREE.Mesh(shaftGeo, xrayCoreMat);
    shaft.rotation.x = Math.PI / 2;
    shaft.position.set(0, engY - 0.22, 0.0);
    xrayGroup.add(shaft);
    extraGeos.push(shaftGeo);

    const diffGeo = new THREE.BoxGeometry(0.42, 0.24, 0.36);
    const rearDiff = new THREE.Mesh(diffGeo, xrayCyanMat);
    rearDiff.position.set(0, engY - 0.22, -1.25);
    xrayGroup.add(rearDiff);
    extraGeos.push(diffGeo);

    const icGeo = new THREE.BoxGeometry(0.32, 0.3, 0.12);
    extraGeos.push(icGeo);
    [-0.58, 0.58].forEach((x) => {
      const ic = new THREE.Mesh(icGeo, xrayCoreMat);
      ic.position.set(x, engY - 0.18, 1.85);
      xrayGroup.add(ic);
    });

    const armGeo = new THREE.BoxGeometry(0.56, 0.04, 0.06);
    const discGeo = new THREE.TorusGeometry(0.22, 0.03, 8, 20);
    extraGeos.push(armGeo, discGeo);
    [1.36, -1.36].forEach((z) => {
      [-1, 1].forEach((side) => {
        const arm = new THREE.Mesh(armGeo, xrayCyanMat);
        arm.position.set(side * 0.56, 0.36, z);
        const disc = new THREE.Mesh(discGeo, xrayCoreMat);
        disc.rotation.y = Math.PI / 2;
        disc.position.set(side * 0.82, 0.36, z);
        xrayGroup.add(arm, disc);
      });
    });

    const tubGeo = new THREE.BoxGeometry(1.48, 0.46, 2.4);
    const tub = new THREE.Mesh(tubGeo, xrayWireMat);
    tub.position.set(0, engY - 0.05, 0);
    xrayGroup.add(tub);
    extraGeos.push(tubGeo);
  }
  xrayGroup.visible = false;
  container.add(xrayGroup);

  const halfW = scaledSize.x * 0.4;
  const anchorPointsLocal: THREE.Vector3[] = [
    new THREE.Vector3(-halfW, scaledSize.y * 0.6, scaledSize.z * 0.3),
    new THREE.Vector3(halfW, scaledSize.y * 0.6, scaledSize.z * 0.3),
    new THREE.Vector3(0, scaledSize.y * 0.96, 0),
    new THREE.Vector3(-halfW, scaledSize.y * 0.62, -scaledSize.z * 0.3),
    new THREE.Vector3(halfW, scaledSize.y * 0.62, -scaledSize.z * 0.3),
  ];

  let currentPaint = initialPaint;

  return {
    group: container,
    bodyPaintMaterials: [bodyPaintMat as THREE.MeshPhysicalMaterial],
    carbonToggleMaterials: [carbonMat as THREE.MeshPhysicalMaterial],
    caliperMaterials: [caliperMat],
    wingGroup,
    wheelGroups: [],
    xrayGroup,
    exteriorMeshes,
    anchorPointsLocal,
    accentLightMaterials: [],
    openableParts,
    setPartOpen: (part, amount) => {
      const h = hinges.get(part);
      if (!h) return;
      const f = Math.max(0, Math.min(1, amount));
      if (h.axis === 'y') h.pivot.rotation.y = h.maxAngle * f;
      else if (h.axis === 'x') h.pivot.rotation.x = h.maxAngle * f;
      else h.pivot.rotation.z = h.maxAngle * f;
    },
    setPaint: (paint) => {
      currentPaint = paint;
      bodyPaintMat.color.set(paint.hex);
      bodyPaintMat.metalness = paint.metalness;
      bodyPaintMat.roughness = useLightMaterials ? Math.max(0.28, paint.roughness) : paint.roughness;
      if ((bodyPaintMat as THREE.MeshPhysicalMaterial).isMeshPhysicalMaterial) {
        const phys = bodyPaintMat as THREE.MeshPhysicalMaterial;
        phys.clearcoat = paint.clearcoat;
        phys.clearcoatRoughness = paint.clearcoatRoughness;
      }
      bodyPaintMat.envMapIntensity = useLightMaterials ? 0.65 : 0.7;
      bodyPaintMat.needsUpdate = true;
    },
    setCaliperColor: (hex) => caliperMat.color.set(hex),
    setCarbonPackage: (enabled) => {
      if (enabled && carbonTex) {
        carbonMat.color.set('#282b33');
        carbonMat.map = carbonTex.map;
        carbonMat.bumpMap = carbonTex.bump;
      } else {
        carbonMat.color.set('#14161a');
        carbonMat.map = null;
        carbonMat.bumpMap = null;
      }
      carbonMat.needsUpdate = true;
    },
    setAeroWing: (enabled) => {
      if (isLowSport) wingGroup.visible = enabled;
    },
    setWingAngle: () => {},
    setXRayFactor: (factor) => {
      const f = Math.max(0, Math.min(1, factor));
      xrayGroup.visible = f > 0.02;
      xrayWireMat.opacity = f * 0.45;
      xrayCoreMat.opacity = f * 0.92;
      xrayCyanMat.opacity = f * 0.85;
      bodyPaintMat.transparent = f > 0.05;
      bodyPaintMat.opacity = f > 0.05 ? 1 - f * 0.68 : 1;
      bodyPaintMat.depthWrite = f < 0.35;
    },
    setThermalMode: (enabled) => {
      if (enabled) {
        bodyPaintMat.color.set('#f97316');
        bodyPaintMat.emissive.set('#b91c1c');
        bodyPaintMat.emissiveIntensity = 0.48;
      } else {
        bodyPaintMat.color.set(currentPaint.hex);
        bodyPaintMat.emissive.set('#000000');
        bodyPaintMat.emissiveIntensity = 0;
      }
    },
    setRimStyle: (style) => {
      if (style === 'v-spoke') rimMat.color.set('#d2d8e2');
      else if (style === 'turbine') rimMat.color.set('#b59f79');
      else if (style === 'split-dark') rimMat.color.set('#1a1c21');
      else rimMat.color.set('#3d414b');
    },
    setExplodeFactor: () => {},
    dispose: () => {
      bodyPaintMat.dispose();
      carbonMat.dispose();
      glassMat.dispose();
      mirrorMat.dispose();
      tireMat.dispose();
      diskMat.dispose();
      rimMat.dispose();
      matteTrimMat.dispose();
      headlightMat.dispose();
      tailLightMat.dispose();
      caliperMat.dispose();
      xrayWireMat.dispose();
      xrayCoreMat.dispose();
      xrayCyanMat.dispose();
      downgradedMats.forEach((m) => m.dispose());
      extraGeos.forEach((g) => g.dispose());
    },
  };
}
