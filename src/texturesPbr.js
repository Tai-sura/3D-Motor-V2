// Procedural Canvas PBR texture generators (no external images, zero network dependency).
import * as THREE from 'three';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function finalizeTex(canvas, { srgb = false, repeat = [1, 1], anisotropy = 4 } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat[0], repeat[1]);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

// Deterministic pseudo-noise for consistent headless QA screenshots
function hash2(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/**
 * Laminated silicon-steel stack maps (albedo + bump + roughness).
 */
export function createLaminationMaps() {
  const W = 512;
  const H = 512;
  const ca = makeCanvas(W, H);
  const cb = makeCanvas(W, H);
  const cr = makeCanvas(W, H);
  const xa = ca.getContext('2d');
  const xb = cb.getContext('2d');
  const xr = cr.getContext('2d');

  const bands = 42;
  for (let y = 0; y < H; y++) {
    const t = (y / H) * bands;
    const f = t - Math.floor(t);
    const isGap = f < 0.16;
    const shade = isGap ? 38 : Math.round(118 + 24 * Math.sin(t * 1.7) + 12 * (hash2(1, y) - 0.5));
    const bump = isGap ? 45 : Math.round(215 + 22 * (hash2(2, y) - 0.5));
    const rough = isGap ? 225 : Math.round(92 + 28 * hash2(3, y));

    xa.fillStyle = `rgb(${shade}, ${Math.min(255, shade + 4)}, ${Math.min(255, shade + 10)})`;
    xa.fillRect(0, y, W, 1);

    xb.fillStyle = `rgb(${bump},${bump},${bump})`;
    xb.fillRect(0, y, W, 1);

    xr.fillStyle = `rgb(${rough},${rough},${rough})`;
    xr.fillRect(0, y, W, 1);
  }

  return {
    map: finalizeTex(ca, { srgb: true, repeat: [1, 1] }),
    bumpMap: finalizeTex(cb, { srgb: false, repeat: [1, 1] }),
    roughnessMap: finalizeTex(cr, { srgb: false, repeat: [1, 1] }),
  };
}

/**
 * Enamelled copper wire winding maps (parallel closely packed copper strands).
 */
export function createCopperWindingMaps() {
  const W = 512;
  const H = 512;
  const ca = makeCanvas(W, H);
  const cb = makeCanvas(W, H);
  const xa = ca.getContext('2d');
  const xb = cb.getContext('2d');

  const strands = 36;
  const step = H / strands;
  for (let i = 0; i < strands; i++) {
    const y0 = i * step;
    const gA = xa.createLinearGradient(0, y0, 0, y0 + step);
    gA.addColorStop(0, '#5a260c');
    gA.addColorStop(0.28, '#c86a2a');
    gA.addColorStop(0.52, '#f09c56');
    gA.addColorStop(0.76, '#b85c22');
    gA.addColorStop(1, '#4c2009');
    xa.fillStyle = gA;
    xa.fillRect(0, y0, W, step + 1);

    const gB = xb.createLinearGradient(0, y0, 0, y0 + step);
    gB.addColorStop(0, '#181818');
    gB.addColorStop(0.5, '#f2f2f2');
    gB.addColorStop(1, '#181818');
    xb.fillStyle = gB;
    xb.fillRect(0, y0, W, step + 1);
  }

  return {
    map: finalizeTex(ca, { srgb: true, repeat: [2, 1] }),
    bumpMap: finalizeTex(cb, { srgb: false, repeat: [2, 1] }),
  };
}

/**
 * Brushed machined steel maps (shaft, races, pole edges).
 */
export function createBrushedMetalMaps() {
  const W = 512;
  const H = 512;
  const ca = makeCanvas(W, H);
  const cb = makeCanvas(W, H);
  const xa = ca.getContext('2d');
  const xb = cb.getContext('2d');

  xa.fillStyle = '#c2c8d1';
  xa.fillRect(0, 0, W, H);
  xb.fillStyle = '#808080';
  xb.fillRect(0, 0, W, H);

  for (let y = 0; y < H; y++) {
    const n = hash2(17, y);
    const v = Math.round(178 + (n - 0.5) * 44);
    xa.fillStyle = `rgb(${v},${v + 2},${Math.min(255, v + 6)})`;
    xa.fillRect(0, y, W, 1);
    const bv = Math.round(128 + (n - 0.5) * 80);
    xb.fillStyle = `rgb(${bv},${bv},${bv})`;
    xb.fillRect(0, y, W, 1);
  }

  return {
    map: finalizeTex(ca, { srgb: true, repeat: [1, 2] }),
    bumpMap: finalizeTex(cb, { srgb: false, repeat: [1, 2] }),
  };
}

/**
 * Cast-iron industrial enamel micro-grain bump texture.
 */
export function createCastIronBump() {
  const W = 256;
  const H = 256;
  const c = makeCanvas(W, H);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(W, H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const idx = (y * W + x) * 4;
      const n =
        hash2(x, y) * 0.6 +
        hash2(Math.floor(x / 2), Math.floor(y / 2)) * 0.25 +
        hash2(Math.floor(x / 4), Math.floor(y / 4)) * 0.15;
      const v = Math.round(96 + n * 120);
      img.data[idx] = v;
      img.data[idx + 1] = v;
      img.data[idx + 2] = v;
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return finalizeTex(c, { srgb: false, repeat: [3, 3] });
}

/**
 * Graphite carbon brush matte micro-grain texture.
 */
export function createCarbonMap() {
  const W = 128;
  const H = 128;
  const c = makeCanvas(W, H);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(W, H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const idx = (y * W + x) * 4;
      const v = Math.round(34 + hash2(x * 1.3, y * 1.7) * 28);
      img.data[idx] = v;
      img.data[idx + 1] = v + 2;
      img.data[idx + 2] = v + 5;
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return finalizeTex(c, { srgb: true, repeat: [2, 2] });
}

/**
 * High-contrast pole decal ('N' or 'S').
 */
export function createPoleDecal(letter, bgHex, fgHex = '#f8fafc') {
  const c = makeCanvas(192, 192);
  const ctx = c.getContext('2d');
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 192, 192);
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, 172, 172);
  ctx.fillStyle = fgHex;
  ctx.font = '800 108px "Noto Sans HK", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(letter, 96, 100);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Crisp 3D sprite badge for odot (out of page) or otimes (into page) or text label.
 */
export function createBadgeTexture(symbol, bgHex = '#0f172a', fgHex = '#f59e0b', ringHex = '#f59e0b') {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);
  ctx.fillStyle = bgHex;
  ctx.beginPath();
  ctx.arc(128, 128, 106, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = ringHex;
  ctx.lineWidth = 16;
  ctx.stroke();

  if (symbol === 'odot') {
    ctx.fillStyle = fgHex;
    ctx.beginPath();
    ctx.arc(128, 128, 36, 0, Math.PI * 2);
    ctx.fill();
  } else if (symbol === 'otimes') {
    ctx.strokeStyle = fgHex;
    ctx.lineWidth = 22;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(74, 74);
    ctx.lineTo(182, 182);
    ctx.moveTo(182, 74);
    ctx.lineTo(74, 182);
    ctx.stroke();
  } else if (symbol === 'open') {
    ctx.strokeStyle = fgHex;
    ctx.lineWidth = 14;
    ctx.setLineDash([24, 18]);
    ctx.beginPath();
    ctx.arc(128, 128, 62, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  } else {
    ctx.fillStyle = fgHex;
    ctx.font = '800 96px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(symbol, 128, 134);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
