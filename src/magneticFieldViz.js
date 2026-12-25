// Unified S1-S5 scientific magnetic-field visualization engine for HKDSE E&M V2.
// Zero external dependencies; uses parallel-transport tapered tubes + Fresnel |B| Cyan shader.
import * as THREE from 'three';
import { computeCatapultField } from './emPhysics.js';

export const FLUX_COLORS = Object.freeze({
  B: 0x22d3ee,
  B_ARROW: 0x38bdf8,
  B_DEPTH: 0x0ea5e9,
});

const UP = new THREE.Vector3(0, 1, 0);

/**
 * Custom non-blowing-out cylindrical Fresnel + |B| strength cyan streamline shader.
 * Uses NormalBlending + toneMapped:false so ACESFilmicToneMapping never clips lines to flat white.
 */
export function createFluxShaderMaterial({
  alphaMin = 0.28,
  alphaMax = 0.90,
  planeWeight = 1.0,
  pulseFreq = 4.0,
  pulseAmp = 0.45,
  phase = 0.0,
  flowDir = 1.0,
  colorCore = null,
  colorEdge = null,
} = {}) {
  const hasCustomColor = colorCore != null || colorEdge != null;
  const uColorLow = hasCustomColor
    ? new THREE.Color(colorEdge ?? 0x38bdf8)
    : new THREE.Color(0.03, 0.52, 0.78);
  const uColorMid = hasCustomColor
    ? new THREE.Color(colorCore ?? 0xc084fc)
    : new THREE.Color(0.13, 0.82, 0.93);
  const uColorHigh = hasCustomColor
    ? new THREE.Color(colorCore ?? 0xc084fc).lerp(new THREE.Color(0xffffff), 0.35)
    : new THREE.Color(0.32, 0.90, 0.97);
  return new THREE.ShaderMaterial({
    uniforms: {
      uAlphaMin: { value: alphaMin },
      uAlphaMax: { value: alphaMax },
      uPlaneWeight: { value: planeWeight },
      uPulseFreq: { value: pulseFreq },
      uPulseAmp: { value: pulseAmp },
      uPhase: { value: phase },
      uFlowDir: { value: flowDir },
      uColorLow: { value: uColorLow },
      uColorMid: { value: uColorMid },
      uColorHigh: { value: uColorHigh },
    },
    vertexShader: `
      attribute float aStrength;
      attribute float aArcT;
      attribute float aEndFade;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      varying float vStrength;
      varying float vArcT;
      varying float vEndFade;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNormalView = normalize(normalMatrix * normal);
        vViewDir = normalize(-mv.xyz);
        vStrength = aStrength;
        vArcT = aArcT;
        vEndFade = aEndFade;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform float uAlphaMin;
      uniform float uAlphaMax;
      uniform float uPlaneWeight;
      uniform float uPulseFreq;
      uniform float uPulseAmp;
      uniform float uPhase;
      uniform float uFlowDir;
      uniform vec3 uColorLow;
      uniform vec3 uColorMid;
      uniform vec3 uColorHigh;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      varying float vStrength;
      varying float vArcT;
      varying float vEndFade;
      void main() {
        float ndv = abs(dot(normalize(vNormalView), normalize(vViewDir)));
        float core = pow(max(clamp(ndv, 0.0, 1.0), 1e-4), 0.62);
        vec3 col = vStrength < 0.5
          ? mix(uColorLow, uColorMid, vStrength * 2.0)
          : mix(uColorMid, uColorHigh, (vStrength - 0.5) * 2.0);
        float phaseCoord = fract(vArcT * uPulseFreq - uPhase * uFlowDir);
        float head = smoothstep(0.70, 0.92, phaseCoord) * (1.0 - smoothstep(0.92, 1.0, phaseCoord));
        float tail = smoothstep(0.16, 0.88, phaseCoord) * 0.48 * (1.0 - smoothstep(0.88, 0.98, phaseCoord));
        float pulse = clamp((head * 1.15 + tail) * uPulseAmp, 0.0, 1.0);
        col *= (0.70 + 0.28 * core + 0.16 * pulse);
        vec3 pulseTint = mix(uColorHigh, vec3(1.0), 0.55);
        col = mix(col, pulseTint, clamp(pulse * 0.72, 0.0, 0.76));
        float alpha = mix(uAlphaMin, uAlphaMax, vStrength) * (0.54 + 0.42 * core);
        alpha = clamp(alpha + pulse * 0.34, 0.0, 0.96) * vEndFade * uPlaneWeight;
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    toneMapped: false,
  });
}

/**
 * Parallel-transport (Bishop frame) tapered tube geometry with aStrength, aArcT, aEndFade.
 */
export function buildStreamlineTube(
  pts,
  strengths,
  { rMin = 0.008, rMax = 0.017, radialSegs = 10, closed = false, edgeFade = 0.14 } = {}
) {
  const n = pts.length;
  if (n < 2) return new THREE.BufferGeometry();

  const tangents = new Array(n);
  for (let i = 0; i < n; i++) {
    const prev = i === 0 ? (closed ? pts[n - 1] : pts[0]) : pts[i - 1];
    const next = i === n - 1 ? (closed ? pts[0] : pts[n - 1]) : pts[i + 1];
    tangents[i] = new THREE.Vector3().subVectors(next, prev);
    if (tangents[i].lengthSq() < 1e-10) {
      tangents[i].set(1, 0, 0);
    } else {
      tangents[i].normalize();
    }
  }

  const arc = new Float32Array(n + (closed ? 1 : 0));
  arc[0] = 0;
  for (let i = 1; i < n; i++) arc[i] = arc[i - 1] + pts[i].distanceTo(pts[i - 1]);
  if (closed) arc[n] = arc[n - 1] + pts[0].distanceTo(pts[n - 1]);
  const totalArc = Math.max(1e-5, arc[closed ? n : n - 1]);

  const normals = new Array(n);
  const binormals = new Array(n);
  const seedRef = Math.abs(tangents[0].y) < 0.85 ? UP : new THREE.Vector3(1, 0, 0);
  normals[0] = new THREE.Vector3().crossVectors(tangents[0], seedRef).normalize();
  binormals[0] = new THREE.Vector3().crossVectors(tangents[0], normals[0]).normalize();
  const q = new THREE.Quaternion();
  for (let i = 1; i < n; i++) {
    q.setFromUnitVectors(tangents[i - 1], tangents[i]);
    normals[i] = normals[i - 1].clone().applyQuaternion(q).normalize();
    normals[i].addScaledVector(tangents[i], -normals[i].dot(tangents[i])).normalize();
    binormals[i] = new THREE.Vector3().crossVectors(tangents[i], normals[i]).normalize();
  }

  let twistPerStep = 0;
  if (closed) {
    q.setFromUnitVectors(tangents[n - 1], tangents[0]);
    const endN = normals[n - 1].clone().applyQuaternion(q).normalize();
    const cDot = THREE.MathUtils.clamp(endN.dot(normals[0]), -1, 1);
    const sDot = new THREE.Vector3().crossVectors(endN, normals[0]).dot(tangents[0]);
    twistPerStep = Math.atan2(sDot, cDot) / n;
  }

  const ringCount = closed ? n + 1 : n;
  const vertCount = ringCount * (radialSegs + 1);
  const posArr = new Float32Array(vertCount * 3);
  const normArr = new Float32Array(vertCount * 3);
  const strArr = new Float32Array(vertCount);
  const arcArr = new Float32Array(vertCount);
  const fadeArr = new Float32Array(vertCount);

  let vi = 0;
  const tmp = new THREE.Vector3();
  const rn = new THREE.Vector3();
  const rb = new THREE.Vector3();
  for (let ri = 0; ri < ringCount; ri++) {
    const i = closed ? ri % n : ri;
    const tArc = arc[ri] / totalArc;
    const sVal = strengths[i];
    const rad = rMin + (rMax - rMin) * sVal;
    let endFade = 1.0;
    if (!closed && edgeFade > 0) {
      endFade = Math.min(
        THREE.MathUtils.smoothstep(tArc, 0.0, edgeFade),
        THREE.MathUtils.smoothstep(1.0 - tArc, 0.0, edgeFade)
      );
    }
    const twist = twistPerStep * ri;
    const ct = Math.cos(twist);
    const st = Math.sin(twist);
    rn.copy(normals[i]).multiplyScalar(ct).addScaledVector(binormals[i], st);
    rb.copy(normals[i]).multiplyScalar(-st).addScaledVector(binormals[i], ct);

    for (let j = 0; j <= radialSegs; j++) {
      const a = (j / radialSegs) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      tmp.copy(rn).multiplyScalar(ca).addScaledVector(rb, sa).normalize();
      posArr[vi * 3] = pts[i].x + tmp.x * rad;
      posArr[vi * 3 + 1] = pts[i].y + tmp.y * rad;
      posArr[vi * 3 + 2] = pts[i].z + tmp.z * rad;
      normArr[vi * 3] = tmp.x;
      normArr[vi * 3 + 1] = tmp.y;
      normArr[vi * 3 + 2] = tmp.z;
      strArr[vi] = sVal;
      arcArr[vi] = tArc;
      fadeArr[vi] = endFade;
      vi++;
    }
  }

  const indices = [];
  const stride = radialSegs + 1;
  for (let ri = 0; ri < ringCount - 1; ri++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = ri * stride + j;
      const b = (ri + 1) * stride + j;
      const c = (ri + 1) * stride + j + 1;
      const d = ri * stride + j + 1;
      indices.push(a, b, d, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normArr, 3));
  geo.setAttribute('aStrength', new THREE.BufferAttribute(strArr, 1));
  geo.setAttribute('aArcT', new THREE.BufferAttribute(arcArr, 1));
  geo.setAttribute('aEndFade', new THREE.BufferAttribute(fadeArr, 1));
  geo.setIndex(indices);
  geo.userData = { pts, tangents, arc, totalArc, strengths, closed };
  return geo;
}

export function createDartChevronGeo(r = 0.033, len = 0.112) {
  const pts = [
    new THREE.Vector2(0.001, -len * 0.24),
    new THREE.Vector2(r * 0.42, -len * 0.22),
    new THREE.Vector2(r, -len * 0.46),
    new THREE.Vector2(0.001, len * 0.54),
  ];
  const geo = new THREE.LatheGeometry(pts, 14);
  geo.computeVertexNormals();
  return geo;
}

export function createConeChevronGeo(r = 0.024, len = 0.095) {
  return new THREE.ConeGeometry(r, len, 14);
}

export function createRadialGlowDisc(
  width = 3.04,
  height = width,
  rgbaInner = 'rgba(34,211,238,0.28)',
  rgbaMid = 'rgba(34,211,238,0.11)'
) {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 128;
  if (Math.abs(width - height) < 0.01) cv.height = 256;
  const cx = cv.width * 0.5;
  const cy = cv.height * 0.5;
  const rad = Math.min(cx, cy) * 0.96;
  const ctx = cv.getContext('2d');
  const grad = ctx.createRadialGradient(cx, cy, Math.max(4, rad * 0.06), cx, cy, rad);
  grad.addColorStop(0.0, rgbaInner);
  grad.addColorStop(0.32, rgbaMid);
  grad.addColorStop(0.68, 'rgba(14,165,233,0.03)');
  grad.addColorStop(1.0, 'rgba(14,165,233,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, cv.width, cv.height);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), mat);
  mesh.renderOrder = 1;
  return mesh;
}

const _tmpDir = new THREE.Vector3();
export function orientChevron(mesh, tangent, dir = 1) {
  _tmpDir.copy(tangent).multiplyScalar(dir >= 0 ? 1 : -1);
  if (_tmpDir.lengthSq() < 1e-10) return;
  _tmpDir.normalize();
  mesh.quaternion.setFromUnitVectors(UP, _tmpDir);
}

export function disposeGroupGeometries(group, sharedGeos = null) {
  if (!group) return;
  const shared = sharedGeos instanceof Set ? sharedGeos : new Set(sharedGeos || []);
  group.traverse((obj) => {
    if (obj.geometry && !shared.has(obj.geometry)) {
      obj.geometry.dispose();
    }
  });
}

function clearAndDisposeGroup(group, sharedGeos = null) {
  const shared = sharedGeos instanceof Set ? sharedGeos : new Set(sharedGeos || []);
  while (group.children.length > 0) {
    const ch = group.children.pop();
    ch.traverse((obj) => {
      if (obj.geometry && !shared.has(obj.geometry)) {
        obj.geometry.dispose();
      }
      if (obj.material && obj.userData && obj.userData.ownsMat) {
        if (obj.material.map) obj.material.map.dispose();
        obj.material.dispose();
      }
    });
  }
}

const _samplePos = new THREE.Vector3();
const _sampleTan = new THREE.Vector3();

function sampleArcAtFrac(geoData, tFrac, outPos, outTan) {
  const { pts, tangents, arc, totalArc, closed } = geoData;
  const n = pts.length;
  if (n < 2) return false;
  const clamped = closed ? (((tFrac % 1) + 1) % 1) : THREE.MathUtils.clamp(tFrac, 0, 1);
  const targetLen = clamped * totalArc;
  let lo = 0;
  let hi = closed ? n : n - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (arc[mid] <= targetLen) lo = mid;
    else hi = mid;
  }
  const i0 = lo % n;
  const i1 = closed ? ((lo + 1) % n) : Math.min(n - 1, lo + 1);
  const span = Math.max(1e-6, arc[lo + 1] - arc[lo]);
  const f = THREE.MathUtils.clamp((targetLen - arc[lo]) / span, 0, 1);
  outPos.lerpVectors(pts[i0], pts[i1], f);
  outTan.lerpVectors(tangents[i0], tangents[i1], f);
  if (outTan.lengthSq() < 1e-10) outTan.copy(tangents[i0]);
  else outTan.normalize();
  return true;
}

function glideChevrons(chevrons, bFlowTime, animate, dirSign = 1, speed = 0.20) {
  const s = dirSign >= 0 ? 1 : -1;
  for (let i = 0; i < chevrons.length; i++) {
    const ch = chevrons[i];
    if (!ch || !ch.userData) continue;
    const gd = ch.userData.geoData;
    const baseT = ch.userData.baseT ?? 0;
    const baseScale = ch.userData.baseScale ?? 1;
    if (!gd) continue;
    if (!animate) {
      if (sampleArcAtFrac(gd, baseT, _samplePos, _sampleTan)) {
        ch.position.copy(_samplePos);
        orientChevron(ch, _sampleTan, s);
      }
      ch.scale.setScalar(baseScale);
      continue;
    }
    if (gd.closed) {
      const t = (((baseT + bFlowTime * speed * s) % 1) + 1) % 1;
      if (sampleArcAtFrac(gd, t, _samplePos, _sampleTan)) {
        ch.position.copy(_samplePos);
        orientChevron(ch, _sampleTan, s);
      }
      ch.scale.setScalar(baseScale);
    } else {
      const u = (((baseT + bFlowTime * speed * s) % 1) + 1) % 1;
      const t = 0.06 + u * 0.88;
      const fade = Math.min(
        THREE.MathUtils.smoothstep(u, 0.0, 0.12),
        THREE.MathUtils.smoothstep(1.0 - u, 0.0, 0.12)
      );
      if (sampleArcAtFrac(gd, t, _samplePos, _sampleTan)) {
        ch.position.copy(_samplePos);
        orientChevron(ch, _sampleTan, s);
      }
      ch.scale.setScalar(baseScale * (0.35 + 0.65 * fade));
    }
  }
}

function makeChevronAtArc(geoData, tTarget, chevGeo, mat, scale = 1.0, dir = 1) {
  const { pts, tangents, arc, totalArc } = geoData;
  const targetLen = THREE.MathUtils.clamp(tTarget, 0, 1) * totalArc;
  let idx = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    if (arc[i] <= targetLen) idx = i;
  }
  const m = new THREE.Mesh(chevGeo, mat);
  m.position.copy(pts[idx]);
  orientChevron(m, tangents[idx], dir);
  m.scale.setScalar(scale);
  m.renderOrder = 6;
  m.userData.baseTangent = tangents[idx].clone();
  m.userData.geoData = geoData;
  m.userData.baseT = tTarget;
  m.userData.baseScale = scale;
  return m;
}

function makeChevronAtNearest(pts, tangents, pred, chevGeo, mat, scale = 1.0, filterFn = null, dir = 1, geoData = null) {
  let bestIdx = -1;
  let bestScore = Infinity;
  for (let i = 0; i < pts.length; i++) {
    if (filterFn && !filterFn(pts[i], tangents[i], i)) continue;
    const sc = pred(pts[i], tangents[i], i);
    if (sc < bestScore) {
      bestScore = sc;
      bestIdx = i;
    }
  }
  if (bestIdx < 0) return null;
  const m = new THREE.Mesh(chevGeo, mat);
  m.position.copy(pts[bestIdx]);
  orientChevron(m, tangents[bestIdx], dir);
  m.scale.setScalar(scale);
  m.renderOrder = 6;
  m.userData.baseTangent = tangents[bestIdx].clone();
  m.userData.baseScale = scale;
  if (geoData && geoData.arc && geoData.totalArc > 0) {
    m.userData.geoData = geoData;
    m.userData.baseT = THREE.MathUtils.clamp(geoData.arc[Math.min(bestIdx, geoData.arc.length - 1)] / geoData.totalArc, 0, 1);
  }
  return m;
}

function applyPulseToMaterials(materials, flowTime, animate, speed = 0.58, baseAmps = null) {
  for (let i = 0; i < materials.length; i++) {
    const m = materials[i];
    if (!m || !m.uniforms) continue;
    if (animate) {
      m.uniforms.uPhase.value = flowTime * speed + i * 0.11;
      m.uniforms.uPulseAmp.value = baseAmps ? baseAmps[i] : 0.72;
    } else {
      m.uniforms.uPulseAmp.value = 0.0;
    }
  }
}

// ===========================================================================
// 1. S1 STRAIGHT WIRE (1/r non-uniform concentric rings + radial glow disc)
// ===========================================================================
export function createStraightWireField() {
  const group = new THREE.Group();
  group.name = 's1StraightFieldViz';

  const glowDisc = createRadialGlowDisc(3.04, 3.04, 'rgba(34,211,238,0.28)', 'rgba(34,211,238,0.11)');
  glowDisc.rotation.x = -Math.PI / 2;
  glowDisc.position.y = 0.026;
  glowDisc.renderOrder = 2;
  group.add(glowDisc);

  const ringSpecs = [
    { r: 0.25, s: 1.0, nChev: 2 },
    { r: 0.41, s: 0.72, nChev: 3 },
    { r: 0.63, s: 0.48, nChev: 4 },
    { r: 0.95, s: 0.28, nChev: 4 },
    { r: 1.36, s: 0.14, nChev: 4 },
  ];
  const chevGeo = createDartChevronGeo(0.036, 0.118);
  const materials = [];
  const baseAmps = [];
  const chevrons = [];
  const ringMeshes = [];

  ringSpecs.forEach((sp, idx) => {
    const segs = 72;
    const pts = [];
    const strengths = [];
    // CCW viewed from +Y: (r cos t, 0.045, -r sin t) -> tangent at t=0 is (0,0,-1)
    for (let i = 0; i < segs; i++) {
      const t = (i / segs) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(t) * sp.r, 0.045, -Math.sin(t) * sp.r));
      strengths.push(sp.s);
    }
    const geo = buildStreamlineTube(pts, strengths, { rMin: 0.0085, rMax: 0.019, radialSegs: 10, closed: true });
    const mat = createFluxShaderMaterial({
      alphaMin: 0.24,
      alphaMax: 0.94,
      planeWeight: 1.0,
      pulseFreq: 3.0,
      pulseAmp: 0.46,
      phase: idx * 0.14,
    });
    materials.push(mat);
    baseAmps.push(0.72);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = 4;
    group.add(mesh);
    ringMeshes.push(mesh);

    const cMat = new THREE.MeshBasicMaterial({
      color: sp.s > 0.5 ? FLUX_COLORS.B_ARROW : FLUX_COLORS.B,
      transparent: true,
      opacity: 0.52 + 0.44 * sp.s,
      toneMapped: false,
    });
    const cScale = 0.72 + 0.36 * sp.s;
    for (let k = 0; k < sp.nChev; k++) {
      const tf = (k + idx * 0.18) / sp.nChev;
      const cm = makeChevronAtArc(geo.userData, tf % 1, chevGeo, cMat, cScale, 1);
      group.add(cm);
      chevrons.push(cm);
    }
  });

  let curSign = 1;
  return {
    group,
    ringMeshes,
    chevrons,
    materials,
    setDirection(sign) {
      const s = sign >= 0 ? 1 : -1;
      if (s === curSign) return;
      curSign = s;
      for (const m of materials) m.uniforms.uFlowDir.value = s;
      for (const ch of chevrons) orientChevron(ch, ch.userData.baseTangent, s);
    },
    updatePulse(bFlowTime, animate) {
      applyPulseToMaterials(materials, bFlowTime, animate, 0.58, baseAmps);
      glideChevrons(chevrons, bFlowTime, animate, curSign, 0.22);
    },
    dispose() {
      disposeGroupGeometries(group);
    },
  };
}

// ===========================================================================
// 2. S1 & S1-SOLENOID AXISYMMETRIC BIOT-SAVART INTEGRATOR
// ===========================================================================
const COS6 = Float64Array.from({ length: 6 }, (_, k) => Math.cos(((k + 0.5) / 6) * Math.PI));
const COS12 = Float64Array.from({ length: 12 }, (_, k) => Math.cos(((k + 0.5) / 12) * Math.PI));

function evalCoaxialLoopsB(x, rho, L, R, M = 28, cosTable = COS6, eps2 = 0.0025) {
  let Bx = 0;
  let Br = 0;
  const K = cosTable.length;
  const rr = rho * rho + R * R + eps2;
  const twoRr = 2 * R * rho;
  const R2 = R * R;
  for (let m = 0; m < M; m++) {
    const xm = M === 1 ? 0 : -L * 0.5 + ((m + 0.5) * L) / M;
    const dx = x - xm;
    const base = dx * dx + rr;
    for (let k = 0; k < K; k++) {
      const cp = cosTable[k];
      const d2 = base - twoRr * cp;
      const invD3 = 1 / (d2 * Math.sqrt(d2));
      Bx += (R2 - R * rho * cp) * invD3;
      Br += R * cp * dx * invD3;
    }
  }
  return { Bx, Br, Bmag: Math.hypot(Bx, Br) };
}

function rk4StepAxisym(x, rho, ds, dir, evalFn) {
  const vel = (px, pr) => {
    const f = evalFn(px, Math.abs(pr));
    const sgnR = pr >= 0 ? 1 : -1;
    const inv = f.Bmag > 1e-8 ? dir / f.Bmag : 0;
    return [f.Bx * inv, f.Br * sgnR * inv];
  };
  const [k1x, k1r] = vel(x, rho);
  const [k2x, k2r] = vel(x + 0.5 * ds * k1x, rho + 0.5 * ds * k1r);
  const [k3x, k3r] = vel(x + 0.5 * ds * k2x, rho + 0.5 * ds * k2r);
  const [k4x, k4r] = vel(x + ds * k3x, rho + ds * k3r);
  return [
    x + (ds / 6) * (k1x + 2 * k2x + 2 * k3x + k4x),
    rho + (ds / 6) * (k1r + 2 * k2r + 2 * k3r + k4r),
  ];
}

// ===========================================================================
// 3. S1 CIRCULAR COIL (Biot-Savart dipole closed loops threading the ring)
// ===========================================================================
export function createCircularCoilField(coilRadius = 0.85) {
  const group = new THREE.Group();
  group.name = 's1CircularCoilFieldViz';
  const R = coilRadius;
  const evalFn = (z, r) => evalCoaxialLoopsB(z, r, 0, R, 1, COS12, 0.004);
  const BRef = evalFn(0, 0).Bmag;

  const traceHalfCoil = (rho0, maxSteps = 900) => {
    let z = 0;
    let r = rho0;
    const pts = [[z, r]];
    let closed = false;
    for (let i = 0; i < maxSteps; i++) {
      const [nz, nr] = rk4StepAxisym(z, r, 0.025, 1, evalFn);
      if (nz <= 0 && nr > R + 0.05 && i > 10) {
        const t = z / (z - nz);
        pts.push([0, r + t * (nr - r)]);
        closed = true;
        break;
      }
      if (nr > 4.2 || Math.abs(nz) > 4.2) break;
      z = nz;
      r = nr;
      pts.push([z, r]);
    }
    return { pts, closed };
  };

  const mapCoilZR = (z, r) => {
    const r0 = 1.05;
    const sr = 0.34;
    const rr = r <= r0 ? r : r0 + sr * Math.log(1 + (r - r0) / sr);
    const z0 = 0.72;
    const sz = 0.42;
    const az = Math.abs(z);
    const zz = az <= z0 ? z : Math.sign(z) * (z0 + sz * Math.log(1 + (az - z0) / sz));
    return [zz, rr];
  };

  const buildCoilLoop3D = (halfPts, phi) => {
    const full = [];
    for (let i = halfPts.length - 1; i > 0; i--) full.push([-halfPts[i][0], halfPts[i][1]]);
    for (let i = 0; i < halfPts.length - 1; i++) full.push([halfPts[i][0], halfPts[i][1]]);
    const cp = Math.cos(phi);
    const sp = Math.sin(phi);
    const pts = [];
    const strengths = [];
    for (const [z, r] of full) {
      const [cz, cr] = mapCoilZR(z, r);
      pts.push(new THREE.Vector3(cr * cp, cr * sp, cz));
      const bm = evalFn(z, r).Bmag;
      strengths.push(THREE.MathUtils.clamp(Math.log10(1 + (bm / BRef) * 6) / Math.log10(7), 0.14, 1.0));
    }
    return { pts, strengths };
  };

  const primaryMat = createFluxShaderMaterial({
    alphaMin: 0.32,
    alphaMax: 0.90,
    planeWeight: 1.0,
    pulseFreq: 4.0,
    pulseAmp: 0.50,
  });
  const depthMat = createFluxShaderMaterial({
    alphaMin: 0.20,
    alphaMax: 0.56,
    planeWeight: 0.44,
    pulseFreq: 4.0,
    pulseAmp: 0.35,
    phase: 0.35,
  });
  const chevGeo = createDartChevronGeo(0.032, 0.105);
  const cMatMain = new THREE.MeshBasicMaterial({ color: FLUX_COLORS.B_ARROW, transparent: true, opacity: 0.94, toneMapped: false });
  const cMatDepth = new THREE.MeshBasicMaterial({ color: FLUX_COLORS.B_DEPTH, transparent: true, opacity: 0.50, toneMapped: false });
  const chevrons = [];

  const seeds = [0.64, 0.45].map((rho0) => traceHalfCoil(rho0)).filter((s) => s.closed);
  // Primary vertical plane (top/bottom in Y-Z plane)
  seeds.forEach((seed, sIdx) => {
    for (const phi of [Math.PI * 0.5, -Math.PI * 0.5]) {
      const { pts, strengths } = buildCoilLoop3D(seed.pts, phi);
      const geo = buildStreamlineTube(pts, strengths, { rMin: 0.0085, rMax: 0.017, radialSegs: 10, closed: true });
      const mesh = new THREE.Mesh(geo, primaryMat);
      mesh.renderOrder = 4;
      group.add(mesh);

      const cIn = makeChevronAtNearest(
        pts, geo.userData.tangents,
        (p) => Math.abs(p.z),
        chevGeo, cMatMain, 0.92,
        (p, t) => Math.hypot(p.x, p.y) < R && t.z > 0.5,
        1,
        geo.userData
      );
      const cOut = makeChevronAtNearest(
        pts, geo.userData.tangents,
        (p) => Math.abs(p.z),
        chevGeo, cMatMain, 0.88 - sIdx * 0.08,
        (p, t) => Math.hypot(p.x, p.y) > R && t.z < -0.5,
        1,
        geo.userData
      );
      if (cIn) { group.add(cIn); chevrons.push(cIn); }
      if (cOut) { group.add(cOut); chevrons.push(cOut); }
    }
  });

  // Secondary tilted depth planes (left/right horizontal X-Z plane)
  if (seeds[0]) {
    for (const phi of [0, Math.PI]) {
      const { pts, strengths } = buildCoilLoop3D(seeds[0].pts, phi);
      const geo = buildStreamlineTube(pts, strengths, { rMin: 0.0075, rMax: 0.013, radialSegs: 8, closed: true });
      const mesh = new THREE.Mesh(geo, depthMat);
      mesh.renderOrder = 2;
      group.add(mesh);
      const cOut = makeChevronAtNearest(
        pts, geo.userData.tangents,
        (p) => Math.abs(p.z),
        chevGeo, cMatDepth, 0.78,
        (p, t) => Math.hypot(p.x, p.y) > R && t.z < -0.5,
        1,
        geo.userData
      );
      if (cOut) { group.add(cOut); chevrons.push(cOut); }
    }
  }

  // Central straight axis line (+Z for I > 0)
  const axisPts = [];
  const axisStr = [];
  for (let i = 0; i <= 60; i++) {
    const z = -1.42 + (2.84 * i) / 60;
    axisPts.push(new THREE.Vector3(0, 0, z));
    const bm = evalFn(z, 0).Bmag;
    axisStr.push(THREE.MathUtils.clamp(Math.log10(1 + (bm / BRef) * 6) / Math.log10(7), 0.16, 1.0));
  }
  const axisGeo = buildStreamlineTube(axisPts, axisStr, { rMin: 0.010, rMax: 0.020, radialSegs: 10, closed: false });
  const axisMesh = new THREE.Mesh(axisGeo, primaryMat);
  axisMesh.renderOrder = 5;
  group.add(axisMesh);
  for (const tf of [0.24, 0.50, 0.76]) {
    const cm = makeChevronAtArc(axisGeo.userData, tf, chevGeo, cMatMain, 1.02, 1);
    group.add(cm);
    chevrons.push(cm);
  }

  let curSign = 1;
  const materials = [primaryMat, depthMat];
  const baseAmps = [0.72, 0.52];
  return {
    group,
    materials,
    setDirection(sign) {
      const s = sign >= 0 ? 1 : -1;
      if (s === curSign) return;
      curSign = s;
      for (const m of materials) m.uniforms.uFlowDir.value = s;
      for (const ch of chevrons) orientChevron(ch, ch.userData.baseTangent, s);
    },
    updatePulse(bFlowTime, animate) {
      applyPulseToMaterials(materials, bFlowTime, animate, 0.56, baseAmps);
      glideChevrons(chevrons, bFlowTime, animate, curSign, 0.20);
    },
    dispose() {
      disposeGroupGeometries(group);
    },
  };
}

// ===========================================================================
// 4. S1 SOLENOID (64-ring Biot-Savart RK4, mouth-exiting, rear -Z depth only)
// ===========================================================================
export function createSolenoidFieldController() {
  const group = new THREE.Group();
  group.name = 's1SolenoidFieldViz';

  const chevGeo = createDartChevronGeo(0.033, 0.112);
  const sharedGeos = new Set([chevGeo]);

  const primaryMat = createFluxShaderMaterial({
    alphaMin: 0.34,
    alphaMax: 0.92,
    planeWeight: 1.0,
    pulseFreq: 5.0,
    pulseAmp: 0.52,
  });
  const depthMat = createFluxShaderMaterial({
    alphaMin: 0.18,
    alphaMax: 0.50,
    planeWeight: 0.38,
    pulseFreq: 4.0,
    pulseAmp: 0.35,
    phase: 0.42,
  });
  const chevMatPrimary = new THREE.MeshBasicMaterial({ color: FLUX_COLORS.B_ARROW, transparent: true, opacity: 0.96, toneMapped: false });
  const chevMatOuter = new THREE.MeshBasicMaterial({ color: FLUX_COLORS.B, transparent: true, opacity: 0.92, toneMapped: false });
  const chevMatDepth = new THREE.MeshBasicMaterial({ color: FLUX_COLORS.B_DEPTH, transparent: true, opacity: 0.45, toneMapped: false });

  let lenCacheKey = '';
  let curSign = 1;
  let primaryPairObjs = []; // 3 tiers: [[topGrp, botGrp], ...]
  let depthPairObjs = [];   // 2 tiers: [[b1, b2], ...]
  let openFlareObjs = [];   // 2 open flaring pole lines
  let axisObj = null;
  let allChevrons = [];

  const compressXR = (x, r, halfLen) => {
    const r0 = 0.46;
    const sr = 0.34;
    const rr = r <= r0 ? r : r0 + sr * Math.log(1 + (r - r0) / sr);
    const x0 = halfLen;
    const sx = 0.72;
    const ax = Math.abs(x);
    const xx = ax <= x0 ? x : Math.sign(x) * (x0 + sx * Math.log(1 + (ax - x0) / sx));
    return [xx, rr];
  };

  const rebuild = (lenScene) => {
    const key = lenScene.toFixed(2);
    if (key === lenCacheKey) return;
    lenCacheKey = key;

    clearAndDisposeGroup(group, sharedGeos);
    primaryPairObjs = [];
    depthPairObjs = [];
    openFlareObjs = [];
    axisObj = null;
    allChevrons = [];

    const halfL = lenScene * 0.5;
    const L_eff = lenScene * 1.10;
    const R_eff = 0.42;
    const evalFn = (x, r) => evalCoaxialLoopsB(x, r, L_eff, R_eff, 28, COS6, 0.0025);
    const BRef = evalFn(0, 0).Bmag;

    const traceHalf = (rho0) => {
      let x = 0;
      let r = rho0;
      const pts = [[x, r]];
      let closed = false;
      for (let i = 0; i < 1100; i++) {
        const [nx, nr] = rk4StepAxisym(x, r, 0.032, 1, evalFn);
        if (nx <= 0 && nr > 0.50 && i > 10) {
          const t = x / (x - nx);
          pts.push([0, r + t * (nr - r)]);
          closed = true;
          break;
        }
        if (nr > 7.5 || Math.abs(nx) > 7.5) break;
        x = nx;
        r = nr;
        pts.push([x, r]);
      }
      return { pts, closed };
    };

    const buildLoop3D = (halfPts, phi) => {
      const full = [];
      for (let i = halfPts.length - 1; i > 0; i--) full.push([-halfPts[i][0], halfPts[i][1]]);
      for (let i = 0; i < halfPts.length - 1; i++) full.push([halfPts[i][0], halfPts[i][1]]);
      const cp = Math.cos(phi);
      const sp = Math.sin(phi);
      const pts = [];
      const strengths = [];
      for (const [x, r] of full) {
        const [cx, cr] = compressXR(x, r, halfL);
        pts.push(new THREE.Vector3(cx, cr * cp, cr * sp));
        const bm = evalFn(x, r).Bmag;
        strengths.push(THREE.MathUtils.clamp(Math.log10(1 + (bm / BRef) * 14) / Math.log10(15), 0.08, 1.0));
      }
      return { pts, strengths };
    };

    const buildLoopItem = (halfPts, phi, mat, isPrimary, sIdx) => {
      const item = new THREE.Group();
      const { pts, strengths } = buildLoop3D(halfPts, phi);
      const geo = buildStreamlineTube(pts, strengths, {
        rMin: isPrimary ? (sIdx === 2 ? 0.008 : 0.0095) : 0.007,
        rMax: isPrimary ? 0.017 : 0.012,
        radialSegs: isPrimary ? 10 : 8,
        closed: true,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.renderOrder = isPrimary ? 4 : 2;
      item.add(mesh);

      const { tangents } = geo.userData;
      const cOut = makeChevronAtNearest(
        pts, tangents,
        (p) => Math.abs(p.x),
        chevGeo, isPrimary ? chevMatOuter : chevMatDepth,
        isPrimary ? (1.02 - sIdx * 0.08) : 0.78,
        (p, t) => Math.hypot(p.y, p.z) > 0.56 && t.x < -0.5,
        curSign,
        geo.userData
      );
      if (cOut) { item.add(cOut); allChevrons.push(cOut); }

      if (isPrimary) {
        if (sIdx >= 1) {
          const cExit = makeChevronAtNearest(
            pts, tangents,
            (p) => Math.abs(p.x - (halfL + 0.18)),
            chevGeo, chevMatOuter, 0.84,
            (p, t) => p.x > halfL * 0.96 && Math.hypot(p.y, p.z) > 0.34 && t.y * (phi === 0 ? 1 : -1) > 0.15,
            curSign,
            geo.userData
          );
          const cEntry = makeChevronAtNearest(
            pts, tangents,
            (p) => Math.abs(p.x + (halfL + 0.18)),
            chevGeo, chevMatOuter, 0.84,
            (p, t) => p.x < -halfL * 0.96 && Math.hypot(p.y, p.z) > 0.34 && t.y * (phi === 0 ? 1 : -1) < -0.15,
            curSign,
            geo.userData
          );
          if (cExit) { item.add(cExit); allChevrons.push(cExit); }
          if (cEntry) { item.add(cEntry); allChevrons.push(cEntry); }
        }
        const xStag = (sIdx - 1) * (lenScene * 0.19);
        const cIn = makeChevronAtNearest(
          pts, tangents,
          (p) => Math.abs(p.x - xStag),
          chevGeo, chevMatPrimary, 0.90,
          (p, t) => Math.hypot(p.y, p.z) < 0.44 && t.x > 0.65,
          curSign,
          geo.userData
        );
        if (cIn) { item.add(cIn); allChevrons.push(cIn); }
      }
      group.add(item);
      return item;
    };

    const primarySeeds = [0.33, 0.28, 0.23].map((r0) => traceHalf(r0)).filter((s) => s.closed);
    primarySeeds.forEach((seed, sIdx) => {
      primaryPairObjs.push([
        buildLoopItem(seed.pts, 0, primaryMat, true, sIdx),
        buildLoopItem(seed.pts, Math.PI, primaryMat, true, sIdx),
      ]);
    });

    // Rear -Z tilted depth planes strictly behind coil (never cross front +Z right-hand wrist!)
    const depthSeeds = [0.33, 0.28].map((r0) => traceHalf(r0)).filter((s) => s.closed);
    depthSeeds.forEach((seed, sIdx) => {
      depthPairObjs.push([
        buildLoopItem(seed.pts, -Math.PI * 0.68, depthMat, false, sIdx),
        buildLoopItem(seed.pts, -Math.PI * 0.32, depthMat, false, sIdx),
      ]);
    });

    // Central straight axis line
    const axisSpan = halfL + 0.88;
    const axisPts = [];
    const axisStr = [];
    for (let i = 0; i <= 80; i++) {
      const x = -axisSpan + (axisSpan * 2 * i) / 80;
      axisPts.push(new THREE.Vector3(x, 0, 0));
      const bm = evalFn(x, 0).Bmag;
      axisStr.push(THREE.MathUtils.clamp(Math.log10(1 + (bm / BRef) * 14) / Math.log10(15), 0.14, 1.0));
    }
    axisObj = new THREE.Group();
    const axisGeo = buildStreamlineTube(axisPts, axisStr, { rMin: 0.010, rMax: 0.018, radialSegs: 10, closed: false });
    const axisMesh = new THREE.Mesh(axisGeo, primaryMat);
    axisMesh.renderOrder = 5;
    axisObj.add(axisMesh);
    for (const tx of [0.20, 0.50, 0.80]) {
      const cm = makeChevronAtArc(axisGeo.userData, tx, chevGeo, chevMatPrimary, 0.94, curSign);
      axisObj.add(cm);
      allChevrons.push(cm);
    }
    group.add(axisObj);

    // 2 open flaring pole lines
    for (const phi of [0, Math.PI]) {
      const fwd = [[0, 0.13]];
      let x = 0;
      let r = 0.13;
      const maxX = halfL + 0.88;
      for (let i = 0; i < 600; i++) {
        const [nx, nr] = rk4StepAxisym(x, r, 0.028, 1, evalFn);
        x = nx;
        r = nr;
        const [cx, cr] = compressXR(x, r, halfL);
        if (Math.abs(cx) > maxX || cr > 1.36) break;
        fwd.push([x, r]);
      }
      const full = [];
      for (let i = fwd.length - 1; i > 0; i--) full.push([-fwd[i][0], fwd[i][1]]);
      for (let i = 0; i < fwd.length; i++) full.push(fwd[i]);
      const cp = Math.cos(phi);
      const sp = Math.sin(phi);
      const pts = [];
      const strengths = [];
      for (const [px, pr] of full) {
        const [cx, cr] = compressXR(px, pr, halfL);
        pts.push(new THREE.Vector3(cx, cr * cp, cr * sp));
        const bm = evalFn(px, pr).Bmag;
        strengths.push(THREE.MathUtils.clamp(Math.log10(1 + (bm / BRef) * 14) / Math.log10(15), 0.08, 1.0));
      }
      const item = new THREE.Group();
      const og = buildStreamlineTube(pts, strengths, { rMin: 0.008, rMax: 0.016, radialSegs: 10, closed: false });
      const om = new THREE.Mesh(og, primaryMat);
      om.renderOrder = 4;
      item.add(om);
      const c1 = makeChevronAtArc(og.userData, 0.16, chevGeo, chevMatOuter, 0.80, curSign);
      const c2 = makeChevronAtArc(og.userData, 0.84, chevGeo, chevMatOuter, 0.80, curSign);
      item.add(c1, c2);
      allChevrons.push(c1, c2);
      group.add(item);
      openFlareObjs.push(item);
    }
  };

  const sync = ({ sign = 1, softIron = false, activePrimaryPairs = 3, showOpen = true, showB = true }) => {
    const s = sign >= 0 ? 1 : -1;
    group.visible = showB;
    if (s !== curSign) {
      curSign = s;
      primaryMat.uniforms.uFlowDir.value = s;
      depthMat.uniforms.uFlowDir.value = s;
      for (const ch of allChevrons) orientChevron(ch, ch.userData.baseTangent, s);
    }

    primaryMat.uniforms.uAlphaMin.value = softIron ? 0.34 : 0.18;
    primaryMat.uniforms.uAlphaMax.value = softIron ? 0.92 : 0.62;
    depthMat.uniforms.uAlphaMin.value = softIron ? 0.18 : 0.08;
    depthMat.uniforms.uAlphaMax.value = softIron ? 0.50 : 0.28;
    chevMatPrimary.opacity = softIron ? 0.96 : 0.66;
    chevMatOuter.opacity = softIron ? 0.92 : 0.56;
    chevMatDepth.opacity = softIron ? 0.45 : 0.22;

    primaryPairObjs.forEach(([t, b], idx) => {
      const vis = showB && idx < activePrimaryPairs;
      t.visible = vis;
      b.visible = vis;
    });
    const showDepthCount = softIron ? Math.min(2, activePrimaryPairs) : (activePrimaryPairs >= 2 ? 1 : 0);
    depthPairObjs.forEach(([b1, b2], idx) => {
      const vis = showB && idx < showDepthCount;
      b1.visible = vis;
      b2.visible = vis;
    });
    openFlareObjs.forEach((f) => { f.visible = showB && showOpen; });
    if (axisObj) axisObj.visible = showB;
  };

  const materials = [primaryMat, depthMat];
  let curSoftIron = false;
  return {
    group,
    materials,
    rebuild,
    sync(opts) {
      curSoftIron = Boolean(opts.softIron);
      sync(opts);
    },
    updatePulse(bFlowTime, animate) {
      const amps = curSoftIron ? [0.78, 0.52] : [0.55, 0.34];
      applyPulseToMaterials(materials, bFlowTime, animate, curSoftIron ? 0.62 : 0.48, amps);
      glideChevrons(allChevrons, bFlowTime, animate, curSign, curSoftIron ? 0.20 : 0.15);
    },
    dispose() {
      clearAndDisposeGroup(group);
      chevGeo.dispose();
    },
  };
}

// ===========================================================================
// 5. S2 SINGLE WIRE UNIFORM EXTERNAL B FIELD
// ===========================================================================
export function createSingleWireUniformField() {
  const group = new THREE.Group();
  group.name = 's2SingleUniformFieldViz';
  const mat = createFluxShaderMaterial({ alphaMin: 0.28, alphaMax: 0.78, pulseFreq: 3.0, pulseAmp: 0.70 });
  const chevGeo = createConeChevronGeo(0.025, 0.095);
  const cMat = new THREE.MeshBasicMaterial({ color: FLUX_COLORS.B_ARROW, transparent: true, opacity: 0.88, toneMapped: false });

  const lines = [];
  const chevrons = [];
  for (const [idx, z] of [-0.55, 0, 0.55].entries()) {
    const lg = new THREE.Group();
    const pts = [];
    const strengths = [];
    for (let i = 0; i <= 24; i++) {
      const x = -0.86 + (1.72 * i) / 24;
      pts.push(new THREE.Vector3(x, 0.08, z));
      strengths.push(0.68);
    }
    const geo = buildStreamlineTube(pts, strengths, { rMin: 0.009, rMax: 0.015, radialSegs: 8, closed: false, edgeFade: 0.09 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = 3;
    lg.add(mesh);
    const tList = idx === 1 ? [0.28, 0.72] : [0.34, 0.66];
    for (const tf of tList) {
      const cm = makeChevronAtArc(geo.userData, tf, chevGeo, cMat, 0.92, 1);
      lg.add(cm);
      chevrons.push(cm);
    }
    group.add(lg);
    lines.push(lg);
  }

  return {
    group,
    lines,
    chevrons,
    materials: [mat],
    setDirection(dirSign) {
      group.rotation.y = dirSign < 0 ? Math.PI : 0;
    },
    updatePulse(bFlowTime, animate) {
      applyPulseToMaterials([mat], bFlowTime, animate, 0.56, [0.70]);
      glideChevrons(chevrons, bFlowTime, animate, 1, 0.30);
    },
    dispose() {
      disposeGroupGeometries(group);
    },
  };
}

// ===========================================================================
// 6. S2 CATAPULT FIELD OVERLAY (Strength-graded RK2 streamlines + N->S cones)
// ===========================================================================
export function createCatapultSharedAssets() {
  return {
    fluxMat: createFluxShaderMaterial({ alphaMin: 0.22, alphaMax: 0.94, pulseFreq: 3.0, pulseAmp: 0.72 }),
    chevGeo: createConeChevronGeo(0.024, 0.095),
    pocket: createRadialGlowDisc(1.72, 0.54, 'rgba(34,211,238,0.24)', 'rgba(14,165,233,0.08)'),
    chevrons: [],
  };
}

export function updateCatapultPulse(shared, bFlowTime, animate) {
  if (!shared || !shared.fluxMat) return;
  if (animate) {
    shared.fluxMat.uniforms.uPhase.value = bFlowTime * 0.58;
    shared.fluxMat.uniforms.uPulseAmp.value = 0.72;
  } else {
    shared.fluxMat.uniforms.uPulseAmp.value = 0.0;
  }
  if (shared.chevrons && shared.chevrons.length > 0) {
    glideChevrons(shared.chevrons, bFlowTime, animate, 1, 0.28);
  }
}

export function updateCatapultFieldGroup(linesGroup, shared, bVis, kVis) {
  const sharedGeos = new Set([shared.chevGeo]);
  clearAndDisposeGroup(linesGroup, sharedGeos);
  shared.chevrons = [];

  const bSign = bVis >= 0 ? 1 : -1;
  const netSign = Math.sign(bVis * kVis) || 1; // +1 = dense below (force UP), -1 = dense above (force DOWN)
  shared.pocket.position.set(0, netSign > 0 ? -0.22 : 0.26, -0.08);
  shared.pocket.visible = true;

  const baseSeeds = [-0.25, -0.19, -0.13, -0.07, -0.01, 0.06, 0.14, 0.23, 0.34, 0.46];
  const ySeeds = netSign > 0 ? baseSeeds : baseSeeds.map((y) => -y + 0.08);
  const xMin = -0.88;
  const xMax = 0.88;
  const ds = 0.036;

  ySeeds.forEach((sy, idx) => {
    let x = bSign > 0 ? xMin : xMax;
    let y = sy;
    const pts = [new THREE.Vector3(x, y, 0)];
    const bVals = [computeCatapultField({ B_vis: bVis, k_vis: kVis, x, y, minR: 0.07 }).Bmag];
    for (let step = 0; step < 110; step++) {
      const f1 = computeCatapultField({ B_vis: bVis, k_vis: kVis, x, y, minR: 0.07 });
      if (f1.Bmag < 0.015) break;
      const mx = x + (f1.Bx / f1.Bmag) * ds * 0.5;
      const my = y + (f1.By / f1.Bmag) * ds * 0.5;
      const f2 = computeCatapultField({ B_vis: bVis, k_vis: kVis, x: mx, y: my, minR: 0.07 });
      if (f2.Bmag < 0.015) break;
      x += (f2.Bx / f2.Bmag) * ds;
      y += (f2.By / f2.Bmag) * ds;
      if (y < -0.425 || y > 0.66 || (bSign > 0 ? x < xMin - 0.02 : x > xMax + 0.02)) break;
      if (Math.hypot(x, y) < 0.085) break;
      const cx = Math.max(xMin, Math.min(xMax, x));
      pts.push(new THREE.Vector3(cx, y, 0));
      bVals.push(f2.Bmag);
      if (bSign > 0 ? x >= xMax : x <= xMin) break;
    }
    const lastX = pts[pts.length - 1].x;
    if (pts.length < 4 || (bSign > 0 ? lastX <= 0.72 : lastX >= -0.72)) return;

    const strengths = bVals.map((bm) => {
      const norm = THREE.MathUtils.clamp((bm - 0.52) / 1.55, 0.05, 1.0);
      return Math.pow(norm, 1.25);
    });
    const geo = buildStreamlineTube(pts, strengths, { rMin: 0.007, rMax: 0.0175, radialSegs: 10, closed: false, edgeFade: 0.08 });
    const mesh = new THREE.Mesh(geo, shared.fluxMat);
    mesh.renderOrder = 4;
    linesGroup.add(mesh);

    const tL = idx % 2 === 0 ? 0.22 : 0.32;
    const tR = idx % 2 === 0 ? 0.78 : 0.68;
    const sL = strengths[Math.min(strengths.length - 1, Math.floor(strengths.length * tL))];
    const sR = strengths[Math.min(strengths.length - 1, Math.floor(strengths.length * tR))];
    const cMatL = new THREE.MeshBasicMaterial({
      color: FLUX_COLORS.B_ARROW, transparent: true, opacity: 0.48 + 0.48 * sL, toneMapped: false,
    });
    const cMatR = new THREE.MeshBasicMaterial({
      color: FLUX_COLORS.B_ARROW, transparent: true, opacity: 0.48 + 0.48 * sR, toneMapped: false,
    });
    const cScale = 0.85 + 0.16 * (netSign * sy < 0 ? 1 : 0);
    const mL = makeChevronAtArc(geo.userData, tL, shared.chevGeo, cMatL, cScale, 1);
    const mR = makeChevronAtArc(geo.userData, tR, shared.chevGeo, cMatR, cScale, 1);
    mL.userData.ownsMat = true;
    mR.userData.ownsMat = true;
    linesGroup.add(mL, mR);
    shared.chevrons.push(mL, mR);
  });
}

// ===========================================================================
// 7. S2 PARALLEL WIRES COMPOSITE FIELD (Attract envelope vs Repel wall)
// ===========================================================================
export function createParallelWiresFieldController() {
  const group = new THREE.Group();
  group.name = 's2ParallelFieldViz';

  const chevGeo = createDartChevronGeo(0.030, 0.098);
  const sharedGeos = new Set([chevGeo]);
  const mainMat = createFluxShaderMaterial({ alphaMin: 0.26, alphaMax: 0.90, pulseFreq: 4.0, pulseAmp: 0.45 });
  const echoMat = createFluxShaderMaterial({ alphaMin: 0.14, alphaMax: 0.48, planeWeight: 0.34, pulseFreq: 4.0, pulseAmp: 0.30, phase: 0.32 });
  const highlightMat = createFluxShaderMaterial({ alphaMin: 0.56, alphaMax: 0.98, pulseFreq: 4.4, pulseAmp: 0.52 });
  const chevMatMain = new THREE.MeshBasicMaterial({ color: FLUX_COLORS.B_ARROW, transparent: true, opacity: 0.92, toneMapped: false });

  let cacheKey = '';
  let chevrons = [];

  const evalField = (x, z, half, I1, I2) => {
    const dx1 = x + half;
    const dx2 = x - half;
    const r1sq = Math.max(0.004, dx1 * dx1 + z * z);
    const r2sq = Math.max(0.004, dx2 * dx2 + z * z);
    // Wire along +Y -> CCW from +Y: tangent is (z, -dx) / r^2
    const Bx = (I1 * z) / r1sq + (I2 * z) / r2sq;
    const Bz = (-I1 * dx1) / r1sq - (I2 * dx2) / r2sq;
    return { Bx, Bz, Bmag: Math.hypot(Bx, Bz) };
  };

  const evalPsi = (x, z, half, w1, w2) => {
    const d1 = Math.max(1e-4, (x + half) * (x + half) + z * z);
    const d2 = Math.max(1e-4, (x - half) * (x - half) + z * z);
    return 0.5 * w1 * Math.log(d1) + 0.5 * w2 * Math.log(d2);
  };

  const traceLoop = (sx, sz, half, I1, I2, ds = 0.028, maxSteps = 440) => {
    let x = sx;
    let z = sz;
    const pts = [[x, z]];
    const bVals = [evalField(x, z, half, I1, I2).Bmag];
    let closed = false;
    for (let i = 0; i < maxSteps; i++) {
      const f1 = evalField(x, z, half, I1, I2);
      if (f1.Bmag < 0.02) break;
      const mx = x + (f1.Bx / f1.Bmag) * ds * 0.5;
      const mz = z + (f1.Bz / f1.Bmag) * ds * 0.5;
      const f2 = evalField(mx, mz, half, I1, I2);
      if (f2.Bmag < 0.02) break;
      x += (f2.Bx / f2.Bmag) * ds;
      z += (f2.Bz / f2.Bmag) * ds;
      if (Math.hypot(x, z) > 2.95) break;
      if (i > 18 && Math.hypot(x - sx, z - sz) < ds * 1.55) {
        closed = true;
        break;
      }
      pts.push([x, z]);
      bVals.push(f2.Bmag);
    }
    return { pts, bVals, closed };
  };

  const update = ({ half, I1, I2, sameDir, showB, viewMode = 'causal', targetWire = 2 }) => {
    const has1 = Math.abs(I1) > 0.05;
    const has2 = Math.abs(I2) > 0.05;
    const s1 = I1 >= 0 ? 1 : -1;
    const s2 = sameDir ? s1 : -s1;
    const isCausal = viewMode !== 'net';
    const srcWire = targetWire === 1 ? 2 : 1;
    const hasSrc = srcWire === 1 ? has1 : has2;
    const sSrc = srcWire === 1 ? s1 : s2;

    if (!showB || (isCausal ? !hasSrc : (!has1 && !has2))) {
      group.visible = false;
      if (isCausal && !hasSrc) {
        clearAndDisposeGroup(group, sharedGeos);
        chevrons = [];
        cacheKey = '';
      }
      return;
    }
    group.visible = true;

    const ratio = has1 ? Math.abs(I2) / Math.abs(I1) : 1.0;
    const key = isCausal
      ? `causal|${half.toFixed(2)}|${srcWire}|${sSrc}`
      : `net|${half.toFixed(2)}|${has1 ? s1 : 0}|${has2 ? s2 : 0}|${ratio.toFixed(1)}`;
    if (key === cacheKey) return;
    cacheKey = key;

    clearAndDisposeGroup(group, sharedGeos);
    chevrons = [];

    if (isCausal) {
      const xSrc = srcWire === 1 ? -half : half;
      const d = 2 * half;
      const addCircle = (radius, y, mat, { rMin, rMax, nChev = 0, strength = 0.72, renderOrder = 3, chevScale = 0.85 } = {}) => {
        const segs = 96;
        const pts3 = [];
        const strengths = [];
        for (let i = 0; i < segs; i++) {
          const a = (i / segs) * Math.PI * 2;
          // At a=0: (xSrc+r, 0), tangent = (0, -sSrc*r) => CCW from +Y when sSrc=+1
          pts3.push(new THREE.Vector3(xSrc + radius * Math.cos(a), y, -sSrc * radius * Math.sin(a)));
          strengths.push(strength);
        }
        const geo = buildStreamlineTube(pts3, strengths, { rMin, rMax, radialSegs: 10, closed: true });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.renderOrder = renderOrder;
        group.add(mesh);
        for (let k = 0; k < nChev; k++) {
          const cm = makeChevronAtArc(geo.userData, (k + 0.16) / nChev, chevGeo, chevMatMain, chevScale, 1);
          group.add(cm);
          chevrons.push(cm);
        }
      };

      // Inner context rings centered solely on source wire
      const rIn1 = Math.max(0.18, d * 0.28);
      const rIn2 = Math.max(0.32, d * 0.58);
      if (rIn1 < d - 0.14) addCircle(rIn1, 0.15, echoMat, { rMin: 0.007, rMax: 0.011, nChev: 2, strength: 0.62, renderOrder: 2, chevScale: 0.72 });
      if (rIn2 < d - 0.14 && rIn2 > rIn1 + 0.12) addCircle(rIn2, 0.15, echoMat, { rMin: 0.008, rMax: 0.012, nChev: 2, strength: 0.58, renderOrder: 2, chevScale: 0.76 });

      // HERO pass-through ring hitting exact target wire center (r = d)
      addCircle(d, 0.15, highlightMat, { rMin: 0.015, rMax: 0.023, nChev: 4, strength: 0.96, renderOrder: 5, chevScale: 1.05 });
      addCircle(d, 0.72, echoMat, { rMin: 0.007, rMax: 0.012, nChev: 0, strength: 0.54, renderOrder: 2 });
      addCircle(d, -0.46, echoMat, { rMin: 0.007, rMax: 0.012, nChev: 0, strength: 0.54, renderOrder: 2 });

      // Outer context ring beyond target wire when room permits
      const rOut = Math.min(2.45, d * 1.24);
      if (rOut > d + 0.16) {
        addCircle(rOut, 0.15, echoMat, { rMin: 0.006, rMax: 0.010, nChev: 2, strength: 0.42, renderOrder: 2, chevScale: 0.70 });
      }
      return;
    }

    const w1 = has1 ? s1 * 1.0 : 0;
    const w2 = has2 ? s2 * (has1 ? THREE.MathUtils.clamp(ratio, 0.25, 2.5) : 1.0) : 0;
    let seedSpecs;
    if (!has1 && has2) {
      seedSpecs = [
        { sx: half + 0.28, sz: 0 },
        { sx: half + 0.56, sz: 0 },
        { sx: half + 0.88, sz: 0 },
      ];
    } else if (has1 && !has2) {
      seedSpecs = [
        { sx: -half - 0.28, sz: 0 },
        { sx: -half - 0.56, sz: 0 },
        { sx: -half - 0.88, sz: 0 },
      ];
    } else if (sameDir) {
      const a1 = Math.abs(w1);
      const a2 = Math.abs(w2);
      const xSaddle = (half * (a1 - a2)) / (a1 + a2);
      const psiSaddle = evalPsi(xSaddle, 0, half, a1, a2);
      let sxOuter = -half - Math.max(0.24, half * 0.45);
      for (let guard = 0; guard < 60 && evalPsi(sxOuter, 0, half, a1, a2) <= psiSaddle + 0.08; guard++) {
        sxOuter -= 0.04;
      }
      seedSpecs = [
        { sx: -half + 0.44 * (xSaddle + half), sz: 0 },
        { sx: half - 0.44 * (half - xSaddle), sz: 0 },
        { sx: sxOuter, sz: 0 },
        { sx: sxOuter - 0.34, sz: 0 },
        { sx: sxOuter - 0.72, sz: 0 },
      ];
    } else {
      const outOff = Math.max(0.42, half * 0.62);
      seedSpecs = [
        { sx: -half + half * 0.34, sz: 0 },
        { sx: -half + half * 0.68, sz: 0 },
        { sx: -half - outOff, sz: 0 },
        { sx: half - half * 0.34, sz: 0 },
        { sx: half - half * 0.68, sz: 0 },
        { sx: half + outOff, sz: 0 },
      ];
    }

    const minDistSq = 0.075 * 0.075;
    const isTooCloseToAccepted = (tr, accepted) => {
      for (const prev of accepted) {
        for (let i = 0; i < tr.pts.length; i += 4) {
          const px = tr.pts[i][0];
          const pz = tr.pts[i][1];
          for (let j = 0; j < prev.pts.length; j += 4) {
            const dx = px - prev.pts[j][0];
            const dz = pz - prev.pts[j][1];
            if (dx * dx + dz * dz < minDistSq) return true;
          }
        }
        const sx = tr.pts[0][0];
        const sz = tr.pts[0][1];
        for (let j = 0; j < prev.pts.length; j += 4) {
          const dx = sx - prev.pts[j][0];
          const dz = sz - prev.pts[j][1];
          if (dx * dx + dz * dz < minDistSq) return true;
        }
      }
      return false;
    };

    const loops = [];
    for (const sp of seedSpecs) {
      if (Math.abs(sp.sx + half) < 0.09 || Math.abs(sp.sx - half) < 0.09) continue;
      const tr = traceLoop(sp.sx, sp.sz, half, w1, w2);
      if (tr.closed && tr.pts.length >= 16 && !isTooCloseToAccepted(tr, loops)) {
        loops.push(tr);
      }
    }

    const bMaxRef = Math.max(2.0, ...loops.flatMap((l) => l.bVals));
    const addPlane = (y, mat, withChevrons, rMin, rMax) => {
      loops.forEach((tr) => {
        const pts3 = tr.pts.map(([x, z]) => new THREE.Vector3(x, y, z));
        const strengths = tr.bVals.map((bm) => THREE.MathUtils.clamp(bm / (bMaxRef * 0.65), 0.14, 1.0));
        const geo = buildStreamlineTube(pts3, strengths, { rMin, rMax, radialSegs: 8, closed: true });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.renderOrder = withChevrons ? 4 : 2;
        group.add(mesh);
        if (withChevrons) {
          const nChev = geo.userData.totalArc > 4.0 ? 4 : 2;
          for (let k = 0; k < nChev; k++) {
            const cm = makeChevronAtArc(geo.userData, (k + 0.18) / nChev, chevGeo, chevMatMain, 0.88, 1);
            group.add(cm);
            chevrons.push(cm);
          }
        }
      });
    };

    addPlane(0.15, mainMat, true, 0.0085, 0.0175);
    addPlane(0.70, echoMat, false, 0.0065, 0.0115);
    addPlane(-0.46, echoMat, false, 0.0065, 0.0115);
  };

  return {
    group,
    materials: [mainMat, echoMat, highlightMat],
    update,
    updatePulse(bFlowTime, animate) {
      applyPulseToMaterials([mainMat, echoMat, highlightMat], bFlowTime, animate, 0.58, [0.72, 0.48, 0.92]);
      glideChevrons(chevrons, bFlowTime, animate, 1, 0.18);
    },
    dispose() {
      clearAndDisposeGroup(group);
      chevGeo.dispose();
    },
  };
}

// ===========================================================================
// 8. S2 MOVING CHARGE UNIFORM B FIELD (-Y into orbit plane)
// ===========================================================================
export function createChargeUniformField() {
  const group = new THREE.Group();
  group.name = 's2ChargeFieldViz';
  const mat = createFluxShaderMaterial({ alphaMin: 0.24, alphaMax: 0.72, pulseFreq: 2.5, pulseAmp: 0.70 });
  const chevGeo = createConeChevronGeo(0.022, 0.088);
  const cMat = new THREE.MeshBasicMaterial({ color: FLUX_COLORS.B_ARROW, transparent: true, opacity: 0.84, toneMapped: false });

  const streams = [];
  const chevrons = [];
  for (let ix = -1; ix <= 1; ix++) {
    for (let iz = -1; iz <= 1; iz++) {
      const sg = new THREE.Group();
      const x = ix * 0.72;
      const z = iz * 0.72;
      const pts = [];
      const strengths = [];
      for (let i = 0; i <= 18; i++) {
        const y = 0.86 - (1.72 * i) / 18;
        pts.push(new THREE.Vector3(x, y, z));
        strengths.push(ix === 0 && iz === 0 ? 0.82 : 0.56);
      }
      const geo = buildStreamlineTube(pts, strengths, { rMin: 0.008, rMax: 0.014, radialSegs: 8, closed: false, edgeFade: 0.14 });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.renderOrder = 3;
      sg.add(mesh);
      const c1 = makeChevronAtArc(geo.userData, 0.32, chevGeo, cMat, 0.88, 1);
      const c2 = makeChevronAtArc(geo.userData, 0.72, chevGeo, cMat, 0.88, 1);
      sg.add(c1, c2);
      chevrons.push(c1, c2);
      group.add(sg);
      streams.push(sg);
    }
  }

  return {
    group,
    streams,
    chevrons,
    materials: [mat],
    updatePulse(bFlowTime, animate) {
      applyPulseToMaterials([mat], bFlowTime, animate, 0.56, [0.70]);
      glideChevrons(chevrons, bFlowTime, animate, 1, 0.30);
    },
    dispose() {
      disposeGroupGeometries(group);
    },
  };
}

// ===========================================================================
// 9. S3 / S4 MACHINE AIR-GAP FLUX (Uniform flat-pole & Radial curved-pole)
// ===========================================================================
export function createMachineAirGapFields() {
  const uniformGroup = new THREE.Group();
  uniformGroup.name = 'machineUniformFieldViz';
  const radialGroup = new THREE.Group();
  radialGroup.name = 'machineRadialFieldViz';

  const chevGeo = createConeChevronGeo(0.022, 0.088);
  const uMat = createFluxShaderMaterial({ alphaMin: 0.24, alphaMax: 0.72, pulseFreq: 3.0, pulseAmp: 0.68 });
  const rGapMat = createFluxShaderMaterial({ alphaMin: 0.42, alphaMax: 0.88, pulseFreq: 2.0, pulseAmp: 0.74 });
  const rCoreMat = createFluxShaderMaterial({ alphaMin: 0.10, alphaMax: 0.26, planeWeight: 0.55, pulseFreq: 3.0, pulseAmp: 0.36 });
  const cMatGap = new THREE.MeshBasicMaterial({ color: FLUX_COLORS.B_ARROW, transparent: true, opacity: 0.90, toneMapped: false });
  const cMatU = new THREE.MeshBasicMaterial({ color: FLUX_COLORS.B_ARROW, transparent: true, opacity: 0.80, toneMapped: false });

  const chevrons = [];

  // Uniform field between flat poles (x in [-0.67, +0.67])
  for (const y of [-0.32, 0, 0.32]) {
    for (const z of [-0.44, 0.16]) {
      const pts = [];
      const strengths = [];
      for (let i = 0; i <= 20; i++) {
        const x = -0.67 + (1.34 * i) / 20;
        const inCore = Math.abs(x) < 0.46;
        pts.push(new THREE.Vector3(x, y, z));
        strengths.push(inCore ? 0.22 : 0.86);
      }
      const geo = buildStreamlineTube(pts, strengths, { rMin: 0.008, rMax: 0.015, radialSegs: 8, closed: false, edgeFade: 0.10 });
      const mesh = new THREE.Mesh(geo, uMat);
      mesh.renderOrder = 4;
      uniformGroup.add(mesh);
      for (const tf of [0.18, 0.82]) {
        const cm = makeChevronAtArc(geo.userData, tf, chevGeo, cMatU, 0.90, 1);
        uniformGroup.add(cm);
        chevrons.push(cm);
      }
    }
  }

  // Radial air-gap field (curved pole shoes -> air gap bright, interior core softly ghosted)
  const addSegment = (p0, p1, sVal, mat, withChev = false, cMat = cMatGap) => {
    const pts = [];
    const strengths = [];
    for (let i = 0; i <= 8; i++) {
      pts.push(new THREE.Vector3().lerpVectors(p0, p1, i / 8));
      strengths.push(sVal);
    }
    const geo = buildStreamlineTube(pts, strengths, { rMin: 0.009, rMax: 0.017, radialSegs: 8, closed: false, edgeFade: 0.08 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = withChev ? 5 : 2;
    radialGroup.add(mesh);
    if (withChev) {
      const cm = makeChevronAtArc(geo.userData, 0.52, chevGeo, cMat, 0.82, 1);
      radialGroup.add(cm);
      chevrons.push(cm);
    }
  };

  for (const z of [-0.40, 0.12]) {
    for (const angDeg of [-52, -35, -18, 0, 18, 35, 52]) {
      const a = (angDeg * Math.PI) / 180;
      const dx = Math.cos(a);
      const dy = Math.sin(a);
      const pNOut = new THREE.Vector3(-dx * 0.63, dy * 0.63, z);
      const pNIn = new THREE.Vector3(-dx * 0.49, dy * 0.49, z);
      const pSIn = new THREE.Vector3(dx * 0.49, dy * 0.49, z);
      const pSOut = new THREE.Vector3(dx * 0.63, dy * 0.63, z);
      const showChev = angDeg % 35 === 0 || angDeg === 0 || Math.abs(angDeg) === 52;
      addSegment(pNOut, pNIn, 0.94, rGapMat, showChev, cMatGap);
      addSegment(pNIn, pSIn, 0.20, rCoreMat, false);
      addSegment(pSIn, pSOut, 0.94, rGapMat, showChev, cMatGap);
    }
  }

  let curSign = 1;
  const materials = [uMat, rGapMat, rCoreMat];
  return {
    uniformGroup,
    radialGroup,
    materials,
    setDirection(sign) {
      const s = sign >= 0 ? 1 : -1;
      if (s === curSign) return;
      curSign = s;
      for (const m of materials) m.uniforms.uFlowDir.value = s;
      for (const ch of chevrons) orientChevron(ch, ch.userData.baseTangent, s);
    },
    updatePulse(bFlowTime, animate) {
      applyPulseToMaterials(materials, bFlowTime, animate, 0.54, [0.68, 0.74, 0.36]);
      glideChevrons(chevrons, bFlowTime, animate, curSign, 0.32);
    },
    dispose() {
      disposeGroupGeometries(uniformGroup);
      disposeGroupGeometries(radialGroup);
    },
  };
}

// ===========================================================================
// 10. S5 TRANSFORMER ALTERNATING MAIN FLUX Φ(t)
// ===========================================================================
export function createTransformerFluxController() {
  const group = new THREE.Group();
  group.name = 's5TransformerFluxViz';

  const chevGeo = createConeChevronGeo(0.025, 0.095);
  const frontMat = createFluxShaderMaterial({ alphaMin: 0.34, alphaMax: 0.88, pulseFreq: 4.0, pulseAmp: 0.74 });
  const backMat = createFluxShaderMaterial({ alphaMin: 0.18, alphaMax: 0.48, planeWeight: 0.42, pulseFreq: 4.0, pulseAmp: 0.50, phase: 0.25 });
  const chevMat = new THREE.MeshBasicMaterial({ color: FLUX_COLORS.B_ARROW, transparent: true, opacity: 0.90, toneMapped: false });

  const leakMat = createFluxShaderMaterial({
    colorCore: 0xc084fc,
    colorEdge: 0x38bdf8,
    alphaMin: 0.26,
    alphaMax: 0.78,
    pulseFreq: 3.4,
    pulseAmp: 0.58,
    phase: 0.15,
  });
  const leakChevMat = new THREE.MeshBasicMaterial({ color: 0xd8b4fe, transparent: true, opacity: 0.85, toneMapped: false });

  const makeRoundedRectPts = (hx, hy, r, z, stepsPerCorner = 10) => {
    const pts = [];
    const corners = [
      [hx - r, hy - r, 0, Math.PI * 0.5],
      [-hx + r, hy - r, Math.PI * 0.5, Math.PI],
      [-hx + r, -hy + r, Math.PI, Math.PI * 1.5],
      [hx - r, -hy + r, Math.PI * 1.5, Math.PI * 2],
    ];
    for (const [cx, cy, a0, a1] of corners) {
      for (let i = 0; i <= stepsPerCorner; i++) {
        const a = a0 + ((a1 - a0) * i) / stepsPerCorner;
        pts.push(new THREE.Vector3(cx + Math.cos(a) * r, cy + Math.sin(a) * r, z));
      }
    }
    return pts;
  };

  const chevrons = [];
  const loopSpecs = [
    { hx: 0.74, hy: 0.59, r: 0.12, s: 0.92 },
    { hx: 0.82, hy: 0.67, r: 0.15, s: 0.76 },
    { hx: 0.90, hy: 0.75, r: 0.18, s: 0.58 },
  ];

  loopSpecs.forEach((sp) => {
    const fPts = makeRoundedRectPts(sp.hx, sp.hy, sp.r, 0.276);
    const fGeo = buildStreamlineTube(fPts, fPts.map(() => sp.s), { rMin: 0.008, rMax: 0.015, radialSegs: 8, closed: true });
    const fMesh = new THREE.Mesh(fGeo, frontMat);
    fMesh.renderOrder = 6;
    group.add(fMesh);

    if (sp.hx === 0.82) {
      for (const tf of [0.125, 0.375, 0.625, 0.875]) {
        const cm = makeChevronAtArc(fGeo.userData, tf, chevGeo, chevMat, 0.96, 1);
        group.add(cm);
        chevrons.push(cm);
      }
    }

    const bPts = makeRoundedRectPts(sp.hx, sp.hy, sp.r, -0.276);
    const bGeo = buildStreamlineTube(bPts, bPts.map(() => sp.s * 0.7), { rMin: 0.007, rMax: 0.012, radialSegs: 8, closed: true });
    const bMesh = new THREE.Mesh(bGeo, backMat);
    bMesh.renderOrder = 2;
    group.add(bMesh);
  });

  // Stray leakage loops bulging out of primary limb (-0.82) into surrounding air (not linking secondary!)
  const leakGroup = new THREE.Group();
  leakGroup.name = 's5FluxLeakage';
  leakGroup.visible = false;
  const leakChevrons = [];
  const leakSpecs = [
    [
      new THREE.Vector3(-0.82, 0.38, 0.28),
      new THREE.Vector3(-1.38, 0.62, 0.22),
      new THREE.Vector3(-1.66, 0.0, 0.14),
      new THREE.Vector3(-1.38, -0.62, 0.22),
      new THREE.Vector3(-0.82, -0.38, 0.28),
    ],
    [
      new THREE.Vector3(-0.62, 0.66, 0.29),
      new THREE.Vector3(-0.28, 1.18, 0.24),
      new THREE.Vector3(0.0, 1.30, 0.16),
      new THREE.Vector3(0.28, 1.18, 0.24),
      new THREE.Vector3(0.62, 0.66, 0.29),
    ],
    [
      new THREE.Vector3(-0.68, 0.56, -0.27),
      new THREE.Vector3(-1.32, 0.92, -0.20),
      new THREE.Vector3(-1.52, 0.15, -0.14),
      new THREE.Vector3(-1.26, -0.58, -0.20),
      new THREE.Vector3(-0.78, -0.42, -0.27),
    ],
  ];
  leakSpecs.forEach((ctrl) => {
    const curve = new THREE.CatmullRomCurve3(ctrl, false);
    const pts = curve.getPoints(34);
    const geo = buildStreamlineTube(pts, pts.map((_, i) => 0.55 + 0.3 * Math.sin((i / 34) * Math.PI)), {
      rMin: 0.008,
      rMax: 0.014,
      radialSegs: 8,
      closed: false,
    });
    const mesh = new THREE.Mesh(geo, leakMat);
    mesh.renderOrder = 7;
    leakGroup.add(mesh);
    const cm = makeChevronAtArc(geo.userData, 0.5, chevGeo, leakChevMat, 0.88, 1);
    leakGroup.add(cm);
    leakChevrons.push(cm);
  });
  group.add(leakGroup);

  let lastPhase = null;
  let fluxArcShift = 0;
  return {
    group,
    leakGroup,
    materials: [frontMat, backMat, leakMat],
    updateAC(phaseRad, animate, visible, opts = {}) {
      const mode = opts.mode || 'ac';
      const transientPulse = Math.max(0, Math.min(1, Number(opts.transientPulse) || 0));
      const leakage = Boolean(opts.leakage);
      const alphaMul = Math.max(0, Math.min(1, opts.alphaMul ?? 1));
      group.visible = Boolean(visible && alphaMul > 0.02);
      if (!group.visible) return;

      const isDc = mode === 'dc';
      const dcSteady = isDc && transientPulse <= 0.02;
      const sVal = isDc ? (dcSteady ? 0.72 : 0.45 + 0.55 * transientPulse) : Math.sin(phaseRad);
      const mag = Math.abs(sVal);
      const visMag = Math.max(0.34, mag);
      const sign = sVal >= 0 ? 1 : -1;
      const visScale = 0.28 + 0.72 * mag;
      const linkMul = leakage ? 0.72 : 1.0;

      frontMat.uniforms.uAlphaMin.value = (0.24 + 0.18 * visMag) * linkMul * alphaMul;
      frontMat.uniforms.uAlphaMax.value = (0.42 + 0.50 * visMag) * linkMul * alphaMul;
      backMat.uniforms.uAlphaMax.value = (0.20 + 0.28 * visMag) * linkMul * alphaMul;
      chevMat.opacity = (0.38 + 0.56 * visMag) * linkMul * alphaMul;

      const doFlow = animate && !dcSteady;
      if (doFlow) {
        if (lastPhase === null || Math.abs(phaseRad - lastPhase) > 1.5) {
          lastPhase = phaseRad;
        }
        const dPhase = phaseRad - lastPhase;
        lastPhase = phaseRad;
        fluxArcShift += dPhase * sign * 0.18 * (0.28 + 0.72 * mag);
      } else {
        lastPhase = phaseRad;
      }

      frontMat.uniforms.uFlowDir.value = 1;
      backMat.uniforms.uFlowDir.value = 1;
      frontMat.uniforms.uPhase.value = fluxArcShift * 4.0;
      backMat.uniforms.uPhase.value = fluxArcShift * 4.0 + 0.2;
      frontMat.uniforms.uPulseAmp.value = doFlow ? 0.72 * (0.35 + 0.65 * mag) : 0.0;
      backMat.uniforms.uPulseAmp.value = doFlow ? 0.50 * (0.35 + 0.65 * mag) : 0.0;

      for (let i = 0; i < chevrons.length; i++) {
        const ch = chevrons[i];
        const gd = ch.userData.geoData;
        const t = doFlow ? (((ch.userData.baseT + fluxArcShift) % 1) + 1) % 1 : ch.userData.baseT;
        if (gd && sampleArcAtFrac(gd, t, _samplePos, _sampleTan)) {
          ch.position.copy(_samplePos);
          orientChevron(ch, _sampleTan, sign);
        }
        ch.scale.setScalar((ch.userData.baseScale ?? 0.96) * (0.75 + 0.25 * visScale));
      }

      leakGroup.visible = leakage;
      if (leakage) {
        leakMat.uniforms.uAlphaMin.value = (0.24 + 0.18 * mag) * alphaMul;
        leakMat.uniforms.uAlphaMax.value = (0.48 + 0.36 * mag) * alphaMul;
        leakMat.uniforms.uPhase.value = fluxArcShift * 3.5;
        leakMat.uniforms.uPulseAmp.value = doFlow ? 0.64 * (0.35 + 0.65 * mag) : 0.0;
        leakChevMat.opacity = (0.55 + 0.38 * mag) * alphaMul;
        for (let i = 0; i < leakChevrons.length; i++) {
          const ch = leakChevrons[i];
          const gd = ch.userData.geoData;
          const t = doFlow ? 0.22 + ((((ch.userData.baseT + fluxArcShift * 0.9) % 0.56) + 0.56) % 0.56) : ch.userData.baseT;
          if (gd && sampleArcAtFrac(gd, t, _samplePos, _sampleTan)) {
            ch.position.copy(_samplePos);
            orientChevron(ch, _sampleTan, sign);
          }
          ch.scale.setScalar((ch.userData.baseScale ?? 0.88) * (0.78 + 0.22 * visScale));
        }
      }
    },
    dispose() {
      disposeGroupGeometries(group);
    },
  };
}

// ---------------------------------------------------------------------------
// Directional Current Flow Pulses (V2 Amber-Gold I = #f59e0b)
// Zero-allocation scratch vectors for smooth per-frame animation.
// ---------------------------------------------------------------------------
const _pulseUp = new THREE.Vector3(0, 1, 0);
const _pulseTan = new THREE.Vector3();
const _pulsePos = new THREE.Vector3();

/**
 * Sleek lathe-spun directional current chevron pointing along +Y, centered at origin
 * so it glides centered along wires/curves and reads direction even when paused.
 */
export function createCurrentPulseGeo(radius = 0.046, length = 0.14) {
  const half = length * 0.5;
  const pts = [
    new THREE.Vector2(0.001, -half),
    new THREE.Vector2(radius * 0.34, -half * 0.72),
    new THREE.Vector2(radius * 0.62, -half * 0.25),
    new THREE.Vector2(radius * 0.58, half * 0.05),
    new THREE.Vector2(radius * 1.0, half * 0.08),
    new THREE.Vector2(radius * 0.48, half * 0.56),
    new THREE.Vector2(0.001, half),
  ];
  return new THREE.LatheGeometry(pts, 14);
}

/**
 * Soft semi-transparent champagne-gold material for conventional current chevrons.
 * Reveals underlying PBR brushed/enamel copper highlights while keeping flow unmistakable.
 */
export function createCurrentPulseMaterial(emissiveIntensity = 0.52) {
  return new THREE.MeshStandardMaterial({
    color: 0xfffbeb,
    emissive: 0xfde68a,
    emissiveIntensity: Math.min(0.62, emissiveIntensity),
    roughness: 0.18,
    metalness: 0.04,
    transparent: true,
    opacity: 0.70,
    depthWrite: false,
    toneMapped: true,
  });
}

/**
 * Position and orient a current chevron along a THREE.Curve without allocating.
 */
export function orientPulseOnCurve(mesh, curve, u, dirSign = 1) {
  const t = ((u % 1) + 1) % 1;
  curve.getPoint(t, _pulsePos);
  curve.getTangent(t, _pulseTan);
  if (dirSign < 0) _pulseTan.negate();
  if (_pulseTan.lengthSq() < 1e-10) _pulseTan.set(0, 1, 0);
  else _pulseTan.normalize();
  mesh.position.copy(_pulsePos);
  mesh.quaternion.setFromUnitVectors(_pulseUp, _pulseTan);
}

/**
 * Position and orient a current chevron along an explicit direction vector without allocating.
 */
export function orientPulseOnDirection(mesh, x, y, z, dx, dy, dz) {
  mesh.position.set(x, y, z);
  _pulseTan.set(dx, dy, dz);
  if (_pulseTan.lengthSq() < 1e-10) _pulseTan.set(0, 1, 0);
  else _pulseTan.normalize();
  mesh.quaternion.setFromUnitVectors(_pulseUp, _pulseTan);
}

