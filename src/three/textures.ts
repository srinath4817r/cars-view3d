import * as THREE from 'three';

let cachedCarbonTexture: THREE.CanvasTexture | null = null;
let cachedCarbonBump: THREE.CanvasTexture | null = null;
let cachedFloorTexture: THREE.CanvasTexture | null = null;
let cachedConcreteTexture: THREE.CanvasTexture | null = null;
let cachedCoveGlowTexture: THREE.CanvasTexture | null = null;
let cachedWarmConcretePanel: THREE.CanvasTexture | null = null;
let cachedDomeFloorTex: THREE.CanvasTexture | null = null;
let cachedPlasmaRingTex: THREE.CanvasTexture | null = null;

export function getCarbonFiberTexture(): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  if (cachedCarbonTexture && cachedCarbonBump) {
    return { map: cachedCarbonTexture, bump: cachedCarbonBump };
  }
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  ctx.fillStyle = '#141518';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#404040';
  bCtx.fillRect(0, 0, size, size);

  const step = 16;
  for (let y = 0; y < size; y += step) {
    for (let x = 0; x < size; x += step) {
      const parity = ((x + y) / step) % 2 === 0;
      const g = ctx.createLinearGradient(x, y, x + step, y + step);
      if (parity) {
        g.addColorStop(0, '#2a2d34');
        g.addColorStop(0.5, '#17191d');
        g.addColorStop(1, '#252830');
      } else {
        g.addColorStop(0, '#101215');
        g.addColorStop(0.5, '#2b2f36');
        g.addColorStop(1, '#121418');
      }
      ctx.fillStyle = g;
      ctx.fillRect(x, y, step, step);

      bCtx.fillStyle = parity ? '#cfcfcf' : '#656565';
      bCtx.fillRect(x + 1, y + 1, step - 2, step - 2);
    }
  }

  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(10, 10);
  map.colorSpace = THREE.SRGBColorSpace;

  const bump = new THREE.CanvasTexture(bumpCanvas);
  bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
  bump.repeat.set(10, 10);

  cachedCarbonTexture = map;
  cachedCarbonBump = bump;
  return { map, bump };
}

export function getStudioFloorTexture(): THREE.CanvasTexture {
  if (cachedFloorTexture) return cachedFloorTexture;
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#121316';
  ctx.fillRect(0, 0, size, size);

  // Subtle architectural stone noise & veins
  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = Math.random() * 2.2 + 0.5;
    const v = 14 + Math.floor(Math.random() * 18);
    ctx.fillStyle = `rgba(${v},${v + 1},${v + 3},0.35)`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Soft concrete panel seams
  ctx.strokeStyle = 'rgba(255,255,255,0.035)';
  ctx.lineWidth = 2;
  ctx.strokeRect(2, 2, size - 4, size - 4);
  ctx.beginPath();
  ctx.moveTo(size / 2, 0);
  ctx.lineTo(size / 2, size);
  ctx.moveTo(0, size / 2);
  ctx.lineTo(size, size / 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedFloorTexture = tex;
  return tex;
}

export function getConcreteColumnTexture(): THREE.CanvasTexture {
  if (cachedConcreteTexture) return cachedConcreteTexture;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1d1f23';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 2400; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const v = 22 + Math.floor(Math.random() * 24);
    ctx.fillStyle = `rgba(${v},${v + 1},${v + 2},0.32)`;
    ctx.fillRect(x, y, 2 + Math.random() * 4, 1 + Math.random() * 2);
  }

  // Subtle horizontal architectural banding
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 2;
  for (let y = 32; y < size; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 4);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedConcreteTexture = tex;
  return tex;
}

/**
 * Architectural warm-charcoal cast concrete panel texture (matches the reference amphitheater).
 */
