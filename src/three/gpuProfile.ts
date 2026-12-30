import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export interface GpuProfile {
  isMobile: boolean;
  isLowEnd: boolean;
  isUltraLowEnd: boolean;
  arenaDpr: number;
  studioDpr: number;
  arenaConcurrency: number;
  maxAnisotropy: number;
  antialiasArena: boolean;
  antialiasStudio: boolean;
}

let cachedProfile: GpuProfile | null = null;

export function getGpuProfile(): GpuProfile {
  if (cachedProfile) return cachedProfile;
  const nav = typeof navigator !== 'undefined' ? (navigator as Navigator & { deviceMemory?: number }) : null;
  const cores = nav?.hardwareConcurrency ?? 8;
  const mem = nav?.deviceMemory ?? 8;
  const isTouch = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;
  const smallScreen = typeof window !== 'undefined' && window.innerWidth <= 860;

  const isMobile = Boolean(isTouch || smallScreen);
  const isUltraLowEnd = cores <= 2 || mem <= 2;
  const isLowEnd = isUltraLowEnd || isMobile || cores <= 4 || mem <= 4;

  const rawDpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;

  cachedProfile = {
    isMobile,
    isLowEnd,
    isUltraLowEnd,
    arenaDpr: isUltraLowEnd ? 0.85 : isLowEnd ? Math.min(rawDpr, 1.0) : Math.min(rawDpr, 1.25),
    studioDpr: isUltraLowEnd ? 1.0 : isLowEnd ? Math.min(rawDpr, 1.15) : Math.min(rawDpr, 1.5),
    arenaConcurrency: isUltraLowEnd ? 2 : isLowEnd ? 3 : 4,
    maxAnisotropy: isUltraLowEnd ? 1 : isLowEnd ? 2 : 4,
    antialiasArena: !isUltraLowEnd,
    antialiasStudio: !isUltraLowEnd,
  };
  return cachedProfile;
}

const envCache = new WeakMap<THREE.WebGLRenderer, { pmrem: THREE.PMREMGenerator; texture: THREE.Texture }>();

/**
 * Computes and caches a single RoomEnvironment PMREM texture per WebGLRenderer
 * so environment baking never repeats or leaks VRAM.
 */
export function getSharedEnvTexture(renderer: THREE.WebGLRenderer): THREE.Texture {
  const existing = envCache.get(renderer);
  if (existing) return existing.texture;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const target = pmrem.fromScene(room, 0.04);
  room.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const m = obj as THREE.Mesh;
      m.geometry.dispose();
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      mats.forEach((mat) => mat.dispose());
    }
  });
  const entry = { pmrem, texture: target.texture };
  envCache.set(renderer, entry);
  return target.texture;
}

export function disposeSharedEnv(renderer: THREE.WebGLRenderer): void {
  const existing = envCache.get(renderer);
  if (!existing) return;
  existing.texture.dispose();
  existing.pmrem.dispose();
  envCache.delete(renderer);
}
