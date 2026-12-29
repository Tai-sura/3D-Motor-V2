// Procedural industrial PBR 3D scene engine for HKDSE E&M Overview & 3D Real Motor/Generator V2.
// Route A: Zero-npm native ESM using vendored Three.js r169 + RoomEnvironment IBL.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import {
  FlemingHandRig,
  RightGripHandRig,
  loadFlemingHandTemplate,
  loadRightGripTemplate,
  loadBonesTemplate,
  isSkinSssShaderActive,
} from './flemingHand.js';
import { Exploder, Xray, Section, Labels, Picker } from './explodeKit.js';
import {
  createDrawnCopperMaps,
  createLaminationMaps,
  createCopperWindingMaps,
  createBrushedMetalMaps,
  createPowderCoatMaps,
  createTurnedCopperMaps,
  createCastIronMaps,
  createCarbonMap,
  createPoleDecal,
  createPolarDiscMap,
  createBadgeTexture,
  createStudioEnvironment,
} from './texturesPbr.js';
import {
  createStraightWireField,
  createCircularCoilField,
  createSolenoidFieldController,
  createSingleWireUniformField,
  createCatapultSharedAssets,
  updateCatapultFieldGroup,
  updateCatapultPulse,
  createParallelWiresFieldController,
  createChargeUniformField,
  createMachineAirGapFields,
  createTransformerFluxController,
  createCurrentPulseGeo,
  createCurrentPulseMaterial,
  orientPulseOnCurve,
  orientPulseOnDirection,
} from './magneticFieldViz.js';
import {
  computeStraightWireB,
  computeSolenoidB,
  computeParallelWires,
  computeMotorState,
  computeGeneratorState,
  computeTransformer,
} from './emPhysics.js';

export const VEC_COLORS = Object.freeze({
  B: 0x22d3ee, // Cyan
  I: 0xf59e0b, // Amber Gold
  F: 0xa855f7, // Vivid Violet
  v: 0x10b981, // Emerald Green
  N: 0xdc2626, // Pole N Red
  S: 0x2563eb, // Pole S Blue
});

const _BULB_FIL_OFF = new THREE.Color(0x475569);
const _BULB_GLASS_OFF = new THREE.Color(0xcbd5e1);
const _BULB_ORANGE = new THREE.Color(0xff7a18);
const _BULB_GOLD = new THREE.Color(0xffc93c);
const _BULB_WHITE_HOT = new THREE.Color(0xfffbe0);
const _BULB_GLASS_ON = new THREE.Color(0xfff2bf);

function createBulbGlowTextures() {
  const size = 256;
  const cx = size * 0.5;
  const cy = size * 0.5;

  // Smooth multi-stop radial incandescent bloom
  const haloCv = document.createElement('canvas');
  haloCv.width = size;
  haloCv.height = size;
  const hCtx = haloCv.getContext('2d');
  const hGrad = hCtx.createRadialGradient(cx, cy, 0, cx, cy, cx);
  hGrad.addColorStop(0.0, 'rgba(255, 253, 232, 1.0)');
  hGrad.addColorStop(0.16, 'rgba(255, 224, 118, 0.88)');
  hGrad.addColorStop(0.36, 'rgba(255, 176, 40, 0.48)');
  hGrad.addColorStop(0.64, 'rgba(245, 136, 12, 0.15)');
  hGrad.addColorStop(1.0, 'rgba(245, 120, 10, 0.0)');
  hCtx.fillStyle = hGrad;
  hCtx.fillRect(0, 0, size, size);
  const haloTex = new THREE.CanvasTexture(haloCv);
  haloTex.colorSpace = THREE.SRGBColorSpace;

  // Subtle 8-spike optical diffraction starburst fading to 0 by radius 0.92
  const raysCv = document.createElement('canvas');
  raysCv.width = size;
  raysCv.height = size;
  const rCtx = raysCv.getContext('2d');
  rCtx.save();
  rCtx.translate(cx, cy);
  const rayCount = 8;
  for (let i = 0; i < rayCount; i++) {
    const isMajor = i % 2 === 0;
    const len = cx * (isMajor ? 0.92 : 0.64);
    const halfW = isMajor ? 5.2 : 3.4;
    rCtx.save();
    rCtx.rotate((i * Math.PI * 2) / rayCount);
    const rg = rCtx.createLinearGradient(0, 0, len, 0);
    rg.addColorStop(0.0, 'rgba(255, 250, 220, 0.92)');
    rg.addColorStop(0.28, 'rgba(255, 214, 102, 0.52)');
    rg.addColorStop(0.72, 'rgba(255, 176, 48, 0.12)');
    rg.addColorStop(1.0, 'rgba(255, 160, 32, 0.0)');
    rCtx.fillStyle = rg;
    rCtx.beginPath();
    rCtx.moveTo(0, -halfW);
    rCtx.quadraticCurveTo(len * 0.35, -halfW * 0.38, len, 0);
    rCtx.quadraticCurveTo(len * 0.35, halfW * 0.38, 0, halfW);
    rCtx.closePath();
    rCtx.fill();
    rCtx.restore();
  }
  const coreG = rCtx.createRadialGradient(0, 0, 0, 0, 0, cx * 0.24);
  coreG.addColorStop(0.0, 'rgba(255, 253, 232, 0.85)');
  coreG.addColorStop(1.0, 'rgba(255, 210, 90, 0.0)');
  rCtx.fillStyle = coreG;
  rCtx.beginPath();
  rCtx.arc(0, 0, cx * 0.24, 0, Math.PI * 2);
  rCtx.fill();
  rCtx.restore();

  const raysTex = new THREE.CanvasTexture(raysCv);
  raysTex.colorSpace = THREE.SRGBColorSpace;
  return { haloTex, raysTex };
}


function latheZ(pointsRZ, segs = 48) {
  const geo = new THREE.LatheGeometry(
    pointsRZ.map(([r, z]) => new THREE.Vector2(r, z)),
    segs
  );
  geo.rotateX(Math.PI / 2);
  return geo;
}

function makeMesh(geo, mat, { cast = true, recv = true, name = '' } = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = cast;
  m.receiveShadow = recv;
  if (name) m.name = name;
  return m;
}

function makeInstanced(geo, mat, count, placeFn, { cast = true, recv = true } = {}) {
  const im = new THREE.InstancedMesh(geo, mat, count);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3(1, 1, 1);
  for (let i = 0; i < count; i++) {
    q.identity();
    p.set(0, 0, 0);
    s.set(1, 1, 1);
    placeFn(i, p, q, s);
    im.setMatrixAt(i, m4.compose(p, q, s));
  }
  im.instanceMatrix.needsUpdate = true;
  im.castShadow = cast;
  im.receiveShadow = recv;
  return im;
}

function createVectorArrow(colorHex, shaftR = 0.042, headR = 0.11, headLen = 0.24) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    emissive: colorHex,
    emissiveIntensity: 0.22,
    roughness: 0.3,
    metalness: 0.12,
  });
  const shaftGeo = new THREE.CylinderGeometry(shaftR, shaftR, 1, 16);
  shaftGeo.translate(0, 0.5, 0);
  const shaft = new THREE.Mesh(shaftGeo, mat);
  const headGeo = new THREE.ConeGeometry(headR, headLen, 18);
  headGeo.translate(0, headLen * 0.5, 0);
  const head = new THREE.Mesh(headGeo, mat);
  g.add(shaft, head);
  g.userData._head = head;
  g.userData._shaft = shaft;
  g.userData._headLen = headLen;
  g.setLength = (len) => {
    const safe = Math.max(0.08, len);
    const hScale = Math.min(1, safe / (headLen * 1.65));
    const effHeadLen = headLen * hScale;
    const bodyLen = Math.max(0.02, safe - effHeadLen * 0.92);
    shaft.scale.set(hScale, bodyLen, hScale);
    head.scale.setScalar(hScale);
    head.position.set(0, bodyLen - effHeadLen * 0.08, 0);
    g.userData._curLen = safe;
  };
  g.setLength(0.8);
  return g;
}

/**
 * Reusable zero-allocation 3D translucent angle protractor with dynamic pill badge.
 * Sweeps in local XY plane from startAngle in direction sweepSign (+1 CCW / -1 CW).
 */
function createAngleProtractor3D({
  innerR = 0,
  outerR = 0.44,
  colorHex = 0xfbbf24,
  badgeRadius = 0.58,
  refLen = 0.54,
  refColor = 0x22d3ee,
  renderOrder = 10,
} = {}) {
  const group = new THREE.Group();
  const segs = 36;
  const triCount = innerR > 0 ? segs * 2 : segs;
  const positions = new Float32Array(triCount * 3 * 3);
  const sectorGeo = new THREE.BufferGeometry();
  sectorGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const sectorMat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity: 0.28,
    side: THREE.DoubleSide,
    depthWrite: false,
    toneMapped: false,
  });
  const sectorMesh = new THREE.Mesh(sectorGeo, sectorMat);
  sectorMesh.renderOrder = renderOrder;
  sectorMesh.frustumCulled = false;

  const arcPts = new Float32Array((segs + 1) * 3);
  const arcGeo = new THREE.BufferGeometry();
  arcGeo.setAttribute('position', new THREE.BufferAttribute(arcPts, 3));
  const arcMat = new THREE.LineBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
    toneMapped: false,
  });
  const arcLine = new THREE.Line(arcGeo, arcMat);
  arcLine.renderOrder = renderOrder + 1;
  arcLine.frustumCulled = false;

  const refPts = new Float32Array([0, 0, 0, refLen, 0, 0]);
  const refGeo = new THREE.BufferGeometry();
  refGeo.setAttribute('position', new THREE.BufferAttribute(refPts, 3));
  const refLine = new THREE.Line(
    refGeo,
    new THREE.LineBasicMaterial({
      color: refColor,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      toneMapped: false,
    })
  );
  refLine.renderOrder = renderOrder;
  refLine.frustumCulled = false;

  const badgeCv = document.createElement('canvas');
  badgeCv.width = 240;
  badgeCv.height = 76;
  const bCtx = badgeCv.getContext('2d');
  const badgeTex = new THREE.CanvasTexture(badgeCv);
  badgeTex.colorSpace = THREE.SRGBColorSpace;
  const badgeMat = new THREE.SpriteMaterial({
    map: badgeTex,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const badge = new THREE.Sprite(badgeMat);
  badge.scale.set(0.46, 0.146, 1);
  badge.renderOrder = renderOrder + 4;
  badge.frustumCulled = false;

  let lastLabel = '';
  const drawBadge = (text) => {
    if (text === lastLabel) return;
    lastLabel = text;
    bCtx.clearRect(0, 0, 240, 76);
    bCtx.fillStyle = 'rgba(11, 18, 32, 0.90)';
    bCtx.strokeStyle = 'rgba(251, 191, 36, 0.92)';
    bCtx.lineWidth = 4;
    bCtx.beginPath();
    if (typeof bCtx.roundRect === 'function') {
      bCtx.roundRect(6, 6, 228, 64, 18);
    } else {
      bCtx.rect(6, 6, 228, 64);
    }
    bCtx.fill();
    bCtx.stroke();
    bCtx.fillStyle = '#fef08a';
    bCtx.font = 'bold 30px system-ui, -apple-system, sans-serif';
    bCtx.textAlign = 'center';
    bCtx.textBaseline = 'middle';
    bCtx.fillText(text, 120, 40);
    badgeTex.needsUpdate = true;
  };

  group.add(sectorMesh, arcLine, refLine, badge);

  const update = (
    angleRad,
    labelText,
    { showSector = true, showRef = true, badgeZOff = 0.03, startAngle = 0, sweepSign = 1 } = {}
  ) => {
    const absA = Math.max(0, Math.min(Math.PI, Math.abs(angleRad)));
    const visSector = showSector && absA > 0.025;
    sectorMesh.visible = visSector;
    arcLine.visible = visSector;
    refLine.visible = showRef;

    if (showRef) {
      const rp = refGeo.attributes.position.array;
      rp[0] = Math.cos(startAngle) * innerR;
      rp[1] = Math.sin(startAngle) * innerR;
      rp[2] = 0;
      rp[3] = Math.cos(startAngle) * refLen;
      rp[4] = Math.sin(startAngle) * refLen;
      rp[5] = 0;
      refGeo.attributes.position.needsUpdate = true;
    }

    if (visSector) {
      const pos = sectorGeo.attributes.position.array;
      const ap = arcGeo.attributes.position.array;
      let ptr = 0;
      for (let i = 0; i < segs; i++) {
        const a0 = startAngle + sweepSign * ((absA * i) / segs);
        const a1 = startAngle + sweepSign * ((absA * (i + 1)) / segs);
        const c0 = Math.cos(a0);
        const s0 = Math.sin(a0);
        const c1 = Math.cos(a1);
        const s1 = Math.sin(a1);
        if (innerR > 0) {
          pos[ptr++] = c0 * innerR; pos[ptr++] = s0 * innerR; pos[ptr++] = 0;
          pos[ptr++] = c0 * outerR; pos[ptr++] = s0 * outerR; pos[ptr++] = 0;
          pos[ptr++] = c1 * outerR; pos[ptr++] = s1 * outerR; pos[ptr++] = 0;

          pos[ptr++] = c0 * innerR; pos[ptr++] = s0 * innerR; pos[ptr++] = 0;
          pos[ptr++] = c1 * outerR; pos[ptr++] = s1 * outerR; pos[ptr++] = 0;
          pos[ptr++] = c1 * innerR; pos[ptr++] = s1 * innerR; pos[ptr++] = 0;
        } else {
          pos[ptr++] = 0; pos[ptr++] = 0; pos[ptr++] = 0;
          pos[ptr++] = c0 * outerR; pos[ptr++] = s0 * outerR; pos[ptr++] = 0;
          pos[ptr++] = c1 * outerR; pos[ptr++] = s1 * outerR; pos[ptr++] = 0;
        }
        ap[i * 3] = c0 * outerR;
        ap[i * 3 + 1] = s0 * outerR;
        ap[i * 3 + 2] = 0.004;
      }
      const aEnd = startAngle + sweepSign * absA;
      ap[segs * 3] = Math.cos(aEnd) * outerR;
      ap[segs * 3 + 1] = Math.sin(aEnd) * outerR;
      ap[segs * 3 + 2] = 0.004;
      sectorGeo.attributes.position.needsUpdate = true;
      arcGeo.attributes.position.needsUpdate = true;
    }

    drawBadge(labelText);
    if (absA < 0.08) {
      const rx = Math.cos(startAngle) * badgeRadius * 0.68;
      const ry = Math.sin(startAngle) * badgeRadius * 0.68 + 0.16;
      badge.position.set(rx, ry, badgeZOff);
    } else {
      const midA = startAngle + sweepSign * absA * 0.5;
      badge.position.set(Math.cos(midA) * badgeRadius, Math.sin(midA) * badgeRadius, badgeZOff);
    }
  };

  return { group, update, sectorMesh, arcLine, badge };
}

function createCurvedPoleGeometry(innerR, outerR, arcRad, depth, isLeft) {
  const shape = new THREE.Shape();
  const baseAngle = isLeft ? Math.PI : 0;
  const startA = baseAngle - arcRad / 2;
  const endA = baseAngle + arcRad / 2;
  const segs = 24;
  for (let i = 0; i <= segs; i++) {
    const a = startA + (arcRad * i) / segs;
    const x = Math.cos(a) * innerR;
    const y = Math.sin(a) * innerR;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  for (let i = segs; i >= 0; i--) {
    const a = startA + (arcRad * i) / segs;
    const x = Math.cos(a) * outerR;
    const y = Math.sin(a) * outerR;
    shape.lineTo(x, y);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelSize: 0.015,
    bevelThickness: 0.015,
    bevelSegments: 2,
    curveSegments: 20,
  });
  geo.translate(0, 0, -depth / 2);
  geo.computeVertexNormals();
  return geo;
}

function createSlottedCoreGeometry(outerR, shaftR, slots, depth) {
  const shape = new THREE.Shape();
  const totalSegs = slots * 6;
  const slotOuter = outerR;
  const slotInner = outerR * 0.62;
  for (let i = 0; i < totalSegs; i++) {
    const a = (i / totalSegs) * Math.PI * 2;
    const phase = (i % 6) / 6;
    // T-shaped lamination tooth profile
    const r = phase >= 0.34 && phase < 0.72 ? slotInner : slotOuter;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  const hole = new THREE.Path();
  hole.absarc(0, 0, shaftR, 0, Math.PI * 2, true);
  shape.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelSize: 0.01,
    bevelThickness: 0.01,
    bevelSegments: 1,
  });
  geo.translate(0, 0, -depth / 2);
  geo.computeVertexNormals();
  return geo;
}

function createHelicalSpringGeo(radius, height, turns = 5, tubeR = 0.011) {
  const pts = [];
  const steps = turns * 16;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = t * turns * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(a) * radius, (t - 0.5) * height, Math.sin(a) * radius));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  return new THREE.TubeGeometry(curve, steps, tubeR, 8, false);
}

/**
 * Procedural 3D Right-Hand orthogonal vector model (NEVER mirrors a left hand!).
 * Thumb (+Y = motion v), Index (+X = magnetic field B), Middle (+Z = induced current I).
 */
function buildProceduralRightHandRig() {
  const g = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xe2b89b,
    roughness: 0.58,
    metalness: 0.02,
  });
  const palm = makeMesh(new RoundedBoxGeometry(0.18, 0.22, 0.14, 3, 0.04), skinMat, { cast: false });
  palm.position.set(-0.08, -0.06, -0.05);
  g.add(palm);

  const mkFinger = (len, r, color) => {
    const fg = new THREE.Group();
    const body = makeMesh(new THREE.CapsuleGeometry(r, len, 6, 12), skinMat, { cast: false });
    body.position.y = len / 2;
    const tip = makeMesh(new THREE.ConeGeometry(r * 1.45, 0.09, 12), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.35 }), { cast: false });
    tip.position.y = len + 0.06;
    fg.add(body, tip);
    return fg;
  };

  // Thumb -> +Y (motion v, green)
  const thumb = mkFinger(0.28, 0.032, VEC_COLORS.v);
  thumb.position.set(0, 0.02, 0);
  // Index -> +X (B field, cyan)
  const index = mkFinger(0.34, 0.028, VEC_COLORS.B);
  index.rotation.z = -Math.PI / 2;
  index.position.set(0.02, 0, 0);
  // Middle -> -Z (induced current I, amber): Fleming Right-Hand Rule v(+Y) x B(+X) = -Z!
  const middle = mkFinger(0.32, 0.028, VEC_COLORS.I);
  middle.rotation.x = -Math.PI / 2;
  middle.position.set(0, 0, -0.02);

  g.add(thumb, index, middle);
  return g;
}

/**
 * Procedural Right-Hand Grip cue (thumb along +Y current, fingers curling CCW in XZ).
 */
function buildRightHandGripCue() {
  const g = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xe2b89b,
    roughness: 0.62,
    metalness: 0.02,
    transparent: true,
    opacity: 0.72,
  });
  const thumb = makeMesh(new THREE.CapsuleGeometry(0.075, 0.52, 8, 14), skinMat, { cast: false });
  thumb.position.set(-0.34, 0.32, 0.06);
  const palm = makeMesh(new THREE.CylinderGeometry(0.26, 0.28, 0.42, 18, 1, false, Math.PI * 0.4, Math.PI * 1.15), skinMat, { cast: false });
  palm.position.set(0, -0.05, 0);
  const fingerCurve = new THREE.TorusGeometry(0.29, 0.055, 10, 24, Math.PI * 1.42);
  for (let i = 0; i < 4; i++) {
    const f = makeMesh(fingerCurve, skinMat, { cast: false });
    f.rotation.x = Math.PI / 2;
    f.rotation.z = -0.35;
    f.position.set(0, -0.2 + i * 0.12, 0);
    g.add(f);
  }
  g.add(thumb, palm);
  return g;
}

function buildCurvedCommutatorSegment(rIn, rOut, len, startA, arcA, mat) {
  const shape = new THREE.Shape();
  const segs = 16;
  for (let i = 0; i <= segs; i++) {
    const a = startA + (arcA * i) / segs;
    const x = Math.cos(a) * rOut;
    const y = Math.sin(a) * rOut;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  for (let i = segs; i >= 0; i--) {
    const a = startA + (arcA * i) / segs;
    const x = Math.cos(a) * rIn;
    const y = Math.sin(a) * rIn;
    shape.lineTo(x, y);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: len,
    bevelEnabled: true,
    bevelSize: 0.005,
    bevelThickness: 0.005,
    bevelSegments: 1,
  });
  geo.translate(0, 0, -len / 2);
  geo.computeVertexNormals();
  return makeMesh(geo, mat);
}

export class EmSceneEngine {
  constructor(canvas, labelsContainer, { onPickPart = null, onHoverPart = null, onUserOrbitStart = null } = {}) {
    this.canvas = canvas;
    this.labelsContainer = labelsContainer;
    this.onPickPart = onPickPart;
    this.onHoverPart = onHoverPart;
    this.onUserOrbitStart = onUserOrbitStart;
    this._tourSpotlightId = null;
    this._spotlightSaved = [];
    this._spotlightColor = new THREE.Color(0xf59e0b);

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.localClippingEnabled = true;
    this.renderer.setClearColor(0x090d16, 1);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x090d16);
    this.scene.fog = new THREE.FogExp2(0x090d16, 0.028);

    this.envTex = createStudioEnvironment(this.renderer);
    this.scene.environment = this.envTex;
    this.scene.environmentIntensity = 1.12;
    this.maxAniso = Math.min(16, this.renderer.capabilities.getMaxAnisotropy() || 4);
    this._reducedMotionQuery = window.matchMedia
      ? window.matchMedia('(prefers-reduced-motion: reduce)')
      : null;
    this._prefersReducedMotion = Boolean(this._reducedMotionQuery && this._reducedMotionQuery.matches);
    if (this._reducedMotionQuery && this._reducedMotionQuery.addEventListener) {
      this._reducedMotionQuery.addEventListener('change', (ev) => {
        this._prefersReducedMotion = Boolean(ev.matches);
      });
    }

    this.camera = new THREE.PerspectiveCamera(36, 1, 0.16, 65);
    this.camera.position.set(2.85, 2.05, 4.35);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.minDistance = 1.3;
    this.controls.maxDistance = 26;
    this.controls.maxPolarAngle = Math.PI * 0.999;

    // Monotonic camera transition state (performance.now())
    this.camAnim = null;
    this.controls.addEventListener('start', () => {
      this.camAnim = null;
      if (this.onUserOrbitStart) this.onUserOrbitStart();
    });

    // Studio Lighting (warm key + cool rim + warm gold kick + soft hemi + subtle grid floor)
    this.scene.add(new THREE.HemisphereLight(0xdbeafe, 0x0f172a, 0.44));
    const key = new THREE.DirectionalLight(0xfff5e4, 2.65);
    key.position.set(3.5, 5.2, 4.2);
    key.castShadow = true;
    const gl = this.renderer.getContext();
    const isSoftwareGL = /SwiftShader|llvmpipe|Software/i.test(
      String((gl && gl.getParameter(gl.RENDERER)) || '')
    );
    const shadowSize = isSoftwareGL ? 1024 : 2048;
    key.shadow.mapSize.set(shadowSize, shadowSize);
    Object.assign(key.shadow.camera, {
      left: -6.5,
      right: 6.5,
      top: 6.5,
      bottom: -6.5,
      near: 0.5,
      far: 24,
    });
    key.shadow.bias = -0.0002;
    key.shadow.normalBias = 0.025;
    key.shadow.radius = 2.5;
    this.keyLight = key;
    this.scene.add(key);

    const rim = new THREE.DirectionalLight(0x7dd3fc, 1.18);
    rim.position.set(-4.2, 2.2, -3.5);
    this.scene.add(rim);

    const kick = new THREE.DirectionalLight(0xfcd34d, 0.48);
    kick.position.set(4.0, 0.8, -3.2);
    this.scene.add(kick);

    const fill = new THREE.PointLight(0xfde68a, 0.68, 10);
    fill.position.set(0.8, -0.6, 2.8);
    this.scene.add(fill);

    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(20, 56),
      new THREE.MeshStandardMaterial({
        color: 0x0c1322,
        roughness: 0.88,
        metalness: 0.15,
        polygonOffset: true,
        polygonOffsetFactor: 2,
        polygonOffsetUnits: 2,
      })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -1.32;
    floor.receiveShadow = true;
    this.scene.add(floor);

    const grid = new THREE.GridHelper(20, 40, 0x1e334d, 0x111d30);
    grid.position.y = -1.308;
    this.scene.add(grid);

    // Procedural PBR textures cache (zero external assets; tuned sizes for instant cold boot)
    const aniso = this.maxAniso;
    this.tex = {
      drawnCopper: createDrawnCopperMaps(512, aniso),
      copper: createCopperWindingMaps(512, aniso),
      lam: createLaminationMaps(512, aniso),
      steel: createBrushedMetalMaps(512, aniso),
      powder: createPowderCoatMaps(256, aniso),
      turnedCopper: createTurnedCopperMaps(512, aniso),
      castIron: createCastIronMaps(256, aniso),
      carbon: createCarbonMap(256, aniso),
      polarDisc: createPolarDiscMap(512, aniso),
      decalN: createPoleDecal('N', '#c82828', '#f8fafc', aniso),
      decalS: createPoleDecal('S', '#2563eb', '#f8fafc', aniso),
      odot: createBadgeTexture('odot', '#111827', '#f59e0b', '#f59e0b'),
      otimes: createBadgeTexture('otimes', '#111827', '#f59e0b', '#f59e0b'),
      otimesRose: createBadgeTexture('otimes', '#111827', '#fb7185', '#f43f5e'),
      open: createBadgeTexture('open', '#1e293b', '#94a3b8', '#64748b'),
    };

    // Scene roots for each station
    this.stageS1 = new THREE.Group();
    this.stageS2 = new THREE.Group();
    this.stageMachine = new THREE.Group(); // S0 hero + S3 Motor + S4 Generator
    this.stageS5 = new THREE.Group();
    this.scene.add(this.stageS1, this.stageS2, this.stageMachine, this.stageS5);

    this.labels = new Labels(labelsContainer, this.camera, canvas, {
      margin: 14,
      gap: 6,
      onPick: (id) => {
        if (this.onPickPart) this.onPickPart(id);
      },
    });
    this.picker = new Picker(canvas, this.camera, {
      onPick: (p) => this.onPickPart && this.onPickPart(p ? p.userData.partId : null),
      onHover: (p) => {
        this.labels.setFocus(p ? p.userData.partId : null);
        if (this.onHoverPart) this.onHoverPart(p ? p.userData.partId : null);
      },
    });

    // Lazy-loaded realistic WebGL hands (manifest-driven with Skin SSS Shader & optional 27-bone X-Ray)
    this.flemingLeftGlb = null;
    this.flemingRightGlb = null;
    this.rightGripGlb = null;
    this.flemingLoading = false;
    this.flemingLeftA = null;
    this.flemingLeftB = null;
    this.flemingLeftS2 = null;
    this.flemingLeftParallel = null;
    this.flemingRightA = null;
    this.rightGripHand = null;
    this.rightGripParallel = null;
    this.handBonesUrls = {};
    this.handBonesLoading = new Set();
    this.handBonesLoaded = new Set();

    // Build all stages
    this._buildS1Stage();
    this._buildS2Stage();
    this._buildFlagshipMachine();
    this._buildS5Stage();

    // Independent animation clocks
    this.pulseTime = 0; // Decoupled directional flux/motion clock (pauses when paused)
    this.flowTime = 0; // Independent conventional-current flow clock (animates even while paused!)
    this.bFlowTime = 0; // Always-legible B-field flow clock (decoupled from 0.25x mechanical slowdown)
    this._chargeU = 0.32;
    this._chargeBaseA = 0;
    this._chargeLastDeltaA = Math.PI * 2;
    this._chargeLastPulseTime = 0;
    this.lastRenderMs = performance.now();
    this._lastDt = 0.016;
    this.activeStation = 3;
    this.currentLang = 'zh';
    this.partLabelsMap = {};
    this._contextLost = false;
    this._s1WireActive = false;
    this._draggingProbe = false;
    this.onS1ProbeDrag = null;
    this.rightGripSolenoid = null;
    this._catapultCacheKey = '';
    this._solGeomKey = '';
    this._solFieldLenKey = '';
    this._probeRaycaster = new THREE.Raycaster();
    this._probePointer = new THREE.Vector2();
    this._probePlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

