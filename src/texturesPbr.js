// Procedural Canvas PBR texture & studio PMREM generators (zero external images, zero network dependency).
import * as THREE from 'three';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function finalizeTex(canvas, { srgb = false, repeat = [1, 1], anisotropy = 8 } = {}) {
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
 * Convert scalar height buffer (Float32Array) to tangent-space normalMap Canvas.
 */
function heightToNormalCanvas(heights, w, h, strength = 2.0) {
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    const y0 = (y - 1 + h) % h;
    const y1 = (y + 1) % h;
    for (let x = 0; x < w; x++) {
      const x0 = (x - 1 + w) % w;
      const x1 = (x + 1) % w;
      const dx = (heights[y * w + x1] - heights[y * w + x0]) * strength;
      const dy = (heights[y1 * w + x] - heights[y0 * w + x]) * strength;
      let nx = -dx;
      let ny = -dy;
      let nz = 1.0;
      const inv = 1 / Math.hypot(nx, ny, nz);
      nx *= inv;
      ny *= inv;
      nz *= inv;
      const idx = (y * w + x) * 4;
      img.data[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      img.data[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      img.data[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

/**
 * Pure longitudinal drawn copper maps (eliminates horizontal zebra grooves on single/helical wires).
 */
export function createDrawnCopperMaps(size = 1024, anisotropy = 8) {
  const S = size;
  const ca = makeCanvas(S, S);
  const cr = makeCanvas(S, S);
  const xa = ca.getContext('2d');
  const xr = cr.getContext('2d');
  const ia = xa.createImageData(S, S);
  const ir = xr.createImageData(S, S);
  const hBuf = new Float32Array(S * S);

  const colBias = new Float32Array(S);
  for (let x = 0; x < S; x++) {
    colBias[x] =
      0.42 * Math.sin(x * 0.37) +
      0.26 * Math.sin(x * 1.13 + 0.9) +
      0.18 * (hash2(x, 3.1) - 0.5) +
      0.14 * (hash2(Math.floor(x / 3), 7.7) - 0.5);
  }
  for (let y = 0; y < S; y++) {
    const ySlow = 0.08 * Math.sin((y / S) * Math.PI * 2 * 3) + 0.05 * Math.cos((y / S) * Math.PI * 2 * 7);
    for (let x = 0; x < S; x++) {
      const micro = (hash2(x * 0.7, y * 0.09) - 0.5) * 0.16;
      const streak = colBias[x] * 0.32 + ySlow * 0.25 + micro;
      hBuf[y * S + x] = 0.5 + streak * 0.45;
      const idx = (y * S + x) * 4;
      ia.data[idx] = Math.min(255, Math.max(0, Math.round(226 + streak * 26)));
      ia.data[idx + 1] = Math.min(255, Math.max(0, Math.round(134 + streak * 22)));
      ia.data[idx + 2] = Math.min(255, Math.max(0, Math.round(84 + streak * 18)));
      ia.data[idx + 3] = 255;

      const rv = Math.min(255, Math.max(28, Math.round(52 - streak * 18 + (hash2(x, y * 0.2) - 0.5) * 10)));
      ir.data[idx] = rv;
      ir.data[idx + 1] = rv;
      ir.data[idx + 2] = rv;
      ir.data[idx + 3] = 255;
    }
  }
  xa.putImageData(ia, 0, 0);
  xr.putImageData(ir, 0, 0);
  const cn = heightToNormalCanvas(hBuf, S, S, 1.35);
  return {
    map: finalizeTex(ca, { srgb: true, repeat: [1, 2], anisotropy }),
    normalMap: finalizeTex(cn, { srgb: false, repeat: [1, 2], anisotropy }),
    roughnessMap: finalizeTex(cr, { srgb: false, repeat: [1, 2], anisotropy }),
  };
}

/**
 * High-density fine enamelled copper winding maps (48 packed cylindrical strands w/ AO & normalMap).
 */
export function createCopperWindingMaps(size = 1024, anisotropy = 8) {
  const S = size;
  const ca = makeCanvas(S, S);
  const cr = makeCanvas(S, S);
  const xa = ca.getContext('2d');
  const xr = cr.getContext('2d');
  const ia = xa.createImageData(S, S);
  const ir = xr.createImageData(S, S);
  const hBuf = new Float32Array(S * S);

  const strands = 48;
  for (let y = 0; y < S; y++) {
    const f = ((y / S) * strands) % 1;
    const arc = Math.sin(f * Math.PI);
    const ao = Math.pow(arc, 0.45);
    const strandId = Math.floor((y / S) * strands);
    const tone = (hash2(strandId, 5.2) - 0.5) * 18;
    for (let x = 0; x < S; x++) {
      const micro = (hash2(x * 0.3, y * 0.5) - 0.5) * 0.08;
      hBuf[y * S + x] = arc + micro;
      const idx = (y * S + x) * 4;
      ia.data[idx] = Math.min(255, Math.max(0, Math.round(88 + 150 * ao + tone)));
      ia.data[idx + 1] = Math.min(255, Math.max(0, Math.round(36 + 96 * ao + tone * 0.6)));
      ia.data[idx + 2] = Math.min(255, Math.max(0, Math.round(14 + 54 * ao + tone * 0.35)));
      ia.data[idx + 3] = 255;

      const rv = Math.min(255, Math.max(30, Math.round(92 - 48 * ao + micro * 30)));
      ir.data[idx] = rv;
      ir.data[idx + 1] = rv;
      ir.data[idx + 2] = rv;
      ir.data[idx + 3] = 255;
    }
  }
  xa.putImageData(ia, 0, 0);
  xr.putImageData(ir, 0, 0);
  const cn = heightToNormalCanvas(hBuf, S, S, 3.8);
  const normalMap = finalizeTex(cn, { srgb: false, repeat: [2, 1], anisotropy });
  return {
    map: finalizeTex(ca, { srgb: true, repeat: [2, 1], anisotropy }),
    normalMap,
    bumpMap: normalMap, // backward-compatible alias
    roughnessMap: finalizeTex(cr, { srgb: false, repeat: [2, 1], anisotropy }),
  };
}

/**
 * High-resolution silicon-steel laminated stack maps (72 sheets w/ tangent-space normalMap).
 */
export function createLaminationMaps(size = 1024, anisotropy = 8) {
  const S = size;
  const ca = makeCanvas(S, S);
  const cr = makeCanvas(S, S);
  const xa = ca.getContext('2d');
  const xr = cr.getContext('2d');
  const ia = xa.createImageData(S, S);
  const ir = xr.createImageData(S, S);
  const hBuf = new Float32Array(S * S);

  const sheets = 72;
  for (let y = 0; y < S; y++) {
    const sPos = (y / S) * sheets;
    const idxS = Math.floor(sPos);
    const f = sPos - idxS;
    const gap = f < 0.14;
    const base = gap ? 26 : 112 + (hash2(idxS, 1.3) - 0.5) * 42;
    for (let x = 0; x < S; x++) {
      const grain = (hash2(x * 0.25, y * 1.1) - 0.5) * (gap ? 6 : 16);
      const v = Math.min(255, Math.max(0, Math.round(base + grain)));
      const idx = (y * S + x) * 4;
      ia.data[idx] = Math.round(v * 0.96);
      ia.data[idx + 1] = v;
      ia.data[idx + 2] = Math.min(255, Math.round(v * 1.08));
      ia.data[idx + 3] = 255;
      hBuf[y * S + x] = gap ? 0.12 : 0.85 + grain * 0.008;
      const rv = gap ? 215 : Math.round(86 + hash2(idxS, x * 0.05) * 34);
      ir.data[idx] = rv;
      ir.data[idx + 1] = rv;
      ir.data[idx + 2] = rv;
      ir.data[idx + 3] = 255;
    }
  }
  xa.putImageData(ia, 0, 0);
  xr.putImageData(ir, 0, 0);
  const cn = heightToNormalCanvas(hBuf, S, S, 3.2);
  const normalMap = finalizeTex(cn, { srgb: false, repeat: [1, 1], anisotropy });
  return {
    map: finalizeTex(ca, { srgb: true, repeat: [1, 1], anisotropy }),
    normalMap,
    bumpMap: normalMap, // backward-compatible alias
    roughnessMap: finalizeTex(cr, { srgb: false, repeat: [1, 1], anisotropy }),
  };
}

/**
 * Brushed machined steel maps (shaft, races, pole shoes, clamp bars).
 */
export function createBrushedMetalMaps(size = 512, anisotropy = 8) {
  const S = size;
  const ca = makeCanvas(S, S);
  const cr = makeCanvas(S, S);
  const xa = ca.getContext('2d');
  const xr = cr.getContext('2d');
  const ia = xa.createImageData(S, S);
  const ir = xr.createImageData(S, S);
  const hBuf = new Float32Array(S * S);

  for (let y = 0; y < S; y++) {
    const n = hash2(17, y);
    const v = Math.round(182 + (n - 0.5) * 42);
    const rv = Math.round(58 + (1 - n) * 38);
    for (let x = 0; x < S; x++) {
      const micro = (hash2(x * 0.15, y * 0.9) - 0.5) * 0.12;
      hBuf[y * S + x] = 0.5 + (n - 0.5) * 0.5 + micro;
      const idx = (y * S + x) * 4;
      ia.data[idx] = v;
      ia.data[idx + 1] = Math.min(255, v + 2);
      ia.data[idx + 2] = Math.min(255, v + 6);
      ia.data[idx + 3] = 255;
      ir.data[idx] = rv;
      ir.data[idx + 1] = rv;
      ir.data[idx + 2] = rv;
      ir.data[idx + 3] = 255;
    }
  }
  xa.putImageData(ia, 0, 0);
  xr.putImageData(ir, 0, 0);
  const cn = heightToNormalCanvas(hBuf, S, S, 1.4);
  const normalMap = finalizeTex(cn, { srgb: false, repeat: [1, 2], anisotropy });
  return {
    map: finalizeTex(ca, { srgb: true, repeat: [1, 2], anisotropy }),
    normalMap,
    bumpMap: normalMap,
    roughnessMap: finalizeTex(cr, { srgb: false, repeat: [1, 2], anisotropy }),
  };
}

/**
 * Fine matte industrial powder-coat maps for permanent magnets.
 */
export function createPowderCoatMaps(size = 512, anisotropy = 8) {
  const S = size;
  const hBuf = new Float32Array(S * S);
  const cr = makeCanvas(S, S);
  const xr = cr.getContext('2d');
  const ir = xr.createImageData(S, S);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const n =
        hash2(x, y) * 0.45 +
        hash2(Math.floor(x / 2), Math.floor(y / 2)) * 0.35 +
        hash2(Math.floor(x / 4), Math.floor(y / 4)) * 0.20;
      hBuf[y * S + x] = n;
      const rv = Math.round(92 + n * 48);
      const idx = (y * S + x) * 4;
      ir.data[idx] = rv;
      ir.data[idx + 1] = rv;
      ir.data[idx + 2] = rv;
      ir.data[idx + 3] = 255;
    }
  }
  xr.putImageData(ir, 0, 0);
  const cn = heightToNormalCanvas(hBuf, S, S, 1.4);
  return {
    normalMap: finalizeTex(cn, { srgb: false, repeat: [2, 2], anisotropy }),
    roughnessMap: finalizeTex(cr, { srgb: false, repeat: [2, 2], anisotropy }),
  };
}

/**
 * Lathe-turned copper maps with circumferential brush wear track for commutator & slip rings.
 */
export function createTurnedCopperMaps(size = 512, anisotropy = 8) {
  const S = size;
  const ca = makeCanvas(S, S);
  const cr = makeCanvas(S, S);
  const xa = ca.getContext('2d');
  const xr = cr.getContext('2d');
  const ia = xa.createImageData(S, S);
  const ir = xr.createImageData(S, S);
  const hBuf = new Float32Array(S * S);
  for (let y = 0; y < S; y++) {
    const track = Math.sin(y * 0.48) * 0.14 + (hash2(2.1, y) - 0.5) * 0.38;
    const wornBand = Math.exp(-Math.pow((y / S - 0.5) / 0.24, 2));
    for (let x = 0; x < S; x++) {
      const micro = (hash2(x * 0.2, y * 0.8) - 0.5) * 0.08;
      hBuf[y * S + x] = 0.5 + track * 0.4 + micro;
      const wearDark = wornBand * 26;
      const idx = (y * S + x) * 4;
      ia.data[idx] = Math.min(255, Math.max(0, Math.round(224 + track * 20 - wearDark)));
      ia.data[idx + 1] = Math.min(255, Math.max(0, Math.round(134 + track * 16 - wearDark * 0.7)));
      ia.data[idx + 2] = Math.min(255, Math.max(0, Math.round(78 + track * 12 - wearDark * 0.4)));
      ia.data[idx + 3] = 255;
      const rv = Math.min(255, Math.max(26, Math.round(52 + wornBand * 36 - track * 16)));
      ir.data[idx] = rv;
      ir.data[idx + 1] = rv;
      ir.data[idx + 2] = rv;
      ir.data[idx + 3] = 255;
    }
  }
  xa.putImageData(ia, 0, 0);
  xr.putImageData(ir, 0, 0);
  const cn = heightToNormalCanvas(hBuf, S, S, 1.5);
  return {
    map: finalizeTex(ca, { srgb: true, repeat: [1, 1], anisotropy }),
    normalMap: finalizeTex(cn, { srgb: false, repeat: [1, 1], anisotropy }),
    roughnessMap: finalizeTex(cr, { srgb: false, repeat: [1, 1], anisotropy }),
  };
}

/**
 * Cast-iron industrial enamel micro-grain normal & roughness maps (512px).
 */
export function createCastIronMaps(size = 512, anisotropy = 8) {
  const S = size;
  const hBuf = new Float32Array(S * S);
  const cr = makeCanvas(S, S);
  const xr = cr.getContext('2d');
  const ir = xr.createImageData(S, S);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const n =
        hash2(x, y) * 0.55 +
        hash2(Math.floor(x / 2), Math.floor(y / 2)) * 0.28 +
        hash2(Math.floor(x / 4), Math.floor(y / 4)) * 0.17;
      hBuf[y * S + x] = n;
      const rv = Math.round(104 + n * 48);
      const idx = (y * S + x) * 4;
      ir.data[idx] = rv;
      ir.data[idx + 1] = rv;
      ir.data[idx + 2] = rv;
      ir.data[idx + 3] = 255;
    }
  }
  xr.putImageData(ir, 0, 0);
  const cn = heightToNormalCanvas(hBuf, S, S, 1.65);
  return {
    normalMap: finalizeTex(cn, { srgb: false, repeat: [3, 3], anisotropy }),
    roughnessMap: finalizeTex(cr, { srgb: false, repeat: [3, 3], anisotropy }),
  };
}

/**
 * Backward-compatible 512px cast-iron bump map.
 */
export function createCastIronBump(size = 512) {
  const W = size;
  const H = size;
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
 * Sintered graphite carbon brush micro-grain texture (512px).
 */
export function createCarbonMap(size = 512, anisotropy = 8) {
  const W = size;
  const H = size;
  const c = makeCanvas(W, H);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(W, H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const idx = (y * W + x) * 4;
      const n = hash2(x * 1.3, y * 1.7) * 0.65 + hash2(Math.floor(x / 2), Math.floor(y / 2)) * 0.35;
      const v = Math.round(28 + n * 34);
      img.data[idx] = v;
      img.data[idx + 1] = v + 2;
      img.data[idx + 2] = v + 6;
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return finalizeTex(c, { srgb: true, repeat: [2, 2], anisotropy });
}

/**
 * High-contrast 512px recessed bevelled pole decal ('N' or 'S') designed for lit MeshStandardMaterial.
 */
export function createPoleDecal(letter, bgHex, fgHex = '#f8fafc', anisotropy = 8) {
  const c = makeCanvas(512, 512);
  const ctx = c.getContext('2d');
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 512);
  ctx.strokeStyle = 'rgba(0,0,0,0.32)';
  ctx.lineWidth = 14;
  ctx.strokeRect(24, 24, 464, 464);
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 8;
  ctx.strokeRect(36, 36, 440, 440);
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.font = '800 310px "Noto Sans HK", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(letter, 256, 274);
  ctx.fillStyle = fgHex;
  ctx.fillText(letter, 256, 266);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Subtle dark-slate polar coordinate protractor & concentric scale disc for S1 straight-wire plate.
 */
export function createPolarDiscMap(size = 1024, anisotropy = 8) {
  const S = size;
  const cx = S * 0.5;
  const cy = S * 0.5;
  const R = S * 0.485;
  const c = makeCanvas(S, S);
  const ctx = c.getContext('2d');

  // Subtle matte radial slate background
  const bg = ctx.createRadialGradient(cx, cy, S * 0.04, cx, cy, R);
  bg.addColorStop(0, '#1e293b');
  bg.addColorStop(0.65, '#172133');
  bg.addColorStop(1, '#111827');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, S, S);

  // Subtle angular protractor rays every 15° (brighter every 45° / 90°)
  for (let deg = 0; deg < 360; deg += 15) {
    const a = (deg * Math.PI) / 180;
    const isMajor = deg % 90 === 0;
    const isMid = deg % 45 === 0;
    ctx.strokeStyle = isMajor
      ? 'rgba(148,163,184,0.24)'
      : isMid
      ? 'rgba(148,163,184,0.14)'
      : 'rgba(148,163,184,0.07)';
    ctx.lineWidth = isMajor ? 2.2 : 1.3;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * R * 0.09, cy + Math.sin(a) * R * 0.09);
    ctx.lineTo(cx + Math.cos(a) * R * 0.96, cy + Math.sin(a) * R * 0.96);
    ctx.stroke();
  }

  // Concentric radius rings matching S1 r = 2..10 cm ticks visually
  const rFracs = [0.22, 0.36, 0.52, 0.70, 0.88];
  rFracs.forEach((f, idx) => {
    ctx.strokeStyle = idx % 2 === 0 ? 'rgba(56,189,248,0.18)' : 'rgba(148,163,184,0.12)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash(idx % 2 === 0 ? [] : [8, 8]);
    ctx.beginPath();
    ctx.arc(cx, cy, R * f, 0, Math.PI * 2);
    ctx.stroke();
  });
  ctx.setLineDash([]);

  // Outer perimeter ticks
  for (let deg = 0; deg < 360; deg += 5) {
    const a = (deg * Math.PI) / 180;
    const len = deg % 30 === 0 ? 18 : deg % 15 === 0 ? 12 : 7;
    ctx.strokeStyle = deg % 30 === 0 ? 'rgba(148,163,184,0.34)' : 'rgba(148,163,184,0.16)';
    ctx.lineWidth = deg % 30 === 0 ? 2.2 : 1.2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (R * 0.96 - len), cy + Math.sin(a) * (R * 0.96 - len));
    ctx.lineTo(cx + Math.cos(a) * (R * 0.96), cy + Math.sin(a) * (R * 0.96));
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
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

/**
 * High-contrast procedural studio softbox PMREM (zero external HDRI!).
 * Gives drawn copper, brass, brushed steel, glass & laminations crisp ribbon reflections.
 */
export function createStudioEnvironment(renderer) {
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x0b101b);
  const tempMeshes = [];
  const panel = (color, intensity, w, h, pos, lookAt = [0, 0, 0]) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(color).multiplyScalar(intensity),
        side: THREE.DoubleSide,
      })
    );
    m.position.set(pos[0], pos[1], pos[2]);
    m.lookAt(lookAt[0], lookAt[1], lookAt[2]);
    envScene.add(m);
    tempMeshes.push(m);
  };
  panel(0xfff3dc, 6.2, 7.0, 2.2, [4.5, 5.2, 4.0]);   // Warm key softbox
  panel(0xfff8eb, 4.5, 9.0, 1.4, [0.0, 6.5, 0.5]);   // Overhead strip
  panel(0x93c5fd, 3.8, 2.8, 6.5, [-5.5, 2.4, -2.5]); // Cool rim panel
  panel(0xfde68a, 2.4, 2.5, 5.0, [5.8, 1.6, -3.5]);  // Warm kick strip
  panel(0x67e8f9, 1.9, 6.0, 1.5, [-2.0, -3.2, 3.8]); // Subtle floor bounce strip
  panel(0xe2e8f0, 3.0, 3.2, 3.2, [0.5, 1.8, 6.5]);   // Front specular card

  const pmrem = new THREE.PMREMGenerator(renderer);
  const tex = pmrem.fromScene(envScene, 0.025).texture;
  pmrem.dispose();
  for (const m of tempMeshes) {
    if (m.geometry) m.geometry.dispose();
    if (m.material) m.material.dispose();
  }
  return tex;
}