export function getWarmConcretePanelTexture(): THREE.CanvasTexture {
  if (cachedWarmConcretePanel) return cachedWarmConcretePanel;
  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#33302c';
  ctx.fillRect(0, 0, w, h);

  // Subtle organic concrete mottling (warm taupe-grey)
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    const r = Math.random() * 5 + 1;
    const lum = 40 + Math.floor(Math.random() * 28);
    const warm = Math.floor(Math.random() * 5);
    ctx.fillStyle = `rgba(${lum + warm}, ${lum + Math.floor(warm * 0.5)}, ${lum - 3}, 0.14)`;
    ctx.fillRect(x, y, r, r * 0.65);
  }

  // Subtle fine noise grain
  for (let i = 0; i < 3500; i++) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    const v = 28 + Math.floor(Math.random() * 44);
    ctx.fillStyle = `rgba(${v + 4}, ${v + 1}, ${v - 2}, 0.22)`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Architectural concrete panel joints
  ctx.strokeStyle = 'rgba(12, 11, 10, 0.52)';
  ctx.lineWidth = 2;
  for (let x = 0; x <= w; x += 128) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = 0; y <= h; y += 128) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Form-tie dimple dots on concrete panels
  ctx.fillStyle = 'rgba(10, 9, 8, 0.45)';
  for (let py = 0; py < h; py += 128) {
    for (let px = 0; px < w; px += 128) {
      [[22, 22], [106, 22], [22, 106], [106, 106]].forEach(([dx, dy]) => {
        ctx.beginPath();
        ctx.arc(px + dx, py + dy, 2.2, 0, Math.PI * 2);
        ctx.fill();
      });
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedWarmConcretePanel = tex;
  return tex;
}

/**
 * Downward warm amber cove-light gradient applied along vertical C-tier risers
 * so every overhang glows downward smoothly like real architectural LED strips.
 */
export function getCoveGlowTexture(): THREE.CanvasTexture {
  if (cachedCoveGlowTexture) return cachedCoveGlowTexture;
  const w = 64;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, 'rgba(255, 226, 168, 0.98)');
  grad.addColorStop(0.08, 'rgba(255, 198, 112, 0.72)');
  grad.addColorStop(0.28, 'rgba(245, 162, 62, 0.34)');
  grad.addColorStop(0.65, 'rgba(180, 108, 36, 0.08)');
  grad.addColorStop(1.0, 'rgba(24, 18, 12, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedCoveGlowTexture = tex;
  return tex;
}

/**
 * Dark reflective architectural dome floor with crisp recessed tile grid lines.
 */
export function getDomeGridFloorTexture(): THREE.CanvasTexture {
  if (cachedDomeFloorTex) return cachedDomeFloorTex;
  const size = 512;
  const c = size / 2;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  // Subtle dark brushed floor that fades smoothly to 0 alpha before edges (zero hard seam!)
  const bg = ctx.createRadialGradient(c, c, c * 0.18, c, c, c * 0.96);
  bg.addColorStop(0.0, 'rgba(20,22,28,0.92)');
  bg.addColorStop(0.55, 'rgba(14,16,20,0.68)');
  bg.addColorStop(0.84, 'rgba(10,11,14,0.22)');
  bg.addColorStop(1.0, 'rgba(8,9,12,0.0)');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  // Crisp subtle tile grid clipped softly by radial destination-in mask
  ctx.strokeStyle = 'rgba(255,255,255,0.065)';
  ctx.lineWidth = 1.5;
  const step = 64;
  for (let i = 0; i <= size; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }
  ctx.globalCompositeOperation = 'destination-in';
  const mask = ctx.createRadialGradient(c, c, c * 0.3, c, c, c * 0.98);
  mask.addColorStop(0.0, 'rgba(255,255,255,1)');
  mask.addColorStop(0.7, 'rgba(255,255,255,0.75)');
  mask.addColorStop(1.0, 'rgba(255,255,255,0)');
  ctx.fillStyle = mask;
  ctx.fillRect(0, 0, size, size);
  ctx.globalCompositeOperation = 'source-over';

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedDomeFloorTex = tex;
  return tex;
}

/**
 * Multi-ring glowing plasma energy halo texture for the Dome Showroom turntable.
 * Tinted dynamically at runtime via material.color to match the active car!
 */
export function getPlasmaRingTexture(): THREE.CanvasTexture {
  if (cachedPlasmaRingTex) return cachedPlasmaRingTex;
  const size = 512;
  const c = size / 2;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  // Soft outer plasma bloom
  const g1 = ctx.createRadialGradient(c, c, c * 0.56, c, c, c * 0.99);
  g1.addColorStop(0.0, 'rgba(255,255,255,0)');
  g1.addColorStop(0.32, 'rgba(255,255,255,0.12)');
  g1.addColorStop(0.55, 'rgba(255,255,255,0.52)');
  g1.addColorStop(0.62, 'rgba(255,255,255,0.95)');
  g1.addColorStop(0.68, 'rgba(255,255,255,0.28)');
  g1.addColorStop(0.82, 'rgba(255,255,255,0.78)');
  g1.addColorStop(0.86, 'rgba(255,255,255,0.18)');
  g1.addColorStop(1.0, 'rgba(255,255,255,0)');
  ctx.fillStyle = g1;
  ctx.fillRect(0, 0, size, size);

  // Razor-sharp inner concentric accent ring
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(c, c, c * 0.72, 0, Math.PI * 2);
  ctx.stroke();

  // Subtle compass radial tick marks
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    const r0 = c * (i % 6 === 0 ? 0.61 : 0.64);
    const r1 = c * 0.67;
    ctx.beginPath();
    ctx.moveTo(c + Math.cos(a) * r0, c + Math.sin(a) * r0);
    ctx.lineTo(c + Math.cos(a) * r1, c + Math.sin(a) * r1);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedPlasmaRingTex = tex;
  return tex;
}