    const ndcFromEv = (ev) => {
      const rect = canvas.getBoundingClientRect();
      this._probePointer.x = ((ev.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      this._probePointer.y = -((ev.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
    };
    this._onProbeDown = (ev) => {
      if (this.activeStation !== 1 || !this._s1WireActive || !this.s1 || !this.s1.probeHit) return;
      ndcFromEv(ev);
      this._probeRaycaster.setFromCamera(this._probePointer, this.camera);
      const hits = this._probeRaycaster.intersectObject(this.s1.probeHit, false);
      if (hits.length > 0) {
        this._draggingProbe = true;
        this._probePointerId = ev.pointerId;
        try { canvas.setPointerCapture(ev.pointerId); } catch { /* ignore */ }
        this.controls.enabled = false;
        canvas.style.cursor = 'grabbing';
        ev.preventDefault();
      }
    };
    this._onProbeMove = (ev) => {
      if (!this._draggingProbe) return;
      ndcFromEv(ev);
      this._probeRaycaster.setFromCamera(this._probePointer, this.camera);
      const hit = new THREE.Vector3();
      if (this._probeRaycaster.ray.intersectPlane(this._probePlane, hit)) {
        const rScene = THREE.MathUtils.clamp(Math.hypot(hit.x, hit.z), 0.25, 1.35);
        const rMeters = THREE.MathUtils.clamp(rScene / 14, 0.01, 0.12);
        const phi = Math.atan2(-hit.z, hit.x);
        if (typeof this.onS1ProbeDrag === 'function') {
          this.onS1ProbeDrag(rMeters, phi);
        }
      }
    };
    this._onProbeUp = () => {
      if (!this._draggingProbe) return;
      this._draggingProbe = false;
      if (this._probePointerId !== null && this._probePointerId !== undefined) {
        try { canvas.releasePointerCapture(this._probePointerId); } catch { /* ignore */ }
        this._probePointerId = null;
      }
      this.controls.enabled = true;
      canvas.style.cursor = '';
    };
    canvas.addEventListener('pointerdown', this._onProbeDown);
    window.addEventListener('pointermove', this._onProbeMove);
    window.addEventListener('pointerup', this._onProbeUp);
    window.addEventListener('pointercancel', this._onProbeUp);
    canvas.addEventListener('lostpointercapture', this._onProbeUp);
    window.addEventListener('blur', this._onProbeUp);

    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this._contextLost = true;
    });
    canvas.addEventListener('webglcontextrestored', () => {
      this._contextLost = false;
    });
  }

  setEcoMode(on) {
    const eco = Boolean(on);
    this.renderer.shadowMap.enabled = !eco;
    if (this.keyLight) this.keyLight.castShadow = !eco;
    this.renderer.setPixelRatio(eco ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  }

  resize(width, height) {
    const w = Math.max(1, Math.floor(width));
    const h = Math.max(1, Math.floor(height));
    this.camera.aspect = w / h;
    // Widen vertical FOV slightly on portrait viewports so machine isn't cropped
    this.camera.fov = w / h < 0.85 ? 46 : 36;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    if (this.labels && typeof this.labels.setViewportSize === 'function') {
      this.labels.setViewportSize(w, h);
    }
  }

  flyTo(pos, target, durationMs = 680, up = [0, 1, 0]) {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.camera.position.set(pos[0], pos[1], pos[2]);
      this.camera.up.set(up[0], up[1], up[2]).normalize();
      this.controls.target.set(target[0], target[1], target[2]);
      this.controls.update();
      this.camAnim = null;
      return;
    }
    this.camAnim = {
      startMs: performance.now(),
      durationMs,
      fromPos: this.camera.position.clone(),
      toPos: new THREE.Vector3(pos[0], pos[1], pos[2]),
      fromTarget: this.controls.target.clone(),
      toTarget: new THREE.Vector3(target[0], target[1], target[2]),
      fromUp: this.camera.up.clone(),
      toUp: new THREE.Vector3(up[0], up[1], up[2]).normalize(),
    };
  }

  ensureHandsLoaded() {
    if ((this.flemingLeftGlb && this.flemingRightGlb && this.rightGripGlb) || this.flemingLoading) return;
    this.flemingLoading = true;
    Promise.all([
      loadFlemingHandTemplate('left'),
      loadFlemingHandTemplate('right'),
      loadRightGripTemplate(),
    ])
      .then(([leftTpl, rightTpl, gripTpl]) => {
        if (leftTpl) {
          this.flemingLeftGlb = leftTpl;
          this.handBonesUrls.left = leftTpl.bonesUrl || null;
          if (this.machine.flemingLeftSlotA && !this.flemingLeftA) {
            this.flemingLeftA = new FlemingHandRig(leftTpl, {
              handedness: 'left',
              mirrorFromLeft: false,
            });
            this.flemingLeftA.group.scale.setScalar(0.52);
            this.machine.flemingLeftSlotA.add(this.flemingLeftA.group);
          }
          if (this.machine.flemingLeftSlotB && !this.flemingLeftB) {
            this.flemingLeftB = new FlemingHandRig(leftTpl, {
              handedness: 'left',
              mirrorFromLeft: false,
            });
            this.flemingLeftB.group.scale.setScalar(0.52);
            this.machine.flemingLeftSlotB.add(this.flemingLeftB.group);
          }
          if (this.s2.flemingLeftSlot && !this.flemingLeftS2) {
            this.flemingLeftS2 = new FlemingHandRig(leftTpl, {
              handedness: 'left',
              mirrorFromLeft: false,
            });
            this.flemingLeftS2.group.scale.setScalar(0.68);
            this.s2.flemingLeftSlot.add(this.flemingLeftS2.group);
          }
          if (this.s2.parallelLeftSlot && !this.flemingLeftParallel) {
            this.flemingLeftParallel = new FlemingHandRig(leftTpl, {
              handedness: 'left',
              mirrorFromLeft: false,
            });
            this.flemingLeftParallel.group.scale.setScalar(0.68);
            this.s2.parallelLeftSlot.add(this.flemingLeftParallel.group);
          }
        }
        if (rightTpl) {
          this.flemingRightGlb = rightTpl;
          this.handBonesUrls.right = rightTpl.bonesUrl || null;
          if (this.machine.flemingRightSlot && !this.flemingRightA) {
            this.flemingRightA = new FlemingHandRig(rightTpl, {
              handedness: 'right',
              mirrorFromLeft: Boolean(rightTpl.mirrorFromLeft),
            });
            this.flemingRightA.group.scale.setScalar(0.62);
            this.machine.flemingRightSlot.add(this.flemingRightA.group);
          }
        }
        if (gripTpl) {
          this.rightGripGlb = gripTpl;
          this.handBonesUrls.grip = gripTpl.bonesUrl || null;
          const isTripo = gripTpl.format === 'tripo-grip-v1';
          if (this.s1.gripHandSlot && !this.rightGripHand) {
            this.rightGripHand = new RightGripHandRig(gripTpl, { gripPocketOffset: true });
            this.rightGripHand.group.scale.setScalar(isTripo ? 1.18 : 0.86);
            this.s1.gripHandSlot.add(this.rightGripHand.group);
          }
          if (this.s1.solGripSlot && !this.rightGripSolenoid) {
            this.rightGripSolenoid = new RightGripHandRig(gripTpl, { gripPocketOffset: false });
            this.rightGripSolenoid.setAxisDirection(new THREE.Vector3(1, 0, 0));
            this.rightGripSolenoid.group.scale.setScalar(isTripo ? 1.18 : 0.96);
            this.s1.solGripSlot.add(this.rightGripSolenoid.group);
          }
          if (this.s2.parallelGripSlot && !this.rightGripParallel) {
            this.rightGripParallel = new RightGripHandRig(gripTpl, { gripPocketOffset: true });
            this.rightGripParallel.setAxisDirection(new THREE.Vector3(0, 1, 0));
            this.rightGripParallel.group.scale.setScalar(isTripo ? 0.90 : 0.64);
            this.s2.parallelGripSlot.add(this.rightGripParallel.group);
          }
        }
        this.flemingLoading = false;
      })
      .catch((err) => {
        console.warn('Failed to load realistic hand GLB:', err);
        this.flemingLoading = false;
      });
  }

  ensureHandBonesLoaded(key, rigs) {
    const url = this.handBonesUrls[key];
    if (!url || this.handBonesLoaded.has(key) || this.handBonesLoading.has(key)) return;
    this.handBonesLoading.add(key);
    loadBonesTemplate(url)
      .then((bonesScene) => {
        if (bonesScene) {
          for (const rig of rigs) {
            if (rig) rig.attachBones(bonesScene);
          }
          this.handBonesLoaded.add(key);
        }
        this.handBonesLoading.delete(key);
      })
      .catch((err) => {
        console.warn(`Failed to load ${key} hand bones GLB:`, err);
        this.handBonesLoading.delete(key);
      });
  }

  ensureFlemingLeftLoaded() {
    this.ensureHandsLoaded();
  }

  _makeCurrentTagSprite(label) {
    const cv = document.createElement('canvas');
    cv.width = 128;
    cv.height = 80;
    const c = cv.getContext('2d');
    c.clearRect(0, 0, 128, 80);
    c.fillStyle = 'rgba(9, 13, 22, 0.90)';
    c.strokeStyle = '#f59e0b';
    c.lineWidth = 6;
    if (typeof c.roundRect === 'function') {
      c.beginPath();
      c.roundRect(6, 6, 116, 68, 18);
      c.fill();
      c.stroke();
    } else {
      c.fillRect(6, 6, 116, 68);
      c.strokeRect(6, 6, 116, 68);
    }
    c.fillStyle = '#fef08a';
    c.font = 'bold 52px "Noto Sans HK", system-ui, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(label, 64, 42);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.maxAniso;
    const spr = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false })
    );
    spr.renderOrder = 13;
    spr.scale.set(0.30, 0.18, 1);
    return spr;
  }

  // -------------------------------------------------------------------------
  // S1: Straight Wire / Circular Coil / Solenoid + Soft Iron Core
  // -------------------------------------------------------------------------
  _buildS1Stage() {
    const g = this.stageS1;
    const copperMat = new THREE.MeshPhysicalMaterial({
      map: this.tex.drawnCopper.map,
      normalMap: this.tex.drawnCopper.normalMap,
      normalScale: new THREE.Vector2(0.7, 0.7),
      roughnessMap: this.tex.drawnCopper.roughnessMap,
      metalness: 0.94,
      roughness: 0.85,
      clearcoat: 0.75,
      clearcoatRoughness: 0.14,
      envMapIntensity: 1.55,
    });
    const brassMat = new THREE.MeshPhysicalMaterial({
      color: 0xe6b84c,
      metalness: 0.95,
      roughness: 0.22,
      clearcoat: 0.35,
      clearcoatRoughness: 0.18,
    });
    const darkInsulMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.78,
      metalness: 0.12,
    });
    const straightPulseGeo = createCurrentPulseGeo(0.094, 0.24);
    const coilPulseGeo = createCurrentPulseGeo(0.118, 0.26);
    const solPulseGeo = createCurrentPulseGeo(0.068, 0.18);
    const beadMat = createCurrentPulseMaterial(0.52);

    const makePoleSprite = (label, bgHex) => {
      const cv = document.createElement('canvas');
      cv.width = 256;
      cv.height = 256;
      const c = cv.getContext('2d');
      c.fillStyle = bgHex;
      c.beginPath();
      c.arc(128, 128, 104, 0, Math.PI * 2);
      c.fill();
      c.lineWidth = 12;
      c.strokeStyle = 'rgba(255,255,255,0.88)';
      c.stroke();
      c.fillStyle = '#ffffff';
      c.font = 'bold 128px "Noto Sans HK", system-ui, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(label, 128, 136);
      const tex = new THREE.CanvasTexture(cv);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = this.maxAniso;
      const spr = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false })
      );
      spr.renderOrder = 12;
      spr.scale.set(0.46, 0.46, 1);
      return spr;
    };

    // Straight wire sub-group (drawn copper + brass ferrules + polar coordinate disc + 1/r rings)
    const straight = new THREE.Group();
    const wire = makeMesh(new THREE.CylinderGeometry(0.048, 0.048, 2.95, 40), copperMat);
    straight.add(wire);
    for (const sy of [-1.42, 1.42]) {
      const ferr = makeMesh(new THREE.CylinderGeometry(0.068, 0.068, 0.14, 28), brassMat, { cast: false });
      ferr.position.y = sy;
      const ins = makeMesh(new THREE.CylinderGeometry(0.074, 0.082, 0.11, 24), darkInsulMat, { cast: false });
      ins.position.y = sy + (sy > 0 ? 0.12 : -0.12);
      straight.add(ferr, ins);
    }
    const paper = makeMesh(
      new THREE.CylinderGeometry(1.56, 1.56, 0.03, 64),
      new THREE.MeshStandardMaterial({
        map: this.tex.polarDisc,
        roughness: 0.76,
        metalness: 0.08,
        transparent: true,
        opacity: 0.86,
        polygonOffset: true,
        polygonOffsetFactor: 1,
        polygonOffsetUnits: 1,
      })
    );
    paper.renderOrder = 0;
    straight.add(paper);

    const straightField = createStraightWireField();
    straight.add(straightField.group);

    const straightBeads = [];
    for (let i = 0; i < 6; i++) {
      const b = makeMesh(straightPulseGeo, beadMat, { cast: false });
      b.renderOrder = 6;
      straight.add(b);
      straightBeads.push(b);
    }

    // Draggable Probe point P + invisible larger hit sphere + ruler line
    const probe = makeMesh(
      new THREE.SphereGeometry(0.088, 18, 14),
      new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xf43f5e, emissiveIntensity: 0.45 })
    );
    probe.position.set(0.75, 0.11, 0);
    const probeHit = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 12, 10),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    );
    probe.add(probeHit);
    const probeVec = createVectorArrow(VEC_COLORS.B, 0.028, 0.075, 0.18);
    probeVec.setLength(0.58);
    const rulerGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0.045, 0),
      new THREE.Vector3(0.75, 0.045, 0),
    ]);
    const ruler = new THREE.Line(rulerGeo, new THREE.LineBasicMaterial({ color: 0xf59e0b }));
    straight.add(probe, probeVec, ruler);

    // Near-cap 3D ⊙/⊗ + breathing halo + 4 outward-tilted end-view arrows for paper-front / paper-back views
    const paperCueGroup = new THREE.Group();
    const cueMat = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xfde68a,
      emissiveIntensity: 0.45,
      roughness: 0.22,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
    const cueRing = makeMesh(new THREE.TorusGeometry(0.145, 0.02, 12, 36), cueMat, { cast: false });
    cueRing.rotation.x = Math.PI / 2;
    const cueDot = makeMesh(new THREE.SphereGeometry(0.044, 14, 12), cueMat, { cast: false });
    const cueCross = new THREE.Group();
    const barGeo = new THREE.CylinderGeometry(0.019, 0.019, 0.21, 10);
    const b1 = makeMesh(barGeo, cueMat, { cast: false });
    const b2 = makeMesh(barGeo, cueMat, { cast: false });
    b1.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(1, 0, 1).normalize());
    b2.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(1, 0, -1).normalize());
    cueCross.add(b1, b2);
    const paperHaloMat = new THREE.MeshBasicMaterial({
      color: 0xfde68a,
      transparent: true,
      opacity: 0.36,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const paperHalo = makeMesh(new THREE.RingGeometry(0.84, 1.0, 40), paperHaloMat, { cast: false, recv: false });
    paperHalo.rotation.x = -Math.PI / 2;
    const paperFlowArrows = [];
    for (let i = 0; i < 4; i++) {
      const a = createVectorArrow(0xfde68a, 0.016, 0.044, 0.105);
      a.traverse((ch) => {
        if (ch.isMesh && ch.material) {
          ch.material = ch.material.clone();
          ch.material.color.setHex(0xfef3c7);
          ch.material.emissive.setHex(0xfde68a);
          ch.material.emissiveIntensity = 0.42;
          ch.material.transparent = true;
          ch.material.opacity = 0.72;
          ch.material.depthWrite = false;
          ch.renderOrder = 6;
        }
      });
      a.setLength(0.24);
      paperFlowArrows.push(a);
      paperCueGroup.add(a);
    }
    paperCueGroup.add(cueRing, cueDot, cueCross, paperHalo);
    paperCueGroup.visible = false;
    straight.add(paperCueGroup);

    const s1IArrow = createVectorArrow(VEC_COLORS.I, 0.030, 0.074, 0.155);
    const s1ITag = this._makeCurrentTagSprite('I');
    s1IArrow.visible = false;
    s1ITag.visible = false;

    const gripCue = buildRightHandGripCue();
    gripCue.position.set(0, -0.58, 0);
    const gripHandSlot = new THREE.Group();
    gripHandSlot.position.set(0, 0.44, 0);
    gripHandSlot.visible = false;
    straight.add(s1IArrow, s1ITag, gripCue, gripHandSlot);

    // Circular coil sub-group (smooth drawn copper ring + Biot-Savart closed dipole streamlines)
    const coilGrp = new THREE.Group();
    const coilTorus = makeMesh(new THREE.TorusGeometry(0.85, 0.08, 28, 84), copperMat);
    coilGrp.add(coilTorus);
    const coilField = createCircularCoilField(0.85);
    coilGrp.add(coilField.group);
    const coilBeads = [];
    for (let i = 0; i < 8; i++) {
      const b = makeMesh(coilPulseGeo, beadMat, { cast: false });
      b.renderOrder = 6;
      coilGrp.add(b);
      coilBeads.push(b);
    }

    // Long Solenoid sub-group (dynamically rebuilt capped helix + 1024px silicon-steel core + Biot-Savart field)
    const solenoid = new THREE.Group();
    const solStretchGroup = new THREE.Group();
    const solMesh = makeMesh(new THREE.BufferGeometry(), copperMat);
    const solCapStart = makeMesh(new THREE.SphereGeometry(0.036, 14, 12), copperMat);
    const solCapEnd = makeMesh(new THREE.SphereGeometry(0.036, 14, 12), copperMat);
    const solSleeveStart = makeMesh(new THREE.CylinderGeometry(0.05, 0.05, 0.11, 20), brassMat, { cast: false });
    const solSleeveEnd = makeMesh(new THREE.CylinderGeometry(0.05, 0.05, 0.11, 20), brassMat, { cast: false });
    solStretchGroup.add(solMesh, solCapStart, solCapEnd, solSleeveStart, solSleeveEnd);

    const ironCore = makeMesh(
      new THREE.CylinderGeometry(0.33, 0.33, 2.35, 36).rotateZ(Math.PI / 2),
      new THREE.MeshPhysicalMaterial({
        map: this.tex.lam.map,
        normalMap: this.tex.lam.normalMap,
        normalScale: new THREE.Vector2(0.85, 0.85),
        roughnessMap: this.tex.lam.roughnessMap,
        metalness: 0.78,
        roughness: 0.9,
        clearcoat: 0.18,
        clearcoatRoughness: 0.38,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.1,
        transparent: true,
        opacity: 0.48,
        depthWrite: false,
      })
    );
    ironCore.position.x = 0;
    ironCore.renderOrder = 1;
    solStretchGroup.add(ironCore);

    const solFieldCtrl = createSolenoidFieldController();
    solStretchGroup.add(solFieldCtrl.group);

    const solBeads = [];
    for (let i = 0; i < 12; i++) {
      const b = makeMesh(solPulseGeo, beadMat, { cast: false });
      b.renderOrder = 6;
      solStretchGroup.add(b);
      solBeads.push(b);
    }
    solenoid.add(solStretchGroup);

    const solPoleN = makePoleSprite('N', '#dc2626');
    const solPoleS = makePoleSprite('S', '#2563eb');
    solPoleN.position.set(1.34, 0.0, 0.18);
    solPoleS.position.set(-1.34, 0.0, 0.18);
    const solGripSlot = new THREE.Group();
    solGripSlot.position.set(0, -0.04, 0.64);
    solGripSlot.visible = false;
    solenoid.add(solPoleN, solPoleS, solGripSlot);

    g.add(straight, coilGrp, solenoid);
    this.s1 = {
      copperMat,
      straight,
      paper,
      straightField,
      straightBeads,
      s1IArrow,
      s1ITag,
      probe,
      probeHit,
      probeVec,
      ruler,
      paperCueGroup,
      cueDot,
      cueCross,
      paperHalo,
      paperFlowArrows,
      gripCue,
      gripHandSlot,
      coilGrp,
      coilField,
      coilBeads,
      solenoid,
      solStretchGroup,
      solMesh,
      solCapStart,
      solCapEnd,
      solSleeveStart,
      solSleeveEnd,
      solFieldCtrl,
      solCurve: null,
      solVisTurns: 0,
      solSceneLen: 0,
      solActiveArrows: 0,
      solActiveLoops: 0,
      ironCore,
      solBeads,
      solPoleN,
      solPoleS,
      solGripSlot,
    };
    this._rebuildSolenoidGeometry(this.s1, 12, 2.0, false);
  }

  // -------------------------------------------------------------------------
  // S2: Wire Force (F=BIl sin θ), Parallel Wires & Moving Charge (F=BQv sin θ)
  // -------------------------------------------------------------------------
  _buildS2Stage() {
    const g = this.stageS2;
    const copperMat = new THREE.MeshPhysicalMaterial({
      map: this.tex.drawnCopper.map,
      normalMap: this.tex.drawnCopper.normalMap,
      normalScale: new THREE.Vector2(0.7, 0.7),
      roughnessMap: this.tex.drawnCopper.roughnessMap,
      metalness: 0.94,
      roughness: 0.85,
      clearcoat: 0.75,
      clearcoatRoughness: 0.14,
      envMapIntensity: 1.55,
    });
    const brassMat = new THREE.MeshPhysicalMaterial({
      color: 0xe6b84c,
      metalness: 0.95,
      roughness: 0.22,
      clearcoat: 0.35,
      clearcoatRoughness: 0.18,
    });
    const steelShoeMat = new THREE.MeshStandardMaterial({
      map: this.tex.steel.map,
      normalMap: this.tex.steel.normalMap,
      normalScale: new THREE.Vector2(0.6, 0.6),
      roughnessMap: this.tex.steel.roughnessMap,
      metalness: 0.92,
      roughness: 0.78,
    });
    const singlePulseGeo = createCurrentPulseGeo(0.096, 0.24);
    const parallelPulseGeo = createCurrentPulseGeo(0.094, 0.24);
    const beadMat = createCurrentPulseMaterial(0.52);
    const w1CopperMat = copperMat.clone();
    const w2CopperMat = copperMat.clone();

    // Sub-mode 1: Single Wire in Horseshoe Magnet (powder-coated poles + machined pole shoes + lit 512px decals)
    const single = new THREE.Group();
    const poleGeo = new RoundedBoxGeometry(0.45, 0.88, 1.8, 4, 0.05);
    const nPole = makeMesh(
      poleGeo,
      new THREE.MeshPhysicalMaterial({
        color: 0xc22727,
        normalMap: this.tex.powder.normalMap,
        normalScale: new THREE.Vector2(0.38, 0.38),
        roughnessMap: this.tex.powder.roughnessMap,
        roughness: 1.0,
        metalness: 0.18,
        clearcoat: 0.28,
        clearcoatRoughness: 0.42,
      })
    );
    nPole.position.set(-1.12, 0, 0);
    const sPole = makeMesh(
      poleGeo,
      new THREE.MeshPhysicalMaterial({
        color: 0x1e50c8,
        normalMap: this.tex.powder.normalMap,
        normalScale: new THREE.Vector2(0.38, 0.38),
        roughnessMap: this.tex.powder.roughnessMap,
        roughness: 1.0,
        metalness: 0.18,
        clearcoat: 0.28,
        clearcoatRoughness: 0.42,
      })
    );
    sPole.position.set(1.12, 0, 0);
    const shoeGeo = new RoundedBoxGeometry(0.05, 0.84, 1.76, 2, 0.015);
    const nShoe = makeMesh(shoeGeo, steelShoeMat);
    nShoe.position.set(-0.88, 0, 0);
    const sShoe = makeMesh(shoeGeo, steelShoeMat);
    sShoe.position.set(0.88, 0, 0);
    const nDecal = makeMesh(
      new THREE.PlaneGeometry(0.42, 0.42),
      new THREE.MeshStandardMaterial({
        map: this.tex.decalN,
        roughness: 0.55,
        metalness: 0.1,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
      { cast: false, recv: true }
    );
    nDecal.position.set(-1.12, 0, 0.916);
    const sDecal = makeMesh(
      new THREE.PlaneGeometry(0.42, 0.42),
      new THREE.MeshStandardMaterial({
        map: this.tex.decalS,
        roughness: 0.55,
        metalness: 0.1,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
      { cast: false, recv: true }
    );
    sDecal.position.set(1.12, 0, 0.916);
    const yoke = makeMesh(
      new RoundedBoxGeometry(2.67, 0.28, 1.77, 3, 0.04),
      new THREE.MeshStandardMaterial({
        color: 0x334155,
        normalMap: this.tex.castIron.normalMap,
        normalScale: new THREE.Vector2(0.45, 0.45),
        metalness: 0.72,
        roughness: 0.42,
      })
    );
    yoke.position.set(0, -0.58, 0);
    single.add(nPole, sPole, nShoe, sShoe, nDecal, sDecal, yoke);

    const singleField = createSingleWireUniformField();
    single.add(singleField.group);

    const wirePivot = new THREE.Group();
    const sWire = makeMesh(new THREE.CylinderGeometry(0.06, 0.06, 2.0, 36).rotateX(Math.PI / 2), copperMat);
    for (const sz of [-0.94, 0.94]) {
      const f = makeMesh(new THREE.CylinderGeometry(0.082, 0.082, 0.12, 24).rotateX(Math.PI / 2), brassMat, { cast: false });
      f.position.z = sz;
      wirePivot.add(f);
    }
    const sBeads = [];
    for (let i = 0; i < 5; i++) {
      const b = makeMesh(singlePulseGeo, beadMat, { cast: false });
      b.renderOrder = 6;
      wirePivot.add(b);
      sBeads.push(b);
    }
    const wireEndBadgeFront = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.tex.odot,
        transparent: true,
        depthTest: true,
        depthWrite: false,
      })
    );
    wireEndBadgeFront.scale.set(0.22, 0.22, 1);
    wireEndBadgeFront.position.set(0, 0, 1.06);
    wireEndBadgeFront.renderOrder = 12;
    wirePivot.add(sWire, wireEndBadgeFront);
    single.add(wirePivot);

    const forceArrow = createVectorArrow(VEC_COLORS.F, 0.055, 0.13, 0.26);
    forceArrow.position.set(0, 0.06, 0);
    single.add(forceArrow);

    const wireThetaRig = createAngleProtractor3D({
      outerR: 0.48,
      badgeRadius: 0.66,
      refLen: 0.68,
      renderOrder: 9,
    });
    wireThetaRig.group.position.set(0, 0.072, 0);
    wireThetaRig.group.rotation.x = Math.PI / 2;
    single.add(wireThetaRig.group);

    const flemingLeftSlot = new THREE.Group();
    flemingLeftSlot.position.set(0, 0.92, 0.35);
    single.add(flemingLeftSlot);

    // 3D Catapult Field overlay (strength-graded streamlines + N->S cone chevrons + glow pocket + null X marker)
    const catapultGroup = new THREE.Group();
    const catapultShared = createCatapultSharedAssets();
    const catapultLines = new THREE.Group();
    catapultGroup.add(catapultShared.pocket, catapultLines);

    const nullMarker = new THREE.Group();
    nullMarker.userData.isHollowRing = true;
    const nullRingMat = new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: 0x67e8f9,
      emissiveIntensity: 0.78,
      roughness: 0.24,
      transparent: true,
      opacity: 0.94,
    });
    const nullSegGeo = new THREE.TorusGeometry(0.082, 0.0085, 8, 5, ((Math.PI * 2) / 12) * 0.56);
    for (let k = 0; k < 12; k++) {
      const seg = makeMesh(nullSegGeo, nullRingMat, { cast: false });
      seg.rotation.z = (k * Math.PI * 2) / 12;
      seg.renderOrder = 12;
      nullMarker.add(seg);
    }
    const nullCoreMesh = makeMesh(
      new THREE.RingGeometry(0.056, 0.080, 32),
      new THREE.MeshBasicMaterial({
        color: 0x67e8f9,
        transparent: true,
        opacity: 0.14,
        side: THREE.DoubleSide,
        depthWrite: false,
        toneMapped: false,
      }),
      { cast: false }
    );
    nullCoreMesh.renderOrder = 11;
    const nullLeader = makeMesh(
      new THREE.PlaneGeometry(0.10, 0.008),
      new THREE.MeshBasicMaterial({
        color: 0x67e8f9,
        transparent: true,
        opacity: 0.82,
        side: THREE.DoubleSide,
        depthWrite: false,
        toneMapped: false,
      }),
      { cast: false }
    );
    nullLeader.position.set(0.135, 0, 0.01);
    nullLeader.renderOrder = 12;

    const nullCv = document.createElement('canvas');
    nullCv.width = 256;
    nullCv.height = 64;
    const nctx = nullCv.getContext('2d');
    const nullTex = new THREE.CanvasTexture(nullCv);
    nullTex.colorSpace = THREE.SRGBColorSpace;
    let lastNullZh = null;
    const setNullMarkerLang = (zh) => {
      const flag = Boolean(zh);
      if (lastNullZh === flag) return;
      lastNullZh = flag;
      nctx.clearRect(0, 0, 256, 64);
      nctx.fillStyle = 'rgba(9, 13, 22, 0.92)';
      nctx.strokeStyle = 'rgba(103, 232, 249, 0.90)';
      nctx.lineWidth = 4;
      if (typeof nctx.roundRect === 'function') {
        nctx.beginPath();
        nctx.roundRect(6, 6, 244, 52, 16);
        nctx.fill();
        nctx.stroke();
      } else {
        nctx.fillRect(6, 6, 244, 52);
        nctx.strokeRect(6, 6, 244, 52);
      }
      nctx.fillStyle = '#e0f2fe';
      nctx.font = 'bold 28px system-ui, -apple-system, sans-serif';
      nctx.textAlign = 'center';
      nctx.textBaseline = 'middle';
      nctx.fillText(flag ? 'B = 0 中性點' : 'B = 0 Null', 128, 33);
      nullTex.needsUpdate = true;
    };
    setNullMarkerLang(true);

    const nullLbl = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: nullTex, transparent: true, depthWrite: false, depthTest: false })
    );
    nullLbl.renderOrder = 14;
    nullLbl.scale.set(0.48, 0.12, 1);
    nullLbl.position.set(0.42, 0.0, 0.04);
    nullMarker.add(nullCoreMesh, nullLeader, nullLbl);
    catapultGroup.add(nullMarker);
    catapultGroup.visible = false;
    single.add(catapultGroup);

    // Sub-mode 2: Parallel Current-Carrying Wires (composite 2-wire RK2 streamlines + brass ferrules)
    const parallel = new THREE.Group();
    const mkParallelWire = (mat) => {
      const wg = new THREE.Group();
      wg.add(makeMesh(new THREE.CylinderGeometry(0.048, 0.048, 2.9, 36), mat));
      for (const sy of [-1.42, 1.42]) {
        const f = makeMesh(new THREE.CylinderGeometry(0.066, 0.066, 0.12, 24), brassMat, { cast: false });
        f.position.y = sy;
        wg.add(f);
      }
      return wg;
    };
    const w1 = mkParallelWire(w1CopperMat);
    const w2 = mkParallelWire(w2CopperMat);
    w1.position.x = -0.68;
    w2.position.x = 0.68;
    const parallelField = createParallelWiresFieldController();
    const pF1 = createVectorArrow(VEC_COLORS.F, 0.044, 0.105, 0.21);
    const pF2 = createVectorArrow(VEC_COLORS.F, 0.044, 0.105, 0.21);
    pF1.position.set(-0.68, 0, 0);
    pF2.position.set(0.68, 0, 0);
    const pBeads1 = [];
    const pBeads2 = [];
    for (let i = 0; i < 6; i++) {
      const b1 = makeMesh(parallelPulseGeo, beadMat, { cast: false });
      const b2 = makeMesh(parallelPulseGeo, beadMat, { cast: false });
      b1.renderOrder = 6;
      b2.renderOrder = 6;
      parallel.add(b1, b2);
      pBeads1.push(b1);
      pBeads2.push(b2);
    }
    const pBAtTarget = createVectorArrow(VEC_COLORS.B, 0.044, 0.105, 0.22);
    pBAtTarget.visible = false;
    const pIAtTarget = createVectorArrow(VEC_COLORS.I, 0.032, 0.078, 0.16);
    pIAtTarget.visible = false;
    const pI1Arrow = createVectorArrow(VEC_COLORS.I, 0.032, 0.078, 0.16);
    const pI2Arrow = createVectorArrow(VEC_COLORS.I, 0.032, 0.078, 0.16);
    const pI1Tag = this._makeCurrentTagSprite('I₁');
    const pI2Tag = this._makeCurrentTagSprite('I₂');
    pI1Arrow.visible = false;
    pI2Arrow.visible = false;
    pI1Tag.visible = false;
    pI2Tag.visible = false;
    const pSensingCollar = makeMesh(
      new THREE.TorusGeometry(0.096, 0.015, 12, 32),
      new THREE.MeshBasicMaterial({ color: VEC_COLORS.B, transparent: true, opacity: 0.92, toneMapped: false }),
      { cast: false }
    );
    pSensingCollar.rotation.x = Math.PI / 2;
    pSensingCollar.visible = false;
    const pSourceRing = makeMesh(
      new THREE.TorusGeometry(0.088, 0.012, 10, 28),
      new THREE.MeshBasicMaterial({ color: VEC_COLORS.I, transparent: true, opacity: 0.85, toneMapped: false }),
      { cast: false }
    );
    pSourceRing.rotation.x = Math.PI / 2;
    pSourceRing.visible = false;
    const bridgeGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0.68, 0.15, 0),
      new THREE.Vector3(1.0, 0.50, 0.08),
    ]);
    const pHandBridge = new THREE.Line(
      bridgeGeo,
      new THREE.LineDashedMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.72, dashSize: 0.06, gapSize: 0.04 })
    );
    pHandBridge.computeLineDistances();
    pHandBridge.visible = false;
    const pNetLabelAnchor = new THREE.Object3D();
    pNetLabelAnchor.position.set(0, 0.15, 0);

    const parallelGripSlot = new THREE.Group();
    parallelGripSlot.position.set(-0.68, 0.78, 0);
    parallelGripSlot.visible = false;
    const parallelLeftSlot = new THREE.Group();
    parallelLeftSlot.position.set(1.12, 0.56, 0.12);
    parallelLeftSlot.visible = false;
    parallel.add(
      w1,
      w2,
      parallelField.group,
      pF1,
      pF2,
      pBAtTarget,
      pIAtTarget,
      pI1Arrow,
      pI1Tag,
      pI2Arrow,
      pI2Tag,
      pSensingCollar,
      pSourceRing,
      pHandBridge,
      pNetLabelAnchor,
      parallelGripSlot,
      parallelLeftSlot
    );

    // Sub-mode 3: Moving Charge Cyclotron / Oblique Helix (F = BQv sin θ)
    const charge = new THREE.Group();
    const orbitR = 0.95;
    const track = makeMesh(
      new THREE.TorusGeometry(orbitR, 0.018, 12, 72),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.35 }),
      { cast: false }
    );
    track.rotation.x = Math.PI / 2;
    charge.add(track);

    const helixPts = new Float32Array(181 * 3);
    const helixGeo = new THREE.BufferGeometry();
    helixGeo.setAttribute('position', new THREE.BufferAttribute(helixPts, 3));
    const helixLine = new THREE.Line(
      helixGeo,
      new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.90, toneMapped: false })
    );
    helixLine.visible = false;
    helixLine.frustumCulled = false;
    charge.add(helixLine);

    const straightGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, -0.80, 0),
      new THREE.Vector3(0, 0.80, 0),
    ]);
    const straightLine = new THREE.Line(
      straightGeo,
      new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.78, toneMapped: false })
    );
    straightLine.visible = false;
    straightLine.frustumCulled = false;
    charge.add(straightLine);

    const chargeField = createChargeUniformField();
    charge.add(chargeField.group);
    const particle = makeMesh(
      new THREE.SphereGeometry(0.11, 24, 18),
      new THREE.MeshStandardMaterial({ color: VEC_COLORS.I, emissive: VEC_COLORS.I, emissiveIntensity: 0.7 })
    );
    const vArr = createVectorArrow(VEC_COLORS.v, 0.032, 0.08, 0.18);
    const fArr = createVectorArrow(VEC_COLORS.F, 0.032, 0.08, 0.18);
    const vPerpArr = createVectorArrow(0x2dd4bf, 0.018, 0.052, 0.12);
    const vParArr = createVectorArrow(0xfbbf24, 0.018, 0.052, 0.12);
    const bRefArr = createVectorArrow(VEC_COLORS.B, 0.016, 0.044, 0.105);
    vPerpArr.visible = false;
    vParArr.visible = false;
    bRefArr.visible = false;
    const chargeThetaRig = createAngleProtractor3D({
      outerR: 0.40,
      badgeRadius: 0.56,
      refLen: 0.50,
      renderOrder: 10,
    });
    charge.add(particle, vArr, fArr, vPerpArr, vParArr, bRefArr, chargeThetaRig.group);

    g.add(single, parallel, charge);
    this.s2 = {
      copperMat,
      w1CopperMat,
      w2CopperMat,
      single,
      nPole,
      sPole,
      nDecal,
      sDecal,
      singleField,
      catapultGroup,
      catapultShared,
      catapultLines,
      nullMarker,
      nullY: 0.42,
      setNullMarkerLang,
      wirePivot,
      wireEndBadgeFront,
      sBeads,
      forceArrow,
      wireThetaRig,
      flemingLeftSlot,
      parallel,
      w1,
      w2,
      parallelField,
      pF1,
      pF2,
      pBAtTarget,
      pIAtTarget,
      pI1Arrow,
      pI1Tag,
      pI2Arrow,
      pI2Tag,
      pSensingCollar,
      pSourceRing,
      pHandBridge,
      pNetLabelAnchor,
      pBeads1,
      pBeads2,
      parallelGripSlot,
      parallelLeftSlot,
      charge,
      chargeField,
      track,
      helixLine,
      straightLine,
      orbitR,
      particle,
      vArr,
      fArr,
      vPerpArr,
      vParArr,
      bRefArr,
      chargeThetaRig,
      _lastHelixKey: '',
    };
  }

  // -------------------------------------------------------------------------
  // S0 / S3 / S4: Flagship High-Realism Analyzable Motor / Generator Assembly
  // -------------------------------------------------------------------------
  _buildFlagshipMachine() {
    const root = this.stageMachine;
    const assembly = new THREE.Group();
    assembly.name = 'realMachineAssembly';
    root.add(assembly);

    const makePart = (id, { shell = false, stage = 0, explode = [0, 0, 0] } = {}) => {
      const grp = new THREE.Group();
      grp.name = id;
      grp.userData = { partId: id, shell, stage, explode };
      assembly.add(grp);
      return grp;
    };

    // Dedicated materials per part so Xray/Hover never bleed across parts
    const mkCastMat = (color) =>
      new THREE.MeshPhysicalMaterial({
        color,
        roughness: 1.0,
        metalness: 0.35,
        clearcoat: 0.48,
        clearcoatRoughness: 0.3,
        normalMap: this.tex.castIron.normalMap,
        normalScale: new THREE.Vector2(0.45, 0.45),
        roughnessMap: this.tex.castIron.roughnessMap,
      });
    const mkSteelMat = (rough = 0.72, metal = 0.92) =>
      new THREE.MeshStandardMaterial({
        map: this.tex.steel.map,
        normalMap: this.tex.steel.normalMap,
        normalScale: new THREE.Vector2(0.55, 0.55),
        roughnessMap: this.tex.steel.roughnessMap,
        roughness: rough,
        metalness: metal,
      });
    const mkLamMat = () =>
      new THREE.MeshPhysicalMaterial({
        map: this.tex.lam.map,
        normalMap: this.tex.lam.normalMap,
        normalScale: new THREE.Vector2(0.85, 0.85),
        roughnessMap: this.tex.lam.roughnessMap,
        metalness: 0.86,
        roughness: 0.95,
        clearcoat: 0.18,
        clearcoatRoughness: 0.38,
      });
    const mkCopperMat = () =>
      new THREE.MeshPhysicalMaterial({
        map: this.tex.copper.map,
        normalMap: this.tex.copper.normalMap,
        normalScale: new THREE.Vector2(0.85, 0.85),
        roughnessMap: this.tex.copper.roughnessMap,
        metalness: 0.92,
        roughness: 0.88,
        clearcoat: 0.82,
        clearcoatRoughness: 0.14,
      });

    // 1. HOUSING (finned cast-iron frame, feet, terminal box)
    const housing = makePart('housing', { shell: true, stage: 0, explode: [0, 2.25, 0] });
    const housingMat = mkCastMat(0x28405a);
    housing.add(
      makeMesh(
        latheZ([
          [0.94, -0.88],
          [1.04, -0.88],
          [1.04, 0.88],
          [0.94, 0.88],
          [0.94, -0.88],
        ], 56),
        housingMat
      )
    );
    // Radial cooling fins (pre-filter out bottom feet band so bounding box stays exact)
    const finAngles = [];
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2;
      if (Math.sin(a) >= -0.78) finAngles.push(a);
    }
    housing.add(
      makeInstanced(new THREE.BoxGeometry(0.036, 0.14, 1.62), housingMat, finAngles.length, (i, p, q) => {
        const a = finAngles[i];
        q.setFromAxisAngle(new THREE.Vector3(0, 0, 1), a - Math.PI / 2);
        p.set(Math.cos(a) * 1.1, Math.sin(a) * 1.1, 0);
      })
    );
    // Stationary pedestal (feet + bolts + base plate) so exploding housing lifts cleanly above rotor!
    const pedestal = makePart('pedestal', { stage: 0, explode: [0, 0, 0] });
    for (const sx of [-0.62, 0.62]) {
      const foot = makeMesh(new RoundedBoxGeometry(0.42, 0.22, 1.68, 2, 0.03), housingMat);
      foot.position.set(sx, -1.04, 0);
      pedestal.add(foot);
      for (const sz of [-0.56, 0.56]) {
        const bolt = makeMesh(new THREE.CylinderGeometry(0.05, 0.05, 0.06, 6), mkSteelMat(0.25, 0.92));
        bolt.position.set(sx, -0.92, sz);
        pedestal.add(bolt);
      }
    }
    const basePlate = makeMesh(new RoundedBoxGeometry(2.15, 0.12, 2.05, 2, 0.025), mkCastMat(0x1f2937));
    basePlate.position.set(0, -1.21, 0);
    pedestal.add(basePlate);
    // Junction terminal box on top of housing
    const tbox = makeMesh(new RoundedBoxGeometry(0.58, 0.28, 0.56, 2, 0.03), housingMat);
    tbox.position.set(0, 1.16, -0.15);
    const tlid = makeMesh(new RoundedBoxGeometry(0.62, 0.06, 0.6, 2, 0.02), mkCastMat(0x365272));
    tlid.position.set(0, 1.32, -0.15);
    housing.add(tbox, tlid);

    // 2. FRONT & REAR END SHIELDS
    const buildEndShield = (id, zBase, dir, explodeZ) => {
      const es = makePart(id, { shell: true, stage: 0, explode: [0, 0, explodeZ] });
      const m = mkCastMat(0x324d6b);
      const prof = [
        [0.26, zBase],
        [1.04, zBase],
        [1.04, zBase + dir * 0.09],
        [0.62, zBase + dir * 0.16],
        [0.36, zBase + dir * 0.22],
        [0.26, zBase + dir * 0.22],
        [0.26, zBase],
      ];
      es.add(makeMesh(latheZ(dir > 0 ? prof : prof.reverse(), 52), m));
      es.add(
        makeInstanced(
          new THREE.CylinderGeometry(0.045, 0.045, 0.08, 6).rotateX(Math.PI / 2),
          mkSteelMat(0.24, 0.92),
          6,
          (i, p) => {
            const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
            p.set(Math.cos(a) * 0.92, Math.sin(a) * 0.92, zBase + dir * 0.11);
          }
        )
      );
      return es;
    };
    const frontShield = buildEndShield('frontShield', 0.884, 1, 3.56);
    const rearShield = buildEndShield('rearShield', -0.884, -1, -1.42);

    // 3. COOLING FAN & SHROUD (both stage 0 so rearShield never passes through coolingFan)
    const fanCover = makePart('fanCover', { shell: true, stage: 0, explode: [0, 0, -3.45] });
    fanCover.add(
      makeMesh(
        latheZ([
          [0.98, -0.94],
          [1.02, -0.94],
          [1.02, -1.32],
          [0.86, -1.44],
          [0.42, -1.46],
          [0.4, -1.42],
          [0.82, -1.4],
          [0.97, -1.29],
          [0.97, -0.94],
        ], 48),
        mkCastMat(0x23384f)
      )
    );
    const coolingFan = makePart('coolingFan', { stage: 0, explode: [0, 0, -2.55] });
    const fanSpin = new THREE.Group();
    const fanMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.42, metalness: 0.35 });
    fanSpin.add(makeMesh(latheZ([[0.13, -1.3], [0.24, -1.3], [0.24, -1.14], [0.13, -1.14]], 28), fanMat));
    fanSpin.add(
      makeInstanced(new THREE.BoxGeometry(0.032, 0.56, 0.16), fanMat, 10, (i, p, q) => {
        const a = (i / 10) * Math.PI * 2;
        q.setFromAxisAngle(new THREE.Vector3(0, 0, 1), a).multiply(
          new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.36)
        );
        p.set(Math.cos(a) * 0.48, Math.sin(a) * 0.48, -1.22);
      })
    );
    coolingFan.add(fanSpin);

    // 4. FRONT & REAR BALL BEARINGS
    const buildBearing = (id, zPos, explodeZ) => {
      const b = makePart(id, { stage: 1, explode: [0, 0, explodeZ] });
      const sm = mkSteelMat(0.18, 0.96);
      b.add(makeMesh(latheZ([[0.21, zPos - 0.05], [0.254, zPos - 0.05], [0.254, zPos + 0.05], [0.21, zPos + 0.05], [0.21, zPos - 0.05]], 36), sm));
      b.add(makeMesh(latheZ([[0.125, zPos - 0.05], [0.165, zPos - 0.05], [0.165, zPos + 0.05], [0.125, zPos + 0.05], [0.125, zPos - 0.05]], 36), sm));
      b.add(
        makeInstanced(new THREE.SphereGeometry(0.032, 12, 10), sm, 9, (i, p) => {
          const a = (i / 9) * Math.PI * 2;
          p.set(Math.cos(a) * 0.188, Math.sin(a) * 0.188, zPos);
        })
      );
      return b;
    };
    const frontBearing = buildBearing('frontBearing', 0.97, 3.10);
    const rearBearing = buildBearing('rearBearing', -0.97, -0.92);

    // 5. STATOR POLES (Split radially along ±X so they never hit housing or rotor!)
    const statorPoleLeft = makePart('statorPoles', { stage: 1, explode: [-1.55, 0, 0] });
    const statorPoleRight = makePart('statorPoles', { stage: 1, explode: [1.55, 0, 0] });
    const nMat = new THREE.MeshPhysicalMaterial({
      color: 0xc22727,
      normalMap: this.tex.powder.normalMap,
      normalScale: new THREE.Vector2(0.38, 0.38),
      roughnessMap: this.tex.powder.roughnessMap,
      roughness: 1.0,
      metalness: 0.18,
      clearcoat: 0.28,
      clearcoatRoughness: 0.42,
    });
    const sMat = new THREE.MeshPhysicalMaterial({
      color: 0x1e50c8,
      normalMap: this.tex.powder.normalMap,
      normalScale: new THREE.Vector2(0.38, 0.38),
      roughnessMap: this.tex.powder.roughnessMap,
      roughness: 1.0,
      metalness: 0.18,
      clearcoat: 0.28,
      clearcoatRoughness: 0.42,
    });
    const mkPoleDecalMat = (map) =>
      new THREE.MeshStandardMaterial({
        map,
        roughness: 0.55,
        metalness: 0.1,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
    const flatLeft = new THREE.Group();
    const flatRight = new THREE.Group();
    const nFlat = makeMesh(new RoundedBoxGeometry(0.24, 0.88, 1.02, 3, 0.03), nMat);
    nFlat.position.set(-0.79, 0, -0.14);
    const sFlat = makeMesh(new RoundedBoxGeometry(0.24, 0.88, 1.02, 3, 0.03), sMat);
    sFlat.position.set(0.79, 0, -0.14);
    const nFlatD = makeMesh(new THREE.PlaneGeometry(0.28, 0.28), mkPoleDecalMat(this.tex.decalN), { cast: false, recv: true });
    nFlatD.position.set(-0.79, 0, 0.386);
    const sFlatD = makeMesh(new THREE.PlaneGeometry(0.28, 0.28), mkPoleDecalMat(this.tex.decalS), { cast: false, recv: true });
    sFlatD.position.set(0.79, 0, 0.386);
    flatLeft.add(nFlat, nFlatD);
    flatRight.add(sFlat, sFlatD);

    const curvedLeft = new THREE.Group();
    const curvedRight = new THREE.Group();
    const nCurved = makeMesh(createCurvedPoleGeometry(0.61, 0.91, Math.PI * 0.68, 1.02, true), nMat);
    nCurved.position.z = -0.14;
    const sCurved = makeMesh(createCurvedPoleGeometry(0.61, 0.91, Math.PI * 0.68, 1.02, false), sMat);
    sCurved.position.z = -0.14;
    const nCurvedD = makeMesh(new THREE.PlaneGeometry(0.26, 0.26), mkPoleDecalMat(this.tex.decalN), { cast: false, recv: true });
    nCurvedD.position.set(-0.76, 0, 0.398);
    const sCurvedD = makeMesh(new THREE.PlaneGeometry(0.26, 0.26), mkPoleDecalMat(this.tex.decalS), { cast: false, recv: true });
    sCurvedD.position.set(0.76, 0, 0.398);
    curvedLeft.add(nCurved, nCurvedD);
    curvedRight.add(sCurved, sCurvedD);
    statorPoleLeft.add(flatLeft, curvedLeft);
    statorPoleRight.add(flatRight, curvedRight);

    // Translucent air-gap B-field streamlines (uniform vs curved radial), attached to root so Exploder never displaces them
    const fieldGroup = new THREE.Group();
    const machineAirGap = createMachineAirGapFields();
    const uniformField = machineAirGap.uniformGroup;
    const radialField = machineAirGap.radialGroup;
    fieldGroup.add(uniformField, radialField);
    root.add(fieldGroup);

    // 6. ROTOR CORE (Shaft + Laminated Silicon-Steel Slotted Armature)
    const rotorCore = makePart('rotorCore', { stage: 1, explode: [0, 0, 0] });
    const rotorSpin = new THREE.Group();
    rotorCore.add(rotorSpin);
    const shaft = makeMesh(
      latheZ([
        [0.001, -1.42],
        [0.115, -1.42],
        [0.115, 1.18],
        [0.095, 1.2],
        [0.095, 1.48],
        [0.001, 1.48],
      ], 32),
      mkSteelMat(0.22, 0.94)
    );
    rotorSpin.add(shaft);

    const lamCoreMesh = makeMesh(createSlottedCoreGeometry(0.51, 0.12, 12, 0.88), mkLamMat());
    lamCoreMesh.position.z = -0.14;
    rotorSpin.add(lamCoreMesh);

    // 7. ARMATURE COILS (Simple 1-turn / 4-turn <-> Multi-Slot Copper Drum)
    const armatureCoils = makePart('armatureCoils', { stage: 1, explode: [0, 0, 2.60] });
    const coilSpin = new THREE.Group();
    armatureCoils.add(coilSpin);
    const coilMatA = new THREE.MeshPhysicalMaterial({
      color: 0xea580c,
      metalness: 0.78,
      roughness: 0.24,
      clearcoat: 0.65,
      clearcoatRoughness: 0.16,
      emissive: 0x7c2d12,
      emissiveIntensity: 0.1,
    });
    const coilMatB = new THREE.MeshPhysicalMaterial({
      color: 0x0284c7,
      metalness: 0.78,
      roughness: 0.24,
      clearcoat: 0.65,
      clearcoatRoughness: 0.16,
      emissive: 0x0c4a6e,
      emissiveIntensity: 0.1,
    });
    const enamelMat = mkCopperMat();

    const buildRectHalfCoil = (sideSign, mat, xOff = 0.44, zLen = 0.88) => {
      const zFront = 0.3;
      const zBack = zFront - zLen;
      const pts = [
        new THREE.Vector3(sideSign * 0.16, 0, zFront + 0.14),
        new THREE.Vector3(sideSign * xOff, 0, zFront),
        new THREE.Vector3(sideSign * xOff, 0, zBack),
        new THREE.Vector3(0, 0, zBack - 0.1),
      ];
      return makeMesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 36, 0.036, 14, false), mat);
    };

    const simpleCoil1 = new THREE.Group();
    simpleCoil1.add(buildRectHalfCoil(-1, coilMatA, 0.45, 0.88), buildRectHalfCoil(1, coilMatB, 0.45, 0.88));

    // 4-turn bundled simple coil (strictly inside simpleCoil1 Box3 so zero explode regressions)
    const simpleCoil4 = new THREE.Group();
    const turnOffsets = [-0.052, -0.017, 0.017, 0.052];
    turnOffsets.forEach((off, idx) => {
      const xOff = 0.44 + off * 0.5;
      const yOff = (idx - 1.5) * 0.022;
      const zOff = (idx - 1.5) * 0.02;
      const zFront = 0.28 + zOff;
      const zBack = -0.56 - zOff;
      const buildTurnHalf = (sideSign, mat) => {
        const pts = [
          new THREE.Vector3(sideSign * 0.16, yOff, zFront + 0.12),
          new THREE.Vector3(sideSign * xOff, yOff, zFront),
          new THREE.Vector3(sideSign * xOff, yOff, zBack),
          new THREE.Vector3(0, yOff, zBack - 0.08),
        ];
        return makeMesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 32, 0.022, 12, false), mat);
      };
      simpleCoil4.add(buildTurnHalf(-1, coilMatA), buildTurnHalf(1, coilMatB));
    });

    // Front current badges anchored on coilSpin so both 1-turn and 4-turn simple builds show live odot/otimes/open
    const badgeA = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex.odot, depthTest: true, depthWrite: false }));
    badgeA.scale.set(0.22, 0.22, 1);
    badgeA.position.set(-0.45, 0, 0.47);
    badgeA.renderOrder = 8;
    const badgeB = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex.otimes, depthTest: true, depthWrite: false }));
    badgeB.scale.set(0.22, 0.22, 1);
    badgeB.position.set(0.45, 0, 0.47);
    badgeB.renderOrder = 8;
    coilSpin.add(badgeA, badgeB);

    const multiCoilDrum = new THREE.Group();
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI;
      const cg = new THREE.Group();
      cg.rotation.z = a;
      const m = k === 0 ? coilMatA : enamelMat;
      const bar1 = makeMesh(new THREE.CylinderGeometry(0.042, 0.042, 0.94, 14).rotateX(Math.PI / 2), m);
      bar1.position.set(-0.43, 0, -0.14);
      const bar2 = makeMesh(new THREE.CylinderGeometry(0.042, 0.042, 0.94, 14).rotateX(Math.PI / 2), k === 0 ? coilMatB : enamelMat);
      bar2.position.set(0.43, 0, -0.14);
      const endR = 0.415 + k * 0.008;
      const endF = makeMesh(new THREE.TorusGeometry(endR, 0.032, 12, 24, Math.PI), enamelMat);
      endF.position.set(0, 0, 0.33 + k * 0.008);
      const endB = makeMesh(new THREE.TorusGeometry(endR, 0.032, 12, 24, Math.PI), enamelMat);
      endB.position.set(0, 0, -0.61 - k * 0.008);
      cg.add(bar1, bar2, endF, endB);
      multiCoilDrum.add(cg);
    }

    // Full closed-loop paths for simple (1/4-turn) and practical (multi-slot k=0) copper coil current flow
    const simpleCoilFlowCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(0.18, 0, 0.43),
        new THREE.Vector3(0.45, 0, 0.30),
        new THREE.Vector3(0.45, 0, -0.14),
        new THREE.Vector3(0.45, 0, -0.58),
        new THREE.Vector3(0, 0, -0.68),
        new THREE.Vector3(-0.45, 0, -0.58),
        new THREE.Vector3(-0.45, 0, -0.14),
        new THREE.Vector3(-0.45, 0, 0.30),
        new THREE.Vector3(-0.18, 0, 0.43),
      ],
      false,
      'centripetal',
      0.25
    );
    const practicalCoilFlowCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(0.465, 0, 0.30),
        new THREE.Vector3(0.465, 0, -0.14),
        new THREE.Vector3(0.465, 0, -0.58),
        new THREE.Vector3(0.32, 0.30, -0.65),
        new THREE.Vector3(0, 0.44, -0.66),
        new THREE.Vector3(-0.32, 0.30, -0.65),
        new THREE.Vector3(-0.465, 0, -0.58),
        new THREE.Vector3(-0.465, 0, -0.14),
        new THREE.Vector3(-0.465, 0, 0.30),
        new THREE.Vector3(-0.32, 0.30, 0.38),
        new THREE.Vector3(0, 0.44, 0.39),
        new THREE.Vector3(0.32, 0.30, 0.38),
      ],
      true,
      'centripetal',
      0.3
    );

    const currentBeads = [];
    const cBeadGeo = createCurrentPulseGeo(0.062, 0.145);
    const cBeadMat = createCurrentPulseMaterial(0.55);
    for (let i = 0; i < 12; i++) {
      const b = makeMesh(cBeadGeo, cBeadMat, { cast: false });
      b.renderOrder = 6;
      coilSpin.add(b);
      currentBeads.push(b);
    }
    coilSpin.add(simpleCoil1, simpleCoil4, multiCoilDrum);

    // 8. COMMUTATOR / SLIP RINGS (Hot-Swappable, lathe-turned copper w/ brush wear track!)
    const commutatorRig = makePart('commutatorRig', { stage: 1, explode: [0, 0, 2.92] });
    const commSpin = new THREE.Group();
    commutatorRig.add(commSpin);
    const micaMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.88, metalness: 0.05 });
    const copperCommA = new THREE.MeshPhysicalMaterial({
      map: this.tex.turnedCopper.map,
      normalMap: this.tex.turnedCopper.normalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: this.tex.turnedCopper.roughnessMap,
      roughness: 1.0,
      metalness: 0.96,
      clearcoat: 0.25,
      clearcoatRoughness: 0.3,
    });
    const copperCommB = new THREE.MeshPhysicalMaterial({
      map: this.tex.turnedCopper.map,
      normalMap: this.tex.turnedCopper.normalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: this.tex.turnedCopper.roughnessMap,
      color: 0xe6b89c,
      roughness: 1.0,
      metalness: 0.94,
      clearcoat: 0.22,
      clearcoatRoughness: 0.32,
    });
    const redRingMat = new THREE.MeshPhysicalMaterial({ color: 0xef4444, metalness: 0.45, roughness: 0.26, clearcoat: 0.4 });
    const blueRingMat = new THREE.MeshPhysicalMaterial({ color: 0x0ea5e9, metalness: 0.45, roughness: 0.26, clearcoat: 0.4 });
    const brassRingMat = new THREE.MeshPhysicalMaterial({
      color: 0xeab308,
      normalMap: this.tex.turnedCopper.normalMap,
      normalScale: new THREE.Vector2(0.35, 0.35),
      roughnessMap: this.tex.turnedCopper.roughnessMap,
      metalness: 0.94,
      roughness: 0.85,
      clearcoat: 0.28,
      clearcoatRoughness: 0.25,
    });

    // Split-ring (Red half = Side A, Blue half = Side B, clear dark mica gap at 90/270 deg)
    const splitRing2 = new THREE.Group();
    const coreHub = makeMesh(new THREE.CylinderGeometry(0.190, 0.190, 0.29, 28).rotateX(Math.PI / 2), micaMat);
    coreHub.position.z = 0.6;
    coreHub.userData.noSpotlight = true;
    const halfLeft = buildCurvedCommutatorSegment(0.20, 0.26, 0.26, Math.PI * 0.59, Math.PI * 0.82, redRingMat);
    halfLeft.position.z = 0.6;
    halfLeft.userData.spotlightSelfTint = true;
    const halfRight = buildCurvedCommutatorSegment(0.20, 0.26, 0.26, -Math.PI * 0.41, Math.PI * 0.82, blueRingMat);
    halfRight.position.z = 0.6;
    halfRight.userData.spotlightSelfTint = true;
    splitRing2.add(coreHub, halfLeft, halfRight);

    // 12-segment multi-coil copper commutator
    const multiComm = new THREE.Group();
    const mHub = makeMesh(new THREE.CylinderGeometry(0.190, 0.190, 0.3, 32).rotateX(Math.PI / 2), micaMat);
    mHub.position.z = 0.6;
    mHub.userData.noSpotlight = true;
    multiComm.add(mHub);
    for (let s = 0; s < 12; s++) {
      const sa = (s / 12) * Math.PI * 2 + 0.03;
      const seg = buildCurvedCommutatorSegment(0.202, 0.265, 0.26, sa, (Math.PI * 2) / 12 - 0.06, s % 2 === 0 ? copperCommA : copperCommB);
      seg.position.z = 0.6;
      multiComm.add(seg);
    }

    // Dual continuous brass slip rings (A.C. generator / slip-ring trap)
    const slipRings = new THREE.Group();
    const srHub = makeMesh(new THREE.CylinderGeometry(0.185, 0.185, 0.36, 32).rotateX(Math.PI / 2), micaMat);
    srHub.position.z = 0.6;
    srHub.userData.noSpotlight = true;
    const sr1 = makeMesh(latheZ([[0.21, 0.47], [0.265, 0.47], [0.265, 0.57], [0.21, 0.57], [0.21, 0.47]], 42), brassRingMat);
    const sr2 = makeMesh(latheZ([[0.21, 0.63], [0.265, 0.63], [0.265, 0.73], [0.21, 0.73], [0.21, 0.63]], 42), brassRingMat);
    slipRings.add(srHub, sr1, sr2);

    commSpin.add(splitRing2, multiComm, slipRings);

    // 9. SPRING-LOADED CARBON BRUSH ASSEMBLY (Split laterally along ±X so brushes flank commutator cleanly)
    const brushLeftPart = makePart('brushAssembly', { stage: 1, explode: [-0.78, 0, 2.92] });
    const brushRightPart = makePart('brushAssembly', { stage: 1, explode: [0.78, 0, 2.92] });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xca8a04, metalness: 0.88, roughness: 0.3 });
    const carbonMat = new THREE.MeshStandardMaterial({ map: this.tex.carbon, roughness: 0.88, metalness: 0.08 });
    const wireMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0x991b1b,
      emissiveIntensity: 0.0,
      roughness: 0.45,
    });
    const wireMatNeg = new THREE.MeshStandardMaterial({
      color: 0x3b82f6,
      emissive: 0x1d4ed8,
      emissiveIntensity: 0.0,
      roughness: 0.45,
    });
    const leadMatOpen = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.65 });

    const brushLeft = new THREE.Group();
    const brushRight = new THREE.Group();
    const brushAnchorL = new THREE.Object3D();
    const brushAnchorR = new THREE.Object3D();
    let brushBlockL = null;
    let brushBlockR = null;
    for (const [part, grp, sgn, anchor] of [
      [brushLeftPart, brushLeft, -1, brushAnchorL],
      [brushRightPart, brushRight, 1, brushAnchorR],
    ]) {
      const block = makeMesh(new RoundedBoxGeometry(0.14, 0.068, 0.09, 2, 0.012), carbonMat);
      block.position.set(sgn * 0.335, 0, 0.6);
      if (sgn < 0) brushBlockL = block;
      else brushBlockR = block;
      const holder = makeMesh(new RoundedBoxGeometry(0.19, 0.105, 0.13, 2, 0.015), brassMat);
      holder.position.set(sgn * 0.46, 0, 0.6);
      const spring = makeMesh(createHelicalSpringGeo(0.036, 0.18, 4, 0.01), mkSteelMat(0.22, 0.92));
      spring.rotation.z = Math.PI / 2;
      spring.position.set(sgn * 0.54, 0, 0.6);
      const lug = makeMesh(new THREE.CylinderGeometry(0.028, 0.028, 0.06, 12).rotateZ(Math.PI / 2), brassMat, { cast: false });
      lug.position.set(sgn * 0.62, 0, 0.6);
      anchor.position.set(sgn * 0.65, 0, 0.6);
      grp.add(block, holder, spring, lug, anchor);
      part.add(grp);
    }

    // 10. EXTERNAL COUPLING (stage 0 so frontShield never passes through it mid-animation!)
    const externalCoupling = makePart('externalCoupling', { stage: 0, explode: [0, 0, 3.74] });
    const motorPack = new THREE.Group();
    const packBody = makeMesh(new RoundedBoxGeometry(1.12, 0.44, 0.50, 2, 0.04), mkCastMat(0x1e293b));
    packBody.position.set(0, -0.88, 1.54);
    const termP = makeMesh(new THREE.CylinderGeometry(0.055, 0.055, 0.08, 16), wireMat);
    termP.position.set(0.34, -0.64, 1.48);
    const termN = makeMesh(new THREE.CylinderGeometry(0.055, 0.055, 0.08, 16), wireMatNeg);
    termN.position.set(-0.34, -0.64, 1.48);
    const motorTermAnchorL = new THREE.Object3D();
    motorTermAnchorL.position.set(-0.34, -0.60, 1.48);
    const motorTermAnchorR = new THREE.Object3D();
    motorTermAnchorR.position.set(0.34, -0.60, 1.48);
    const switchArm = makeMesh(new RoundedBoxGeometry(0.18, 0.05, 0.06, 2, 0.01), brassMat);
    switchArm.position.set(0, -0.64, 1.62);

    // Standard 3D DC Battery cell symbol mounted on front face of motorPack (stays inside z<=1.84 Box3!)
    const batterySymbol = new THREE.Group();
    batterySymbol.position.set(0, -0.88, 1.81);
    const batLong = makeMesh(new RoundedBoxGeometry(0.045, 0.30, 0.045, 2, 0.008), new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.35, metalness: 0.2 }), { cast: false });
    batLong.position.x = 0.11;
    const batShort = makeMesh(new RoundedBoxGeometry(0.075, 0.16, 0.045, 2, 0.008), new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.42, metalness: 0.3 }), { cast: false });
    batShort.position.x = -0.11;
    const batBar = makeMesh(new THREE.BoxGeometry(0.16, 0.03, 0.025), new THREE.MeshStandardMaterial({ color: 0x94a3b8 }), { cast: false });
    batterySymbol.add(batLong, batShort, batBar);
    motorPack.add(packBody, termP, termN, motorTermAnchorL, motorTermAnchorR, switchArm, batterySymbol);

    // S4 Generator Load: Insulated Bakelite Edison Lamp Holder + Dual Binding Posts + Visible Brass Contact Straps
    const genLoad = new THREE.Group();
    const bulbAssembly = new THREE.Group();
    bulbAssembly.position.set(1.16, -0.42, 1.52);

    const bakeliteMat = new THREE.MeshPhysicalMaterial({
      color: 0x1e2430,
      roughness: 0.46,
      metalness: 0.14,
      clearcoat: 0.24,
      clearcoatRoughness: 0.42,
    });
    const ceramicMat = new THREE.MeshStandardMaterial({
      color: 0xd6d3d1,
      roughness: 0.58,
      metalness: 0.05,
    });
    const footMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9, metalness: 0.02 });
    const holderBase = makeMesh(new RoundedBoxGeometry(0.68, 0.12, 0.42, 3, 0.024), bakeliteMat);
    holderBase.position.set(0, -0.20, 0);
    bulbAssembly.add(holderBase);
    for (const fx of [-0.26, 0.26]) {
      for (const fz of [-0.14, 0.14]) {
        const foot = makeMesh(new THREE.CylinderGeometry(0.035, 0.038, 0.022, 12), footMat, { cast: false });
        foot.position.set(fx, -0.27, fz);
        bulbAssembly.add(foot);
      }
    }
    // Recessed ceramic socket base + partial collar so both internal contacts remain visible
    const socketDisc = makeMesh(new THREE.CylinderGeometry(0.145, 0.155, 0.05, 28), ceramicMat, { cast: false });
    socketDisc.position.set(0, -0.125, 0);
    const socketRing = makeMesh(new THREE.TorusGeometry(0.132, 0.024, 10, 28), ceramicMat, { cast: false });
    socketRing.rotation.x = Math.PI / 2;
    socketRing.position.set(0, -0.095, 0);
    bulbAssembly.add(socketDisc, socketRing);

    const bulbBrassMat = new THREE.MeshPhysicalMaterial({
      color: 0xe6b84c,
      metalness: 0.95,
      roughness: 0.22,
      clearcoat: 0.35,
      clearcoatRoughness: 0.18,
    });

    // Dual lab binding posts: neutral anodized slate collar + brass cap (non-polarized lamp load)
    const neutralCollarMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.48, metalness: 0.35 });
    const bulbTermAnchorL = new THREE.Object3D();
    bulbTermAnchorL.position.set(-0.23, -0.04, 0.08);
    const bulbTermAnchorR = new THREE.Object3D();
    bulbTermAnchorR.position.set(0.23, -0.04, 0.08);
    for (const tx of [-0.23, 0.23]) {
      const collar = makeMesh(new THREE.CylinderGeometry(0.042, 0.046, 0.045, 16), neutralCollarMat, { cast: false });
      collar.position.set(tx, -0.118, 0.08);
      const post = makeMesh(new THREE.CylinderGeometry(0.028, 0.028, 0.068, 16), bulbBrassMat, { cast: false });
      post.position.set(tx, -0.078, 0.08);
      const cap = makeMesh(new THREE.CylinderGeometry(0.038, 0.038, 0.028, 16), bulbBrassMat, { cast: false });
      cap.position.set(tx, -0.046, 0.08);
      bulbAssembly.add(collar, post, cap);
    }
    // Visible brass contact strap from Left post to side brass screw shell
    const strapSide = makeMesh(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(-0.23, -0.125, 0.08),
          new THREE.Vector3(-0.16, -0.112, 0.05),
          new THREE.Vector3(-0.095, -0.095, 0.01),
        ]),
        12, 0.012, 8, false
      ),
      bulbBrassMat,
      { cast: false }
    );
    // Visible brass contact strap from Right post to bottom central contact tip (routed under insulating washer)
    const strapBottom = makeMesh(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(0.23, -0.125, 0.08),
          new THREE.Vector3(0.14, -0.138, 0.04),
          new THREE.Vector3(0.0, -0.142, 0.0),
        ]),
        12, 0.012, 8, false
      ),
      bulbBrassMat,
      { cast: false }
    );
    bulbAssembly.add(bulbTermAnchorL, bulbTermAnchorR, strapSide, strapBottom);

    // Lathe-spun Edison pear bulb seated squarely inside the lamp holder
    const bulbGrp = new THREE.Group();
    bulbGrp.position.set(0, 0.14, 0);
    bulbGrp.scale.setScalar(0.54);
    for (let t = 0; t < 4; t++) {
      const ring = makeMesh(new THREE.TorusGeometry(0.185, 0.024, 10, 32), bulbBrassMat, { cast: false });
      ring.rotation.x = Math.PI / 2;
      ring.position.y = -0.44 + t * 0.056;
      bulbGrp.add(ring);
    }
    const bulbSocket = makeMesh(new THREE.CylinderGeometry(0.18, 0.16, 0.28, 32), bulbBrassMat);
    bulbSocket.position.y = -0.36;
    const contactTip = makeMesh(
      new THREE.SphereGeometry(0.09, 20, 12),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.38, metalness: 0.85 }),
      { cast: false }
    );
    contactTip.position.y = -0.52;
    const stem = makeMesh(
      new THREE.CylinderGeometry(0.035, 0.075, 0.36, 16),
      new THREE.MeshPhysicalMaterial({ color: 0xdbeafe, roughness: 0.15, transparent: true, opacity: 0.45 }),
      { cast: false }
    );
    stem.position.y = -0.08;
    const postMat = mkSteelMat(0.22, 0.94);
    for (const sx of [-0.08, 0.08]) {
      const post = makeMesh(new THREE.CylinderGeometry(0.008, 0.008, 0.28, 8), postMat, { cast: false });
      post.position.set(sx, 0.14, 0);
      bulbGrp.add(post);
    }
    const fPts = [];
    for (let i = 0; i <= 72; i++) {
      const u = i / 72;
      const a = u * 9 * Math.PI * 2;
      fPts.push(new THREE.Vector3(-0.08 + u * 0.16, 0.28 + Math.sin(u * Math.PI) * 0.04 + Math.cos(a) * 0.018, Math.sin(a) * 0.018));
    }
    const filamentCurve = new THREE.CatmullRomCurve3(fPts);
    const filamentMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      emissive: 0x000000,
      emissiveIntensity: 0.0,
      roughness: 0.35,
      metalness: 0.65,
    });
    const filament = makeMesh(new THREE.TubeGeometry(filamentCurve, 72, 0.015, 6, false), filamentMat, { cast: false });
    const filamentAuraMat = new THREE.MeshBasicMaterial({
      color: 0xfff3b0,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const filamentAura = makeMesh(new THREE.TubeGeometry(filamentCurve, 56, 0.032, 6, false), filamentAuraMat, { cast: false });
    filamentAura.renderOrder = 6;
    filamentAura.visible = false;
    const bulbGlowMat = new THREE.MeshBasicMaterial({
      color: 0xffc845,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const bulbGlow = makeMesh(new THREE.SphereGeometry(0.28, 22, 16), bulbGlowMat, { cast: false });
    bulbGlow.position.set(0, 0.29, 0);
    bulbGlow.renderOrder = 7;
    bulbGlow.visible = false;
    const pearPts = [
      [0.185, -0.22], [0.20, -0.10], [0.24, 0.02], [0.33, 0.16],
      [0.37, 0.30], [0.33, 0.44], [0.22, 0.56], [0.09, 0.62], [0.001, 0.635],
    ].map(([r, y]) => new THREE.Vector2(r, y));
    const bulbGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0xcbd5e1,
      emissive: 0x000000,
      emissiveIntensity: 0.0,
      roughness: 0.06,
      metalness: 0.0,
      transparent: true,
      opacity: 0.24,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      reflectivity: 0.9,
      depthWrite: false,
      envMapIntensity: 1.75,
    });
    const bulbGlass = makeMesh(new THREE.LatheGeometry(pearPts, 36), bulbGlassMat, { cast: false });
    bulbGlass.renderOrder = 8;
    const { haloTex: bulbHaloTex, raysTex: bulbRaysTex } = createBulbGlowTextures();
    const bulbHaloSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: bulbHaloTex,
        color: 0xffd25a,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        depthTest: true,
        toneMapped: false,
      })
    );
    bulbHaloSprite.position.set(0, 0.29, 0);
    bulbHaloSprite.renderOrder = 10;
    bulbHaloSprite.visible = false;
    const bulbRaysSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: bulbRaysTex,
        color: 0xffe694,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        depthTest: true,
        toneMapped: false,
      })
    );
    bulbRaysSprite.position.set(0, 0.29, 0);
    bulbRaysSprite.renderOrder = 11;
    bulbRaysSprite.visible = false;
    bulbGrp.add(bulbSocket, contactTip, stem, filament, filamentAura, bulbGlow, bulbGlass, bulbHaloSprite, bulbRaysSprite);
    const bulbLight = new THREE.PointLight(0xffbe42, 0, 5.2, 1.5);
    bulbLight.position.set(0, 0.29, 0);
    bulbAssembly.add(bulbGrp, bulbLight);

    // Drive crank attached to front shaft in Generator mode
    const crankArm = new THREE.Group();
    const armBar = makeMesh(new RoundedBoxGeometry(0.12, 0.56, 0.06, 2, 0.02), mkSteelMat(0.25, 0.92));
    armBar.position.set(0, 0.26, 1.44);
    const knob = makeMesh(new THREE.CylinderGeometry(0.05, 0.05, 0.22, 16).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.4 }));
    knob.position.set(0, 0.5, 1.56);
    crankArm.add(armBar, knob);
    genLoad.add(bulbAssembly, crankArm);
    externalCoupling.add(motorPack, genLoad);

    // 10a. DYNAMIC FLEXIBLE EXTERNAL HARNESS (mounted on root OUTSIDE assembly/machine.parts so wires persist 0%-100% explode!)
    const externalLeadsGroup = new THREE.Group();
    const leadLeft = makeMesh(new THREE.BufferGeometry(), wireMat, { cast: true });
    const leadRight = makeMesh(new THREE.BufferGeometry(), wireMatNeg, { cast: true });
    const plugGeo = new THREE.SphereGeometry(0.036, 12, 10);
    const extPlugStartL = makeMesh(plugGeo, brassMat, { cast: false });
    const extPlugStartR = makeMesh(plugGeo, brassMat, { cast: false });
    const extPlugEndL = makeMesh(plugGeo, brassMat, { cast: false });
    const extPlugEndR = makeMesh(plugGeo, brassMat, { cast: false });
    const extPulseGeo = createCurrentPulseGeo(0.044, 0.125);
    const extPulseMat = createCurrentPulseMaterial(0.52);
    const extBeadsL = [];
    const extBeadsR = [];
    for (let i = 0; i < 7; i++) {
      const bl = makeMesh(extPulseGeo, extPulseMat, { cast: false });
      const br = makeMesh(extPulseGeo, extPulseMat, { cast: false });
      bl.renderOrder = 6;
      br.renderOrder = 6;
      bl.visible = false;
      br.visible = false;
      externalLeadsGroup.add(bl, br);
      extBeadsL.push(bl);
      extBeadsR.push(br);
    }
    externalLeadsGroup.add(leadLeft, leadRight, extPlugStartL, extPlugStartR, extPlugEndL, extPlugEndR);
    root.add(externalLeadsGroup);
    this._extLeadsKey = '';

    // 10b. NO-COMMUTATOR DYNAMIC TWISTING DIRECT LEADS (mounted on root outside assembly, persists 0%-100% explode!)
    const directLeadsGroup = new THREE.Group();
    const directWireA = makeMesh(new THREE.BufferGeometry(), wireMat, { cast: true });
    const directWireB = makeMesh(new THREE.BufferGeometry(), wireMatNeg, { cast: true });
    const jointGeo = new THREE.SphereGeometry(0.044, 12, 10);
    const directJointA = makeMesh(jointGeo, coilMatA, { cast: false });
    const directJointB = makeMesh(jointGeo, coilMatB, { cast: false });
    const grommetGeo = new THREE.TorusGeometry(0.036, 0.012, 10, 18);
    const grommetMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55, metalness: 0.25 });
    const grommetL = makeMesh(grommetGeo, grommetMat, { cast: false });
    grommetL.position.set(-0.30, 0, 1.15);
    const grommetR = makeMesh(grommetGeo, grommetMat, { cast: false });
    grommetR.position.set(0.30, 0, 1.15);
    const directPulseGeo = createCurrentPulseGeo(0.042, 0.12);
    const directBeadsA = [];
    const directBeadsB = [];
    for (let i = 0; i < 6; i++) {
      const ba = makeMesh(directPulseGeo, extPulseMat, { cast: false });
      const bb = makeMesh(directPulseGeo, extPulseMat, { cast: false });
      ba.renderOrder = 6;
      bb.renderOrder = 6;
      ba.visible = false;
      bb.visible = false;
      directLeadsGroup.add(ba, bb);
      directBeadsA.push(ba);
      directBeadsB.push(bb);
    }
    directLeadsGroup.add(directWireA, directWireB, directJointA, directJointB, grommetL, grommetR);
    directLeadsGroup.visible = false;
    root.add(directLeadsGroup);
    this._lastDirectKey = '';

    // 11. DYNAMIC 3D VECTOR OVERLAYS (F, v, Pink Inertia Arc, Coil θ Protractor, Dual Fleming Left GLB / Right Hand)
    const vectorRig = new THREE.Group();
    const fArrowA = createVectorArrow(VEC_COLORS.F, 0.036, 0.095, 0.21);
    const fArrowB = createVectorArrow(VEC_COLORS.F, 0.036, 0.095, 0.21);
    const vArrowA = createVectorArrow(VEC_COLORS.v, 0.036, 0.095, 0.21);
    const vArrowB = createVectorArrow(VEC_COLORS.v, 0.036, 0.095, 0.21);
    vectorRig.add(fArrowA, fArrowB, vArrowA, vArrowB);

    const machineThetaRig = createAngleProtractor3D({
      innerR: 0.275,
      outerR: 0.415,
      badgeRadius: 0.54,
      refLen: 0.46,
      renderOrder: 7,
    });
    machineThetaRig.group.position.set(0, 0, 0.46);
    machineThetaRig.group.visible = false;
    vectorRig.add(machineThetaRig.group);

    // Pink curved INERTIA arrow displayed strictly in 90° insulating gap
    const inertiaGroup = new THREE.Group();
    const inertiaMat = new THREE.MeshStandardMaterial({
      color: 0xf472b6,
      emissive: 0xec4899,
      emissiveIntensity: 0.3,
      roughness: 0.3,
    });
    const arcMesh = makeMesh(new THREE.TorusGeometry(0.32, 0.028, 12, 32, Math.PI * 0.72), inertiaMat, { cast: false });
    arcMesh.rotation.z = Math.PI * 0.14;
    const arcTip = makeMesh(new THREE.ConeGeometry(0.076, 0.16, 14), inertiaMat, { cast: false });
    arcTip.position.set(0.29, 0.136, 0);
    arcTip.rotation.z = -Math.PI * 0.86;
    inertiaGroup.add(arcMesh, arcTip);
    inertiaGroup.position.set(0, 0.76, 0.25);
    inertiaGroup.visible = false;
    vectorRig.add(inertiaGroup);

    const flemingLeftSlotA = new THREE.Group();
    const flemingLeftSlotB = new THREE.Group();
    const flemingRightSlot = new THREE.Group();
    flemingRightSlot.visible = false;
    const flemingRightRig = buildProceduralRightHandRig();
    flemingRightRig.position.set(-0.62, 0.52, 0.4);
    vectorRig.add(flemingLeftSlotA, flemingLeftSlotB, flemingRightSlot, flemingRightRig);
    root.add(vectorRig);

    // Exploder, WeakMap Xray, and Section bound strictly to `assembly`
    const exploder = new Exploder(assembly);
    const xray = new Xray(assembly);
    const section = new Section(assembly, [0, 0, -1]);

    this.machine = {
      assembly,
      parts: [...assembly.children],
      exploder,
      xray,
      section,
      housing,
      pedestal,
      frontShield,
      rearShield,
      fanCover,
      coolingFan,
      fanSpin,
      frontBearing,
      rearBearing,
      statorPoleLeft,
      statorPoleRight,
      flatLeft,
      flatRight,
      curvedLeft,
      curvedRight,
      nFlat,
      sFlat,
      nCurved,
      sCurved,
      nFlatD,
      sFlatD,
      nCurvedD,
      sCurvedD,
      fieldGroup,
      machineAirGap,
      uniformField,
      radialField,
      rotorCore,
      rotorSpin,
      lamCoreMesh,
      armatureCoils,
      coilSpin,
      simpleCoil1,
      simpleCoil4,
      multiCoilDrum,
      badgeA,
      badgeB,
      currentBeads,
      simpleCoilFlowCurve,
      practicalCoilFlowCurve,
      commutatorRig,
      commSpin,
      splitRing2,
      halfLeft,
      halfRight,
      multiComm,
      slipRings,
      root,
      brushLeftPart,
      brushRightPart,
      brushLeft,
      brushRight,
      brushBlockL,
      brushBlockR,
      brushAnchorL,
      brushAnchorR,
      leadLeft,
      leadRight,
      leadMatPos: wireMat,
      leadMatNeg: wireMatNeg,
      leadMatOpen,
      externalCoupling,
      externalLeadsGroup,
      extPlugStartL,
      extPlugStartR,
      extPlugEndL,
      extPlugEndR,
      extBeadsL,
      extBeadsR,
      extCurveL: null,
      extCurveR: null,
      motorPack,
      termP,
      termN,
      motorTermAnchorL,
      motorTermAnchorR,
      bulbTermAnchorL,
      bulbTermAnchorR,
      batterySymbol,
      genLoad,
      bulbAssembly,
      switchArm,
      filamentMat,
      filamentAura,
      filamentAuraMat,
      bulbGlow,
      bulbGlowMat,
      bulbGlassMat,
      bulbHaloSprite,
      bulbRaysSprite,
      bulbLight,
      crankArm,
      directLeadsGroup,
      directWireA,
      directWireB,
      directJointA,
      directJointB,
      directBeadsA,
      directBeadsB,
      directCurveA: null,
      directCurveB: null,
      grommetL,
      grommetR,
      inertiaGroup,
      machineThetaRig,
      vectorRig,
      fArrowA,
      fArrowB,
      vArrowA,
      vArrowB,
      flemingLeftSlotA,
      flemingLeftSlotB,
      flemingRightSlot,
      flemingRightRig,
    };
  }

  _updateExternalLeads(isGen, explodeT) {
    const m = this.machine;
    if (!m || !m.leadLeft || !m.leadRight) return;
    m.root.updateMatrixWorld(true);
    const toRoot = (obj) => {
      const v = new THREE.Vector3();
      obj.getWorldPosition(v);
      return m.root.worldToLocal(v);
    };
    const pStartL = toRoot(m.brushAnchorL);
    const pStartR = toRoot(m.brushAnchorR);
    const pEndL = toRoot(isGen ? m.bulbTermAnchorL : m.motorTermAnchorL);
    const pEndR = toRoot(isGen ? m.bulbTermAnchorR : m.motorTermAnchorR);
    const frontShieldZ = 0.95 + m.frontShield.position.z;

    const r2 = (v) => `${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}`;
    const key = `${isGen ? 'G' : 'M'}|${explodeT.toFixed(3)}|${r2(pStartL)}|${r2(pStartR)}|${r2(pEndL)}|${r2(pEndR)}|${frontShieldZ.toFixed(3)}`;
    if (this._extLeadsKey === key) return;
    this._extLeadsKey = key;

    const expBlend = Math.min(1, explodeT * 4);
    const shieldClearX = THREE.MathUtils.lerp(0.86, 1.24, expBlend);
    const midZ = (pS, pE) => Math.max(pS.z + 0.18, Math.min(pE.z - 0.14, frontShieldZ + 0.16));

    let ptsL;
    let ptsR;
    if (isGen) {
      // S4 Generator: route both flexible silicone leads cleanly around stator/frontShield/crank to bakelite lamp posts
      const leftOutX = Math.min(pStartL.x - 0.22, -shieldClearX);
      const rightOutX = Math.max(pStartR.x + 0.24, pEndR.x + 0.10, shieldClearX + 0.08);
      ptsL = [
        pStartL,
        new THREE.Vector3(leftOutX, -0.24, pStartL.z + 0.14),
        new THREE.Vector3(leftOutX + 0.04, -0.78, midZ(pStartL, pEndL)),
        new THREE.Vector3(0.02, -0.84, Math.max(pEndL.z - 0.12, frontShieldZ + 0.22)),
        new THREE.Vector3(pEndL.x - 0.14, -0.72, pEndL.z + 0.10),
        new THREE.Vector3(pEndL.x - 0.04, pEndL.y + 0.08, pEndL.z + 0.04),
        pEndL,
      ];
      ptsR = [
        pStartR,
        new THREE.Vector3(rightOutX, -0.18, pStartR.z + 0.14),
        new THREE.Vector3(rightOutX + 0.04, -0.44, midZ(pStartR, pEndR)),
        new THREE.Vector3(pEndR.x + 0.12, pEndR.y + 0.06, pEndR.z + 0.06),
        pEndR,
      ];
    } else {
      // S3 Motor: symmetric leads terminating directly onto DC battery pack terminals (-0.34 / +0.34)
      const leftOutX = Math.min(pStartL.x - 0.20, -shieldClearX);
      const rightOutX = Math.max(pStartR.x + 0.20, shieldClearX);
      ptsL = [
        pStartL,
        new THREE.Vector3(leftOutX, -0.22, pStartL.z + 0.14),
        new THREE.Vector3(leftOutX + 0.06, -0.58, midZ(pStartL, pEndL)),
        new THREE.Vector3(pEndL.x - 0.12, pEndL.y + 0.10, pEndL.z + 0.04),
        pEndL,
      ];
      ptsR = [
        pStartR,
        new THREE.Vector3(rightOutX, -0.22, pStartR.z + 0.14),
        new THREE.Vector3(rightOutX - 0.06, -0.58, midZ(pStartR, pEndR)),
        new THREE.Vector3(pEndR.x + 0.12, pEndR.y + 0.10, pEndR.z + 0.04),
        pEndR,
      ];
    }

    const curveL = new THREE.CatmullRomCurve3(ptsL, false, 'centripetal', 0.5);
    const curveR = new THREE.CatmullRomCurve3(ptsR, false, 'centripetal', 0.5);
    m.leadLeft.geometry.dispose();
    m.leadRight.geometry.dispose();
    m.leadLeft.geometry = new THREE.TubeGeometry(curveL, 44, 0.021, 10, false);
    m.leadRight.geometry = new THREE.TubeGeometry(curveR, 44, 0.021, 10, false);
    m.extPlugStartL.position.copy(pStartL);
    m.extPlugStartR.position.copy(pStartR);
    m.extPlugEndL.position.copy(pEndL);
    m.extPlugEndR.position.copy(pEndR);
    m.extCurveL = curveL;
    m.extCurveR = curveR;
  }

  _updateDirectLeads(thetaRad) {
    const m = this.machine;
    if (!m || !m.directWireA) return;
    m.root.updateMatrixWorld(true);
    const toRoot = (obj) => {
      const v = new THREE.Vector3();
      obj.getWorldPosition(v);
      return m.root.worldToLocal(v);
    };
    const pEndA = toRoot(m.motorTermAnchorL);
    const pEndB = toRoot(m.motorTermAnchorR);
    const zCoilOff = m.armatureCoils.position.z;
    const key = `${thetaRad.toFixed(4)}|${zCoilOff.toFixed(3)}|${pEndA.z.toFixed(3)}`;
    if (this._lastDirectKey === key) return;
    this._lastDirectKey = key;

    const tau2 = Math.PI * 2;
    const normTheta = ((thetaRad % tau2) + tau2) % tau2;
    const rLead = 0.28;
    const rEnd = 0.30;
    const z0 = 0.44 + zCoilOff;
    const z1 = Math.max(z0 + 0.36, Math.min(pEndA.z - 0.30, 1.15 + zCoilOff));
    m.grommetL.position.set(-0.30, 0, z1);
    m.grommetR.position.set(0.30, 0, z1);

    const xA = -rLead * Math.cos(normTheta);
    const yA = rLead * Math.sin(normTheta);
    m.directJointA.position.set(xA, yA, z0);
    m.directJointB.position.set(-xA, -yA, z0);

    const ptsA = [];
    const ptsB = [];
    const steps = 12;
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const e = u * u * (3 - 2 * u);
      const z = z0 + (z1 - z0) * u;
      // Waist bulges outside frontBearing (r=0.26) so both twisting strands stay 100% visible with zero metal clip
      const r = rLead + (rEnd - rLead) * u + 0.04 * Math.sin(Math.PI * u);
      const angA = Math.PI - (1 - e) * normTheta;
      const angB = angA + Math.PI;
      ptsA.push(new THREE.Vector3(r * Math.cos(angA), r * Math.sin(angA), z));
      ptsB.push(new THREE.Vector3(r * Math.cos(angB), r * Math.sin(angB), z));
    }

    ptsA.push(
      new THREE.Vector3(-0.42, -0.22, z1 + (pEndA.z - z1) * 0.3),
      new THREE.Vector3(-0.44, -0.50, z1 + (pEndA.z - z1) * 0.72),
      pEndA
    );
    ptsB.push(
      new THREE.Vector3(0.42, -0.22, z1 + (pEndB.z - z1) * 0.3),
      new THREE.Vector3(0.44, -0.50, z1 + (pEndB.z - z1) * 0.72),
      pEndB
    );

    const curveA = new THREE.CatmullRomCurve3(ptsA, false, 'centripetal', 0.5);
    const curveB = new THREE.CatmullRomCurve3(ptsB, false, 'centripetal', 0.5);
    m.directWireA.geometry.dispose();
    m.directWireB.geometry.dispose();
    m.directWireA.geometry = new THREE.TubeGeometry(curveA, 48, 0.021, 10, false);
    m.directWireB.geometry = new THREE.TubeGeometry(curveB, 48, 0.021, 10, false);
    m.directCurveA = curveA;
    m.directCurveB = curveB;
  }

  // -------------------------------------------------------------------------
  // S5: Eddy Currents, Explodable Transformer & High-Voltage Grid Preview
  // -------------------------------------------------------------------------
  _buildS5Stage() {
    const g = this.stageS5;
    const drawnCopperMat = new THREE.MeshPhysicalMaterial({
      map: this.tex.drawnCopper.map,
      normalMap: this.tex.drawnCopper.normalMap,
      normalScale: new THREE.Vector2(0.7, 0.7),
      roughnessMap: this.tex.drawnCopper.roughnessMap,
      metalness: 0.94,
      roughness: 0.85,
      clearcoat: 0.75,
      clearcoatRoughness: 0.14,
      envMapIntensity: 1.55,
    });
    const fineWindingMat = new THREE.MeshPhysicalMaterial({
      map: this.tex.copper.map,
      normalMap: this.tex.copper.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: this.tex.copper.roughnessMap,
      metalness: 0.92,
      roughness: 0.88,
      clearcoat: 0.82,
      clearcoatRoughness: 0.14,
    });
    const lamMat = new THREE.MeshPhysicalMaterial({
      map: this.tex.lam.map,
      normalMap: this.tex.lam.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: this.tex.lam.roughnessMap,
      roughness: 1.0,
      metalness: 0.88,
      clearcoat: 0.18,
      clearcoatRoughness: 0.38,
    });
    const solidCoreMat = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      metalness: 0.86,
      roughness: 0.34,
      emissive: 0x7f1d1d,
      emissiveIntensity: 0.05,
    });
    const steelMat = new THREE.MeshStandardMaterial({
      map: this.tex.steel.map,
      normalMap: this.tex.steel.normalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: this.tex.steel.roughnessMap,
      metalness: 0.92,
      roughness: 0.72,
    });
    const brassMat = new THREE.MeshPhysicalMaterial({
      color: 0xe6b84c,
      metalness: 0.95,
      roughness: 0.22,
      clearcoat: 0.35,
      clearcoatRoughness: 0.18,
    });
    const darkInsulMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.78,
      metalness: 0.12,
    });
    const kaptonMat = new THREE.MeshPhysicalMaterial({
      color: 0xd97706,
      roughness: 0.22,
      metalness: 0.15,
      clearcoat: 0.9,
      clearcoatRoughness: 0.1,
    });

    const coreGrp = new THREE.Group();
    coreGrp.name = 'txCore';
    coreGrp.userData = { partId: 'txCore', stage: 1, explode: [0, -0.4, 0] };
    const makeLimb = (w, h, d, x, y) => {
      const m = makeMesh(new RoundedBoxGeometry(w, h, d, 3, 0.02), lamMat);
      m.position.set(x, y, 0);
      return m;
    };
    // Strictly non-overlapping corner geometry (vertical limbs span [-0.48, +0.48], top/bottom y=±0.67 h=0.38)
    const coreMeshes = [
      makeLimb(0.38, 0.96, 0.46, -0.82, 0),
      makeLimb(0.38, 0.96, 0.46, 0.82, 0),
      makeLimb(2.02, 0.38, 0.46, 0, -0.67),
      makeLimb(2.02, 0.38, 0.46, 0, 0.67),
    ];
    coreMeshes.forEach((m) => coreGrp.add(m));

    // Corner steel clamp channels + brass hex tie-bolts + mounting baseplate
    const clampGeo = new RoundedBoxGeometry(2.12, 0.12, 0.04, 2, 0.01);
    for (const sy of [-0.74, 0.74]) {
      for (const sz of [-0.253, 0.253]) {
        const ch = makeMesh(clampGeo, steelMat);
        ch.position.set(0, sy, sz);
        coreGrp.add(ch);
      }
      for (const sx of [-0.82, 0.82]) {
        const bolt = makeMesh(new THREE.CylinderGeometry(0.042, 0.042, 0.58, 6).rotateX(Math.PI / 2), brassMat);
        bolt.position.set(sx, sy, 0);
        coreGrp.add(bolt);
      }
    }
    const basePlate = makeMesh(new RoundedBoxGeometry(2.38, 0.09, 0.92, 2, 0.02), darkInsulMat);
    basePlate.position.set(0, -0.90, 0);
    coreGrp.add(basePlate);

    const hardSteelMat = new THREE.MeshStandardMaterial({
      color: 0x3f4c5e,
      metalness: 0.90,
      roughness: 0.28,
      emissive: 0x5c2b29,
      emissiveIntensity: 0.08,
    });
    const coreAirGap = makeMesh(
      new THREE.BoxGeometry(0.09, 0.395, 0.475),
      new THREE.MeshStandardMaterial({ color: 0x05080f, roughness: 0.95, metalness: 0.0 }),
      { cast: false, recv: false, name: 'txCoreAirGap' }
    );
    coreAirGap.position.set(0, 0.67, 0);
    coreAirGap.visible = false;
    coreGrp.add(coreAirGap);

    // Physical eddy-current loops INSIDE the exposed top/bottom yoke cross-sections (YZ plane, perp to X-axis B flux)
    const makeYokeLoopCurve = (cx, cy, halfY, halfZ, r) => {
      const pts = [];
      const corners = [
        [halfY - r, halfZ - r, 0, Math.PI * 0.5],
        [-halfY + r, halfZ - r, Math.PI * 0.5, Math.PI],
        [-halfY + r, -halfZ + r, Math.PI, Math.PI * 1.5],
        [halfY - r, -halfZ + r, Math.PI * 1.5, Math.PI * 2],
      ];
      for (const [py, pz, a0, a1] of corners) {
        for (let i = 0; i <= 6; i++) {
          const a = a0 + ((a1 - a0) * i) / 6;
          pts.push(new THREE.Vector3(cx, cy + Math.sin(a) * r + py, Math.cos(a) * r + pz));
        }
      }
      return new THREE.CatmullRomCurve3(pts, true);
    };

    const eddySolidGroup = new THREE.Group();
    eddySolidGroup.name = 'txEddySolidLoops';
    const eddySolidMat = new THREE.MeshStandardMaterial({
      color: 0xfb923c,
      emissive: 0xea580c,
      emissiveIntensity: 0.95,
      transparent: true,
      opacity: 0.92,
      roughness: 0.25,
    });
    const eddySolidPulseGeo = createCurrentPulseGeo(0.022, 0.068);
    const eddySolidPulseMat = new THREE.MeshBasicMaterial({
      color: 0xffedd5,
      transparent: true,
      opacity: 0.92,
      toneMapped: false,
    });
    const eddySolidLoops = [];
    for (const [lx, ly] of [[-0.28, 0.67], [0, 0.67], [0.28, 0.67], [-0.20, -0.67], [0.20, -0.67]]) {
      const curve = makeYokeLoopCurve(lx, ly, 0.198, 0.238, 0.04);
      const tube = makeMesh(new THREE.TubeGeometry(curve, 36, 0.015, 8, true), eddySolidMat, { cast: false });
      tube.renderOrder = 6;
      eddySolidGroup.add(tube);
      const pulses = [];
      for (let k = 0; k < 2; k++) {
        const pm = makeMesh(eddySolidPulseGeo, eddySolidPulseMat, { cast: false });
        pm.renderOrder = 7;
        eddySolidGroup.add(pm);
        pulses.push(pm);
      }
      eddySolidLoops.push({ curve, pulses, dir: lx < 0 ? 1 : -1 });
    }
    eddySolidGroup.visible = false;
    coreGrp.add(eddySolidGroup);

    // Laminated core breaks each large YZ loop into 5 thin isolated Z-partitioned sliver loops
    const eddyLamGroup = new THREE.Group();
    eddyLamGroup.name = 'txEddyLamSlivers';
    const eddyLamMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    });
    for (const lx of [-0.28, 0, 0.28]) {
      for (const lz of [-0.18, -0.09, 0, 0.09, 0.18]) {
        const curve = makeYokeLoopCurve(lx, 0.67, 0.196, 0.026, 0.016);
        const tube = makeMesh(new THREE.TubeGeometry(curve, 24, 0.006, 6, true), eddyLamMat, { cast: false });
        tube.position.z = lz;
        tube.renderOrder = 6;
        eddyLamGroup.add(tube);
      }
    }
    coreGrp.add(eddyLamGroup);

    // Build real superellipse wound coils on insulated bobbins + Kapton band + Nₚ/Nₛ silkscreen + terminal binding posts + AC current pulses
    const txPulseGeo = createCurrentPulseGeo(0.036, 0.11);
    const txLeadPulseGeo = createCurrentPulseGeo(0.030, 0.095);
    const txPulseMat = createCurrentPulseMaterial(0.56);

    const makeCoilTagTex = (text, borderHex, textHex) => {
      const cv = document.createElement('canvas');
      cv.width = 160;
      cv.height = 68;
      const c = cv.getContext('2d');
      c.fillStyle = 'rgba(9, 13, 22, 0.92)';
      c.strokeStyle = borderHex;
      c.lineWidth = 4;
      c.fillRect(4, 4, 152, 60);
      c.strokeRect(4, 4, 152, 60);
      c.fillStyle = textHex;
      c.font = 'bold 40px "Noto Sans HK", system-ui, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(text, 80, 36);
      const tex = new THREE.CanvasTexture(cv);
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    };
    const tagPrimaryTex = makeCoilTagTex('Nₚ', '#f59e0b', '#fde68a');
    const tagSecondaryTex = makeCoilTagTex('Nₛ', '#22d3ee', '#cffafe');

    const buildRealCoil = (cx, partId, explodeX, nWindPulses, tagTex, copperMat) => {
      const root = new THREE.Group();
      root.name = partId;
      root.userData = { partId, stage: 0, explode: [explodeX, 0, 0] };

      const body = new THREE.Group();
      body.position.set(cx, 0, 0);
      const flangeGeo = new RoundedBoxGeometry(0.68, 0.042, 0.76, 2, 0.012);
      const flBot = makeMesh(flangeGeo, darkInsulMat);
      const flTop = makeMesh(flangeGeo, darkInsulMat);
      body.add(flBot, flTop);

      const coreWrap = makeMesh(new RoundedBoxGeometry(0.56, 0.75, 0.64, 3, 0.04), fineWindingMat);
      body.add(coreWrap);

      const coilTube = makeMesh(new THREE.BufferGeometry(), copperMat);
      body.add(coilTube);

      const band = makeMesh(new RoundedBoxGeometry(0.66, 0.14, 0.75, 2, 0.03), kaptonMat, { cast: false });
      band.position.y = 0.02;
      body.add(band);

      const tag = makeMesh(
        new THREE.PlaneGeometry(0.29, 0.12),
        new THREE.MeshBasicMaterial({
          map: tagTex,
          transparent: true,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
        }),
        { cast: false, recv: false }
      );
      tag.position.set(0, 0.02, 0.388);
      tag.renderOrder = 5;
      body.add(tag);

      const windingPulses = [];
      for (let i = 0; i < nWindPulses; i++) {
        const pm = makeMesh(txPulseGeo, txPulseMat, { cast: false });
        pm.renderOrder = 6;
        body.add(pm);
        windingPulses.push(pm);
      }
      root.add(body);

      // Front terminal binding posts attached cleanly to coil bobbin assembly (explode together!)
      const side = cx < 0 ? -1 : 1;
      const leadCurves = [];
      const leadMeshes = [];
      const leadPulses = [];
      const postAnchors = [];
      const offsets = [-0.14, 0.14];
      for (let li = 0; li < offsets.length; li++) {
        const ox = offsets[li];
        const post = makeMesh(new THREE.CylinderGeometry(0.036, 0.036, 0.10, 16), brassMat, { cast: false });
        post.position.set(cx + ox, -0.78, 0.36);
        const cap = makeMesh(
          new THREE.CylinderGeometry(0.048, 0.048, 0.05, 16),
          ox < 0
            ? new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35 })
            : new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45 }),
          { cast: false }
        );
        cap.position.set(cx + ox, -0.72, 0.36);
        const anchor = new THREE.Object3D();
        anchor.position.set(cx + ox, -0.70, 0.36);
        const lead = makeMesh(new THREE.BufferGeometry(), copperMat, { cast: false });
        root.add(post, cap, anchor, lead);
        postAnchors.push(anchor);
        leadMeshes.push(lead);
        leadCurves.push(null);
        const pGroup = [];
        for (let k = 0; k < 2; k++) {
          const lp = makeMesh(txLeadPulseGeo, txPulseMat, { cast: false });
          lp.renderOrder = 6;
          root.add(lp);
          pGroup.push(lp);
        }
        leadPulses.push(pGroup);
      }

      const built = {
        root,
        body,
        coilCurve: null,
        windingPulses,
        leadCurves,
        leadPulses,
        postAnchors,
        visTurns: 0,
        _key: '',
        rebuildTurns(visTurns, halfH, wireScale = 1.0) {
          const tCount = Math.max(3, Math.min(22, Math.round(visTurns)));
          const hh = THREE.MathUtils.clamp(halfH, 0.18, 0.435);
          const wScale = THREE.MathUtils.clamp(Number(wireScale) || 1.0, 0.55, 1.38);
          const key = `${tCount}|${hh.toFixed(3)}|${wScale.toFixed(2)}`;
          if (this._key === key) return;
          this._key = key;
          this.visTurns = tCount;

          const ySpan = Math.max(0.22, (hh - 0.04) * 2);
          const hx = 0.295;
          const hz = 0.335;
          const loopSegs = 24;
          const total = tCount * loopSegs;
          const pts = [];
          for (let i = 0; i <= total; i++) {
            const u = i / total;
            const a = u * tCount * Math.PI * 2;
            const ca = Math.cos(a);
            const sa = Math.sin(a);
            const ex = Math.sign(ca) * Math.pow(Math.abs(ca), 0.48) * hx;
            const ez = Math.sign(sa) * Math.pow(Math.abs(sa), 0.48) * hz;
            const ey = (u - 0.5) * ySpan;
            pts.push(new THREE.Vector3(ex, ey, ez));
          }
          const wireR = THREE.MathUtils.clamp((ySpan / tCount) * 0.42 * wScale, 0.011, 0.036);
          const newCurve = new THREE.CatmullRomCurve3(pts);
          coilTube.geometry.dispose();
          coilTube.geometry = new THREE.TubeGeometry(newCurve, total, wireR, 8, false);
          this.coilCurve = newCurve;

          flBot.position.y = -hh;
          flTop.position.y = hh;
          coreWrap.scale.y = Math.max(0.25, (hh * 2 - 0.04) / 0.75);
          band.scale.y = THREE.MathUtils.clamp(hh / 0.38, 0.55, 1.05);

          for (let li = 0; li < offsets.length; li++) {
            const ox = offsets[li];
            const anchorY = ox < 0 ? -hh + 0.05 : hh - 0.06;
            const leadPts = [
              new THREE.Vector3(cx + ox * 1.35, anchorY, 0.33),
              new THREE.Vector3(cx + ox + side * 0.04, (anchorY - 0.72) * 0.5, 0.41),
              new THREE.Vector3(cx + ox, -0.72, 0.36),
            ];
            const lCurve = new THREE.CatmullRomCurve3(leadPts);
            leadMeshes[li].geometry.dispose();
            leadMeshes[li].geometry = new THREE.TubeGeometry(lCurve, 16, THREE.MathUtils.clamp(0.014 * wScale, 0.010, 0.022), 8, false);
            this.leadCurves[li] = lCurve;
          }
        },
      };
      return built;
    };

    const pCopperMat = drawnCopperMat.clone();
    const sCopperMat = drawnCopperMat.clone();
    const pBuilt = buildRealCoil(-0.82, 'txPrimary', -0.95, 10, tagPrimaryTex, pCopperMat);
    const sBuilt = buildRealCoil(0.82, 'txSecondary', 0.95, 8, tagSecondaryTex, sCopperMat);
    pBuilt.rebuildTurns(12, 0.30, 1.0);
    sBuilt.rebuildTurns(4, 0.20, 1.15);

    // Left bench A.C./D.C. Power Supply Box (txSource, strictly clears coreGrp & txPrimary at explode 0..1)
    const txSource = new THREE.Group();
    txSource.name = 'txSource';
    txSource.userData = { partId: 'txSource', stage: 0, explode: [-0.95, 0, 0.72] };
    txSource.position.set(-1.08, -0.78, 0.96);

    const srcBox = makeMesh(new RoundedBoxGeometry(0.64, 0.34, 0.44, 3, 0.03), darkInsulMat);
    const srcTrim = makeMesh(new RoundedBoxGeometry(0.66, 0.04, 0.46, 2, 0.01), steelMat, { cast: false });
    srcTrim.position.y = -0.15;
    const srcCv = document.createElement('canvas');
    srcCv.width = 256;
    srcCv.height = 112;
    const srcCtx = srcCv.getContext('2d');
    const srcScreenTex = new THREE.CanvasTexture(srcCv);
    srcScreenTex.colorSpace = THREE.SRGBColorSpace;
    const srcScreen = makeMesh(
      new THREE.PlaneGeometry(0.48, 0.20),
      new THREE.MeshBasicMaterial({ map: srcScreenTex }),
      { cast: false, recv: false }
    );
    srcScreen.position.set(0, 0.01, 0.224);

    const srcTermAnchorL = new THREE.Object3D();
    srcTermAnchorL.position.set(-0.18, 0.19, -0.06);
    const srcTermAnchorR = new THREE.Object3D();
    srcTermAnchorR.position.set(0.18, 0.19, -0.06);
    for (const [tx, col] of [[-0.18, 0xdc2626], [0.18, 0x334155]]) {
      const collar = makeMesh(new THREE.CylinderGeometry(0.042, 0.046, 0.04, 16), new THREE.MeshStandardMaterial({ color: col, roughness: 0.4 }), { cast: false });
      collar.position.set(tx, 0.185, -0.06);
      const cap = makeMesh(new THREE.CylinderGeometry(0.032, 0.032, 0.04, 16), brassMat, { cast: false });
      cap.position.set(tx, 0.215, -0.06);
      txSource.add(collar, cap);
    }
    const srcSwitchArm = makeMesh(new RoundedBoxGeometry(0.045, 0.11, 0.045, 2, 0.01), brassMat, { cast: false });
    srcSwitchArm.position.set(0, 0.20, 0.08);
    txSource.add(srcBox, srcTrim, srcScreen, srcTermAnchorL, srcTermAnchorR, srcSwitchArm);

    let lastSrcScreenKey = '';
    const updateSrcScreen = (sourceType, Vp, dcSteadyZero, lang) => {
      const key = `${sourceType}|${Math.round(Vp)}|${dcSteadyZero ? 1 : 0}|${lang}`;
      if (key === lastSrcScreenKey) return;
      lastSrcScreenKey = key;
      const isDc = sourceType === 'dc';
      srcCtx.fillStyle = '#070d18';
      srcCtx.fillRect(0, 0, 256, 112);
      srcCtx.strokeStyle = isDc ? '#ef4444' : '#f59e0b';
      srcCtx.lineWidth = 4;
      srcCtx.strokeRect(4, 4, 248, 104);
      srcCtx.fillStyle = isDc ? '#fca5a5' : '#fde68a';
      srcCtx.font = 'bold 26px system-ui, sans-serif';
      srcCtx.textAlign = 'center';
      srcCtx.fillText(isDc ? (lang === 'zh' ? 'D.C. 直流電源' : 'D.C. SUPPLY') : 'A.C. 50 Hz', 128, 38);
      srcCtx.fillStyle = '#e2e8f0';
      srcCtx.font = 'bold 30px system-ui, sans-serif';
      srcCtx.fillText(`Vₚ = ${Math.round(Vp)} V`, 128, 76);
      srcCtx.fillStyle = isDc ? '#f87171' : '#38bdf8';
      srcCtx.font = '15px system-ui, sans-serif';
      srcCtx.fillText(isDc ? (dcSteadyZero ? 'ΔΦ/Δt = 0' : 'PULSE!') : '∿∿∿', 128, 98);
      srcScreenTex.needsUpdate = true;
    };
    updateSrcScreen('ac', 220, false, 'zh');

    // Right Bakelite Edison Lamp Holder + Multi-Layer Incandescent Bulb (txLoad)
    const txLoad = new THREE.Group();
    txLoad.name = 'txLoad';
    txLoad.userData = { partId: 'txLoad', stage: 0, explode: [0.95, 0, 0.72] };
    txLoad.position.set(1.08, -0.70, 0.96);

    const txHolderBase = makeMesh(new RoundedBoxGeometry(0.62, 0.11, 0.40, 3, 0.022), darkInsulMat);
    txHolderBase.position.set(0, -0.18, 0);
    const txCeramicMat = new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.58, metalness: 0.05 });
    const txSocketDisc = makeMesh(new THREE.CylinderGeometry(0.14, 0.15, 0.05, 24), txCeramicMat, { cast: false });
    txSocketDisc.position.set(0, -0.105, 0);
    const txSocketRing = makeMesh(new THREE.TorusGeometry(0.128, 0.022, 10, 24), txCeramicMat, { cast: false });
    txSocketRing.rotation.x = Math.PI / 2;
    txSocketRing.position.set(0, -0.075, 0);
    const loadTermAnchorL = new THREE.Object3D();
    loadTermAnchorL.position.set(-0.21, -0.03, -0.08);
    const loadTermAnchorR = new THREE.Object3D();
    loadTermAnchorR.position.set(0.21, -0.03, -0.08);
    for (const tx of [-0.21, 0.21]) {
      const collar = makeMesh(new THREE.CylinderGeometry(0.038, 0.042, 0.04, 14), new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.5 }), { cast: false });
      collar.position.set(tx, -0.105, -0.08);
      const cap = makeMesh(new THREE.CylinderGeometry(0.034, 0.034, 0.045, 14), brassMat, { cast: false });
      cap.position.set(tx, -0.06, -0.08);
      txLoad.add(collar, cap);
    }
    const loadSwitchArm = makeMesh(new RoundedBoxGeometry(0.12, 0.035, 0.04, 2, 0.008), brassMat, { cast: false });
    loadSwitchArm.position.set(0, -0.10, 0.14);

    const txBulbGrp = new THREE.Group();
    txBulbGrp.position.set(0, 0.14, 0);
    txBulbGrp.scale.setScalar(0.56);
    for (let t = 0; t < 3; t++) {
      const ring = makeMesh(new THREE.TorusGeometry(0.18, 0.024, 8, 28), brassMat, { cast: false });
      ring.rotation.x = Math.PI / 2;
      ring.position.y = -0.40 + t * 0.056;
      txBulbGrp.add(ring);
    }
    const txBulbSocket = makeMesh(new THREE.CylinderGeometry(0.175, 0.155, 0.24, 24), brassMat, { cast: false });
    txBulbSocket.position.y = -0.34;
    const txStem = makeMesh(
      new THREE.CylinderGeometry(0.034, 0.072, 0.34, 14),
      new THREE.MeshPhysicalMaterial({ color: 0xdbeafe, roughness: 0.16, transparent: true, opacity: 0.45 }),
      { cast: false }
    );
    txStem.position.y = -0.08;
    const txFPts = [];
    for (let i = 0; i <= 48; i++) {
      const u = i / 48;
      const a = u * 8 * Math.PI * 2;
      txFPts.push(new THREE.Vector3(-0.08 + u * 0.16, 0.28 + Math.sin(u * Math.PI) * 0.04 + Math.cos(a) * 0.018, Math.sin(a) * 0.018));
    }
    const txFCurve = new THREE.CatmullRomCurve3(txFPts);
    const txFilamentMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      emissive: 0x000000,
      emissiveIntensity: 0,
      roughness: 0.35,
      metalness: 0.65,
    });
    const txFilament = makeMesh(new THREE.TubeGeometry(txFCurve, 48, 0.015, 6, false), txFilamentMat, { cast: false });
    const txFilamentAuraMat = new THREE.MeshBasicMaterial({
      color: 0xfff3b0,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const txFilamentAura = makeMesh(new THREE.TubeGeometry(txFCurve, 36, 0.032, 6, false), txFilamentAuraMat, { cast: false });
    txFilamentAura.renderOrder = 6;
    txFilamentAura.visible = false;
    const txBulbGlowMat = new THREE.MeshBasicMaterial({
      color: 0xffc845,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const txBulbGlow = makeMesh(new THREE.SphereGeometry(0.28, 20, 14), txBulbGlowMat, { cast: false });
    txBulbGlow.position.set(0, 0.29, 0);
    txBulbGlow.renderOrder = 7;
    txBulbGlow.visible = false;
    const txPearPts = [
      [0.185, -0.22], [0.20, -0.10], [0.24, 0.02], [0.33, 0.16],
      [0.37, 0.30], [0.33, 0.44], [0.22, 0.56], [0.09, 0.62], [0.001, 0.635],
    ].map(([r, y]) => new THREE.Vector2(r, y));
    const txBulbGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0xcbd5e1,
      emissive: 0x000000,
      emissiveIntensity: 0,
      roughness: 0.06,
      metalness: 0.0,
      transparent: true,
      opacity: 0.24,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      reflectivity: 0.9,
      depthWrite: false,
      envMapIntensity: 1.75,
    });
    const txBulbGlass = makeMesh(new THREE.LatheGeometry(txPearPts, 32), txBulbGlassMat, { cast: false });
    txBulbGlass.renderOrder = 8;
    const { haloTex: txHaloTex, raysTex: txRaysTex } = createBulbGlowTextures();
    const txBulbHaloSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: txHaloTex,
        color: 0xffd25a,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        depthTest: true,
        toneMapped: false,
      })
    );
    txBulbHaloSprite.position.set(0, 0.29, 0);
    txBulbHaloSprite.renderOrder = 10;
    txBulbHaloSprite.visible = false;
    const txBulbRaysSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: txRaysTex,
        color: 0xffe694,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        depthTest: true,
        toneMapped: false,
      })
    );
    txBulbRaysSprite.position.set(0, 0.29, 0);
    txBulbRaysSprite.renderOrder = 11;
    txBulbRaysSprite.visible = false;
    txBulbGrp.add(txBulbSocket, txStem, txFilament, txFilamentAura, txBulbGlow, txBulbGlass, txBulbHaloSprite, txBulbRaysSprite);
    const txBulbLight = new THREE.PointLight(0xffbe42, 0, 4.8, 1.5);
    txBulbLight.position.set(0, 0.29, 0);
    txLoad.add(txHolderBase, txSocketDisc, txSocketRing, loadTermAnchorL, loadTermAnchorR, loadSwitchArm, txBulbGrp, txBulbLight);

    const txAssembly = new THREE.Group();
    txAssembly.add(coreGrp, pBuilt.root, sBuilt.root, txSource, txLoad);
    g.add(txAssembly);

    // Dynamic flexible silicone leads mounted OUTSIDE txAssembly so they persist across 0%..100% explode!
    const txLeadsGroup = new THREE.Group();
    const txLeadMatPri = new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.08, roughness: 0.45 });
    const txLeadMatSec = new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x0891b2, emissiveIntensity: 0.08, roughness: 0.45 });
    const txLeadMatOpen = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.65 });
    const txLeadMeshes = [0, 1, 2, 3].map((i) => makeMesh(new THREE.BufferGeometry(), i < 2 ? txLeadMatPri : txLeadMatSec, { cast: false }));
    const txLeadPulseGroups = txLeadMeshes.map(() => {
      const arr = [];
      for (let k = 0; k < 3; k++) {
        const pm = makeMesh(txLeadPulseGeo, txPulseMat, { cast: false });
        pm.renderOrder = 6;
        pm.visible = false;
        txLeadsGroup.add(pm);
        arr.push(pm);
      }
      return arr;
    });
    txLeadMeshes.forEach((m) => txLeadsGroup.add(m));
    g.add(txLeadsGroup);

    // Alternating main magnetic flux Φ(t) mounted OUTSIDE txAssembly (smoothly fades across explode 0.30..0.55)
    const txFlux = createTransformerFluxController();
    g.add(txFlux.group);

    const txExploder = new Exploder(txAssembly);

    this.s5 = {
      txAssembly,
      parts: [...txAssembly.children],
      txExploder,
      txFlux,
      coreGrp,
      coreMeshes,
      coreAirGap,
      lamMat,
      solidCoreMat,
      hardSteelMat,
      eddySolidGroup,
      eddySolidMat,
      eddySolidLoops,
      eddyLamGroup,
      eddyLamMat,
      pCoil: pBuilt.root,
      sCoil: sBuilt.root,
      sCoilBody: sBuilt.body,
      pBuilt,
      sBuilt,
      pCopperMat,
      sCopperMat,
      txSource,
      srcTermAnchorL,
      srcTermAnchorR,
      srcSwitchArm,
      updateSrcScreen,
      txLoad,
      loadTermAnchorL,
      loadTermAnchorR,
      loadSwitchArm,
      txFilamentMat,
      txFilamentAura,
      txFilamentAuraMat,
      txBulbGlow,
      txBulbGlowMat,
      txBulbGlassMat,
      txBulbHaloSprite,
      txBulbRaysSprite,
      txBulbLight,
      txLeadsGroup,
      txLeadMeshes,
      txLeadCurves: [null, null, null, null],
      txLeadPulseGroups,
      txLeadMatPri,
      txLeadMatSec,
      txLeadMatOpen,
      _txLeadsKey: '',
    };
  }

  refreshLabels(station, lang, partCopy, sciState = null) {
    this.labels.clear();
    this.currentLang = lang;
    this.partLabelsMap = partCopy || {};
    if (this.s2 && typeof this.s2.setNullMarkerLang === 'function') {
      this.s2.setNullMarkerLang(lang === 'zh');
    }
    if (station === 0 || station === 3 || station === 4) {
      const m = this.machine;
      const defs = [
        [m.housing, 'housing', [0, 1.32, 0]],
        [m.frontShield, 'frontShield', [0, 0.85, 1.04]],
        [m.statorPoleLeft, 'statorPoles', [-0.78, 0.35, 0]],
        [m.rotorCore, 'rotorCore', [0, 0.46, -0.14], true],
        [m.armatureCoils, 'armatureCoils', [0, 0.46, -0.1]],
        [m.commutatorRig, 'commutatorRig', [0, 0.25, 0.6]],
        [m.brushLeftPart, 'brushAssembly', [-0.46, 0.08, 0.6]],
        [m.coolingFan, 'coolingFan', [0, 0.65, -1.22], true],
      ];
      for (const [obj, id, anchor, isExt] of defs) {
        const info = partCopy[id];
        if (!info) continue;
        this.labels.add(obj, info.name, { id, anchor, note: info.short || '', isExt: Boolean(isExt) });
      }
    } else if (station === 2 && sciState && sciState.s2Mode === 'parallel' && this.s2) {
      this.syncS2ParallelLabels(sciState, lang);
    } else if (station === 5 && this.s5) {
      const o = this.s5;
      const defs = [
        [o.coreGrp, 'txCore', [0, 0.90, 0.14]],
        [o.pCoil, 'txPrimary', [-0.82, 0.56, 0.36]],
        [o.sCoil, 'txSecondary', [0.82, 0.56, 0.36]],
        [o.txSource, 'txSource', [0, 0.24, 0.12]],
        [o.txLoad, 'txLoad', [0, 0.36, 0.0]],
      ];
      for (const [obj, id, anchor, isExt] of defs) {
        const info = partCopy[id];
        if (!obj || !info) continue;
        this.labels.add(obj, info.name, { id, anchor, note: info.short || '', isExt: Boolean(isExt) });
      }
    }
  }

  syncS2ParallelLabels(sciState, lang = this.currentLang || 'zh') {
    if (!this.s2 || !sciState || sciState.s2Mode !== 'parallel') return;
    this.labels.clear();
    const o = this.s2;
    const zh = lang === 'zh';
    const viewMode = sciState.s2ParallelView || 'causal';
    const step = viewMode === 'net' ? 3 : (Number(sciState.s2ParallelStep) || 3);
    const targetWire = Number(sciState.s2ParallelTarget) === 1 ? 1 : 2;
    const srcWire = targetWire === 1 ? 2 : 1;
    const has1 = Math.abs(Number(sciState.s2Current) || 0) > 0.05;
    const has2 = Math.abs(Number(sciState.s2Current2) || 0) > 0.05;
    const s1 = (Number(sciState.s2Current) || 0) >= 0 ? 1 : -1;
    const s2 = sciState.s2SameDir ? s1 : -s1;
    const hasSrc = srcWire === 1 ? has1 : has2;
    const hasTgt = targetWire === 1 ? has1 : has2;
    const sSrc = srcWire === 1 ? s1 : s2;
    const xSrcSign = srcWire === 1 ? -1 : 1;
    const bZSign = -sSrc * Math.sign(-xSrcSign); // -1 = into screen (top-down ↑), +1 = out (top-down ↓)
    const attract = Boolean(sciState.s2SameDir);
    const tgtDirZh = targetWire === 2 ? (attract ? '向左拉' : '向右推') : (attract ? '向右拉' : '向左推');
    const tgtDirEn = targetWire === 2 ? (attract ? 'pulls LEFT' : 'pushes RIGHT') : (attract ? 'pulls RIGHT' : 'pushes LEFT');
    const bSymZh = bZSign < 0 ? '⊗ 入紙面／俯視 ↑' : '⊙ 出紙面／俯視 ↓';
    const bSymEn = bZSign < 0 ? '⊗ into plane / ↑ top' : '⊙ out / ↓ top';

    if (viewMode === 'net') {
      if (has1 && has2 && o.pNetLabelAnchor) {
        const title = attract
          ? (zh ? '同向：中間抵消（疏）' : 'Same I: Weak Center')
          : (zh ? '反向：中間疊加（密）' : 'Opp. I: Dense Center');
        const note = attract
          ? (zh ? '外側密 → 向內相吸' : 'Dense outer → Attract')
          : (zh ? '外側疏 → 向外相斥' : 'Weak outer → Repel');
        this.labels.add(o.pNetLabelAnchor, title, { id: 's2p-net', anchor: [0, 0.25, 0], note });
      }
      return;
    }

    const srcObj = srcWire === 1 ? o.w1 : o.w2;
    const tgtObj = targetWire === 1 ? o.w1 : o.w2;
    const outSign = targetWire === 2 ? 1 : -1;

    if (hasSrc && (step === 1 || step === 3)) {
      this.labels.add(
        srcObj,
        zh ? `① 導線 ${srcWire} · 右手握拳定則` : `① Wire ${srcWire} · R-Hand Grip`,
        {
          id: 's2p-src',
          anchor: [0, 0.85, 0],
          note: zh ? `產生同心磁場 B${srcWire === 1 ? '₁' : '₂'}` : `Generates concentric B${srcWire === 1 ? '₁' : '₂'}`,
        }
      );
    }

    if (hasSrc && o.pBAtTarget) {
      this.labels.add(
        o.pBAtTarget,
        zh ? `B${srcWire === 1 ? '₁' : '₂'} 於導線 ${targetWire}` : `B${srcWire === 1 ? '₁' : '₂'} at Wire ${targetWire}`,
        {
          id: 's2p-bat',
          anchor: [0, 0.78, 0],
          note: zh ? bSymZh : bSymEn,
        }
      );
    }

    if (hasSrc && hasTgt && (step === 2 || step === 3)) {
      const bSub = srcWire === 1 ? '₁' : '₂';
      const iSub = targetWire === 1 ? '₁' : '₂';
      this.labels.add(
        tgtObj,
        zh ? `② 導線 ${targetWire} · 弗林明左手` : `② Wire ${targetWire} · L-Hand Rule`,
        {
          id: 's2p-tgt',
          anchor: [outSign * 0.34, 0.44, 0.36],
          note: zh ? `B${bSub} + I${iSub} → F${iSub} ${tgtDirZh}` : `B${bSub} + I${iSub} → F${iSub} ${tgtDirEn}`,
        }
      );
    }
  }

  setTourSpotlight(partId) {
    const next = partId || null;
    if (this._tourSpotlightId === next) return;
    this._tourSpotlightId = next;
    this._restoreTourSpotlight();
    if (this.labels && typeof this.labels.setFocus === 'function') {
      const hasLabel = Boolean(next && this.partLabelsMap && this.partLabelsMap[next]);
      this.labels.setFocus(hasLabel ? next : null);
    }
  }

  _getSpotlightTargets(partId) {
    if (!partId) return [];
    const m = this.machine || {};
    const s1 = this.s1 || {};
    const s5 = this.s5 || {};
    switch (partId) {
      case 'statorPoles':
        return [m.statorPoleLeft, m.statorPoleRight].filter(Boolean);
      case 'rotorCore':
        return [m.rotorCore].filter(Boolean);
      case 'armatureCoils':
        return [m.armatureCoils].filter(Boolean);
      case 'commutatorRig':
        return [m.commutatorRig].filter(Boolean);
      case 'brushAssembly':
        return [m.brushLeftPart, m.brushRightPart].filter(Boolean);
      case 's4Bulb':
        return [m.bulbAssembly].filter(Boolean);
      case 's1IronCore':
        return [s1.ironCore].filter(Boolean);
      case 's5Core':
      case 'txCore':
        return Array.isArray(s5.coreMeshes) ? s5.coreMeshes.filter(Boolean) : [];
      case 'txPrimary':
        return [s5.pCoil].filter(Boolean);
      case 'txSecondary':
        return [s5.sCoil].filter(Boolean);
      case 'txSource':
        return [s5.txSource].filter(Boolean);
      case 'txLoad':
        return [s5.txLoad].filter(Boolean);
      default:
        return [];
    }
  }

  _restoreTourSpotlight() {
    if (!this._spotlightSaved || this._spotlightSaved.length === 0) return;
    for (let i = 0; i < this._spotlightSaved.length; i++) {
      const rec = this._spotlightSaved[i];
      if (!rec || !rec.mat) continue;
      if (rec.mat.emissive) rec.mat.emissive.setHex(rec.hex);
      rec.mat.emissiveIntensity = rec.intensity;
    }
    this._spotlightSaved.length = 0;
  }

  _applyTourSpotlight() {
    if (!this._tourSpotlightId) return;
    const roots = this._getSpotlightTargets(this._tourSpotlightId);
    if (roots.length === 0) return;
    const seen = new Set();
    const wave = this._prefersReducedMotion ? 0.65 : (0.5 + 0.5 * Math.sin(performance.now() * 0.0055));
    for (let r = 0; r < roots.length; r++) {
      roots[r].traverseVisible((node) => {
        if (!node.isMesh || (node.userData && node.userData.noSpotlight)) return;
        const selfTint = Boolean(node.userData && node.userData.spotlightSelfTint);
        const mats = Array.isArray(node.material) ? node.material : [node.material];
        for (let i = 0; i < mats.length; i++) {
          const mat = mats[i];
          if (!mat || seen.has(mat) || !mat.emissive || typeof mat.emissiveIntensity !== 'number') continue;
          seen.add(mat);
          const hex = mat.emissive.getHex();
          const intensity = mat.emissiveIntensity;
          this._spotlightSaved.push({ mat, hex, intensity });
          if (selfTint && mat.color) {
            mat.emissive.lerp(mat.color, 0.35 + 0.22 * wave);
            mat.emissiveIntensity = Math.max(intensity, 0.24) + 0.20 * wave;
          } else {
            mat.emissive.lerp(this._spotlightColor, 0.36 + 0.22 * wave);
            mat.emissiveIntensity = Math.max(intensity, 0.30) + 0.26 * wave;
          }
        }
      });
    }
  }

  sync(state, dtSec) {
    if (this._contextLost) return;
    this._restoreTourSpotlight();
    const s = state.sci;
    const p = state.pres;
    this.activeStation = state.station;

    // Decoupled directional motion clock vs always-alive conventional-current flow clock
    const clampedDt = Math.min(dtSec, 0.05);
    this._lastDt = clampedDt;
    if (!p.paused) {
      this.pulseTime += clampedDt * (p.speed || 0.25);
    }
    if (p.animateCurrent !== false && !this._prefersReducedMotion) {
      const flowSpd = p.paused ? Math.min(0.65, p.speed || 0.25) : (p.speed || 0.25);
      this.flowTime += clampedDt * flowSpd;
      const bSpd = p.paused ? 0.45 : Math.max(0.75, Math.min(2.2, (p.speed || 0.25) * 1.4 + 0.45));
      this.bFlowTime += clampedDt * bSpd;
    }

    // Station visibility
    const showMachine = state.station === 0 || state.station === 3 || state.station === 4;
    this.stageS1.visible = state.station === 1;
    this.stageS2.visible = state.station === 2;
    this.stageMachine.visible = showMachine;
    this.stageS5.visible = state.station === 5;
    this._s1WireActive = state.station === 1 && s.s1Mode === 'wire';

    // Reset S5 bulb light/sprites whenever leaving station 5
    if (state.station !== 5 && this.s5 && this.s5.txBulbLight) {
      this._lastS5BulbGlow = 0;
      this.s5.txBulbLight.intensity = 0;
      this.s5.txBulbHaloSprite.visible = false;
      this.s5.txBulbRaysSprite.visible = false;
      this.s5.txFilamentMat.emissiveIntensity = 0;
      this.s5.txBulbGlassMat.emissiveIntensity = 0;
      this.s5.txFilamentAura.visible = false;
      this.s5.txBulbGlow.visible = false;
    }

    const animAllowed = p.animateCurrent !== false && !this._prefersReducedMotion;
    if (showMachine) {
      this.picker.setParts(this.machine.parts);
      this.labels.setEnabled(
        Boolean(p.showLabels) && p.viewMode !== 'exterior' && (state.station !== 0 || p.explode >= 0.15)
      );
      this._syncMachine(state);
      if (this.machine.machineAirGap) {
        this.machine.machineAirGap.updatePulse(this.bFlowTime, animAllowed);
      }
    } else if (state.station === 1) {
      this.picker.setParts([]);
      this.labels.setEnabled(false);
      this._syncS1(s, p);
      if (this.s1.straightField) this.s1.straightField.updatePulse(this.bFlowTime, animAllowed);
      if (this.s1.coilField) this.s1.coilField.updatePulse(this.bFlowTime, animAllowed);
      if (this.s1.solFieldCtrl) this.s1.solFieldCtrl.updatePulse(this.bFlowTime, animAllowed);
    } else if (state.station === 2) {
      this.picker.setParts([]);
      this.labels.setEnabled(Boolean(p.showLabels) && s.s2Mode === 'parallel');
      this._syncS2(s, p);
      if (this.s2.singleField) this.s2.singleField.updatePulse(this.bFlowTime, animAllowed);
      if (this.s2.parallelField) this.s2.parallelField.updatePulse(this.bFlowTime, animAllowed);
      if (this.s2.chargeField) this.s2.chargeField.updatePulse(this.bFlowTime, animAllowed);
      if (this.s2.catapultShared) {
        updateCatapultPulse(this.s2.catapultShared, this.bFlowTime, animAllowed);
      }
    } else if (state.station === 5) {
      this.picker.setParts(this.s5.parts || []);
      this.labels.setEnabled(Boolean(p.showLabels));
      this._syncS5(s, p);
    }

    // Monotonic camera preset transition (including smooth camera.up for paper-front / paper-back views)
    if (this.camAnim) {
      const elapsed = performance.now() - this.camAnim.startMs;
      const u = Math.min(1, elapsed / this.camAnim.durationMs);
      const e = 1 - Math.pow(1 - u, 3);
      this.camera.position.lerpVectors(this.camAnim.fromPos, this.camAnim.toPos, e);
      this.controls.target.lerpVectors(this.camAnim.fromTarget, this.camAnim.toTarget, e);
      if (this.camAnim.fromUp && this.camAnim.toUp) {
        this.camera.up.copy(this.camAnim.fromUp).lerp(this.camAnim.toUp, e).normalize();
      }
      if (u >= 1) this.camAnim = null;
    }

    this.controls.update();
    this._applyTourSpotlight();
    this.renderer.render(this.scene, this.camera);
    this.labels.update();
  }

  _updateS2Catapult3D(o, s, iSign, bSign, bMag, sinT) {
    const kMag = THREE.MathUtils.clamp(0.18 + (Math.abs(s.s2Current) / 8) * 0.44 * sinT, 0.18, 0.62);
    const bVisMag = THREE.MathUtils.clamp(0.7 + (bMag / 0.8) * 0.5, 0.7, 1.2);
    const bVis = bSign * bVisMag;
    const kVis = iSign * kMag;
    const key = `${iSign}|${bSign}|${Math.abs(bVis).toFixed(2)}|${kMag.toFixed(2)}`;
    if (this._catapultCacheKey === key) return;
    this._catapultCacheKey = key;

    // Option A hollow ring neutral point (stays clear of wire & purple F arrowhead, and above -0.43 yoke)
    const rawYNull = kVis / bVis;
    const yNull = rawYNull >= 0
      ? THREE.MathUtils.clamp(rawYNull, 0.40, 0.48)
      : THREE.MathUtils.clamp(rawYNull, -0.36, -0.32);
    o.nullY = yNull;
    o.nullMarker.position.set(0, yNull, 0.08);

    updateCatapultFieldGroup(o.catapultLines, o.catapultShared, bVis, kVis);
  }

  _rebuildSolenoidGeometry(o, visTurns, lenScene, buildField = true) {
    const geomKey = `${visTurns}|${lenScene.toFixed(3)}`;
    if (this._solGeomKey !== geomKey) {
      this._solGeomKey = geomKey;
      const helixPts = [];
      const steps = Math.max(128, visTurns * 22);
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const a = t * visTurns * Math.PI * 2;
        helixPts.push(new THREE.Vector3((t - 0.5) * lenScene, Math.cos(a) * 0.48, Math.sin(a) * 0.48));
      }
      const curve = new THREE.CatmullRomCurve3(helixPts);
      const wireR = THREE.MathUtils.clamp(Math.min(0.036, (lenScene / visTurns) * 0.34), 0.018, 0.036);
      if (o.solMesh.geometry) o.solMesh.geometry.dispose();
      o.solMesh.geometry = new THREE.TubeGeometry(curve, steps, wireR, 14, false);
      o.solCurve = curve;

      // Solid hemispherical end-caps + brass crimp sleeves closing the open helix ends
      const p0 = helixPts[0];
      const p1 = helixPts[helixPts.length - 1];
      const t0 = curve.getTangent(0);
      const t1 = curve.getTangent(1);
      const capScale = wireR / 0.036;
      const up = new THREE.Vector3(0, 1, 0);
      if (o.solCapStart) {
        o.solCapStart.position.copy(p0);
        o.solCapStart.scale.setScalar(capScale);
      }
      if (o.solCapEnd) {
        o.solCapEnd.position.copy(p1);
        o.solCapEnd.scale.setScalar(capScale);
      }
      if (o.solSleeveStart) {
        o.solSleeveStart.position.copy(p0).addScaledVector(t0, -0.02);
        o.solSleeveStart.quaternion.setFromUnitVectors(up, t0);
        o.solSleeveStart.scale.set(capScale, 1, capScale);
      }
      if (o.solSleeveEnd) {
        o.solSleeveEnd.position.copy(p1).addScaledVector(t1, 0.02);
        o.solSleeveEnd.quaternion.setFromUnitVectors(up, t1);
        o.solSleeveEnd.scale.set(capScale, 1, capScale);
      }
    }

    const lenKey = lenScene.toFixed(2);
    if (buildField && this._solFieldLenKey !== lenKey) {
      this._solFieldLenKey = lenKey;
      if (o.solFieldCtrl) o.solFieldCtrl.rebuild(lenScene);
    }
  }

  _syncS1(s, p) {
    const o = this.s1;
    o.straight.visible = s.s1Mode === 'wire';
    o.coilGrp.visible = s.s1Mode === 'coil';
    o.solenoid.visible = s.s1Mode === 'solenoid';

    const mask = (p && p.quizHideMask) || {};
    const I = s.s1Current;
    const sign = I >= 0 ? 1 : -1;
    const spd = Math.min(2.2, Math.abs(I) * 0.18 + 0.25);
    const animFlow = (!p || p.animateCurrent !== false) && !this._prefersReducedMotion;
    const showB = (!p || p.showBField !== false) && !mask.B;
    const showV = (!p || p.showVectors !== false) && !mask.B;
    const showH = (!p || p.showHand !== false) && !mask.hand;
    const hideI = Boolean(mask.I);
    const hasI = Math.abs(I) > 0.05;
    if (o.copperMat) {
      o.copperMat.emissive.setHex(0xd97706);
      o.copperMat.emissiveIntensity = hasI && !hideI ? THREE.MathUtils.clamp((Math.abs(I) / 8) * 0.16, 0.04, 0.16) : 0;
    }

    if (s.s1Mode === 'wire') {
      const res = computeStraightWireB({ I, r: s.s1Radius });
      const rScene = THREE.MathUtils.clamp(s.s1Radius * 14, 0.25, 1.35);
      const phi = Number(s.s1ProbePhi) || 0;
      const px = rScene * Math.cos(phi);
      const pz = -rScene * Math.sin(phi);
      o.probe.position.set(px, 0.11, pz);
      const posAttr = o.ruler.geometry.getAttribute('position');
      posAttr.setXYZ(0, 0, 0.045, 0);
      posAttr.setXYZ(1, px, 0.045, pz);
      posAttr.needsUpdate = true;
      o.probeVec.position.set(px, 0.12, pz);
      const tan = new THREE.Vector3(-sign * Math.sin(phi), 0, -sign * Math.cos(phi)).normalize();
      o.probeVec.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tan);
      o.probeVec.setLength(THREE.MathUtils.clamp(0.28 + res.B_mT * 6, 0.25, 0.95));
      o.probeVec.visible = showV && res.direction !== 'none';
      o.straightField.group.visible = showB && res.direction !== 'none';
      o.straightField.setDirection(sign);
      const flowBase = animFlow ? this.flowTime * spd * 0.35 : 0;
      // Near-cap 3D ⊙/⊗ cue strictly in paper-front / paper-back views
      const camPreset = (p && p.camPreset) || 'iso';
      const isPaperCam = camPreset === 'paper-front' || camPreset === 'paper-back';
      const isPaperBack = camPreset === 'paper-back';
      const gripActive = showH && !hideI && !isPaperBack && hasI && Boolean(this.rightGripHand);
      const gripY = o.gripHandSlot.position.y;
      o.straightBeads.forEach((b, i) => {
        const u = ((flowBase + i / o.straightBeads.length) % 1 + 1) % 1;
        const by = sign * (u * 2.5 - 1.25);
        b.visible = !hideI && hasI && !(gripActive && Math.abs(by - gripY) < 0.42);
        if (!b.visible) return;
        orientPulseOnDirection(b, 0, by, 0, 0, sign, 0);
      });
      if (o.paper && o.paper.material) {
        o.paper.material.opacity = isPaperBack ? 0.14 : 0.86;
      }
      const showPaperCue = isPaperCam && !hideI && hasI;
      o.paperCueGroup.visible = showPaperCue;
      if (showPaperCue) {
        const back = isPaperBack;
        const toward = back ? -1 : 1;
        const baseY = back ? -1.52 : 1.52;
        o.paperCueGroup.position.set(0, baseY + toward * 0.18, 0);
        const outToward = back ? I < 0 : I > 0;
        o.cueDot.visible = outToward;
        o.cueCross.visible = !outToward;
        const phase = animFlow ? ((this.flowTime * 0.72) % 1 + 1) % 1 : 0.35;
        const hr = outToward ? 0.09 + 0.19 * phase : 0.28 - 0.19 * phase;
        o.paperHalo.scale.setScalar(hr);
        o.paperHalo.material.opacity = 0.48 * (1 - phase);
        const tilt = 0.48; // ~27.5 deg outward so cones read clearly end-on
        o.paperFlowArrows.forEach((arr, i) => {
          const a = (i / o.paperFlowArrows.length) * Math.PI * 2 + (animFlow ? this.flowTime * 0.65 * sign : 0);
          arr.position.set(Math.cos(a) * 0.20, -toward * 0.12, Math.sin(a) * 0.20);
          const dir = new THREE.Vector3(
            Math.sin(tilt) * Math.cos(a),
            sign * Math.cos(tilt),
            Math.sin(tilt) * Math.sin(a)
          ).normalize();
          arr.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
        });
      }

      const wantGrip = showH && !hideI && !isPaperBack && hasI;
      if (wantGrip) {
        this.ensureHandsLoaded();
      }
      if (wantGrip && this.rightGripHand) {
        o.gripCue.visible = false;
        o.gripHandSlot.visible = true;
        this.rightGripHand.setAxisDirection(new THREE.Vector3(0, 1, 0));
        this.rightGripHand.updateMotion(this._lastDt, {
          sign,
          followB: Boolean(p && p.s1HandFollowB),
          reduceMotion: !animFlow,
        });
        if (p && p.viewMode === 'xray' && this.handBonesUrls.grip) {
          this.ensureHandBonesLoaded('grip', [this.rightGripHand]);
        }
        this.rightGripHand.setXRay(Boolean(p && p.viewMode === 'xray'));
      } else {
        o.gripHandSlot.visible = false;
        o.gripCue.rotation.z = sign > 0 ? 0 : Math.PI;
        o.gripCue.visible = wantGrip;
      }
      if (o.s1IArrow && o.s1ITag) {
        const showS1I = showV && !hideI && hasI && !isPaperCam;
        o.s1IArrow.visible = showS1I;
        o.s1ITag.visible = showS1I;
        if (showS1I) {
          const yMid = 1.02;
          o.s1IArrow.position.set(0.20, yMid - sign * 0.24, 0);
          o.s1IArrow.rotation.set(0, 0, sign > 0 ? 0 : Math.PI);
          o.s1IArrow.setLength(0.48);
          o.s1ITag.position.set(0.40, yMid, 0.04);
        }
      }
      o.solGripSlot.visible = false;
    } else if (s.s1Mode === 'coil') {
      o.paperCueGroup.visible = false;
      o.solGripSlot.visible = false;
      o.coilField.group.visible = showB && hasI;
      o.coilField.setDirection(sign);
      const flowBase = animFlow ? this.flowTime * spd * sign : 0;
      o.coilBeads.forEach((b, i) => {
        b.visible = !hideI && hasI;
        if (!b.visible) return;
        const a = flowBase + (i / o.coilBeads.length) * Math.PI * 2;
        orientPulseOnDirection(
          b,
          Math.cos(a) * 0.85,
          Math.sin(a) * 0.85,
          0,
          -sign * Math.sin(a),
          sign * Math.cos(a),
          0
        );
      });
    } else {
      o.paperCueGroup.visible = false;
      const solLen = THREE.MathUtils.clamp(Number(s.s1SolLength) || 0.2, 0.08, 0.4);
      const visTurns = Math.round(THREE.MathUtils.clamp(4 + ((s.s1Turns - 40) / 360) * 18, 4, 22));
      const lenScene = THREE.MathUtils.clamp(1.2 + ((solLen - 0.08) / 0.32) * 2.0, 1.2, 3.2);
      o.solStretchGroup.scale.set(1, 1, 1);
      this._rebuildSolenoidGeometry(o, visTurns, lenScene);

      const res = computeSolenoidB({
        I,
        N: s.s1Turns,
        length: solLen,
        softIronCore: s.s1SoftIron,
      });

      const coreScaleX = (lenScene * 0.92) / 2.35;
      o.ironCore.scale.set(coreScaleX, 1, 1);
      const coreTargetX = s.s1SoftIron ? 0 : lenScene * 0.95 + 1.25;
      o.ironCore.position.x = THREE.MathUtils.lerp(o.ironCore.position.x, coreTargetX, 0.16);
      o.ironCore.visible = s.s1SoftIron || o.ironCore.position.x < lenScene * 0.85 + 0.95;
      if (o.ironCore.material) {
        o.ironCore.material.emissiveIntensity = s.s1SoftIron && hasI ? 0.12 : 0.02;
      }

      let activeArrows = 0;
      let activeLoops = 0;
      let activePrimaryPairs = 0;
      let showOpen = false;
      if (Math.abs(I) >= 0.05) {
        if (s.s1SoftIron) {
          activeArrows = res.B_center >= 0.4 ? 9 : 7;
          activeLoops = res.B_center >= 0.8 ? 6 : 4;
          activePrimaryPairs = res.B_center >= 0.8 ? 3 : 2;
          showOpen = true;
        } else {
          activeArrows = res.B_air >= 0.018 ? 5 : res.B_air >= 0.004 ? 3 : 1;
          activeLoops = res.B_air >= 0.018 ? 4 : 2;
          activePrimaryPairs = res.B_air >= 0.018 ? 2 : 1;
          showOpen = res.B_air >= 0.012;
        }
      }
      o.solFieldCtrl.sync({
        sign,
        softIron: s.s1SoftIron,
        activePrimaryPairs,
        showOpen,
        showB: showB && res.polarity !== 'none',
      });

      const flowBase = animFlow ? this.flowTime * spd * 0.18 * sign : 0;
      o.solBeads.forEach((b, i) => {
        b.visible = !hideI && hasI && Boolean(o.solCurve);
        if (b.visible) {
          const t = ((flowBase + i / o.solBeads.length) % 1 + 1) % 1;
          orientPulseOnCurve(b, o.solCurve, t, sign);
        }
      });

      // 3D floating N / S polarity sprites (swap cleanly with current sign, positioned clear of flaring mouths)
      const showPoles = showB && res.polarity !== 'none';
      o.solPoleN.visible = showPoles;
      o.solPoleS.visible = showPoles;
      const poleX = lenScene * 0.5 + 0.36;
      const bNorm = Math.min(1, Math.max(0, (Math.log10(Math.max(res.B_center, 1e-4)) + 4) / 5));
      const poleScale = 0.36 + 0.10 * bNorm;
      o.solPoleN.position.set(sign > 0 ? poleX : -poleX, 0.0, 0.18);
      o.solPoleS.position.set(sign > 0 ? -poleX : poleX, 0.0, 0.18);
      o.solPoleN.scale.set(poleScale, poleScale, 1);
      o.solPoleS.scale.set(poleScale, poleScale, 1);

      o.solVisTurns = visTurns;
      o.solSceneLen = Number(lenScene.toFixed(3));
      o.solActiveArrows = showB ? activeArrows : 0;
      o.solActiveLoops = showB ? activeLoops : 0;

      // Right-Hand Grip Rule gripping the solenoid (thumb +X when I > 0 -> N pole on right)
      const wantSolHand = showH && !hideI && hasI;
      if (wantSolHand) {
        this.ensureHandsLoaded();
      }
      if (wantSolHand && this.rightGripSolenoid) {
        o.solGripSlot.visible = true;
        this.rightGripSolenoid.setAxisDirection(new THREE.Vector3(1, 0, 0));
        this.rightGripSolenoid.updateMotion(this._lastDt, {
          sign,
          followB: false,
          curlPulse: true,
          reduceMotion: !animFlow,
        });
        const ang = (this.rightGripSolenoid.spinGroup.rotation.y || 0) * 0.45;
        o.solGripSlot.position.set(0, -0.04 - Math.sin(ang) * 0.09, 0.64 + (Math.cos(ang) - 1) * 0.06);
      } else {
        o.solGripSlot.visible = false;
      }
    }
  }

  _syncS2(s, p) {
    const o = this.s2;
    const mask = (p && p.quizHideMask) || {};
    const animFlow = (!p || p.animateCurrent !== false) && !this._prefersReducedMotion;
    const showB = (!p || p.showBField !== false) && !mask.B;
    const showV = (!p || p.showVectors !== false) && !mask.F;
    const showH = (!p || p.showHand !== false) && !mask.hand;
    const hideI = Boolean(mask.I);
    o.single.visible = s.s2Mode === 'wire';
    o.parallel.visible = s.s2Mode === 'parallel';
    o.charge.visible = s.s2Mode === 'charge';

    if (s.s2Mode === 'wire') {
      this.ensureFlemingLeftLoaded();
      const bVal = Number(s.s2FieldB ?? s.fieldB);
      const bMag = Math.abs(bVal);
      const hasB = bMag >= 0.01;
      const bSign = !hasB ? 0 : bVal > 0 ? 1 : -1;
      this._lastS2BSign = bSign;

      if (o.nPole && o.sPole && o.nDecal && o.sDecal) {
        if (!hasB) {
          o.nPole.material.color.setHex(0x475569);
          o.sPole.material.color.setHex(0x475569);
          o.nDecal.visible = false;
          o.sDecal.visible = false;
        } else if (bSign > 0) {
          o.nPole.material.color.setHex(0xc22727);
          o.sPole.material.color.setHex(0x1e50c8);
          o.nDecal.material.map = this.tex.decalN;
          o.sDecal.material.map = this.tex.decalS;
          o.nDecal.visible = true;
          o.sDecal.visible = true;
        } else {
          o.nPole.material.color.setHex(0x1e50c8);
          o.sPole.material.color.setHex(0xc22727);
          o.nDecal.material.map = this.tex.decalS;
          o.sDecal.material.map = this.tex.decalN;
          o.nDecal.visible = true;
          o.sDecal.visible = true;
        }
      }

      o.wirePivot.rotation.y = (((bSign < 0 ? s.s2AngleDeg - 90 : 90 - s.s2AngleDeg) * Math.PI) / 180);
      const sinT = Math.abs(Math.sin((s.s2AngleDeg * Math.PI) / 180));
      const iSign = s.s2Current >= 0 ? 1 : -1;
      const hasI = Math.abs(s.s2Current) > 0.05;
      const fSign = iSign * bSign;

      if (o.wireEndBadgeFront) {
        o.wireEndBadgeFront.visible = !hideI;
        if (!hideI) {
          o.wireEndBadgeFront.material.map = !hasI
            ? this.tex.open
            : iSign > 0
              ? this.tex.odot
              : this.tex.otimesRose;
        }
      }

      if (o.copperMat) {
        o.copperMat.emissive.setHex(0xd97706);
        o.copperMat.emissiveIntensity = hasI && !hideI ? THREE.MathUtils.clamp((Math.abs(s.s2Current) / 8) * 0.16, 0.04, 0.16) : 0;
      }
      const catapultOn = showB && hasB && Boolean(s.s2ShowCatapult) && sinT > 0.05 && hasI;
      o.catapultGroup.visible = catapultOn;
      if (catapultOn) {
        this._updateS2Catapult3D(o, s, iSign, bSign, bMag, sinT);
      }
      // Keep uniform center line off when catapult streamlines occupy z=0 to prevent clutter
      o.singleField.setDirection(bSign < 0 ? -1 : 1);
      o.singleField.group.visible = showB && hasB;
      o.singleField.lines.forEach((lg, idx) => {
        lg.visible = showB && hasB && (!catapultOn || idx !== 1);
      });
      o.forceArrow.visible = showV && hasB && sinT > 0.03 && hasI && fSign !== 0;
      if (fSign !== 0) {
        const fStartOff = 0.062;
        o.forceArrow.position.set(0, fSign > 0 ? fStartOff : -fStartOff, 0);
        o.forceArrow.rotation.z = fSign > 0 ? 0 : Math.PI;
        let fLen = fSign > 0
          ? THREE.MathUtils.clamp(0.24 + 0.56 * sinT * (Math.abs(s.s2Current) / 8), 0.22, 0.80)
          : THREE.MathUtils.clamp(0.24 + 0.14 * sinT * (Math.abs(s.s2Current) / 8), 0.20, 0.36);
        if (catapultOn) {
          // Stop arrowhead cleanly before the Option A hollow B=0 ring outer rim (radius 0.082 + ~0.018 gap)
          const maxBeforeNull = Math.max(0.14, Math.abs(o.nullY || 0.34) - fStartOff - 0.10);
          fLen = Math.min(fLen, maxBeforeNull);
        }
        o.forceArrow.setLength(fLen);
        this._lastS2NullForceGap = catapultOn
          ? Number((Math.abs(o.nullY || 0.34) - 0.082 - (fStartOff + fLen)).toFixed(4))
          : null;
      } else {
        this._lastS2NullForceGap = null;
      }
      if (o.wireThetaRig) {
        const degInt = Math.round(s.s2AngleDeg);
        const wLbl = degInt === 0 ? 'θ = 0° (∥ B)' : degInt === 180 ? 'θ = 180° (反∥ B)' : `θ = ${degInt}°`;
        o.wireThetaRig.group.visible = showV && hasB;
        o.wireThetaRig.update((s.s2AngleDeg * Math.PI) / 180, wLbl, {
          showSector: sinT > 0.025,
          showRef: showB && hasB,
          badgeZOff: -0.10,
          startAngle: bSign < 0 ? Math.PI : 0,
          sweepSign: bSign < 0 ? -1 : 1,
        });
      }
      if (this.flemingLeftS2) {
        const showHand = showH && !hideI && hasB && sinT > 0.03 && hasI && fSign !== 0;
        this.flemingLeftS2.group.visible = showHand;
        if (showHand) {
          this.flemingLeftS2.orientTo(
            new THREE.Vector3(bSign, 0, 0),
            new THREE.Vector3(0, 0, iSign),
            new THREE.Vector3(0, fSign, 0)
          );
          this.flemingLeftS2.setVectorsVisible({ B: showB && hasB, F: showV, I: !hideI });
        }
      }
      const spd = 0.25 + Math.abs(s.s2Current) * 0.06;
      const flowBase = animFlow ? this.flowTime * spd * iSign : 0;
      o.sBeads.forEach((b, i) => {
        b.visible = !hideI && hasI;
        if (!b.visible) return;
        const u = ((flowBase + i / o.sBeads.length) % 1 + 1) % 1;
        orientPulseOnDirection(b, 0, 0, u * 1.72 - 0.86, 0, 0, iSign);
      });
    } else if (s.s2Mode === 'parallel') {
      const res = computeParallelWires({
        I1: s.s2Current,
        I2: s.s2Current2,
        d: s.s2Sep,
        sameDirection: s.s2SameDir,
      });
      const half = THREE.MathUtils.clamp(s.s2Sep * 14, 0.35, 1.15);
      o.w1.position.x = -half;
      o.w2.position.x = half;
      const viewMode = s.s2ParallelView === 'net' ? 'net' : 'causal';
      const step = viewMode === 'net' ? 3 : (Number(s.s2ParallelStep) || 3);
      const targetWire = Number(s.s2ParallelTarget) === 1 ? 1 : 2;
      const isCausal = viewMode === 'causal';

      o.parallelField.update({
        half,
        I1: s.s2Current,
        I2: s.s2Current2,
        sameDir: s.s2SameDir,
        showB,
        viewMode,
        targetWire,
      });
      const hasI1 = Math.abs(s.s2Current) > 0.05;
      const hasI2 = Math.abs(s.s2Current2) > 0.05;
      if (o.w1CopperMat) {
        o.w1CopperMat.emissive.setHex(0xd97706);
        o.w1CopperMat.emissiveIntensity = hasI1 && !hideI ? THREE.MathUtils.clamp((Math.abs(s.s2Current) / 8) * 0.16, 0.04, 0.16) : 0;
      }
      if (o.w2CopperMat) {
        o.w2CopperMat.emissive.setHex(0xd97706);
        o.w2CopperMat.emissiveIntensity = hasI2 && !hideI ? THREE.MathUtils.clamp((Math.abs(s.s2Current2) / 8) * 0.16, 0.04, 0.16) : 0;
      }
      const hasF = res.interaction !== 'zero';
      const attract = res.interaction === 'attract';
      const showF1 = showV && hasF && (!isCausal || step === 3 || (step === 2 && targetWire === 1));
      const showF2 = showV && hasF && (!isCausal || step === 3 || (step === 2 && targetWire === 2));
      o.pF1.visible = showF1;
      o.pF2.visible = showF2;
      const wireOff = 0.052;
      const planeY = 0.15;
      o.pF1.position.set(-half + (attract ? wireOff : -wireOff), planeY, 0);
      o.pF2.position.set(half + (attract ? -wireOff : wireOff), planeY, 0);
      o.pF1.rotation.z = attract ? -Math.PI / 2 : Math.PI / 2;
      o.pF2.rotation.z = attract ? Math.PI / 2 : -Math.PI / 2;
      const rawLen = 0.18 + 0.62 * (1 - Math.exp(-res.F_uN / 85));
      const centerGap = Math.max(0.09, half * 0.16);
      const maxAttractLen = Math.max(0.14, half - wireOff - centerGap * 0.5);
      const fLen = attract ? Math.min(rawLen, maxAttractLen) : Math.min(rawLen, 0.78);
      o.pF1.setLength(fLen);
      o.pF2.setLength(fLen);

      const s1Sign = s.s2Current >= 0 ? 1 : -1;
      const s2Sign = s.s2SameDir ? s1Sign : -s1Sign;
      const xSrc = targetWire === 2 ? -half : half;
      const xTgt = -xSrc;
      const hasSrc = targetWire === 2 ? hasI1 : hasI2;
      const hasTgt = targetWire === 2 ? hasI2 : hasI1;
      const sSrcSign = targetWire === 2 ? s1Sign : s2Sign;
      const sTgtSign = targetWire === 2 ? s2Sign : s1Sign;
      const bZSign = -sSrcSign * Math.sign(xTgt - xSrc);
      const fTgtDirX = targetWire === 2 ? (attract ? -1 : 1) : (attract ? 1 : -1);
      const outSign = targetWire === 2 ? 1 : -1;

      if (o.pBAtTarget) {
        o.pBAtTarget.visible = isCausal && showB && hasSrc;
        if (o.pBAtTarget.visible) {
          o.pBAtTarget.position.set(xTgt, planeY + 0.02, bZSign * 0.10);
          o.pBAtTarget.rotation.set(bZSign > 0 ? Math.PI / 2 : -Math.PI / 2, 0, 0);
          o.pBAtTarget.setLength(0.90);
        }
      }
      if (o.pSensingCollar) {
        o.pSensingCollar.visible = isCausal && showB && hasSrc;
        o.pSensingCollar.position.set(xTgt, planeY, 0);
      }
      if (o.pSourceRing) {
        o.pSourceRing.visible = isCausal && showB && hasSrc;
        o.pSourceRing.position.set(xSrc, planeY, 0);
      }
      if (o.pIAtTarget) {
        o.pIAtTarget.visible = false;
      }

      // Dual 3D hand guides: Right-Hand Grip on source wire + Fleming Left-Hand closer to target wire
      if (showH && !hideI && (hasI1 || hasI2)) {
        this.ensureHandsLoaded();
      }
      if (p && p.viewMode === 'xray') {
        if (this.handBonesUrls.grip && this.rightGripParallel) {
          this.ensureHandBonesLoaded('grip', [this.rightGripParallel]);
        }
        if (this.handBonesUrls.left && this.flemingLeftParallel) {
          this.ensureHandBonesLoaded('left', [this.flemingLeftParallel]);
        }
      }
      const showGripSrc = showH && !hideI && hasSrc && Boolean(this.rightGripParallel) && isCausal && (step === 1 || step === 3);
      o.parallelGripSlot.visible = showGripSrc;
      if (showGripSrc) {
        o.parallelGripSlot.position.set(xSrc, 0.78, 0);
        this.rightGripParallel.setAxisDirection(new THREE.Vector3(0, 1, 0));
        this.rightGripParallel.updateMotion(this._lastDt, {
          sign: sSrcSign,
          curlPulse: true,
          reduceMotion: !animFlow,
        });
        this.rightGripParallel.setXRay(Boolean(p && p.viewMode === 'xray'));
      }
      const showLeftTgt = showH && !hideI && hasF && Boolean(this.flemingLeftParallel) && isCausal && (step === 2 || step === 3);
      o.parallelLeftSlot.visible = showLeftTgt;
      if (showLeftTgt) {
        o.parallelLeftSlot.position.set(xTgt + outSign * 0.48, 0.42, 0.44);
        const bAtTgt = new THREE.Vector3(0, 0, bZSign);
        const iTgtVec = new THREE.Vector3(0, sTgtSign, 0);
        const fTgtVec = new THREE.Vector3(fTgtDirX, 0, 0);
        this.flemingLeftParallel.orientTo(bAtTgt, iTgtVec, fTgtVec);
        this.flemingLeftParallel.setVectorsVisible({ B: showB, F: showV, I: !hideI });
        this.flemingLeftParallel.setXRay(Boolean(p && p.viewMode === 'xray'));
        this._lastParallelThumbDirX = fTgtDirX;
      } else {
        this._lastParallelThumbDirX = 0;
      }

      if (o.pHandBridge) {
        o.pHandBridge.visible = showLeftTgt && isCausal;
        if (o.pHandBridge.visible) {
          const posAttr = o.pHandBridge.geometry.getAttribute('position');
          posAttr.setXYZ(0, xTgt, planeY, 0);
          posAttr.setXYZ(1, xTgt + outSign * 0.36, 0.38, 0.34);
          posAttr.needsUpdate = true;
          o.pHandBridge.computeLineDistances();
        }
      }

      const spd1 = 0.22 + Math.abs(s.s2Current) * 0.06;
      const spd2 = 0.22 + Math.abs(s.s2Current2) * 0.06;
      const flow1 = animFlow ? this.flowTime * spd1 * s1Sign : 0;
      const flow2 = animFlow ? this.flowTime * spd2 * s2Sign : 0;
      const srcWire = targetWire === 1 ? 2 : 1;
      const yMid = 1.02;
      if (o.pI1Arrow && o.pI1Tag) {
        const showI1 = showV && !hideI && hasI1;
        o.pI1Arrow.visible = showI1;
        o.pI1Tag.visible = showI1;
        if (showI1) {
          const x1I = -half - (showGripSrc && srcWire === 1 ? 0.34 : 0.17);
          o.pI1Arrow.position.set(x1I, yMid - s1Sign * 0.24, 0);
          o.pI1Arrow.rotation.set(0, 0, s1Sign > 0 ? 0 : Math.PI);
          o.pI1Arrow.setLength(0.48);
          o.pI1Tag.position.set(x1I - 0.18, yMid, 0.04);
        }
      }
      if (o.pI2Arrow && o.pI2Tag) {
        const showI2 = showV && !hideI && hasI2;
        o.pI2Arrow.visible = showI2;
        o.pI2Tag.visible = showI2;
        if (showI2) {
          const useInnerLeft = isCausal && targetWire === 2 && half >= 0.48;
          const x2I = useInnerLeft
            ? half - 0.18
            : half + (showGripSrc && srcWire === 2 ? 0.34 : 0.17);
          const y2Mid = useInnerLeft ? 1.06 : yMid;
          o.pI2Arrow.position.set(x2I, y2Mid - s2Sign * 0.24, 0);
          o.pI2Arrow.rotation.set(0, 0, s2Sign > 0 ? 0 : Math.PI);
          o.pI2Arrow.setLength(0.48);
          o.pI2Tag.position.set(useInnerLeft ? x2I - 0.19 : x2I + 0.18, y2Mid, 0.04);
        }
      }
      const gripY = o.parallelGripSlot.position.y;
      const gripHalfH = 0.34;
      o.pBeads1.forEach((b, i) => {
        const u = ((flow1 + i / o.pBeads1.length) % 1 + 1) % 1;
        const by = u * 2.5 - 1.25;
        b.visible = !hideI && hasI1 && !(showGripSrc && srcWire === 1 && Math.abs(by - gripY) < gripHalfH);
        if (!b.visible) return;
        orientPulseOnDirection(b, -half, by, 0, 0, s1Sign, 0);
      });
      o.pBeads2.forEach((b, i) => {
        const u = ((flow2 + i / o.pBeads2.length) % 1 + 1) % 1;
        const by = u * 2.5 - 1.25;
        b.visible = !hideI && hasI2 && !(showGripSrc && srcWire === 2 && Math.abs(by - gripY) < gripHalfH);
        if (!b.visible) return;
        orientPulseOnDirection(b, half, by, 0, 0, s2Sign, 0);
      });
    } else {
      o.chargeField.group.visible = showB;
      const thetaRad = (s.s2AngleDeg * Math.PI) / 180;
      const sinT = Math.sin(thetaRad);
      const cosT = Math.cos(thetaRad);
      const degInt = Math.round(s.s2AngleDeg);
      const showVecs = !mask.F && (!p || p.showVectors !== false);
      const up = new THREE.Vector3(0, 1, 0);
      const bAxis = new THREE.Vector3(0, -1, 0);
      const basisMat = new THREE.Matrix4();
      const zOut = new THREE.Vector3();

      // Continuous incremental phase integration prevents teleport/jitter when θ sweeps dynamically
      if (this.pulseTime < this._chargeLastPulseTime) {
        this._chargeLastPulseTime = this.pulseTime;
      }
      const dtCharge = Math.max(0, Math.min(0.1, this.pulseTime - this._chargeLastPulseTime));
      this._chargeLastPulseTime = this.pulseTime;
      const omegaVis = 1.1 + s.fieldB * 1.6;

      if (Math.abs(sinT) < 0.025) {
        // Case 1: Straight uniform motion parallel / anti-parallel to B (-Y) -> F = 0
        o.track.visible = false;
        o.helixLine.visible = false;
        o.straightLine.visible = true;
        this._chargeU = (this._chargeU + dtCharge * 0.55) % 1;
        const yPos = cosT >= 0 ? 0.74 - this._chargeU * 1.48 : -0.74 + this._chargeU * 1.48;
        o.particle.position.set(0, yPos, 0);
        o.vArr.visible = showVecs;
        o.vArr.position.copy(o.particle.position);
        o.vArr.quaternion.setFromUnitVectors(up, new THREE.Vector3(0, cosT >= 0 ? -1 : 1, 0));
        o.vArr.setLength(0.62);
        o.fArr.visible = false;
        o.vPerpArr.visible = false;
        o.vParArr.visible = false;
        o.bRefArr.visible = showVecs && showB;
        o.bRefArr.position.copy(o.particle.position);
        o.bRefArr.quaternion.setFromUnitVectors(up, bAxis);
        o.bRefArr.setLength(0.48);
        o.chargeThetaRig.group.visible = showVecs;
        o.chargeThetaRig.group.position.copy(o.particle.position);
        const uDummy = new THREE.Vector3(0, 0, 1);
        zOut.crossVectors(bAxis, uDummy);
        basisMat.makeBasis(bAxis, uDummy, zOut);
        o.chargeThetaRig.group.quaternion.setFromRotationMatrix(basisMat);
        o.chargeThetaRig.update(thetaRad, degInt === 0 ? 'θ = 0° (∥ B)' : 'θ = 180° (反∥ B)', {
          showSector: false,
          showRef: showB,
        });
      } else if (Math.abs(cosT) < 0.025) {
        // Case 2: Pure flat circular cyclotron orbit at 90 deg
        o.track.visible = true;
        o.helixLine.visible = false;
        o.straightLine.visible = false;
        const rScale = THREE.MathUtils.clamp((0.25 / Math.max(0.05, s.fieldB)) * Math.abs(sinT), 0.42, 1.32);
        const rCur = o.orbitR * rScale;
        o.track.scale.setScalar(rScale);
        this._chargeU = 0.5;
        this._chargeBaseA = (this._chargeBaseA + dtCharge * omegaVis) % (Math.PI * 2);
        const a = this._chargeBaseA + this._chargeU * this._chargeLastDeltaA;
        const px = Math.cos(a) * rCur;
        const pz = Math.sin(a) * rCur;
        o.particle.position.set(px, 0, pz);
        const uPerp = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)).normalize();
        const fDir = new THREE.Vector3(-Math.cos(a), 0, -Math.sin(a)).normalize();
        o.vArr.visible = showVecs;
        o.vArr.position.copy(o.particle.position);
        o.vArr.quaternion.setFromUnitVectors(up, uPerp);
        o.vArr.setLength(0.65);
        o.vPerpArr.visible = false;
        o.vParArr.visible = false;
        o.bRefArr.visible = showVecs && showB;
        o.bRefArr.position.copy(o.particle.position);
        o.bRefArr.quaternion.setFromUnitVectors(up, bAxis);
        o.bRefArr.setLength(0.48);
        o.fArr.visible = showV;
        o.fArr.position.copy(o.particle.position);
        o.fArr.quaternion.setFromUnitVectors(up, fDir);
        const rawFLen = THREE.MathUtils.clamp(0.32 + s.fieldB * 0.65 * Math.abs(sinT), 0.26, 0.68);
        const maxCentripetal = Math.max(0.16, rCur - 0.08);
        o.fArr.setLength(Math.min(rawFLen, maxCentripetal));
        o.chargeThetaRig.group.visible = showVecs;
        o.chargeThetaRig.group.position.copy(o.particle.position);
        zOut.crossVectors(bAxis, uPerp);
        basisMat.makeBasis(bAxis, uPerp, zOut);
        o.chargeThetaRig.group.quaternion.setFromRotationMatrix(basisMat);
        o.chargeThetaRig.update(thetaRad, `θ = ${degInt}°`, { showSector: true, showRef: showB });
      } else {
        // Case 3: Oblique finite-height looping 3D helix enclosed cleanly inside uniform B volume
        o.track.visible = false;
        o.straightLine.visible = false;
        o.helixLine.visible = true;
        const rScale = THREE.MathUtils.clamp((0.25 / Math.max(0.05, s.fieldB)) * Math.abs(sinT), 0.34, 1.25);
        const rCur = o.orbitR * rScale;
        const yStart = cosT > 0 ? 0.74 : -0.74;
        const yEnd = -yStart;
        const tSpan = 1.48 / Math.max(0.18, 1.15 * Math.abs(cosT));
        const deltaA = THREE.MathUtils.clamp(omegaVis * tSpan, Math.PI * 1.8, Math.PI * 5.8);
        if (Math.abs(deltaA - this._chargeLastDeltaA) > 1e-6) {
          const aNow = this._chargeBaseA + this._chargeU * this._chargeLastDeltaA;
          this._chargeBaseA = aNow - this._chargeU * deltaA;
          this._chargeLastDeltaA = deltaA;
        }
        this._chargeU = (this._chargeU + (dtCharge * omegaVis) / deltaA) % 1;
        const uCur = this._chargeU;
        const helixKey = `${rCur.toFixed(3)}|${deltaA.toFixed(3)}|${this._chargeBaseA.toFixed(3)}|${yStart}`;
        if (o._lastHelixKey !== helixKey) {
          o._lastHelixKey = helixKey;
          const posArr = o.helixLine.geometry.attributes.position.array;
          for (let i = 0; i <= 180; i++) {
            const u = i / 180;
            const ang = this._chargeBaseA + u * deltaA;
            posArr[i * 3] = Math.cos(ang) * rCur;
            posArr[i * 3 + 1] = yStart + u * (yEnd - yStart);
            posArr[i * 3 + 2] = Math.sin(ang) * rCur;
          }
          o.helixLine.geometry.attributes.position.needsUpdate = true;
          o.helixLine.geometry.computeBoundingSphere();
        }
        const a = this._chargeBaseA + uCur * deltaA;
        const px = Math.cos(a) * rCur;
        const py = yStart + uCur * (yEnd - yStart);
        const pz = Math.sin(a) * rCur;
        o.particle.position.set(px, py, pz);

        const uPerp = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)).normalize();
        const vDir = new THREE.Vector3(-sinT * Math.sin(a), -cosT, sinT * Math.cos(a)).normalize();
        const fDir = new THREE.Vector3(-Math.cos(a), 0, -Math.sin(a)).normalize();

        o.vArr.visible = showVecs;
        o.vArr.position.copy(o.particle.position);
        o.vArr.quaternion.setFromUnitVectors(up, vDir);
        o.vArr.setLength(0.66);

        o.vPerpArr.visible = showVecs;
        o.vPerpArr.position.copy(o.particle.position);
        o.vPerpArr.quaternion.setFromUnitVectors(up, uPerp);
        o.vPerpArr.setLength(Math.max(0.12, 0.66 * Math.abs(sinT)));

        o.vParArr.visible = showVecs;
        o.vParArr.position.copy(o.particle.position);
        o.vParArr.quaternion.setFromUnitVectors(up, new THREE.Vector3(0, cosT > 0 ? -1 : 1, 0));
        o.vParArr.setLength(Math.max(0.12, 0.66 * Math.abs(cosT)));

        o.bRefArr.visible = showVecs && showB;
        o.bRefArr.position.copy(o.particle.position);
        o.bRefArr.quaternion.setFromUnitVectors(up, bAxis);
        o.bRefArr.setLength(0.50);

        o.fArr.visible = showV;
        o.fArr.position.copy(o.particle.position);
        o.fArr.quaternion.setFromUnitVectors(up, fDir);
        const rawFLen = THREE.MathUtils.clamp(0.32 + s.fieldB * 0.65 * Math.abs(sinT), 0.24, 0.66);
        const maxCentripetal = Math.max(0.16, rCur - 0.08);
        o.fArr.setLength(Math.min(rawFLen, maxCentripetal));

        o.chargeThetaRig.group.visible = showVecs;
        o.chargeThetaRig.group.position.copy(o.particle.position);
        zOut.crossVectors(bAxis, uPerp);
        basisMat.makeBasis(bAxis, uPerp, zOut);
        o.chargeThetaRig.group.quaternion.setFromRotationMatrix(basisMat);
        o.chargeThetaRig.update(thetaRad, `θ = ${degInt}°`, { showSector: true, showRef: showB });
      }
    }
  }

  _syncMachine(state) {
    const m = this.machine;
    const s = state.sci;
    const p = state.pres;
    const isGen = state.station === 4;
    const isPractical = s.machineBuild === 'practical';
    const mask = p.quizHideMask || {};

    // View mode: Exterior / Cutaway / X-Ray + Explode slider (works on S0, S3, and S4!)
    const viewMode = p.viewMode;
    const explodeT = p.explode;
    const showOverlays = explodeT < 0.22;
    m.xray.set(viewMode === 'xray', 0.14);
    m.section.set(viewMode === 'cutaway' ? (explodeT > 0.25 ? 10 : 0.02) : null);
    m.exploder.set(explodeT);

    // Simple Textbook <-> Practical Real Machine sub-assembly hot-swap
    m.flatLeft.visible = !isPractical;
    m.flatRight.visible = !isPractical;
    m.curvedLeft.visible = isPractical;
    m.curvedRight.visible = isPractical;
    m.uniformField.visible = !isPractical && (isGen || s.magnetEnabled);
    m.radialField.visible = isPractical && (isGen || s.magnetEnabled);
    m.fieldGroup.visible = p.showBField && !mask.B && (isGen || s.magnetEnabled) && showOverlays;
    m.lamCoreMesh.visible = s.softIronCore;
    this.labels.setItemVisible('rotorCore', m.lamCoreMesh.visible);
    m.simpleCoil1.visible = !isPractical && s.simpleTurns !== 4;
    m.simpleCoil4.visible = !isPractical && s.simpleTurns === 4;
    m.multiCoilDrum.visible = isPractical;

    const ringType = isGen ? s.genRingType : s.motorRingType;
    const isDirect = !isGen && ringType === 'direct' && state.station !== 0;
    m.slipRings.visible = ringType === 'slip';
    m.splitRing2.visible = ringType === 'commutator' && !isPractical;
    m.multiComm.visible = ringType === 'commutator' && isPractical;

    // Hide carbon brushes when direct leads bypass commutator
    m.brushLeft.visible = !isDirect;
    m.brushRight.visible = !isDirect;
    // Offset carbon brushes axially onto separate slip rings (sr1 @ 0.52, sr2 @ 0.68) to prevent short-circuit!
    m.brushLeft.position.z = ringType === 'slip' ? -0.08 : 0;
    m.brushRight.position.z = ringType === 'slip' ? 0.08 : 0;

    // External polarity visuals
    m.nFlat.material.color.setHex(s.polesSwapped ? 0x1e50c8 : 0xc22727);
    m.sFlat.material.color.setHex(s.polesSwapped ? 0xc22727 : 0x1e50c8);
    m.nCurved.material.color.setHex(s.polesSwapped ? 0x1e50c8 : 0xc22727);
    m.sCurved.material.color.setHex(s.polesSwapped ? 0xc22727 : 0x1e50c8);
    m.nFlatD.material.map = s.polesSwapped ? this.tex.decalS : this.tex.decalN;
    m.sFlatD.material.map = s.polesSwapped ? this.tex.decalN : this.tex.decalS;
    m.nCurvedD.material.map = s.polesSwapped ? this.tex.decalS : this.tex.decalN;
    m.sCurvedD.material.map = s.polesSwapped ? this.tex.decalN : this.tex.decalS;
    if (m.machineAirGap) {
      m.machineAirGap.setDirection(s.polesSwapped ? -1 : 1);
    }

    // External coupling switch (Motor DC Pack vs Generator Crank + Bakelite Lamp Holder)
    m.motorPack.visible = !isGen && state.station !== 0;
    m.genLoad.visible = isGen;
    m.switchArm.rotation.z = s.circuitClosed ? 0 : 0.48;
    m.batterySymbol.rotation.y = s.batteryReversed ? Math.PI : 0;
    m.termP.material = s.batteryReversed ? m.leadMatNeg : m.leadMatPos;
    m.termN.material = s.batteryReversed ? m.leadMatPos : m.leadMatNeg;

    // Rotation convention: CW from +Z => rotation.z = -thetaRad
    const theta = s.thetaRad;
    m.rotorSpin.rotation.z = -theta;
    m.coilSpin.rotation.z = -theta;
    m.commSpin.rotation.z = -theta;
    m.fanSpin.rotation.z = -theta;
    m.crankArm.rotation.z = -theta;

    // 3D Coil-Plane θ Protractor (S3/S4 simple textbook build only, zero negative scale)
    if (m.machineThetaRig) {
      const showTheta =
        (state.station === 3 || state.station === 4) &&
        showOverlays &&
        p.showVectors &&
        !mask.F &&
        explodeT < 0.12 &&
        viewMode !== 'exterior' &&
        !isPractical;
      m.machineThetaRig.group.visible = showTheta;
      if (showTheta) {
        const twoPi = Math.PI * 2;
        const tNorm = ((theta % twoPi) + twoPi) % twoPi;
        const degFull = Math.round((tNorm * 180) / Math.PI) % 360;
        const sweepA = tNorm % Math.PI;
        m.machineThetaRig.update(sweepA, `θ = ${degFull}°`, {
          showSector: sweepA > 0.035,
          showRef: Boolean(p.showBField) && s.magnetEnabled,
          badgeZOff: 0.06,
          startAngle: Math.PI,
          sweepSign: -1,
        });
      }
    }

    const animFlow = p.animateCurrent !== false && !this._prefersReducedMotion;

    // Dynamic flexible harness: ALWAYS visible 0%–100% explode on S3 & S4!
    m.externalLeadsGroup.visible = !isDirect && state.station !== 0;
    if (m.externalLeadsGroup.visible) {
      this._updateExternalLeads(isGen, explodeT);
    }

    // Direct twisting flexible leads (S3 ringType === 'direct'): ALWAYS visible 0%–100% explode!
    m.directLeadsGroup.visible = isDirect;
    if (isDirect) {
      this._updateDirectLeads(theta);
      const dOpen = !s.circuitClosed;
      m.directWireB.material = dOpen ? m.leadMatOpen : (s.batteryReversed ? m.leadMatNeg : m.leadMatPos);
      m.directWireA.material = dOpen ? m.leadMatOpen : (s.batteryReversed ? m.leadMatPos : m.leadMatNeg);
    }

    // Compute exact SSOT physics state
    if (isGen) {
      m.inertiaGroup.visible = false;
      const isDcGen = s.genRingType === 'commutator';
      if (isDcGen) {
        m.leadRight.material = s.genLoadConnected ? (s.polesSwapped ? m.leadMatNeg : m.leadMatPos) : m.leadMatOpen;
        m.leadLeft.material = s.genLoadConnected ? (s.polesSwapped ? m.leadMatPos : m.leadMatNeg) : m.leadMatOpen;
      } else {
        m.leadLeft.material = s.genLoadConnected ? m.leadMatPos : m.leadMatOpen;
        m.leadRight.material = s.genLoadConnected ? m.leadMatNeg : m.leadMatOpen;
      }
      const gs = computeGeneratorState({
        thetaRad: theta,
        omegaRadS: s.genOmega,
        B: s.fieldB,
        N: isPractical ? 60 : s.simpleTurns * 5,
        ringType: s.genRingType,
        poleType: isPractical ? 'curved' : 'flat',
        coilCount: isPractical ? 6 : 1,
        polesSwapped: s.polesSwapped,
        softIronCore: s.softIronCore,
        loadConnected: s.genLoadConnected,
      });
      // Perceptual incandescent brightness curve (handles low-voltage simple teaching build & higher practical output):
      // 0 V -> 0.00 (dark OFF); 0.031 V (1-turn 1Hz) -> 0.47; 0.106 V (4-turn 1Hz 327 deg) -> 0.86;
      // 0.126 V (4-turn 1Hz peak) -> 0.92; 0.25 V (2x speed) -> 1.18; practical/iron core -> up to 1.35.
      const rawV = s.genLoadConnected ? Math.abs(gs.emfOut) : 0;
      const glowLevel = rawV > 1e-4
        ? THREE.MathUtils.clamp((Math.log1p(rawV / 0.014) / Math.log1p(0.126 / 0.014)) * 0.92, 0, 1.35)
        : 0;
      this._lastBulbGlowLevel = glowLevel;
      if (glowLevel <= 0.005) {
        m.filamentMat.color.copy(_BULB_FIL_OFF);
        m.filamentMat.emissive.setHex(0x000000);
        m.filamentMat.emissiveIntensity = 0;
        m.filamentAura.visible = false;
        m.filamentAuraMat.opacity = 0;
        m.bulbGlow.visible = false;
        m.bulbGlowMat.opacity = 0;
        m.bulbGlassMat.color.copy(_BULB_GLASS_OFF);
        m.bulbGlassMat.emissive.setHex(0x000000);
        m.bulbGlassMat.emissiveIntensity = 0;
        m.bulbGlassMat.opacity = 0.24;
        m.bulbHaloSprite.visible = false;
        m.bulbHaloSprite.material.opacity = 0;
        m.bulbRaysSprite.visible = false;
        m.bulbRaysSprite.material.opacity = 0;
        m.bulbLight.intensity = 0;
      } else {
        const tWarm = THREE.MathUtils.clamp(glowLevel / 1.15, 0, 1);
        m.filamentMat.color.copy(_BULB_GOLD).lerp(_BULB_WHITE_HOT, THREE.MathUtils.clamp(tWarm * 1.1, 0, 1));
        m.filamentMat.emissive.copy(_BULB_ORANGE).lerp(_BULB_WHITE_HOT, THREE.MathUtils.clamp(tWarm * 0.85, 0, 1));
        m.filamentMat.emissiveIntensity = 1.8 + glowLevel * 3.8;
        m.filamentAura.visible = true;
        m.filamentAuraMat.color.copy(_BULB_GOLD).lerp(_BULB_WHITE_HOT, THREE.MathUtils.clamp(tWarm * 0.85, 0, 1));
        m.filamentAuraMat.opacity = THREE.MathUtils.clamp(0.24 + glowLevel * 0.42, 0, 0.78);
        m.bulbGlow.visible = true;
        m.bulbGlowMat.color.copy(_BULB_ORANGE).lerp(_BULB_GOLD, THREE.MathUtils.clamp(tWarm * 0.95, 0, 1));
        m.bulbGlowMat.opacity = THREE.MathUtils.clamp(0.12 + glowLevel * 0.34, 0, 0.56);
        m.bulbGlassMat.color.copy(_BULB_GLASS_OFF).lerp(_BULB_GLASS_ON, THREE.MathUtils.clamp(glowLevel * 0.82, 0, 1));
        m.bulbGlassMat.emissive.copy(_BULB_ORANGE).lerp(_BULB_GOLD, THREE.MathUtils.clamp(tWarm * 0.82, 0, 1));
        m.bulbGlassMat.emissiveIntensity = THREE.MathUtils.clamp(0.28 + glowLevel * 0.82, 0, 1.38);
        m.bulbGlassMat.opacity = THREE.MathUtils.clamp(0.24 + glowLevel * 0.24, 0.24, 0.50);
        m.bulbHaloSprite.visible = true;
        m.bulbHaloSprite.material.color.copy(_BULB_ORANGE).lerp(_BULB_GOLD, THREE.MathUtils.clamp(tWarm * 0.9, 0, 1));
        m.bulbHaloSprite.material.opacity = THREE.MathUtils.clamp(0.20 + glowLevel * 0.60, 0, 0.86);
        const haloScale = 1.35 + glowLevel * 1.15;
        m.bulbHaloSprite.scale.set(haloScale, haloScale, 1);
        const raysOn = glowLevel > 0.24;
        m.bulbRaysSprite.visible = raysOn;
        if (raysOn) {
          m.bulbRaysSprite.material.opacity = THREE.MathUtils.clamp((glowLevel - 0.22) * 0.40, 0, 0.40);
          const raysScale = 1.55 + glowLevel * 1.10;
          m.bulbRaysSprite.scale.set(raysScale, raysScale, 1);
          m.bulbRaysSprite.material.rotation = this._prefersReducedMotion ? 0 : this.flowTime * 0.12;
        }
        m.bulbLight.intensity = Math.pow(glowLevel, 1.15) * 4.8;
      }

      // Exact external current (A.C. slip alternates +/- every 180 deg; D.C. commutator exits + right brush consistently!)
      const iExt = s.genLoadConnected ? gs.I_ind : 0;
      const extActive = !mask.I && Math.abs(iExt) > 1e-4;
      m.leadMatPos.emissiveIntensity = extActive ? 0.16 : 0.0;
      m.leadMatNeg.emissiveIntensity = extActive ? 0.16 : 0.0;
      const dirR = isDcGen ? (s.polesSwapped ? -1 : 1) : (iExt < 0 ? 1 : -1);
      const dirL = -dirR;
      const extSpd = THREE.MathUtils.clamp(0.32 + Math.abs(iExt) * 3.8, 0.25, 2.2);
      const extFlowR = animFlow ? this.flowTime * extSpd * dirR : 0;
      const extFlowL = animFlow ? this.flowTime * extSpd * dirL : 0;
      if (m.extCurveL && m.extCurveR) {
        m.extBeadsL.forEach((b, idx) => {
          b.visible = m.externalLeadsGroup.visible && extActive;
          if (!b.visible) return;
          const u = ((extFlowL + idx / m.extBeadsL.length) % 1 + 1) % 1;
          orientPulseOnCurve(b, m.extCurveL, u, dirL);
        });
        m.extBeadsR.forEach((b, idx) => {
          b.visible = m.externalLeadsGroup.visible && extActive;
          if (!b.visible) return;
          const u = ((extFlowR + idx / m.extBeadsR.length) % 1 + 1) % 1;
          orientPulseOnCurve(b, m.extCurveR, u, dirR);
        });
      }

      // Badges (open dashed when open-circuit!) & directional armature current chevrons along full copper coil loop
      const iDir = s.genLoadConnected ? gs.iA_sign : 0;
      m.badgeA.visible = showOverlays && p.showVectors && !mask.I && !isPractical;
      m.badgeB.visible = showOverlays && p.showVectors && !mask.I && !isPractical;
      m.badgeA.material.map = iDir > 0 ? this.tex.odot : iDir < 0 ? this.tex.otimes : this.tex.open;
      m.badgeB.material.map = iDir > 0 ? this.tex.otimes : iDir < 0 ? this.tex.odot : this.tex.open;
      const activeCurve = isPractical ? m.practicalCoilFlowCurve : m.simpleCoilFlowCurve;
      const coilDir = Math.sign(iDir);
      const beadScale = !isPractical && s.simpleTurns === 4 ? 1.28 : isPractical ? 0.96 : 1.0;
      const coilFlow = animFlow ? this.flowTime * 0.28 * coilDir : 0;
      m.currentBeads.forEach((b, idx) => {
        b.visible = showOverlays && !mask.I && iDir !== 0 && Boolean(activeCurve);
        if (!b.visible) return;
        const u = ((coilFlow + idx / m.currentBeads.length) % 1 + 1) % 1;
        orientPulseOnCurve(b, activeCurve, u, coilDir);
        b.scale.setScalar(beadScale);
      });

      // Velocity arrows (emerald v) & Lenz opposing force arrows (violet F)
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      const rA = 0.45;
      const xA = -rA * cosT;
      const yA = rA * sinT;
      m.vArrowA.position.set(xA, yA, -0.04);
      m.vArrowB.position.set(-xA, -yA, -0.04);
      m.vArrowA.rotation.z = -theta; // tangent CW at Left is +Y
      m.vArrowB.rotation.z = -theta + Math.PI;
      m.vArrowA.setLength(0.45 + s.genOmega * 0.03);
      m.vArrowB.setLength(0.45 + s.genOmega * 0.03);
      m.vArrowA.visible = showOverlays && p.showVectors && s.genOmega > 0.05;
      m.vArrowB.visible = showOverlays && p.showVectors && s.genOmega > 0.05;

      m.fArrowA.position.set(xA, yA, 0.16);
      m.fArrowB.position.set(-xA, -yA, 0.16);
      const fDirY = gs.fLenzA_sign >= 0 ? 1 : -1;
      m.fArrowA.rotation.z = fDirY >= 0 ? 0 : Math.PI;
      m.fArrowB.rotation.z = fDirY >= 0 ? Math.PI : 0;
      let fLen = THREE.MathUtils.clamp(0.2 + gs.lenzTorque * 4.5, 0.22, 0.72);
      if (Math.abs(2 * xA) < 0.30 && yA * fDirY < 0) {
        fLen = Math.min(fLen, Math.max(0.16, Math.abs(yA) - 0.14));
      }
      m.fArrowA.setLength(fLen);
      m.fArrowB.setLength(fLen);
      m.fArrowA.visible = showOverlays && p.showVectors && !mask.F && s.genLoadConnected && gs.fLenzA_sign !== 0;
      m.fArrowB.visible = m.fArrowA.visible;

      m.flemingLeftSlotA.visible = false;
      m.flemingLeftSlotB.visible = false;
      const wantRightHand = showOverlays && p.showHand && !mask.hand;
      if (wantRightHand) {
        this.ensureHandsLoaded();
      }
      if (wantRightHand && this.flemingRightA && s.genOmega > 0.05 && Math.abs(cosT) > 0.08) {
        m.flemingRightRig.visible = false;
        m.flemingRightSlot.visible = true;
        const sideSign = cosT >= 0 ? -1 : 1;
        const hxR = sideSign * (0.98 + 0.12 * Math.abs(cosT));
        const hyR = THREE.MathUtils.clamp(0.42 * sinT + 0.18, -0.02, 0.58);
        m.flemingRightSlot.position.set(hxR, hyR, 1.58);
        const bVecR = new THREE.Vector3(s.polesSwapped ? -1 : 1, 0, 0);
        const vVecR = new THREE.Vector3(0, cosT >= 0 ? 1 : -1, 0);
        // Exact Fleming Right-Hand Rule: v x B points along induced current iA
        const iSignR = gs.iA_sign !== 0 ? Math.sign(gs.iA_sign) : (vVecR.y * bVecR.x > 0 ? -1 : 1);
        const iVecR = new THREE.Vector3(0, 0, iSignR);
        this.flemingRightA.orientTo(bVecR, iVecR, vVecR);
        this.flemingRightA.setVectorsVisible({
          B: p.showBField,
          F: p.showVectors,
          I: s.genLoadConnected,
        });
        if (viewMode === 'xray' && this.handBonesUrls.right) {
          this.ensureHandBonesLoaded('right', [this.flemingRightA]);
        }
        this.flemingRightA.setXRay(viewMode === 'xray');
      } else if (wantRightHand && !this.flemingRightA) {
        m.flemingRightSlot.visible = false;
        m.flemingRightRig.rotation.y = s.polesSwapped ? Math.PI : 0;
        m.flemingRightRig.visible = true;
      } else {
        m.flemingRightSlot.visible = false;
        m.flemingRightRig.visible = false;
      }
    } else {
      this._lastBulbGlowLevel = 0;
      m.bulbLight.intensity = 0;
      m.bulbHaloSprite.visible = false;
      m.bulbRaysSprite.visible = false;
      m.filamentMat.emissiveIntensity = 0;
      m.bulbGlassMat.emissiveIntensity = 0;
      m.filamentAura.visible = false;
      m.bulbGlow.visible = false;
      const effectiveN = isPractical ? 60 : s.simpleTurns;
      const ms = computeMotorState({
        thetaRad: theta,
        B: s.fieldB,
        I: s.motorCurrent,
        N: effectiveN,
        poleType: isPractical ? 'curved' : 'flat',
        ringType: s.motorRingType,
        coilCount: isPractical ? 6 : 1,
        batteryReversed: s.batteryReversed,
        polesSwapped: s.polesSwapped,
        magnetEnabled: s.magnetEnabled,
        circuitClosed: s.circuitClosed,
        softIronCore: s.softIronCore,
      });

      // Open-circuit grey external wires during insulating gap or switch open
      const leadsOpen = !s.circuitClosed || ms.allInGap || s.motorCurrent < 0.05;
      m.leadRight.material = leadsOpen ? m.leadMatOpen : (s.batteryReversed ? m.leadMatNeg : m.leadMatPos);
      m.leadLeft.material = leadsOpen ? m.leadMatOpen : (s.batteryReversed ? m.leadMatPos : m.leadMatNeg);

      const extActive = !leadsOpen && !mask.I && state.station !== 0;
      m.leadMatPos.emissiveIntensity = extActive ? 0.16 : 0.0;
      m.leadMatNeg.emissiveIntensity = extActive ? 0.16 : 0.0;
      // Normal battery (false): termP (+, Right) -> extLeadR (pEndR->pStartR, dirR=-1) -> coil -> extLeadL (pStartL->pEndL, dirL=+1) -> termN (-, Left)
      const dirR = s.batteryReversed ? 1 : -1;
      const dirL = -dirR;
      const spd = Math.min(2.0, 0.25 + s.motorCurrent * 0.28);
      const extFlowR = animFlow ? this.flowTime * spd * dirR : 0;
      const extFlowL = animFlow ? this.flowTime * spd * dirL : 0;
      if (m.extCurveL && m.extCurveR) {
        m.extBeadsL.forEach((b, idx) => {
          b.visible = m.externalLeadsGroup.visible && extActive;
          if (!b.visible) return;
          const u = ((extFlowL + idx / m.extBeadsL.length) % 1 + 1) % 1;
          orientPulseOnCurve(b, m.extCurveL, u, dirL);
        });
        m.extBeadsR.forEach((b, idx) => {
          b.visible = m.externalLeadsGroup.visible && extActive;
          if (!b.visible) return;
          const u = ((extFlowR + idx / m.extBeadsR.length) % 1 + 1) % 1;
          orientPulseOnCurve(b, m.extCurveR, u, dirR);
        });
      }
      if (m.directCurveA && m.directCurveB) {
        m.directBeadsA.forEach((b, idx) => {
          b.visible = isDirect && extActive;
          if (!b.visible) return;
          const u = ((extFlowL + idx / m.directBeadsA.length) % 1 + 1) % 1;
          orientPulseOnCurve(b, m.directCurveA, u, dirL);
        });
        m.directBeadsB.forEach((b, idx) => {
          b.visible = isDirect && extActive;
          if (!b.visible) return;
          const u = ((extFlowR + idx / m.directBeadsB.length) % 1 + 1) % 1;
          orientPulseOnCurve(b, m.directCurveB, u, dirR);
        });
      }

      const iDir = ms.iA;
      m.badgeA.visible = showOverlays && p.showVectors && !mask.I && !isPractical && state.station !== 0;
      m.badgeB.visible = showOverlays && p.showVectors && !mask.I && !isPractical && state.station !== 0;
      m.badgeA.material.map = iDir > 0 ? this.tex.odot : iDir < 0 ? this.tex.otimes : this.tex.open;
      m.badgeB.material.map = iDir > 0 ? this.tex.otimes : iDir < 0 ? this.tex.odot : this.tex.open;
      const activeCurve = isPractical ? m.practicalCoilFlowCurve : m.simpleCoilFlowCurve;
      const coilDir = Math.sign(iDir);
      const beadScale = !isPractical && s.simpleTurns === 4 ? 1.28 : isPractical ? 0.96 : 1.0;
      const coilFlow = animFlow ? this.flowTime * Math.min(0.75, 0.14 + s.motorCurrent * 0.08) * coilDir : 0;
      m.currentBeads.forEach((b, idx) => {
        b.visible = showOverlays && !mask.I && iDir !== 0 && Boolean(activeCurve);
        if (!b.visible) return;
        const u = ((coilFlow + idx / m.currentBeads.length) % 1 + 1) % 1;
        orientPulseOnCurve(b, activeCurve, u, coilDir);
        b.scale.setScalar(beadScale);
      });

      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      const rA = 0.45;
      const xA = -rA * cosT;
      const yA = rA * sinT;
      const xB = rA * cosT;
      const yB = -rA * sinT;

      m.fArrowA.position.set(xA, yA, 0.08);
      m.fArrowB.position.set(xB, yB, 0.08);
      const fDirY = ms.fA_sign >= 0 ? 1 : -1;
      m.fArrowA.rotation.z = fDirY >= 0 ? 0 : Math.PI;
      m.fArrowB.rotation.z = fDirY >= 0 ? Math.PI : 0;
      let fLen = THREE.MathUtils.clamp(0.26 + Math.abs(ms.torque) * 32.0, 0.24, 0.78);
      if (Math.abs(xA - xB) < 0.30 && yA * fDirY < 0) {
        fLen = Math.min(fLen, Math.max(0.16, Math.abs(yA) - 0.14));
      }
      m.fArrowA.setLength(fLen);
      m.fArrowB.setLength(fLen);
      m.fArrowA.visible = showOverlays && p.showVectors && !mask.F && ms.fA_sign !== 0 && state.station !== 0;
      m.fArrowB.visible = m.fArrowA.visible;

      m.vArrowA.visible = false;
      m.vArrowB.visible = false;

      // Pink curved inertia arrow strictly at 90° insulating gap
      m.inertiaGroup.visible = state.station === 3 && ms.inGap && showOverlays;
      m.inertiaGroup.scale.x = s.batteryReversed !== s.polesSwapped ? -1 : 1;

      // Dual realistic Skin-SSS Fleming Left Hands (Side A / Side B / Both / Off)
      const handMode = p.handMode || 'left';
      const canShowHand =
        showOverlays &&
        p.showHand &&
        !mask.hand &&
        state.station !== 0 &&
        handMode !== 'none' &&
        s.magnetEnabled &&
        s.circuitClosed &&
        ms.iA !== 0 &&
        ms.fA_sign !== 0;
      if (showOverlays && p.showHand && state.station !== 0 && handMode !== 'none') {
        this.ensureHandsLoaded();
      }
      if (viewMode === 'xray' && this.handBonesUrls.left && (this.flemingLeftA || this.flemingLeftB)) {
        this.ensureHandBonesLoaded('left', [this.flemingLeftA, this.flemingLeftB, this.flemingLeftS2]);
      }
      const bVec = new THREE.Vector3(s.polesSwapped ? -1 : 1, 0, 0);
      const showLA = canShowHand && (handMode === 'left' || handMode === 'both');
      const showLB = canShowHand && (handMode === 'right' || handMode === 'both');
      m.flemingLeftSlotA.visible = showLA;
      m.flemingLeftSlotB.visible = showLB;
      const hRad = 0.60;
      if (showLA && this.flemingLeftA) {
        const hxA = THREE.MathUtils.clamp(-hRad * cosT, -0.56, 0.52);
        const hyA = THREE.MathUtils.clamp(hRad * sinT, -0.46, 0.64);
        m.flemingLeftSlotA.position.set(hxA, hyA, 1.22);
        this.flemingLeftA.orientTo(
          bVec,
          new THREE.Vector3(0, 0, ms.iA > 0 ? 1 : -1),
          new THREE.Vector3(0, ms.fA_sign > 0 ? 1 : -1, 0)
        );
        this.flemingLeftA.setVectorsVisible({
          B: p.showBField && s.magnetEnabled,
          F: p.showVectors,
          I: s.circuitClosed && ms.iA !== 0,
        });
        this.flemingLeftA.setXRay(viewMode === 'xray');
      }
      if (showLB && this.flemingLeftB) {
        const hxB = THREE.MathUtils.clamp(hRad * cosT, -0.56, 0.52);
        const hyB = THREE.MathUtils.clamp(-hRad * sinT, -0.46, 0.64);
        m.flemingLeftSlotB.position.set(hxB, hyB, 1.22);
        this.flemingLeftB.orientTo(
          bVec,
          new THREE.Vector3(0, 0, ms.iB > 0 ? 1 : -1),
          new THREE.Vector3(0, ms.fB_sign > 0 ? 1 : -1, 0)
        );
        this.flemingLeftB.setVectorsVisible({
          B: p.showBField && s.magnetEnabled,
          F: p.showVectors,
          I: s.circuitClosed && ms.iB !== 0,
        });
        this.flemingLeftB.setXRay(viewMode === 'xray');
      }
      m.flemingRightSlot.visible = false;
      m.flemingRightRig.visible = false;
    }
  }

  _updateTxLeads(explodeT) {
    const o = this.s5;
    if (!o || !o.txLeadMeshes || !o.txSource || !o.txLoad) return;
    this.stageS5.updateMatrixWorld(true);
    const toStage = (obj) => {
      const v = new THREE.Vector3();
      obj.getWorldPosition(v);
      return this.stageS5.worldToLocal(v);
    };
    const pA0 = toStage(o.srcTermAnchorL);
    const pA1 = toStage(o.pBuilt.postAnchors[0]);
    const pB0 = toStage(o.srcTermAnchorR);
    const pB1 = toStage(o.pBuilt.postAnchors[1]);
    const sA0 = toStage(o.sBuilt.postAnchors[0]);
    const sA1 = toStage(o.loadTermAnchorL);
    const sB0 = toStage(o.sBuilt.postAnchors[1]);
    const sB1 = toStage(o.loadTermAnchorR);
    const r2 = (v) => `${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}`;
    const key = `${explodeT.toFixed(3)}|${r2(pA0)}|${r2(pA1)}|${r2(sA0)}|${r2(sB1)}`;
    if (o._txLeadsKey === key) return;
    o._txLeadsKey = key;

    const pairs = [
      [pA0, pA1, -0.10, 0.06],
      [pB0, pB1, 0.08, 0.06],
      [sA0, sA1, -0.15, -0.04],
      [sB0, sB1, 0.15, -0.04],
    ];
    for (let i = 0; i < 4; i++) {
      const [a, b, dx, zOff] = pairs[i];
      const midZ = (a.z + b.z) * 0.5 + zOff;
      const midY = Math.min(a.y, b.y) + 0.12;
      const curve = new THREE.CatmullRomCurve3([
        a,
        new THREE.Vector3(a.x + dx * 0.55, a.y + 0.10, a.z - 0.05),
        new THREE.Vector3((a.x + b.x) * 0.5 + dx, midY, midZ),
        new THREE.Vector3(b.x + dx * 0.45, b.y + 0.08, b.z + zOff * 0.5),
        b,
      ]);
      o.txLeadMeshes[i].geometry.dispose();
      o.txLeadMeshes[i].geometry = new THREE.TubeGeometry(curve, 22, 0.017, 8, false);
      o.txLeadCurves[i] = curve;
    }
  }

  _syncS5(s, p) {
    const o = this.s5;
    o.txExploder.set(p.explode);
    const sourceType = s.txSourceType === 'dc' ? 'dc' : 'ac';
    const loadConn = s.txLoadConnected !== false;
    const copperThick = s.txCopperThick !== false;
    const fluxClosed = s.txFluxClosed !== false;
    const softIron = s.txSoftIron !== false;
    const transient = Number(s.txDcTransient) || 0;

    const tx = computeTransformer({
      Vp: s.txVp,
      Np: s.txNp,
      Ns: s.txNs,
      coreType: s.s5Laminated ? 'laminated' : 'solid',
      loadConnected: loadConn,
      sourceType,
      transientPulse: transient,
      copperThick,
      fluxClosed,
      softIron,
    });

    const coreMat = !softIron ? o.hardSteelMat : (s.s5Laminated ? o.lamMat : o.solidCoreMat);
    o.coreMeshes.forEach((m) => {
      m.material = coreMat;
    });
    o.coreAirGap.visible = !fluxClosed;

    const animFlow = (!p || p.animateCurrent !== false) && !this._prefersReducedMotion;
    const hideI = Boolean(p && p.quizHideMask && p.quizHideMask.I);

    // Physical eddy-current loops INSIDE exposed yoke cross-sections (zero under steady D.C.!)
    const showEddy = !tx.dcSteadyZero;
    o.eddySolidGroup.visible = showEddy && !s.s5Laminated;
    o.eddyLamGroup.visible = showEddy && s.s5Laminated;
    const eddyPulse = animFlow ? Math.sin(this.pulseTime * 4.2) : 0;
    const corePulse = animFlow ? Math.sin(this.pulseTime * 3.0) : 0;
    o.eddySolidMat.emissiveIntensity = 0.78 + 0.35 * eddyPulse;
    o.solidCoreMat.emissiveIntensity = s.s5Laminated || tx.dcSteadyZero ? 0.0 : 0.14 + 0.08 * corePulse;
    o.hardSteelMat.emissiveIntensity = softIron || tx.dcSteadyZero ? 0.0 : 0.16 + 0.08 * corePulse;
    if (o.eddySolidGroup.visible) {
      const eFlow = animFlow ? this.flowTime * 0.42 : 0;
      o.eddySolidLoops.forEach((lp) => {
        lp.pulses.forEach((pm, idx) => {
          const u = ((eFlow * lp.dir + idx / lp.pulses.length) % 1 + 1) % 1;
          orientPulseOnCurve(pm, lp.curve, u, lp.dir);
        });
      });
    }

    // Independently update Primary (Nₚ) and Secondary (Nₛ) turns, wire gauge (thicker on lower-turn/high-I side & copperThick flag)
    const pNorm = THREE.MathUtils.clamp((tx.Np - 100) / 1900, 0, 1);
    const sNorm = THREE.MathUtils.clamp((tx.Ns - 20) / 1980, 0, 1);
    const pVisTurns = Math.round(3 + pNorm * 19);
    const sVisTurns = Math.round(3 + sNorm * 19);
    const pHalfH = 0.18 + pNorm * 0.255;
    const sHalfH = 0.18 + sNorm * 0.255;
    const thickFactor = copperThick ? 1.0 : 0.68;
    const pWireScale = thickFactor * (tx.Np <= tx.Ns ? 1.24 : 0.90);
    const sWireScale = thickFactor * (tx.Ns < tx.Np ? 1.24 : 0.90);
    if (o.pBuilt) o.pBuilt.rebuildTurns(pVisTurns, pHalfH, pWireScale);
    if (o.sBuilt) o.sBuilt.rebuildTurns(sVisTurns, sHalfH, sWireScale);
    if (o.pCopperMat && o.sCopperMat) {
      const heatEmissive = copperThick || tx.dcSteadyZero ? 0.0 : 0.18;
      o.pCopperMat.emissive.setHex(0xb45309);
      o.sCopperMat.emissive.setHex(0xb45309);
      o.pCopperMat.emissiveIntensity = heatEmissive;
      o.sCopperMat.emissiveIntensity = heatEmissive;
    }

    // Update source faceplate & switch angles
    if (o.updateSrcScreen) {
      o.updateSrcScreen(sourceType, s.txVp, tx.dcSteadyZero, this.currentLang || 'zh');
    }
    if (o.srcSwitchArm) {
      o.srcSwitchArm.rotation.z = sourceType === 'dc' ? -0.35 : 0.35;
    }
    if (o.loadSwitchArm) {
      o.loadSwitchArm.rotation.z = loadConn ? 0.32 : -0.38;
    }

    // Main magnetic flux Φ(t) stays 100% visible at explode = 0.25 and fades smoothly over 0.30..0.55
    const acPhase = animFlow ? this.bFlowTime * 1.65 : 0.7;
    if (o.txFlux) {
      const alphaMul = 1.0 - THREE.MathUtils.smoothstep(p.explode, 0.30, 0.55);
      const showFlux = p.showBField !== false && !(p.quizHideMask && p.quizHideMask.B) && p.explode < 0.55;
      o.txFlux.updateAC(acPhase, animFlow, showFlux, {
        mode: sourceType,
        transientPulse: transient,
        leakage: !fluxClosed,
        alphaMul,
      });
    }

    // Secondary incandescent bulb glow (monotonic perceptual curve on |Vs|; dark when open-circuit or D.C. steady zero)
    const rawVs = loadConn ? Math.abs(tx.Vs) : 0;
    const glowLevel = rawVs > 0.05
      ? THREE.MathUtils.clamp((Math.log1p(rawVs / 0.65) / Math.log1p(220 / 0.65)) * 1.18, 0, 1.35)
      : 0;
    this._lastS5BulbGlow = glowLevel;
    if (glowLevel <= 0.005) {
      o.txFilamentMat.color.copy(_BULB_FIL_OFF);
      o.txFilamentMat.emissive.setHex(0x000000);
      o.txFilamentMat.emissiveIntensity = 0;
      o.txFilamentAura.visible = false;
      o.txFilamentAuraMat.opacity = 0;
      o.txBulbGlow.visible = false;
      o.txBulbGlowMat.opacity = 0;
      o.txBulbGlassMat.color.copy(_BULB_GLASS_OFF);
      o.txBulbGlassMat.emissive.setHex(0x000000);
      o.txBulbGlassMat.emissiveIntensity = 0;
      o.txBulbGlassMat.opacity = 0.24;
      o.txBulbHaloSprite.visible = false;
      o.txBulbHaloSprite.material.opacity = 0;
      o.txBulbRaysSprite.visible = false;
      o.txBulbRaysSprite.material.opacity = 0;
      o.txBulbLight.intensity = 0;
    } else {
      const tWarm = THREE.MathUtils.clamp(glowLevel / 1.15, 0, 1);
      o.txFilamentMat.color.copy(_BULB_GOLD).lerp(_BULB_WHITE_HOT, THREE.MathUtils.clamp(tWarm * 1.1, 0, 1));
      o.txFilamentMat.emissive.copy(_BULB_ORANGE).lerp(_BULB_WHITE_HOT, THREE.MathUtils.clamp(tWarm * 0.85, 0, 1));
      o.txFilamentMat.emissiveIntensity = 1.8 + glowLevel * 3.8;
      o.txFilamentAura.visible = true;
      o.txFilamentAuraMat.color.copy(_BULB_GOLD).lerp(_BULB_WHITE_HOT, THREE.MathUtils.clamp(tWarm * 0.85, 0, 1));
      o.txFilamentAuraMat.opacity = THREE.MathUtils.clamp(0.24 + glowLevel * 0.42, 0, 0.78);
      o.txBulbGlow.visible = true;
      o.txBulbGlowMat.color.copy(_BULB_ORANGE).lerp(_BULB_GOLD, THREE.MathUtils.clamp(tWarm * 0.95, 0, 1));
      o.txBulbGlowMat.opacity = THREE.MathUtils.clamp(0.12 + glowLevel * 0.34, 0, 0.56);
      o.txBulbGlassMat.color.copy(_BULB_GLASS_OFF).lerp(_BULB_GLASS_ON, THREE.MathUtils.clamp(glowLevel * 0.82, 0, 1));
      o.txBulbGlassMat.emissive.copy(_BULB_ORANGE).lerp(_BULB_GOLD, THREE.MathUtils.clamp(tWarm * 0.82, 0, 1));
      o.txBulbGlassMat.emissiveIntensity = THREE.MathUtils.clamp(0.28 + glowLevel * 0.82, 0, 1.38);
      o.txBulbGlassMat.opacity = THREE.MathUtils.clamp(0.24 + glowLevel * 0.24, 0.24, 0.50);
      o.txBulbHaloSprite.visible = true;
      o.txBulbHaloSprite.material.color.copy(_BULB_ORANGE).lerp(_BULB_GOLD, THREE.MathUtils.clamp(tWarm * 0.9, 0, 1));
      o.txBulbHaloSprite.material.opacity = THREE.MathUtils.clamp(0.20 + glowLevel * 0.60, 0, 0.86);
      const haloScale = 1.35 + glowLevel * 1.15;
      o.txBulbHaloSprite.scale.set(haloScale, haloScale, 1);
      const raysOn = glowLevel > 0.24;
      o.txBulbRaysSprite.visible = raysOn;
      if (raysOn) {
        o.txBulbRaysSprite.material.opacity = THREE.MathUtils.clamp((glowLevel - 0.22) * 0.40, 0, 0.40);
        const raysScale = 1.55 + glowLevel * 1.10;
        o.txBulbRaysSprite.scale.set(raysScale, raysScale, 1);
        o.txBulbRaysSprite.material.rotation = this._prefersReducedMotion ? 0 : this.flowTime * 0.12;
      }
      o.txBulbLight.intensity = Math.pow(glowLevel, 1.15) * 4.5;
    }

    // Dynamic flexible silicone harness connecting txSource ↔ txPrimary & txSecondary ↔ txLoad
    this._updateTxLeads(p.explode);
    const secActive = loadConn && !tx.dcSteadyZero;
    o.txLeadMeshes[2].material = secActive ? o.txLeadMatSec : o.txLeadMatOpen;
    o.txLeadMeshes[3].material = secActive ? o.txLeadMatSec : o.txLeadMatOpen;

    // Synchronized current chevrons on primary & secondary coils + external leads
    const priVal = sourceType === 'dc' ? 0.72 : Math.sin(acPhase);
    const secVal = sourceType === 'dc' ? (tx.dcSteadyZero ? 0 : transient) : (secActive ? -Math.cos(acPhase) : 0);

    const driveCoilPulses = (built, val, phaseShift) => {
      if (!built || !built.coilCurve) return;
      const mag = Math.abs(val);
      const sign = val >= 0 ? 1 : -1;
      const vis = !hideI && mag > 0.08;
      const sc = 0.65 + 0.35 * mag;
      const drift = animFlow ? this.flowTime * 0.06 * sign + phaseShift : 0;
      built.windingPulses.forEach((pm, i) => {
        pm.visible = vis;
        if (!vis) return;
        const u = ((drift + i / built.windingPulses.length) % 1 + 1) % 1;
        orientPulseOnCurve(pm, built.coilCurve, u, sign);
        pm.scale.setScalar(sc);
      });
      if (built.leadCurves && built.leadPulses) {
        built.leadCurves.forEach((lc, li) => {
          const lDir = li === 0 ? -sign : sign;
          const lDrift = animFlow ? this.flowTime * 0.55 * lDir : 0;
          built.leadPulses[li].forEach((lp, k) => {
            lp.visible = vis;
            if (!vis) return;
            const u = ((lDrift + (k + 0.25) / built.leadPulses[li].length) % 1 + 1) % 1;
            orientPulseOnCurve(lp, lc, u, lDir);
            lp.scale.setScalar(sc);
          });
        });
      }
    };
    driveCoilPulses(o.pBuilt, priVal, 0);
    driveCoilPulses(o.sBuilt, secVal, 0.17);

    // Animate pulses along the 4 external flexible leads
    const leadVals = [priVal, -priVal, secVal, -secVal];
    for (let i = 0; i < 4; i++) {
      const lc = o.txLeadCurves[i];
      const val = leadVals[i];
      const mag = Math.abs(val);
      const sign = val >= 0 ? 1 : -1;
      const vis = !hideI && Boolean(lc) && mag > 0.08 && (i < 2 || secActive);
      const drift = animFlow ? this.flowTime * 0.58 * sign : 0;
      o.txLeadPulseGroups[i].forEach((pm, k) => {
        pm.visible = vis;
        if (!vis) return;
        const u = ((drift + (k + 0.2) / o.txLeadPulseGroups[i].length) % 1 + 1) % 1;
        orientPulseOnCurve(pm, lc, u, sign);
        pm.scale.setScalar(0.68 + 0.32 * mag);
      });
    }
  }

  auditExplodeOverlaps() {
    this.scene.updateMatrixWorld(true);
    const instMat = new THREE.Matrix4();
    const worldMat = new THREE.Matrix4();
    const tmpBox = new THREE.Box3();

    const computeVisibleBox3 = (root) => {
      const box = new THREE.Box3();
      const visit = (node) => {
        if (!node.visible) return;
        if (node.isMesh && node.geometry) {
          if (!node.geometry.boundingBox) node.geometry.computeBoundingBox();
          const gb = node.geometry.boundingBox;
          if (gb && !gb.isEmpty()) {
            if (node.isInstancedMesh) {
              for (let i = 0; i < node.count; i++) {
                node.getMatrixAt(i, instMat);
                worldMat.multiplyMatrices(node.matrixWorld, instMat);
                tmpBox.copy(gb).applyMatrix4(worldMat);
                box.union(tmpBox);
              }
            } else {
              tmpBox.copy(gb).applyMatrix4(node.matrixWorld);
              box.union(tmpBox);
            }
          }
        }
        for (const ch of node.children) visit(ch);
      };
      visit(root);
      return box;
    };

    const isS5 = this.activeStation === 5;
    const rawParts = isS5 ? this.s5.txAssembly.children : this.machine.parts;
    const entries = [];
    for (let idx = 0; idx < rawParts.length; idx++) {
      const part = rawParts[idx];
      const box = computeVisibleBox3(part);
      if (box.isEmpty()) continue;
      const baseId = (part.userData && part.userData.partId) || part.name || `part_${idx}`;
      entries.push({
        label: part.name && part.name !== baseId ? part.name : `${baseId}#${idx}`,
        partId: baseId,
        box,
      });
    }

    const overlaps = [];
    let minGap = Infinity;
    for (let i = 0; i < entries.length; i++) {
      for (let j = i + 1; j < entries.length; j++) {
        const a = entries[i].box;
        const b = entries[j].box;
        const ox = Math.min(a.max.x, b.max.x) - Math.max(a.min.x, b.min.x);
        const oy = Math.min(a.max.y, b.max.y) - Math.max(a.min.y, b.min.y);
        const oz = Math.min(a.max.z, b.max.z) - Math.max(a.min.z, b.min.z);
        if (ox > 1e-4 && oy > 1e-4 && oz > 1e-4) {
          overlaps.push({
            a: entries[i].label,
            b: entries[j].label,
            dx: Number(ox.toFixed(4)),
            dy: Number(oy.toFixed(4)),
            dz: Number(oz.toFixed(4)),
          });
          minGap = Math.min(minGap, -Math.min(ox, oy, oz));
        } else {
          const gap = Math.max(-ox, -oy, -oz);
          if (gap < minGap) minGap = gap;
        }
      }
    }

    const r3 = (v) => Number(v.toFixed(3));
    return {
      station: this.activeStation,
      explode: isS5 ? this.s5.txExploder.t : this.machine.exploder.t,
      partCount: entries.length,
      overlaps,
      minGap: entries.length > 1 ? Number(minGap.toFixed(4)) : null,
      boxes: entries.map((e) => ({
        label: e.label,
        partId: e.partId,
        min: [r3(e.box.min.x), r3(e.box.min.y), r3(e.box.min.z)],
        max: [r3(e.box.max.x), r3(e.box.max.y), r3(e.box.max.z)],
      })),
    };
  }

  auditForceArrows() {
    this.scene.updateMatrixWorld(true);
    const checks = {};
    const overlaps = [];
    const boxGap = (a, b) => {
      const ox = Math.min(a.max.x, b.max.x) - Math.max(a.min.x, b.min.x);
      const oy = Math.min(a.max.y, b.max.y) - Math.max(a.min.y, b.min.y);
      const oz = Math.min(a.max.z, b.max.z) - Math.max(a.min.z, b.min.z);
      if (ox > 1e-4 && oy > 1e-4 && oz > 1e-4) {
        return { overlapping: true, gap: -Number(Math.min(ox, oy, oz).toFixed(4)) };
      }
      return { overlapping: false, gap: Number(Math.max(-ox, -oy, -oz).toFixed(4)) };
    };

    if (this.activeStation === 2 && this.s2) {
      if (this.s2.parallel.visible && this.s2.pF1.visible && this.s2.pF2.visible) {
        const b1 = new THREE.Box3().setFromObject(this.s2.pF1);
        const b2 = new THREE.Box3().setFromObject(this.s2.pF2);
        const r = boxGap(b1, b2);
        checks.s2Parallel = { gap: r.gap, b1MaxX: Number(b1.max.x.toFixed(4)), b2MinX: Number(b2.min.x.toFixed(4)) };
        if (r.overlapping) overlaps.push({ pair: 'pF1:pF2', gap: r.gap });
      }
      if (this.s2.single.visible && this.s2.forceArrow.visible) {
        const ba = new THREE.Box3().setFromObject(this.s2.forceArrow);
        const yokeGap = Number((ba.min.y - (-0.44)).toFixed(4));
        checks.s2SingleYokeGap = yokeGap;
        if (yokeGap < 0) overlaps.push({ pair: 'forceArrow:yoke', gap: yokeGap });
      }
      if (this.s2.charge.visible && this.s2.fArr.visible) {
        const rCur = Math.hypot(this.s2.particle.position.x, this.s2.particle.position.z);
        const fLen = Number(this.s2.fArr.userData._curLen || 0);
        const centerGap = Number((rCur - fLen).toFixed(4));
        checks.s2ChargeCenterGap = centerGap;
        if (centerGap < 0) overlaps.push({ pair: 'fArr:center', gap: centerGap });
      }
    } else if ((this.activeStation === 3 || this.activeStation === 4) && this.machine) {
      if (this.machine.fArrowA.visible && this.machine.fArrowB.visible) {
        const ba = new THREE.Box3().setFromObject(this.machine.fArrowA);
        const bb = new THREE.Box3().setFromObject(this.machine.fArrowB);
        const r = boxGap(ba, bb);
        checks.machineForces = { gap: r.gap };
        if (r.overlapping) overlaps.push({ pair: 'fArrowA:fArrowB', gap: r.gap });
      }
    }
    return { station: this.activeStation, checks, overlaps };
  }

  getMetrics() {
    const s1 = this.s1 || {};
    const s2 = this.s2 || {};
    const s5 = this.s5 || {};
    const s4BulbActive = Boolean(
      this.stageMachine &&
      this.stageMachine.visible &&
      this.activeStation === 4 &&
      this.machine &&
      this.machine.genLoad &&
      this.machine.genLoad.visible
    );
    const s5Active = Boolean(
      this.stageS5 &&
      this.stageS5.visible &&
      this.activeStation === 5
    );
    const s1GripY = s1 && s1.gripHandSlot ? s1.gripHandSlot.position.y : 0.44;
    let s1BeadsInsideHand = 0;
    if (s1 && Array.isArray(s1.straightBeads)) {
      for (const b of s1.straightBeads) {
        if (b && b.visible && Math.abs(b.position.y - s1GripY) < 0.42) {
          s1BeadsInsideHand += 1;
        }
      }
    }
    let commGapAt90 = null;
    if (
      this.machine &&
      this.machine.splitRing2 &&
      this.machine.splitRing2.visible &&
      this.machine.halfLeft &&
      this.machine.halfRight &&
      this.machine.brushBlockR
    ) {
      this.scene.updateMatrixWorld(true);
      const bBox = new THREE.Box3().setFromObject(this.machine.brushBlockR);
      const tmpV = new THREE.Vector3();
      let minVertGap = Infinity;
      let overlapping = false;
      for (const halfMesh of [this.machine.halfLeft, this.machine.halfRight]) {
        const halfBox = new THREE.Box3().setFromObject(halfMesh);
        if (halfBox.max.z < bBox.min.z || halfBox.min.z > bBox.max.z) continue;
        const pos = halfMesh.geometry.getAttribute('position');
        if (!pos) continue;
        for (let i = 0; i < pos.count; i++) {
          tmpV.fromBufferAttribute(pos, i).applyMatrix4(halfMesh.matrixWorld);
          if (tmpV.x < bBox.min.x - 0.025) continue;
          if (tmpV.y >= bBox.min.y - 0.002 && tmpV.y <= bBox.max.y + 0.002) {
            overlapping = true;
            minVertGap = 0;
            break;
          }
          const dY = tmpV.y > bBox.max.y ? tmpV.y - bBox.max.y : bBox.min.y - tmpV.y;
          if (dY < minVertGap) minVertGap = dY;
        }
        if (overlapping) break;
      }
      commGapAt90 = {
        minVertGap: Number.isFinite(minVertGap) ? Number(minVertGap.toFixed(4)) : null,
        overlapping,
      };
    }
    return {
      calls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
      geometries: this.renderer.info.memory.geometries,
      textures: this.renderer.info.memory.textures,
      activeStation: this.activeStation,
      explode: this.machine.exploder.t,
      txExplode: s5.txExploder ? s5.txExploder.t : 0,
      xray: this.machine.xray.on,
      sectionActive: this.machine.section.active,
      hasFlemingLeftGlb: Boolean(this.flemingLeftGlb),
      hasFlemingRightGlb: Boolean(this.flemingRightGlb),
      hasRightGripGlb: Boolean(this.rightGripGlb),
      skinSssShaderActive: isSkinSssShaderActive(),
      bfieldShaderActive: true,
      bfieldFlowActive: true,
      s1FirstChevronPos: (s1.straightField && s1.straightField.chevrons && s1.straightField.chevrons[0])
        ? [
            Number(s1.straightField.chevrons[0].position.x.toFixed(4)),
            Number(s1.straightField.chevrons[0].position.z.toFixed(4)),
          ]
        : null,
      solenoidHandSpinRad: Number((this.rightGripSolenoid && this.rightGripSolenoid.spinGroup ? this.rightGripSolenoid.spinGroup.rotation.y : 0).toFixed(4)),
      pbrStudioEnvActive: true,
      s5FluxVisible: Boolean(s5Active && s5.txFlux && s5.txFlux.group && s5.txFlux.group.visible),
      s5FluxLeakVisible: Boolean(s5Active && s5.txFlux && s5.txFlux.group && s5.txFlux.group.visible && s5.txFlux.leakGroup && s5.txFlux.leakGroup.visible),
      s5EddySolidVisible: Boolean(s5Active && s5.eddySolidGroup && s5.eddySolidGroup.visible),
      s5EddyLamVisible: Boolean(s5Active && s5.eddyLamGroup && s5.eddyLamGroup.visible),
      s5BulbGlowLevel: s5Active ? Number((this._lastS5BulbGlow || 0).toFixed(3)) : 0,
      s5BulbHaloVisible: Boolean(s5Active && s5.txBulbHaloSprite && s5.txBulbHaloSprite.visible && s5.txBulbHaloSprite.material.opacity > 0.05),
      s5PickablePartsCount: Array.isArray(s5.parts) ? s5.parts.length : 0,
      s1BFieldVisible: Boolean(
        (s1.straight && s1.straight.visible && s1.straightField && s1.straightField.group.visible) ||
        (s1.coilGrp && s1.coilGrp.visible && s1.coilField && s1.coilField.group.visible) ||
        (s1.solenoid && s1.solenoid.visible && s1.solFieldCtrl && s1.solFieldCtrl.group.visible)
      ),
      s1VectorsVisible: Boolean(s1.probeVec && s1.probeVec.visible),
      s1HandVisible: Boolean((s1.gripCue && s1.gripCue.visible) || (s1.gripHandSlot && s1.gripHandSlot.visible)),
      s1SolenoidHandVisible: Boolean(s1.solGripSlot && s1.solGripSlot.visible),
      s1SolenoidVisTurns: Number(s1.solVisTurns || 0),
      s1SolenoidSceneLen: Number(s1.solSceneLen || 0),
      s1SolenoidActiveArrows: Number(s1.solActiveArrows || 0),
      s1SolenoidActiveLoops: Number(s1.solActiveLoops || 0),
      s2CatapultVisible: Boolean(this.stageS2 && this.stageS2.visible && s2.single && s2.single.visible && s2.catapultGroup && s2.catapultGroup.visible),
      s2NullRingActive: Boolean(
        this.stageS2 && this.stageS2.visible &&
        s2.single && s2.single.visible &&
        s2.catapultGroup && s2.catapultGroup.visible &&
        s2.nullMarker && s2.nullMarker.visible && s2.nullMarker.userData.isHollowRing
      ),
      s2NullForceGap: (this.stageS2 && this.stageS2.visible && s2.single && s2.single.visible && s2.catapultGroup && s2.catapultGroup.visible)
        ? (this._lastS2NullForceGap ?? null)
        : null,
      s2ParallelHandsVisible: Boolean(
        this.stageS2 && this.stageS2.visible &&
        s2.parallel && s2.parallel.visible &&
        s2.parallelGripSlot && s2.parallelGripSlot.visible &&
        s2.parallelLeftSlot && s2.parallelLeftSlot.visible
      ),
      s2ParallelGripVisible: Boolean(
        this.stageS2 && this.stageS2.visible &&
        s2.parallel && s2.parallel.visible &&
        s2.parallelGripSlot && s2.parallelGripSlot.visible
      ),
      s2ParallelLeftVisible: Boolean(
        this.stageS2 && this.stageS2.visible &&
        s2.parallel && s2.parallel.visible &&
        s2.parallelLeftSlot && s2.parallelLeftSlot.visible
      ),
      s2ParallelBAtTargetVisible: Boolean(
        this.stageS2 && this.stageS2.visible &&
        s2.parallel && s2.parallel.visible &&
        s2.pBAtTarget && s2.pBAtTarget.visible
      ),
      s2ParallelF1Visible: Boolean(
        this.stageS2 && this.stageS2.visible &&
        s2.parallel && s2.parallel.visible &&
        s2.pF1 && s2.pF1.visible
      ),
      s2ParallelF2Visible: Boolean(
        this.stageS2 && this.stageS2.visible &&
        s2.parallel && s2.parallel.visible &&
        s2.pF2 && s2.pF2.visible
      ),
      s2ParallelLeftThumbDirX: (this.stageS2 && this.stageS2.visible && s2.parallel && s2.parallel.visible && s2.parallelLeftSlot && s2.parallelLeftSlot.visible)
        ? Number(this._lastParallelThumbDirX || 0)
        : 0,
      s2ChargeParticlePos: (this.stageS2 && this.stageS2.visible && s2.charge && s2.charge.visible && s2.particle)
        ? [
            Number(s2.particle.position.x.toFixed(4)),
            Number(s2.particle.position.y.toFixed(4)),
            Number(s2.particle.position.z.toFixed(4)),
          ]
        : null,
      cameraPosY: Number(this.camera.position.y.toFixed(3)),
      s2BFieldVisible: Boolean(
        this.stageS2 && this.stageS2.visible && (
          (s2.single && s2.single.visible && s2.singleField && s2.singleField.group.visible) ||
          (s2.single && s2.single.visible && s2.catapultGroup && s2.catapultGroup.visible) ||
          (s2.parallel && s2.parallel.visible && s2.parallelField && s2.parallelField.group.visible) ||
          (s2.charge && s2.charge.visible && s2.chargeField && s2.chargeField.group.visible)
        )
      ),
      s2VectorsVisible: Boolean(
        this.stageS2 && this.stageS2.visible && (
          (s2.single && s2.single.visible && s2.forceArrow && s2.forceArrow.visible) ||
          (s2.parallel && s2.parallel.visible && s2.pF1 && s2.pF1.visible) ||
          (s2.charge && s2.charge.visible && s2.vArr && s2.vArr.visible)
        )
      ),
      externalLeadsVisible: Boolean(this.machine && this.machine.externalLeadsGroup && this.machine.externalLeadsGroup.visible),
      directLeadsVisible: Boolean(this.machine && this.machine.directLeadsGroup && this.machine.directLeadsGroup.visible),
      s4BulbHolderReady: Boolean(this.machine && this.machine.bulbAssembly),
      s4BulbGlowLevel: s4BulbActive ? Number((this._lastBulbGlowLevel || 0).toFixed(3)) : 0,
      s4BulbHaloVisible: Boolean(s4BulbActive && this.machine.bulbHaloSprite && this.machine.bulbHaloSprite.visible && this.machine.bulbHaloSprite.material.opacity > 0.05),
      s4BulbLightIntensity: s4BulbActive && this.machine.bulbLight ? Number(this.machine.bulbLight.intensity.toFixed(3)) : 0,
      currentChevronsActive: true,
      s5PrimaryVisTurns: Number((s5.pBuilt && s5.pBuilt.visTurns) || 0),
      s5SecondaryVisTurns: Number((s5.sBuilt && s5.sBuilt.visTurns) || 0),
      lamCoreVisible: Boolean(this.machine && this.machine.lamCoreMesh && this.machine.lamCoreMesh.visible),
      armaturePulsesVisible: Boolean(this.machine && this.machine.currentBeads && this.machine.currentBeads.some((b) => b.visible)),
      currentPulseOpacity: Number(this.s1 && this.s1.straightBeads && this.s1.straightBeads[0] ? this.s1.straightBeads[0].material.opacity : 1),
      s2ChargeHelixVisible: Boolean(this.stageS2 && this.stageS2.visible && s2.charge && s2.charge.visible && s2.helixLine && s2.helixLine.visible),
      s2ThetaProtractorVisible: Boolean(
        this.stageS2 && this.stageS2.visible && (
          (s2.single && s2.single.visible && s2.wireThetaRig && s2.wireThetaRig.group.visible) ||
          (s2.charge && s2.charge.visible && s2.chargeThetaRig && s2.chargeThetaRig.group.visible)
        )
      ),
      s2WireBadgeVisible: Boolean(this.stageS2 && this.stageS2.visible && s2.single && s2.single.visible && s2.wireEndBadgeFront && s2.wireEndBadgeFront.visible),
      s2FieldBSign: Number(this._lastS2BSign ?? 1),
      machineThetaVisible: Boolean(this.machine && this.machine.machineThetaRig && this.machine.machineThetaRig.group.visible && this.stageMachine.visible),
      tourSpotlight: this._tourSpotlightId || null,
      s1GripAlignOffsetZ: this.rightGripHand ? Number(this.rightGripHand.alignGroup.position.z.toFixed(3)) : 0,
      s1CamY: Number(this.camera.position.y.toFixed(3)),
      s1BeadsInsideHand,
      commGapAt90,
      solPoleNY: s1 && s1.solPoleN ? Number(s1.solPoleN.position.y.toFixed(3)) : null,
      s2ParallelIArrowsVisible: Boolean(
        this.stageS2 &&
        this.stageS2.visible &&
        s2.parallel &&
        s2.parallel.visible &&
        s2.pI1Arrow &&
        s2.pI1Arrow.visible &&
        s2.pI2Arrow &&
        s2.pI2Arrow.visible
      ),
    };
  }
}