/**
 * Procedural PBR human eye maps using seamless polar equirectangular layout:
 * +Y pole (canvas y = 0, alpha = 0) is the pupil center; rotating mesh.rotation.x = Math.PI/2
 * aims the iris/pupil directly along +Z (matching Object3D.lookAt() toward the motor/generator coil).
 */
export function createHumanEyeMaps(size = 512, anisotropy = 8) {
  const S = size;
  const ca = makeCanvas(S, S);
  const cr = makeCanvas(S, S);
  const xa = ca.getContext('2d');
  const xr = cr.getContext('2d');
  const ia = xa.createImageData(S, S);
  const ir = xr.createImageData(S, S);
  const hBuf = new Float32Array(S * S);

  const smooth = (e0, e1, x) => {
    const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  };

  for (let y = 0; y < S; y++) {
    const v = y / (S - 1);
    const alpha = v * Math.PI; // 0 at pupil pole, PI at posterior
    for (let x = 0; x < S; x++) {
      const phi = (x / S) * Math.PI * 2;
      const idx = (y * S + x) * 4;

      // Periodic azimuthal frequencies so wrapS has zero seam
      const fiberA = Math.sin(phi * 48 + Math.sin(phi * 7) * 1.4);
      const fiberB = Math.sin(phi * 96 + 1.2 + Math.cos(phi * 13) * 0.9);
      const fiberC = Math.cos(phi * 23 + alpha * 18);
      const crypt = Math.max(0, Math.sin(phi * 14 + 0.6) * Math.sin((alpha - 0.24) * 28));
      const microNoise = (hash2(Math.cos(phi) * 37 + 19, Math.sin(phi) * 37 + alpha * 55) - 0.5);

      let r = 243;
      let g = 237;
      let b = 230;
      let rough = 48; // ~0.19 glossy wet sclera/iris
      let height = 0.5;

      if (alpha < 0.56) {
        // Sclera base color outside limbal transition
        const sclR = 246;
        const sclG = 240;
        const sclB = 234;

        // Iris warm East Asian rich chestnut / golden-amber collarette (vivid at 3/4 distance)
        const radialT = smooth(0.155, 0.475, alpha);
        const collarette = Math.exp(-Math.pow((alpha - 0.30) / 0.075, 2));
        const fiberVal = fiberA * 0.45 + fiberB * 0.35 + fiberC * 0.2;
        const irisR = 54 + collarette * 124 + fiberVal * 32 - crypt * 28 + radialT * 12 + microNoise * 12;
        const irisG = 32 + collarette * 76 + fiberVal * 20 - crypt * 18 + radialT * 6 + microNoise * 8;
        const irisB = 18 + collarette * 32 + fiberVal * 10 - crypt * 10 + microNoise * 6;

        // Crisp dark limbal ring framing the outer iris (0.43..0.54)
        const limbusMask = smooth(0.43, 0.47, alpha) * (1 - smooth(0.495, 0.54, alpha));
        const liR = irisR * (1 - limbusMask * 0.72) + 18 * limbusMask * 0.72;
        const liG = irisG * (1 - limbusMask * 0.75) + 12 * limbusMask * 0.75;
        const liB = irisB * (1 - limbusMask * 0.76) + 10 * limbusMask * 0.76;

        // Pupil velvet black center (0..0.178 with subtle feather)
        const pupilMix = smooth(0.150, 0.178, alpha);
        const piR = 4 * (1 - pupilMix) + liR * pupilMix;
        const piG = 5 * (1 - pupilMix) + liG * pupilMix;
        const piB = 8 * (1 - pupilMix) + liB * pupilMix;

        // Soft feathered iris -> sclera limbus blend
        const scleraMix = smooth(0.498, 0.538, alpha);
        r = piR * (1 - scleraMix) + sclR * scleraMix;
        g = piG * (1 - scleraMix) + sclG * scleraMix;
        b = piB * (1 - scleraMix) + sclB * scleraMix;

        // Stromal radial fiber relief for subtle normal map depth under studio lighting
        height = 0.5 + pupilMix * (1 - scleraMix) * (fiberVal * 0.18 + collarette * 0.16 - crypt * 0.14) - limbusMask * 0.12;
        rough = Math.round(pupilMix * (1 - scleraMix) * 56 + (1 - pupilMix * (1 - scleraMix)) * 46);
      } else {
        // Warm ivory sclera fading smoothly to soft shaded ivory-rose (#d6c8c1) posteriorly
        const backTint = smooth(0.88, 1.85, alpha);
        const speck = microNoise * 6;
        r = 246 - backTint * 32 + speck;
        g = 240 - backTint * 40 + speck;
        b = 234 - backTint * 41 + speck;
        height = 0.5 + microNoise * 0.03;
        rough = 48 + Math.round(backTint * 59);
      }

      ia.data[idx] = Math.min(255, Math.max(0, Math.round(r)));
      ia.data[idx + 1] = Math.min(255, Math.max(0, Math.round(g)));
      ia.data[idx + 2] = Math.min(255, Math.max(0, Math.round(b)));
      ia.data[idx + 3] = 255;

      ir.data[idx] = rough;
      ir.data[idx + 1] = rough;
      ir.data[idx + 2] = rough;
      ir.data[idx + 3] = 255;
      hBuf[y * S + x] = height;
    }
  }
  xa.putImageData(ia, 0, 0);
  xr.putImageData(ir, 0, 0);

  // Subtle deterministic branching scleral capillaries emerging from outer eye toward limbus
  xa.save();
  xa.lineCap = 'round';
  for (let v = 0; v < 20; v++) {
    const basePhi = ((v + 0.35 * (hash2(v, 9.2) - 0.5)) / 20) * Math.PI * 2;
    let x = (basePhi / (Math.PI * 2)) * S;
    let y = (0.34 + 0.08 * hash2(v, 1.7)) * S;
    const targetY = (0.165 + 0.045 * hash2(v, 4.3)) * S;
    xa.strokeStyle = `rgba(182, 68, 66, ${(0.09 + 0.10 * hash2(v, 6.1)).toFixed(3)})`;
    xa.lineWidth = 0.8 + hash2(v, 2.5) * 0.7;
    xa.beginPath();
    xa.moveTo(x, y);
    for (let st = 0; st < 8; st++) {
      y -= (y - targetY) * 0.25 + 2.5;
      x += (hash2(v * 11 + st, st * 3.1) - 0.5) * 9;
      xa.lineTo(((x % S) + S) % S, Math.max(targetY, y));
    }
    xa.stroke();
  }
  xa.restore();

  const cn = heightToNormalCanvas(hBuf, S, S, 1.85);
  const map = finalizeTex(ca, { srgb: true, repeat: [1, 1], anisotropy });
  map.wrapT = THREE.ClampToEdgeWrapping;
  const normalMap = finalizeTex(cn, { srgb: false, repeat: [1, 1], anisotropy });
  normalMap.wrapT = THREE.ClampToEdgeWrapping;
  const roughnessMap = finalizeTex(cr, { srgb: false, repeat: [1, 1], anisotropy });
  roughnessMap.wrapT = THREE.ClampToEdgeWrapping;
  return { map, normalMap, roughnessMap };
}

