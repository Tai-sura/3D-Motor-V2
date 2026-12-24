// Procedural industrial PBR 3D scene engine for HKDSE E&M Overview & 3D Real Motor/Generator V2.
// Route A: Zero-npm native ESM using vendored Three.js r169 + RoomEnvironment IBL.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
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
  createLaminationMaps,
  createCopperWindingMaps,
  createBrushedMetalMaps,
  createCastIronBump,
  createCarbonMap,
  createPoleDecal,
  createBadgeTexture,
} from './texturesPbr.js';
import {
  computeStraightWireB,
  computeSolenoidB,
  computeParallelWires,
  computeMotorState,
  computeGeneratorState,
  computeTransformer,
  computeCatapultNull,
  computeCatapultField,
} from './emPhysics.js';

export const VEC_COLORS = Object.freeze({
  B: 0x22d3ee, // Cyan
  I: 0xf59e0b, // Amber Gold
  F: 0xa855f7, // Vivid Violet
  v: 0x10b981, // Emerald Green
  N: 0xdc2626, // Pole N Red
  S: 0x2563eb, // Pole S Blue
});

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
  headGeo.translate(0, 1 + headLen * 0.45, 0);
  const head = new THREE.Mesh(headGeo, mat);
  g.add(shaft, head);
  g.userData._head = head;
  g.userData._shaft = shaft;
  g.userData._headLen = headLen;
  g.setLength = (len) => {
    const safe = Math.max(0.08, len);
    const bodyLen = Math.max(0.05, safe - headLen * 0.65);
    shaft.scale.set(1, bodyLen, 1);
    head.position.set(0, bodyLen - 1, 0);
  };
  g.setLength(0.8);
  return g;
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
  constructor(canvas, labelsContainer, { onPickPart = null, onHoverPart = null } = {}) {
    this.canvas = canvas;
    this.labelsContainer = labelsContainer;
    this.onPickPart = onPickPart;
    this.onHoverPart = onHoverPart;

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

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.envTex;
    this.scene.environmentIntensity = 0.85;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(36, 1, 0.08, 90);
    this.camera.position.set(2.85, 2.05, 4.35);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.minDistance = 1.3;
    this.controls.maxDistance = 22;
    this.controls.maxPolarAngle = Math.PI * 0.999;

    // Monotonic camera transition state (performance.now())
    this.camAnim = null;
    this.controls.addEventListener('start', () => {
      this.camAnim = null;
    });

    // Studio Lighting (warm key + cool rim + soft hemi + subtle grid floor)
    this.scene.add(new THREE.HemisphereLight(0xdbeafe, 0x0f172a, 0.45));
    const key = new THREE.DirectionalLight(0xfff4e0, 2.35);
    key.position.set(3.5, 5.2, 4.2);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    Object.assign(key.shadow.camera, {
      left: -6.5,
      right: 6.5,
      top: 6.5,
      bottom: -6.5,
      near: 0.5,
      far: 24,
    });
    key.shadow.bias = -0.0005;
    key.shadow.radius = 3;
    this.keyLight = key;
    this.scene.add(key);

    const rim = new THREE.DirectionalLight(0x7dd3fc, 0.95);
    rim.position.set(-4.2, 2.2, -3.5);
    this.scene.add(rim);

    const fill = new THREE.PointLight(0xfde68a, 0.55, 10);
    fill.position.set(0.8, -0.6, 2.8);
    this.scene.add(fill);

    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(20, 56),
      new THREE.MeshStandardMaterial({
        color: 0x0c1322,
        roughness: 0.88,
        metalness: 0.15,
      })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -1.32;
    floor.receiveShadow = true;
    this.scene.add(floor);

    const grid = new THREE.GridHelper(20, 40, 0x26354d, 0x162033);
    grid.position.y = -1.315;
    this.scene.add(grid);

    // Procedural PBR textures cache
    this.tex = {
      lam: createLaminationMaps(),
      copper: createCopperWindingMaps(),
      steel: createBrushedMetalMaps(),
      ironBump: createCastIronBump(),
      carbon: createCarbonMap(),
      decalN: createPoleDecal('N', '#dc2626'),
      decalS: createPoleDecal('S', '#2563eb'),
      odot: createBadgeTexture('odot', '#111827', '#f59e0b', '#f59e0b'),
      otimes: createBadgeTexture('otimes', '#111827', '#f59e0b', '#f59e0b'),
      open: createBadgeTexture('open', '#1e293b', '#94a3b8', '#64748b'),
    };

    // Scene roots for each station
    this.stageS1 = new THREE.Group();
    this.stageS2 = new THREE.Group();
    this.stageMachine = new THREE.Group(); // S0 hero + S3 Motor + S4 Generator
    this.stageS5 = new THREE.Group();
    this.scene.add(this.stageS1, this.stageS2, this.stageMachine, this.stageS5);

    this.labels = new Labels(labelsContainer, this.camera, canvas, { margin: 14, gap: 6 });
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
    this.flemingRightA = null;
    this.rightGripHand = null;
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
      this.controls.enabled = true;
      canvas.style.cursor = '';
    };
    canvas.addEventListener('pointerdown', this._onProbeDown);
    window.addEventListener('pointermove', this._onProbeMove);
    window.addEventListener('pointerup', this._onProbeUp);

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
            this.rightGripHand = new RightGripHandRig(gripTpl);
            this.rightGripHand.group.scale.setScalar(isTripo ? 1.12 : 0.86);
            this.s1.gripHandSlot.add(this.rightGripHand.group);
          }
          if (this.s1.solGripSlot && !this.rightGripSolenoid) {
            this.rightGripSolenoid = new RightGripHandRig(gripTpl);
            this.rightGripSolenoid.setAxisDirection(new THREE.Vector3(1, 0, 0));
            this.rightGripSolenoid.group.scale.setScalar(isTripo ? 1.18 : 0.96);
            this.s1.solGripSlot.add(this.rightGripSolenoid.group);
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

  // -------------------------------------------------------------------------
  // S1: Straight Wire / Circular Coil / Solenoid + Soft Iron Core
  // -------------------------------------------------------------------------
  _buildS1Stage() {
    const g = this.stageS1;
    const copperMat = new THREE.MeshStandardMaterial({
      map: this.tex.copper.map,
      bumpMap: this.tex.copper.bumpMap,
      bumpScale: 0.015,
      metalness: 0.9,
      roughness: 0.28,
    });
    const cyanMat = new THREE.MeshStandardMaterial({
      color: VEC_COLORS.B,
      emissive: VEC_COLORS.B,
      emissiveIntensity: 0.35,
      roughness: 0.3,
    });
    const beadGeo = new THREE.SphereGeometry(0.055, 12, 10);
    const beadMat = new THREE.MeshStandardMaterial({
      color: VEC_COLORS.I,
      emissive: VEC_COLORS.I,
      emissiveIntensity: 0.65,
      roughness: 0.25,
    });

    const makePoleSprite = (label, bgHex) => {
      const cv = document.createElement('canvas');
      cv.width = 128;
      cv.height = 128;
      const c = cv.getContext('2d');
      c.fillStyle = bgHex;
      c.beginPath();
      c.arc(64, 64, 52, 0, Math.PI * 2);
      c.fill();
      c.lineWidth = 6;
      c.strokeStyle = 'rgba(255,255,255,0.85)';
      c.stroke();
      c.fillStyle = '#ffffff';
      c.font = 'bold 64px system-ui, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(label, 64, 68);
      const tex = new THREE.CanvasTexture(cv);
      tex.colorSpace = THREE.SRGBColorSpace;
      const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false }));
      spr.renderOrder = 12;
      spr.scale.set(0.46, 0.46, 1);
      return spr;
    };

    // Straight wire sub-group
    const straight = new THREE.Group();
    const wire = makeMesh(new THREE.CylinderGeometry(0.065, 0.065, 3.0, 24), copperMat);
    straight.add(wire);
    const paper = makeMesh(
      new THREE.CylinderGeometry(1.55, 1.55, 0.03, 48),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.72, metalness: 0.05, transparent: true, opacity: 0.78 })
    );
    straight.add(paper);

    const ringRadii = [0.42, 0.78, 1.16];
    const straightRings = [];
    for (const r of ringRadii) {
      const rg = new THREE.Group();
      const torus = makeMesh(new THREE.TorusGeometry(r, 0.016, 12, 48), cyanMat, { cast: false });
      torus.rotation.x = Math.PI / 2;
      rg.add(torus);
      for (let k = 0; k < 4; k++) {
        const a = (k * Math.PI) / 2;
        const cone = makeMesh(new THREE.ConeGeometry(0.048, 0.14, 14), cyanMat, { cast: false });
        cone.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
        cone.rotation.set(-Math.PI / 2, 0, a); // Rx(-π/2)*Rz(a)*(0,1,0) = (-sin a, 0, -cos a) => CCW from +Y!
        rg.add(cone);
      }
      rg.position.y = 0.038;
      straight.add(rg);
      straightRings.push(rg);
    }

    const straightBeads = [];
    for (let i = 0; i < 8; i++) {
      const b = makeMesh(beadGeo, beadMat, { cast: false });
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
      color: VEC_COLORS.I,
      emissive: VEC_COLORS.I,
      emissiveIntensity: 0.55,
      roughness: 0.25,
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
      color: VEC_COLORS.I,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const paperHalo = makeMesh(new THREE.RingGeometry(0.84, 1.0, 40), paperHaloMat, { cast: false, recv: false });
    paperHalo.rotation.x = -Math.PI / 2;
    const paperFlowArrows = [];
    for (let i = 0; i < 4; i++) {
      const a = createVectorArrow(VEC_COLORS.I, 0.016, 0.044, 0.105);
      a.setLength(0.24);
      paperFlowArrows.push(a);
      paperCueGroup.add(a);
    }
    paperCueGroup.add(cueRing, cueDot, cueCross, paperHalo);
    paperCueGroup.visible = false;
    straight.add(paperCueGroup);

    const gripCue = buildRightHandGripCue();
    gripCue.position.set(0, -0.58, 0);
    const gripHandSlot = new THREE.Group();
    gripHandSlot.position.set(0, 0.44, 0);
    gripHandSlot.visible = false;
    straight.add(gripCue, gripHandSlot);

    // Circular coil sub-group
    const coilGrp = new THREE.Group();
    const coilTorus = makeMesh(new THREE.TorusGeometry(0.85, 0.08, 20, 64), copperMat);
    coilGrp.add(coilTorus);
    const coilAxisArrow = createVectorArrow(VEC_COLORS.B, 0.04, 0.1, 0.22);
    coilAxisArrow.rotation.x = Math.PI / 2;
    coilAxisArrow.position.set(0, 0, -0.65);
    coilAxisArrow.setLength(1.3);
    coilGrp.add(coilAxisArrow);
    const coilFieldRings = [];
    for (let k = 0; k < 6; k++) {
      const ang = (k * Math.PI) / 3;
      const lr = makeMesh(new THREE.TorusGeometry(0.32, 0.015, 10, 32), cyanMat, { cast: false });
      lr.position.set(Math.cos(ang) * 0.85, Math.sin(ang) * 0.85, 0);
      lr.rotation.z = ang;
      lr.rotation.y = Math.PI / 2;
      coilGrp.add(lr);
      coilFieldRings.push(lr);
    }
    const coilBeads = [];
    for (let i = 0; i < 10; i++) {
      const b = makeMesh(beadGeo, beadMat, { cast: false });
      coilGrp.add(b);
      coilBeads.push(b);
    }

    // Long Solenoid sub-group (dynamically rebuilt helix/core/field + unstretched grip hand & N/S badges)
    const solenoid = new THREE.Group();
    const solStretchGroup = new THREE.Group();
    const solFieldMat = new THREE.MeshStandardMaterial({
      color: VEC_COLORS.B,
      emissive: 0x0891b2,
      emissiveIntensity: 0.4,
      roughness: 0.3,
      transparent: true,
      opacity: 0.88,
    });
    const solMesh = makeMesh(new THREE.BufferGeometry(), copperMat);
    solStretchGroup.add(solMesh);

    const ironCore = makeMesh(
      new THREE.CylinderGeometry(0.33, 0.33, 2.35, 32).rotateZ(Math.PI / 2),
      new THREE.MeshStandardMaterial({
        map: this.tex.lam.map,
        bumpMap: this.tex.lam.bumpMap,
        bumpScale: 0.02,
        roughnessMap: this.tex.lam.roughnessMap,
        metalness: 0.72,
        roughness: 0.36,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.14,
        transparent: true,
        opacity: 0.56,
        depthWrite: false,
      })
    );
    ironCore.position.x = 0;
    solStretchGroup.add(ironCore);

    const solFieldGroup = new THREE.Group();
    const axialOffsets = [
      [0, 0],
      [0, 0.18],
      [0, -0.18],
      [0.2, 0],
      [-0.2, 0],
      [0.17, 0.17],
      [0.17, -0.17],
      [-0.17, 0.17],
      [-0.17, -0.17],
    ];
    const solAxialArrows = [];
    for (const [yOff, zOff] of axialOffsets) {
      const arr = createVectorArrow(VEC_COLORS.B, 0.022, 0.06, 0.16);
      arr.rotation.z = -Math.PI / 2;
      arr.position.set(-0.88, yOff, zOff);
      arr.setLength(1.76);
      solFieldGroup.add(arr);
      solAxialArrows.push(arr);
    }
    const solOuterLoops = [];
    for (let i = 0; i < 6; i++) {
      const m = makeMesh(new THREE.BufferGeometry(), solFieldMat, { cast: false });
      solFieldGroup.add(m);
      solOuterLoops.push(m);
    }
    solStretchGroup.add(solFieldGroup);

    const solBeads = [];
    for (let i = 0; i < 14; i++) {
      const b = makeMesh(beadGeo, beadMat, { cast: false });
      solStretchGroup.add(b);
      solBeads.push(b);
    }
    solenoid.add(solStretchGroup);

    const solPoleN = makePoleSprite('N', '#dc2626');
    const solPoleS = makePoleSprite('S', '#2563eb');
    solPoleN.position.set(1.22, 0.78, 0);
    solPoleS.position.set(-1.22, 0.78, 0);
    const solGripSlot = new THREE.Group();
    solGripSlot.position.set(0, -0.04, 0.64);
    solGripSlot.visible = false;
    solenoid.add(solPoleN, solPoleS, solGripSlot);

    g.add(straight, coilGrp, solenoid);
    this.s1 = {
      straight,
      paper,
      straightRings,
      straightBeads,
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
      coilAxisArrow,
      coilBeads,
      solenoid,
      solStretchGroup,
      solMesh,
      solFieldMat,
      solAxialArrows,
      solOuterLoops,
      solCurve: null,
      solVisTurns: 0,
      solSceneLen: 0,
      solActiveArrows: 0,
      solActiveLoops: 0,
      ironCore,
      solFieldGroup,
      solBeads,
      solPoleN,
      solPoleS,
      solGripSlot,
    };
    this._rebuildSolenoidGeometry(this.s1, 12, 2.0);
  }

  // -------------------------------------------------------------------------
  // S2: Wire Force (F=BIl sin θ), Parallel Wires & Moving Charge (F=BQv sin θ)
  // -------------------------------------------------------------------------
  _buildS2Stage() {
    const g = this.stageS2;
    const copperMat = new THREE.MeshStandardMaterial({
      map: this.tex.copper.map,
      bumpMap: this.tex.copper.bumpMap,
      bumpScale: 0.012,
      metalness: 0.9,
      roughness: 0.28,
    });
    const cyanMat = new THREE.MeshStandardMaterial({
      color: VEC_COLORS.B,
      emissive: VEC_COLORS.B,
      emissiveIntensity: 0.3,
      roughness: 0.3,
    });
    const beadGeo = new THREE.SphereGeometry(0.055, 12, 10);
    const beadMat = new THREE.MeshStandardMaterial({
      color: VEC_COLORS.I,
      emissive: VEC_COLORS.I,
      emissiveIntensity: 0.65,
    });

    // Sub-mode 1: Single Wire in Horseshoe Magnet
    const single = new THREE.Group();
    const poleGeo = new RoundedBoxGeometry(0.45, 0.85, 1.8, 3, 0.05);
    const nPole = makeMesh(poleGeo, new THREE.MeshStandardMaterial({ color: VEC_COLORS.N, roughness: 0.42, metalness: 0.25 }));
    nPole.position.set(-1.1, 0, 0);
    const sPole = makeMesh(poleGeo, new THREE.MeshStandardMaterial({ color: VEC_COLORS.S, roughness: 0.42, metalness: 0.25 }));
    sPole.position.set(1.1, 0, 0);
    const nDecal = makeMesh(new THREE.PlaneGeometry(0.42, 0.42), new THREE.MeshBasicMaterial({ map: this.tex.decalN }));
    nDecal.position.set(-1.1, 0, 0.91);
    const sDecal = makeMesh(new THREE.PlaneGeometry(0.42, 0.42), new THREE.MeshBasicMaterial({ map: this.tex.decalS }));
    sDecal.position.set(1.1, 0, 0.91);
    const yoke = makeMesh(new RoundedBoxGeometry(2.65, 0.28, 1.8, 3, 0.04), new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.65, roughness: 0.45 }));
    yoke.position.set(0, -0.56, 0);
    single.add(nPole, sPole, nDecal, sDecal, yoke);

    const singleBArrows = [];
    for (const z of [-0.55, 0, 0.55]) {
      const ba = createVectorArrow(VEC_COLORS.B, 0.02, 0.055, 0.14);
      ba.rotation.z = -Math.PI / 2;
      ba.position.set(-0.85, 0.08, z);
      ba.setLength(1.7);
      single.add(ba);
      singleBArrows.push(ba);
    }

    const wirePivot = new THREE.Group();
    const sWire = makeMesh(new THREE.CylinderGeometry(0.06, 0.06, 2.0, 20).rotateX(Math.PI / 2), copperMat);
    const sBeads = [];
    for (let i = 0; i < 6; i++) {
      const b = makeMesh(beadGeo, beadMat, { cast: false });
      wirePivot.add(b);
      sBeads.push(b);
    }
    wirePivot.add(sWire);
    single.add(wirePivot);

    const forceArrow = createVectorArrow(VEC_COLORS.F, 0.055, 0.13, 0.26);
    forceArrow.position.set(0, 0.06, 0);
    single.add(forceArrow);

    const flemingLeftSlot = new THREE.Group();
    flemingLeftSlot.position.set(0, 0.92, 0.35);
    single.add(flemingLeftSlot);

    // 3D Catapult Field overlay (uniform B_ext + wire field streamlines & null X marker in z=0 plane)
    const catapultGroup = new THREE.Group();
    const catapultLineMat = new THREE.MeshBasicMaterial({
      color: VEC_COLORS.B,
      transparent: true,
      opacity: 0.85,
    });
    const catapultTubes = [];
    for (let i = 0; i < 9; i++) {
      const m = new THREE.Mesh(new THREE.BufferGeometry(), catapultLineMat);
      catapultGroup.add(m);
      catapultTubes.push(m);
    }
    const nullMarker = new THREE.Group();
    const nullMat = new THREE.MeshStandardMaterial({
      color: 0xf43f5e,
      emissive: 0xf43f5e,
      emissiveIntensity: 0.9,
      roughness: 0.25,
    });
    const nBarGeo = new THREE.CylinderGeometry(0.019, 0.019, 0.21, 10);
    const nb1 = makeMesh(nBarGeo, nullMat, { cast: false });
    const nb2 = makeMesh(nBarGeo, nullMat, { cast: false });
    nb1.rotation.z = Math.PI / 4;
    nb2.rotation.z = -Math.PI / 4;
    const nullCv = document.createElement('canvas');
    nullCv.width = 160;
    nullCv.height = 64;
    const nctx = nullCv.getContext('2d');
    nctx.fillStyle = 'rgba(9, 13, 22, 0.86)';
    nctx.strokeStyle = 'rgba(244, 63, 94, 0.85)';
    nctx.lineWidth = 4;
    nctx.fillRect(6, 6, 148, 52);
    nctx.strokeRect(6, 6, 148, 52);
    nctx.fillStyle = '#fda4af';
    nctx.font = 'bold 34px system-ui, sans-serif';
    nctx.textAlign = 'center';
    nctx.textBaseline = 'middle';
    nctx.fillText('B = 0', 80, 34);
    const nullTex = new THREE.CanvasTexture(nullCv);
    nullTex.colorSpace = THREE.SRGBColorSpace;
    const nullLbl = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: nullTex, transparent: true, depthWrite: false, depthTest: false })
    );
    nullLbl.renderOrder = 14;
    nullLbl.scale.set(0.42, 0.17, 1);
    nullLbl.position.set(0.32, 0.02, 0.04);
    nullMarker.add(nb1, nb2, nullLbl);
    catapultGroup.add(nullMarker);
    catapultGroup.visible = false;
    single.add(catapultGroup);

    // Sub-mode 2: Parallel Current-Carrying Wires
    const parallel = new THREE.Group();
    const w1 = makeMesh(new THREE.CylinderGeometry(0.065, 0.065, 2.9, 20), copperMat);
    const w2 = makeMesh(new THREE.CylinderGeometry(0.065, 0.065, 2.9, 20), copperMat);
    w1.position.x = -0.68;
    w2.position.x = 0.68;
    const pRing = makeMesh(new THREE.TorusGeometry(1.36, 0.018, 12, 64), cyanMat, { cast: false });
    pRing.rotation.x = Math.PI / 2;
    pRing.position.set(-0.68, 0.2, 0);
    const pF1 = createVectorArrow(VEC_COLORS.F, 0.05, 0.12, 0.24);
    const pF2 = createVectorArrow(VEC_COLORS.F, 0.05, 0.12, 0.24);
    pF1.position.set(-0.68, 0, 0);
    pF2.position.set(0.68, 0, 0);
    const pBeads1 = [];
    const pBeads2 = [];
    for (let i = 0; i < 6; i++) {
      const b1 = makeMesh(beadGeo, beadMat, { cast: false });
      const b2 = makeMesh(beadGeo, beadMat, { cast: false });
      parallel.add(b1, b2);
      pBeads1.push(b1);
      pBeads2.push(b2);
    }
    parallel.add(w1, w2, pRing, pF1, pF2);

    // Sub-mode 3: Moving Charge Cyclotron (F = BQv sin θ)
    const charge = new THREE.Group();
    const orbitR = 0.95;
    const track = makeMesh(
      new THREE.TorusGeometry(orbitR, 0.018, 12, 64),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.35 }),
      { cast: false }
    );
    track.rotation.x = Math.PI / 2;
    charge.add(track);
    const chargeBArrows = [];
    for (let ix = -1; ix <= 1; ix++) {
      for (let iz = -1; iz <= 1; iz++) {
        const bField = createVectorArrow(VEC_COLORS.B, 0.018, 0.048, 0.12);
        bField.rotation.z = Math.PI; // -Y (into horizontal orbit plane) so e- CW orbit obeys F = q(v x B) inward!
        bField.position.set(ix * 0.72, 0.6, iz * 0.72);
        bField.setLength(1.2);
        charge.add(bField);
        chargeBArrows.push(bField);
      }
    }
    const particle = makeMesh(
      new THREE.SphereGeometry(0.11, 20, 16),
      new THREE.MeshStandardMaterial({ color: VEC_COLORS.I, emissive: VEC_COLORS.I, emissiveIntensity: 0.7 })
    );
    const vArr = createVectorArrow(VEC_COLORS.v, 0.032, 0.08, 0.18);
    const fArr = createVectorArrow(VEC_COLORS.F, 0.032, 0.08, 0.18);
    charge.add(particle, vArr, fArr);

    g.add(single, parallel, charge);
    this.s2 = {
      single,
      singleBArrows,
      catapultGroup,
      catapultTubes,
      nullMarker,
      wirePivot,
      sBeads,
      forceArrow,
      flemingLeftSlot,
      parallel,
      w1,
      w2,
      pRing,
      pF1,
      pF2,
      pBeads1,
      pBeads2,
      charge,
      chargeBArrows,
      track,
      orbitR,
      particle,
      vArr,
      fArr,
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
        roughness: 0.44,
        metalness: 0.35,
        clearcoat: 0.48,
        clearcoatRoughness: 0.32,
        bumpMap: this.tex.ironBump,
        bumpScale: 0.008,
      });
    const mkSteelMat = (rough = 0.28, metal = 0.9) =>
      new THREE.MeshStandardMaterial({
        map: this.tex.steel.map,
        bumpMap: this.tex.steel.bumpMap,
        bumpScale: 0.005,
        roughness: rough,
        metalness: metal,
      });
    const mkLamMat = () =>
      new THREE.MeshStandardMaterial({
        map: this.tex.lam.map,
        bumpMap: this.tex.lam.bumpMap,
        bumpScale: 0.018,
        roughnessMap: this.tex.lam.roughnessMap,
        metalness: 0.82,
        roughness: 0.48,
      });
    const mkCopperMat = () =>
      new THREE.MeshStandardMaterial({
        map: this.tex.copper.map,
        bumpMap: this.tex.copper.bumpMap,
        bumpScale: 0.012,
        metalness: 0.93,
        roughness: 0.24,
      });

    // 1. HOUSING (finned cast-iron frame, feet, terminal box)
    const housing = makePart('housing', { shell: true, stage: 0, explode: [0, 2.05, 0] });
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
    const frontShield = buildEndShield('frontShield', 0.88, 1, 3.56);
    const rearShield = buildEndShield('rearShield', -0.88, -1, -1.42);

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
      b.add(makeMesh(latheZ([[0.21, zPos - 0.05], [0.26, zPos - 0.05], [0.26, zPos + 0.05], [0.21, zPos + 0.05], [0.21, zPos - 0.05]], 36), sm));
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
    const nMat = new THREE.MeshStandardMaterial({ color: VEC_COLORS.N, roughness: 0.4, metalness: 0.25 });
    const sMat = new THREE.MeshStandardMaterial({ color: VEC_COLORS.S, roughness: 0.4, metalness: 0.25 });
    const flatLeft = new THREE.Group();
    const flatRight = new THREE.Group();
    const nFlat = makeMesh(new RoundedBoxGeometry(0.24, 0.88, 1.02, 2, 0.03), nMat);
    nFlat.position.set(-0.79, 0, -0.14);
    const sFlat = makeMesh(new RoundedBoxGeometry(0.24, 0.88, 1.02, 2, 0.03), sMat);
    sFlat.position.set(0.79, 0, -0.14);
    const nFlatD = makeMesh(new THREE.PlaneGeometry(0.28, 0.28), new THREE.MeshBasicMaterial({ map: this.tex.decalN }));
    nFlatD.position.set(-0.79, 0, 0.39);
    const sFlatD = makeMesh(new THREE.PlaneGeometry(0.28, 0.28), new THREE.MeshBasicMaterial({ map: this.tex.decalS }));
    sFlatD.position.set(0.79, 0, 0.39);
    flatLeft.add(nFlat, nFlatD);
    flatRight.add(sFlat, sFlatD);

    const curvedLeft = new THREE.Group();
    const curvedRight = new THREE.Group();
    const nCurved = makeMesh(createCurvedPoleGeometry(0.61, 0.91, Math.PI * 0.68, 1.02, true), nMat);
    nCurved.position.z = -0.14;
    const sCurved = makeMesh(createCurvedPoleGeometry(0.61, 0.91, Math.PI * 0.68, 1.02, false), sMat);
    sCurved.position.z = -0.14;
    const nCurvedD = makeMesh(new THREE.PlaneGeometry(0.26, 0.26), new THREE.MeshBasicMaterial({ map: this.tex.decalN }));
    nCurvedD.position.set(-0.76, 0, 0.39);
    const sCurvedD = makeMesh(new THREE.PlaneGeometry(0.26, 0.26), new THREE.MeshBasicMaterial({ map: this.tex.decalS }));
    sCurvedD.position.set(0.76, 0, 0.39);
    curvedLeft.add(nCurved, nCurvedD);
    curvedRight.add(sCurved, sCurvedD);
    statorPoleLeft.add(flatLeft, curvedLeft);
    statorPoleRight.add(flatRight, curvedRight);

    // B-field guide lines (uniform vs radial), attached to root so Exploder never displaces them
    const fieldGroup = new THREE.Group();
    const uniformField = new THREE.Group();
    const radialField = new THREE.Group();
    for (const y of [-0.34, 0, 0.34]) {
      for (const z of [-0.42, 0.14]) {
        const a = createVectorArrow(VEC_COLORS.B, 0.015, 0.042, 0.11);
        a.rotation.z = -Math.PI / 2;
        a.position.set(-0.66, y, z);
        a.setLength(1.32);
        uniformField.add(a);
      }
    }
    for (const angDeg of [-38, 0, 38]) {
      const ang = (angDeg * Math.PI) / 180;
      const a = createVectorArrow(VEC_COLORS.B, 0.015, 0.042, 0.11);
      a.rotation.z = ang - Math.PI / 2;
      a.position.set(-Math.cos(ang) * 0.59, -Math.sin(ang) * 0.59, -0.14);
      a.setLength(1.18);
      radialField.add(a);
    }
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
    const coilMatA = new THREE.MeshStandardMaterial({
      color: 0xea580c,
      metalness: 0.72,
      roughness: 0.28,
      emissive: 0x7c2d12,
      emissiveIntensity: 0.12,
    });
    const coilMatB = new THREE.MeshStandardMaterial({
      color: 0x0284c7,
      metalness: 0.72,
      roughness: 0.28,
      emissive: 0x0c4a6e,
      emissiveIntensity: 0.12,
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
      return makeMesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 36, 0.036, 12, false), mat);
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
        return makeMesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 32, 0.022, 10, false), mat);
      };
      simpleCoil4.add(buildTurnHalf(-1, coilMatA), buildTurnHalf(1, coilMatB));
    });

    // Front current badges anchored on coilSpin so both 1-turn and 4-turn simple builds show live odot/otimes/open
    const badgeA = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex.odot, depthTest: true }));
    badgeA.scale.set(0.22, 0.22, 1);
    badgeA.position.set(-0.45, 0, 0.39);
    const badgeB = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex.otimes, depthTest: true }));
    badgeB.scale.set(0.22, 0.22, 1);
    badgeB.position.set(0.45, 0, 0.39);
    coilSpin.add(badgeA, badgeB);

    const multiCoilDrum = new THREE.Group();
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI;
      const cg = new THREE.Group();
      cg.rotation.z = a;
      const m = k === 0 ? coilMatA : enamelMat;
      const bar1 = makeMesh(new THREE.CylinderGeometry(0.042, 0.042, 0.94, 12).rotateX(Math.PI / 2), m);
      bar1.position.set(-0.43, 0, -0.14);
      const bar2 = makeMesh(new THREE.CylinderGeometry(0.042, 0.042, 0.94, 12).rotateX(Math.PI / 2), k === 0 ? coilMatB : enamelMat);
      bar2.position.set(0.43, 0, -0.14);
      const endR = 0.415 + k * 0.008;
      const endF = makeMesh(new THREE.TorusGeometry(endR, 0.032, 10, 22, Math.PI), enamelMat);
      endF.position.set(0, 0, 0.33 + k * 0.008);
      const endB = makeMesh(new THREE.TorusGeometry(endR, 0.032, 10, 22, Math.PI), enamelMat);
      endB.position.set(0, 0, -0.61 - k * 0.008);
      cg.add(bar1, bar2, endF, endB);
      multiCoilDrum.add(cg);
    }

    const currentBeads = [];
    const cBeadGeo = new THREE.SphereGeometry(0.048, 10, 8);
    const cBeadMat = new THREE.MeshStandardMaterial({
      color: VEC_COLORS.I,
      emissive: VEC_COLORS.I,
      emissiveIntensity: 0.72,
    });
    for (let i = 0; i < 8; i++) {
      const b = makeMesh(cBeadGeo, cBeadMat, { cast: false });
      coilSpin.add(b);
      currentBeads.push(b);
    }
    coilSpin.add(simpleCoil1, simpleCoil4, multiCoilDrum);

    // 8. COMMUTATOR / SLIP RINGS (Hot-Swappable!)
    const commutatorRig = makePart('commutatorRig', { stage: 1, explode: [0, 0, 2.92] });
    const commSpin = new THREE.Group();
    commutatorRig.add(commSpin);
    const micaMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.85, metalness: 0.05 });
    const copperCommA = new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.9, roughness: 0.24 });
    const copperCommB = new THREE.MeshStandardMaterial({ color: 0xb45309, metalness: 0.9, roughness: 0.26 });
    const redRingMat = new THREE.MeshStandardMaterial({ color: 0xef4444, metalness: 0.45, roughness: 0.28 });
    const blueRingMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, metalness: 0.45, roughness: 0.28 });
    const brassRingMat = new THREE.MeshStandardMaterial({ color: 0xeab308, metalness: 0.92, roughness: 0.22 });

    // Split-ring (Red half = Side A, Blue half = Side B, visible dark mica gap at 90/270 deg)
    const splitRing2 = new THREE.Group();
    const coreHub = makeMesh(new THREE.CylinderGeometry(0.195, 0.195, 0.29, 28).rotateX(Math.PI / 2), micaMat);
    coreHub.position.z = 0.6;
    const halfLeft = buildCurvedCommutatorSegment(0.20, 0.26, 0.26, Math.PI * 0.54, Math.PI * 0.92, redRingMat);
    halfLeft.position.z = 0.6;
    const halfRight = buildCurvedCommutatorSegment(0.20, 0.26, 0.26, -Math.PI * 0.46, Math.PI * 0.92, blueRingMat);
    halfRight.position.z = 0.6;
    splitRing2.add(coreHub, halfLeft, halfRight);

    // 12-segment multi-coil copper commutator
    const multiComm = new THREE.Group();
    const mHub = makeMesh(new THREE.CylinderGeometry(0.198, 0.198, 0.3, 32).rotateX(Math.PI / 2), micaMat);
    mHub.position.z = 0.6;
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
    const sr1 = makeMesh(latheZ([[0.21, 0.47], [0.265, 0.47], [0.265, 0.57], [0.21, 0.57], [0.21, 0.47]], 42), brassRingMat);
    const sr2 = makeMesh(latheZ([[0.21, 0.63], [0.265, 0.63], [0.265, 0.73], [0.21, 0.73], [0.21, 0.63]], 42), brassRingMat);
    slipRings.add(srHub, sr1, sr2);

    commSpin.add(splitRing2, multiComm, slipRings);

    // 9. SPRING-LOADED CARBON BRUSH ASSEMBLY (Split laterally along ±X so brushes flank commutator cleanly)
    const brushLeftPart = makePart('brushAssembly', { stage: 1, explode: [-0.78, 0, 2.92] });
    const brushRightPart = makePart('brushAssembly', { stage: 1, explode: [0.78, 0, 2.92] });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xca8a04, metalness: 0.88, roughness: 0.3 });
    const carbonMat = new THREE.MeshStandardMaterial({ map: this.tex.carbon, roughness: 0.88, metalness: 0.08 });
    const wireMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.55 });
    const wireMatNeg = new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.55 });
    const leadMatOpen = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.65 });

    const brushLeft = new THREE.Group();
    const brushRight = new THREE.Group();
    let leadLeft = null;
    let leadRight = null;
    for (const [part, grp, sgn, wm] of [
      [brushLeftPart, brushLeft, -1, wireMat],
      [brushRightPart, brushRight, 1, wireMatNeg],
    ]) {
      const block = makeMesh(new RoundedBoxGeometry(0.14, 0.12, 0.11, 2, 0.015), carbonMat);
      block.position.set(sgn * 0.335, 0, 0.6);
      const holder = makeMesh(new RoundedBoxGeometry(0.19, 0.16, 0.15, 2, 0.015), brassMat);
      holder.position.set(sgn * 0.46, 0, 0.6);
      const spring = makeMesh(createHelicalSpringGeo(0.036, 0.18, 4, 0.01), mkSteelMat(0.22, 0.92));
      spring.rotation.z = Math.PI / 2;
      spring.position.set(sgn * 0.54, 0, 0.6);
      const lead = makeMesh(
        new THREE.TubeGeometry(
          new THREE.CatmullRomCurve3([
            new THREE.Vector3(sgn * 0.62, 0, 0.6),
            new THREE.Vector3(sgn * 0.72, -0.35, 0.78),
            new THREE.Vector3(sgn * 0.42, -0.78, 1.38),
          ]),
          20,
          0.022,
          8,
          false
        ),
        wm
      );
      if (sgn < 0) leadLeft = lead;
      else leadRight = lead;
      grp.add(block, holder, spring, lead);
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
    motorPack.add(packBody, termP, termN, switchArm, batterySymbol);

    const genLoad = new THREE.Group();
    const bulbSocket = makeMesh(new THREE.CylinderGeometry(0.12, 0.14, 0.2, 20), brassMat);
    bulbSocket.position.set(0.86, -0.96, 1.56);
    const bulbGlass = makeMesh(
      new THREE.SphereGeometry(0.22, 24, 18),
      new THREE.MeshPhysicalMaterial({
        color: 0xfef9c3,
        roughness: 0.12,
        metalness: 0,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
      })
    );
    bulbGlass.position.set(0.86, -0.69, 1.56);
    const filamentMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.1,
    });
    const filament = makeMesh(new THREE.TorusGeometry(0.075, 0.016, 8, 18), filamentMat, { cast: false });
    filament.position.set(0.86, -0.7, 1.56);
    // Drive crank attached to front shaft in Generator mode
    const crankArm = new THREE.Group();
    const armBar = makeMesh(new RoundedBoxGeometry(0.12, 0.56, 0.06, 2, 0.02), mkSteelMat(0.25, 0.92));
    armBar.position.set(0, 0.26, 1.44);
    const knob = makeMesh(new THREE.CylinderGeometry(0.05, 0.05, 0.22, 16).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.4 }));
    knob.position.set(0, 0.5, 1.56);
    crankArm.add(armBar, knob);
    const bulbLight = new THREE.PointLight(0xfde047, 0, 3.2);
    bulbLight.position.set(0.86, -0.69, 1.56);
    genLoad.add(bulbSocket, bulbGlass, filament, crankArm, bulbLight);
    externalCoupling.add(motorPack, genLoad);

    // 10b. NO-COMMUTATOR DYNAMIC TWISTING DIRECT LEADS (mounted on root outside assembly!)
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
    directLeadsGroup.add(directWireA, directWireB, directJointA, directJointB, grommetL, grommetR);
    directLeadsGroup.visible = false;
    root.add(directLeadsGroup);
    this._lastDirectTheta = NaN;

    // 10c. 3D Stylized Orange Eye Indicator (mounted on root outside assembly)
    const eyeGroup = new THREE.Group();
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.36 });
    const scleraMat = new THREE.MeshStandardMaterial({ color: 0xfff7ed, roughness: 0.35 });
    const irisMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.22 });
    const lid1 = makeMesh(new THREE.CylinderGeometry(0.016, 0.016, 0.28, 10), eyeMat, { cast: false });
    lid1.rotation.z = Math.PI / 2 - 0.36;
    lid1.position.set(0, 0.06, 0);
    const lid2 = makeMesh(new THREE.CylinderGeometry(0.016, 0.016, 0.28, 10), eyeMat, { cast: false });
    lid2.rotation.z = Math.PI / 2 + 0.36;
    lid2.position.set(0, -0.06, 0);
    const eyeball = makeMesh(new THREE.SphereGeometry(0.075, 16, 12), scleraMat, { cast: false });
    eyeball.position.set(0, 0, -0.025);
    const iris = makeMesh(new THREE.SphereGeometry(0.042, 12, 10), irisMat, { cast: false });
    iris.position.set(0, 0, -0.072);
    eyeGroup.add(lid1, lid2, eyeball, iris);
    eyeGroup.position.set(0, 0.08, 2.38);
    eyeGroup.scale.setScalar(1.08);
    eyeGroup.visible = false;
    root.add(eyeGroup);

    // 11. DYNAMIC 3D VECTOR OVERLAYS (F, v, Pink Inertia Arc, Dual Fleming Left GLB / Right Hand)
    const vectorRig = new THREE.Group();
    const fArrowA = createVectorArrow(VEC_COLORS.F, 0.036, 0.095, 0.21);
    const fArrowB = createVectorArrow(VEC_COLORS.F, 0.036, 0.095, 0.21);
    const vArrowA = createVectorArrow(VEC_COLORS.v, 0.036, 0.095, 0.21);
    const vArrowB = createVectorArrow(VEC_COLORS.v, 0.036, 0.095, 0.21);
    vectorRig.add(fArrowA, fArrowB, vArrowA, vArrowB);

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
      commutatorRig,
      commSpin,
      splitRing2,
      multiComm,
      slipRings,
      brushLeftPart,
      brushRightPart,
      brushLeft,
      brushRight,
      leadLeft,
      leadRight,
      leadMatPos: wireMat,
      leadMatNeg: wireMatNeg,
      leadMatOpen,
      externalCoupling,
      motorPack,
      termP,
      termN,
      batterySymbol,
      genLoad,
      switchArm,
      filamentMat,
      bulbLight,
      crankArm,
      directLeadsGroup,
      directWireA,
      directWireB,
      directJointA,
      directJointB,
      eyeGroup,
      inertiaGroup,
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

  _updateDirectLeads(thetaRad) {
    const m = this.machine;
    if (!m || !m.directWireA) return;
    const tau2 = Math.PI * 2;
    const normTheta = ((thetaRad % tau2) + tau2) % tau2;
    const rLead = 0.28;
    const rEnd = 0.30;
    const z0 = 0.44;
    const z1 = 1.15;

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
      new THREE.Vector3(-0.42, -0.22, 1.24),
      new THREE.Vector3(-0.44, -0.52, 1.40),
      new THREE.Vector3(-0.34, -0.64, 1.48)
    );
    ptsB.push(
      new THREE.Vector3(0.42, -0.22, 1.24),
      new THREE.Vector3(0.44, -0.52, 1.40),
      new THREE.Vector3(0.34, -0.64, 1.48)
    );

    const curveA = new THREE.CatmullRomCurve3(ptsA, false, 'centripetal', 0.5);
    const curveB = new THREE.CatmullRomCurve3(ptsB, false, 'centripetal', 0.5);
    m.directWireA.geometry.dispose();
    m.directWireB.geometry.dispose();
    m.directWireA.geometry = new THREE.TubeGeometry(curveA, 48, 0.021, 10, false);
    m.directWireB.geometry = new THREE.TubeGeometry(curveB, 48, 0.021, 10, false);
    this._lastDirectTheta = thetaRad;
  }

  // -------------------------------------------------------------------------
  // S5: Eddy Currents, Explodable Transformer & High-Voltage Grid Preview
  // -------------------------------------------------------------------------
  _buildS5Stage() {
    const g = this.stageS5;
    const copperMat = new THREE.MeshStandardMaterial({
      map: this.tex.copper.map,
      bumpMap: this.tex.copper.bumpMap,
      bumpScale: 0.015,
      metalness: 0.92,
      roughness: 0.25,
    });
    const lamMat = new THREE.MeshStandardMaterial({
      map: this.tex.lam.map,
      bumpMap: this.tex.lam.bumpMap,
      bumpScale: 0.02,
      metalness: 0.8,
      roughness: 0.45,
    });
    const solidCoreMat = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      metalness: 0.86,
      roughness: 0.34,
      emissive: 0x7f1d1d,
      emissiveIntensity: 0.05,
    });

    const coreGrp = new THREE.Group();
    coreGrp.name = 'txCore';
    coreGrp.userData = { partId: 'txCore', stage: 1, explode: [0, -0.4, 0] };
    // U-shaped iron frame + top bar
    const makeLimb = (w, h, d, x, y) => {
      const m = makeMesh(new RoundedBoxGeometry(w, h, d, 2, 0.03), lamMat);
      m.position.set(x, y, 0);
      return m;
    };
    const coreMeshes = [
      makeLimb(0.36, 1.55, 0.44, -0.82, 0),
      makeLimb(0.36, 1.55, 0.44, 0.82, 0),
      makeLimb(2.0, 0.36, 0.44, 0, -0.62),
      makeLimb(2.0, 0.36, 0.44, 0, 0.62),
    ];
    coreMeshes.forEach((m) => coreGrp.add(m));

    // Animated eddy current rings inside core
    const eddyRings = new THREE.Group();
    const eddyMat = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0xea580c,
      emissiveIntensity: 0.7,
      transparent: true,
      opacity: 0.85,
    });
    for (const y of [-0.26, 0.05, 0.34]) {
      const er = makeMesh(new THREE.TorusGeometry(0.16, 0.018, 10, 28), eddyMat, { cast: false });
      er.rotation.x = Math.PI / 2;
      er.position.set(0, y, 0.02);
      eddyRings.add(er);
    }
    coreGrp.add(eddyRings);

    // Primary & secondary coils (explodable along X)
    const pCoil = new THREE.Group();
    pCoil.userData = { partId: 'txPrimary', stage: 0, explode: [-0.95, 0, 0] };
    for (let i = 0; i < 8; i++) {
      const r = makeMesh(new RoundedBoxGeometry(0.56, 0.075, 0.62, 2, 0.03), copperMat);
      r.position.set(-0.82, -0.32 + i * 0.092, 0);
      pCoil.add(r);
    }
    const sCoil = new THREE.Group();
    sCoil.userData = { partId: 'txSecondary', stage: 0, explode: [0.95, 0, 0] };
    for (let i = 0; i < 5; i++) {
      const r = makeMesh(new RoundedBoxGeometry(0.56, 0.085, 0.62, 2, 0.03), copperMat);
      r.position.set(0.82, -0.22 + i * 0.11, 0);
      sCoil.add(r);
    }

    const txAssembly = new THREE.Group();
    txAssembly.add(coreGrp, pCoil, sCoil);
    g.add(txAssembly);

    const txExploder = new Exploder(txAssembly);

    this.s5 = {
      txAssembly,
      txExploder,
      coreMeshes,
      lamMat,
      solidCoreMat,
      eddyRings,
      eddyMat,
      pCoil,
      sCoil,
    };
  }

  refreshLabels(station, lang, partCopy) {
    this.labels.clear();
    this.currentLang = lang;
    this.partLabelsMap = partCopy || {};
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
    }
  }

  sync(state, dtSec) {
    if (this._contextLost) return;
    const s = state.sci;
    const p = state.pres;
    this.activeStation = state.station;

    // Decoupled directional motion clock vs always-alive conventional-current flow clock
    const clampedDt = Math.min(dtSec, 0.05);
    this._lastDt = clampedDt;
    if (!p.paused) {
      this.pulseTime += clampedDt * (p.speed || 1);
    }
    if (p.animateCurrent !== false) {
      this.flowTime += clampedDt * (p.paused ? 0.65 : p.speed || 1);
    }

    // Station visibility
    const showMachine = state.station === 0 || state.station === 3 || state.station === 4;
    this.stageS1.visible = state.station === 1;
    this.stageS2.visible = state.station === 2;
    this.stageMachine.visible = showMachine;
    this.stageS5.visible = state.station === 5;
    this._s1WireActive = state.station === 1 && s.s1Mode === 'wire';

    if (showMachine) {
      this.picker.setParts(this.machine.parts);
      this.labels.setEnabled(
        Boolean(p.showLabels) && p.viewMode !== 'exterior' && (state.station !== 0 || p.explode >= 0.15)
      );
      this._syncMachine(state);
    } else if (state.station === 1) {
      this.picker.setParts([]);
      this.labels.setEnabled(false);
      this._syncS1(s, p);
    } else if (state.station === 2) {
      this.picker.setParts([]);
      this.labels.setEnabled(false);
      this._syncS2(s, p);
    } else if (state.station === 5) {
      this.picker.setParts([]);
      this.labels.setEnabled(false);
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
    this.renderer.render(this.scene, this.camera);
    this.labels.update();
  }

  _updateS2Catapult3D(o, s, sign, sinT) {
    const kMag = THREE.MathUtils.clamp(0.18 + (Math.abs(s.s2Current) / 8) * 0.44 * sinT, 0.18, 0.62);
    const bVis = THREE.MathUtils.clamp(0.7 + (s.fieldB / 0.8) * 0.5, 0.7, 1.2);
    const kVis = sign * kMag;
    const key = `${sign}|${bVis.toFixed(2)}|${kMag.toFixed(2)}`;
    if (this._catapultCacheKey === key) return;
    this._catapultCacheKey = key;

    // Null point sits at (0, kVis / bVis), clamped cleanly inside horseshoe gap (between yoke -0.42 & top 0.56)
    const yNull = THREE.MathUtils.clamp(kVis / bVis, -0.34, 0.46);
    o.nullMarker.position.set(0, yNull, 0.30);

    // Integrate 9 streamlines in z=0 plane inside x ∈ [-0.85, +0.85], y ∈ [-0.38, +0.58]
    const ySeeds = [-0.35, -0.26, -0.17, -0.09, -0.02, 0.06, 0.16, 0.28, 0.42];
    const xMin = -0.85;
    const xMax = 0.85;
    const ds = 0.055;
    o.catapultTubes.forEach((mesh, idx) => {
      const sy = ySeeds[idx];
      let x = xMin;
      let y = sy;
      const pts = [new THREE.Vector3(x, y, 0)];
      for (let step = 0; step < 64; step++) {
        const f1 = computeCatapultField({ B_vis: bVis, k_vis: kVis, x, y, minR: 0.07 });
        if (f1.Bmag < 0.015) break;
        const dx1 = f1.Bx / f1.Bmag;
        const dy1 = f1.By / f1.Bmag;
        const mx = x + dx1 * ds * 0.5;
        const my = y + dy1 * ds * 0.5;
        const f2 = computeCatapultField({ B_vis: bVis, k_vis: kVis, x: mx, y: my, minR: 0.07 });
        if (f2.Bmag < 0.015) break;
        x += (f2.Bx / f2.Bmag) * ds;
        y += (f2.By / f2.Bmag) * ds;
        if (y < -0.40 || y > 0.62 || x < xMin - 0.02) break;
        if (Math.hypot(x, y) < 0.08) break;
        pts.push(new THREE.Vector3(Math.min(xMax, x), y, 0));
        if (x >= xMax) break;
      }
      if (mesh.geometry) mesh.geometry.dispose();
      if (pts.length >= 3) {
        const curve = new THREE.CatmullRomCurve3(pts);
        mesh.geometry = new THREE.TubeGeometry(curve, Math.min(44, pts.length * 2), 0.011, 6, false);
        mesh.visible = true;
      } else {
        mesh.geometry = new THREE.BufferGeometry();
        mesh.visible = false;
      }
    });
  }

  _rebuildSolenoidGeometry(o, visTurns, lenScene) {
    const geomKey = `${visTurns}|${lenScene.toFixed(3)}`;
    if (this._solGeomKey !== geomKey) {
      this._solGeomKey = geomKey;
      const helixPts = [];
      const steps = Math.max(120, visTurns * 20);
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const a = t * visTurns * Math.PI * 2;
        helixPts.push(new THREE.Vector3((t - 0.5) * lenScene, Math.cos(a) * 0.48, Math.sin(a) * 0.48));
      }
      const curve = new THREE.CatmullRomCurve3(helixPts);
      const wireR = THREE.MathUtils.clamp(Math.min(0.036, (lenScene / visTurns) * 0.34), 0.018, 0.036);
      if (o.solMesh.geometry) o.solMesh.geometry.dispose();
      o.solMesh.geometry = new THREE.TubeGeometry(curve, steps, wireR, 10, false);
      o.solCurve = curve;
    }

    const lenKey = lenScene.toFixed(3);
    if (this._solFieldLenKey !== lenKey) {
      this._solFieldLenKey = lenKey;
      const halfL = lenScene * 0.44;
      const mouthX = lenScene * 0.5 + 0.34;
      const midX = lenScene * 0.42;
      const loopSpecs = [
        { plane: 'xy', sgn: 1, rMid: 1.12, rEnd: 0.52 },
        { plane: 'xy', sgn: -1, rMid: 1.12, rEnd: 0.52 },
        { plane: 'xy', sgn: 1, rMid: 0.84, rEnd: 0.44 },
        { plane: 'xy', sgn: -1, rMid: 0.84, rEnd: 0.44 },
        { plane: 'xz', sgn: 1, rMid: 1.06, rEnd: 0.50 },
        { plane: 'xz', sgn: -1, rMid: 1.06, rEnd: 0.50 },
      ];
      o.solOuterLoops.forEach((mesh, idx) => {
        const sp = loopSpecs[idx];
        const pt = (x, a, b) =>
          sp.plane === 'xy' ? new THREE.Vector3(x, sp.sgn * a, b) : new THREE.Vector3(x, b, sp.sgn * a);
        const loopCurve = new THREE.CatmullRomCurve3([
          pt(-halfL, 0.18, 0),
          pt(-mouthX, sp.rEnd, 0),
          pt(-midX, sp.rMid * 0.84, 0),
          pt(0, sp.rMid, 0),
          pt(midX, sp.rMid * 0.84, 0),
          pt(mouthX, sp.rEnd, 0),
          pt(halfL, 0.18, 0),
        ]);
        if (mesh.geometry) mesh.geometry.dispose();
        mesh.geometry = new THREE.TubeGeometry(loopCurve, 48, 0.015, 8, false);
      });
      const arrLen = lenScene * 0.88;
      o.solAxialArrows.forEach((arr) => {
        arr.position.x = -halfL;
        arr.setLength(arrLen);
      });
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
    const animFlow = !p || p.animateCurrent !== false;
    const showB = (!p || p.showBField !== false) && !mask.B;
    const showV = (!p || p.showVectors !== false) && !mask.B;
    const showH = (!p || p.showHand !== false) && !mask.hand;
    const hideI = Boolean(mask.I);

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
      o.straightRings.forEach((rg) => {
        rg.visible = showB && res.direction !== 'none';
        rg.scale.set(1, 1, sign);
      });
      o.straightBeads.forEach((b, i) => {
        b.visible = !hideI && Math.abs(I) > 0.05 && animFlow;
        const u = ((this.pulseTime * spd * 0.35 + i / o.straightBeads.length) % 1 + 1) % 1;
        b.position.set(0, sign * (u * 2.8 - 1.4), 0);
      });

      // Near-cap 3D ⊙/⊗ cue strictly in paper-front / paper-back views
      const camPreset = (p && p.camPreset) || 'iso';
      const isPaperCam = camPreset === 'paper-front' || camPreset === 'paper-back';
      const isPaperBack = camPreset === 'paper-back';
      if (o.paper && o.paper.material) {
        o.paper.material.opacity = isPaperBack ? 0.14 : 0.78;
      }
      const showPaperCue = isPaperCam && !hideI && Math.abs(I) > 0.05;
      o.paperCueGroup.visible = showPaperCue;
      if (showPaperCue) {
        const back = isPaperBack;
        const toward = back ? -1 : 1;
        const baseY = back ? -1.52 : 1.52;
        o.paperCueGroup.position.set(0, baseY + toward * 0.18, 0);
        const outToward = back ? I < 0 : I > 0;
        o.cueDot.visible = outToward;
        o.cueCross.visible = !outToward;
        const phase = ((this.flowTime * 0.72) % 1 + 1) % 1;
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

      const wantGrip = showH && !hideI && !isPaperBack && Math.abs(I) > 0.05;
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
      o.solGripSlot.visible = false;
    } else if (s.s1Mode === 'coil') {
      o.paperCueGroup.visible = false;
      o.solGripSlot.visible = false;
      o.coilAxisArrow.rotation.x = sign > 0 ? Math.PI / 2 : -Math.PI / 2;
      o.coilAxisArrow.visible = showB && Math.abs(I) > 0.05;
      o.coilBeads.forEach((b, i) => {
        b.visible = !hideI && Math.abs(I) > 0.05 && animFlow;
        const a = this.pulseTime * spd * sign + (i / o.coilBeads.length) * Math.PI * 2;
        b.position.set(Math.cos(a) * 0.85, Math.sin(a) * 0.85, 0);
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
        o.ironCore.material.emissiveIntensity = s.s1SoftIron && Math.abs(I) > 0.05 ? 0.16 : 0.02;
      }

      let activeArrows = 0;
      let activeLoops = 0;
      if (Math.abs(I) >= 0.05) {
        if (s.s1SoftIron) {
          activeArrows = res.B_center >= 0.4 ? 9 : 7;
          activeLoops = res.B_center >= 0.8 ? 6 : 4;
        } else {
          activeArrows = res.B_air >= 0.018 ? 5 : res.B_air >= 0.004 ? 3 : 1;
          activeLoops = res.B_air >= 0.018 ? 4 : 2;
        }
      }
      o.solFieldGroup.visible = showB && res.polarity !== 'none';
      o.solFieldGroup.rotation.y = sign > 0 ? 0 : Math.PI;
      const arrThick = s.s1SoftIron ? 1.16 : 0.9;
      o.solAxialArrows.forEach((arr, idx) => {
        arr.visible = showB && idx < activeArrows;
        arr.scale.x = arrThick;
        arr.scale.z = arrThick;
      });
      o.solOuterLoops.forEach((loop, idx) => {
        loop.visible = showB && idx < activeLoops;
      });
      if (o.solFieldMat) {
        if (s.s1SoftIron) {
          o.solFieldMat.color.setHex(0x67e8f9);
          o.solFieldMat.emissive.setHex(0x22d3ee);
          o.solFieldMat.emissiveIntensity = 0.92;
          o.solFieldMat.opacity = 0.95;
        } else {
          o.solFieldMat.color.setHex(0x22d3ee);
          o.solFieldMat.emissive.setHex(0x0891b2);
          o.solFieldMat.emissiveIntensity = 0.34;
          o.solFieldMat.opacity = 0.56;
        }
      }

      o.solBeads.forEach((b, i) => {
        b.visible = !hideI && Math.abs(I) > 0.05 && animFlow && Boolean(o.solCurve);
        if (o.solCurve) {
          const t = ((this.pulseTime * spd * 0.18 * sign + i / o.solBeads.length) % 1 + 1) % 1;
          b.position.copy(o.solCurve.getPoint(t));
        }
      });

      // 3D floating N / S polarity sprites (swap cleanly with current sign, scale subtly with B)
      const showPoles = showB && res.polarity !== 'none';
      o.solPoleN.visible = showPoles;
      o.solPoleS.visible = showPoles;
      const poleX = lenScene * 0.5 + 0.22;
      const bNorm = Math.min(1, Math.max(0, (Math.log10(Math.max(res.B_center, 1e-4)) + 4) / 5));
      const poleScale = 0.38 + 0.14 * bNorm;
      o.solPoleN.position.set(sign > 0 ? poleX : -poleX, 0.78, 0);
      o.solPoleS.position.set(sign > 0 ? -poleX : poleX, 0.78, 0);
      o.solPoleN.scale.set(poleScale, poleScale, 1);
      o.solPoleS.scale.set(poleScale, poleScale, 1);

      o.solVisTurns = visTurns;
      o.solSceneLen = Number(lenScene.toFixed(3));
      o.solActiveArrows = showB ? activeArrows : 0;
      o.solActiveLoops = showB ? activeLoops : 0;

      // Right-Hand Grip Rule gripping the solenoid (thumb +X when I > 0 -> N pole on right)
      const wantSolHand = showH && !hideI && Math.abs(I) > 0.05;
      if (wantSolHand) {
        this.ensureHandsLoaded();
      }
      if (wantSolHand && this.rightGripSolenoid) {
        o.solGripSlot.visible = true;
        this.rightGripSolenoid.setAxisDirection(new THREE.Vector3(1, 0, 0));
        this.rightGripSolenoid.updateMotion(this._lastDt, {
          sign,
          followB: false,
          reduceMotion: !animFlow,
        });
      } else {
        o.solGripSlot.visible = false;
      }
    }
  }

  _syncS2(s, p) {
    const o = this.s2;
    const mask = (p && p.quizHideMask) || {};
    const animFlow = !p || p.animateCurrent !== false;
    const showB = (!p || p.showBField !== false) && !mask.B;
    const showV = (!p || p.showVectors !== false) && !mask.F;
    const showH = (!p || p.showHand !== false) && !mask.hand;
    const hideI = Boolean(mask.I);
    o.single.visible = s.s2Mode === 'wire';
    o.parallel.visible = s.s2Mode === 'parallel';
    o.charge.visible = s.s2Mode === 'charge';

    if (s.s2Mode === 'wire') {
      this.ensureFlemingLeftLoaded();
      o.wirePivot.rotation.y = ((90 - s.s2AngleDeg) * Math.PI) / 180;
      const sinT = Math.abs(Math.sin((s.s2AngleDeg * Math.PI) / 180));
      const sign = s.s2Current >= 0 ? 1 : -1;
      const catapultOn = showB && Boolean(s.s2ShowCatapult) && sinT > 0.05 && Math.abs(s.s2Current) > 0.05;
      o.catapultGroup.visible = catapultOn;
      if (catapultOn) {
        this._updateS2Catapult3D(o, s, sign, sinT);
      }
      // Keep uniform center arrow off when catapult streamlines occupy z=0 to prevent clutter
      o.singleBArrows.forEach((a, idx) => {
        a.visible = showB && (!catapultOn || idx !== 1);
      });
      o.forceArrow.visible = showV && sinT > 0.03 && Math.abs(s.s2Current) > 0.05;
      o.forceArrow.rotation.z = s.s2Current >= 0 ? 0 : Math.PI;
      o.forceArrow.setLength(0.28 + 0.72 * sinT * (Math.abs(s.s2Current) / 8));
      if (this.flemingLeftS2) {
        const showHand = showH && !hideI && sinT > 0.03 && Math.abs(s.s2Current) > 0.05;
        this.flemingLeftS2.group.visible = showHand;
        if (showHand) {
          this.flemingLeftS2.orientTo(
            new THREE.Vector3(1, 0, 0),
            new THREE.Vector3(0, 0, sign),
            new THREE.Vector3(0, sign, 0)
          );
          this.flemingLeftS2.setVectorsVisible({ B: showB, F: showV, I: !hideI });
        }
      }
      o.sBeads.forEach((b, i) => {
        b.visible = !hideI && Math.abs(s.s2Current) > 0.05 && animFlow;
        const u = ((this.pulseTime * 0.45 * sign + i / o.sBeads.length) % 1 + 1) % 1;
        b.position.set(0, 0, u * 1.9 - 0.95);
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
      o.pRing.position.x = -half;
      o.pRing.scale.setScalar((half * 2) / 1.36);
      o.pRing.visible = showB && Math.abs(s.s2Current) > 0.05;
      const hasF = res.interaction !== 'zero';
      o.pF1.visible = showV && hasF;
      o.pF2.visible = showV && hasF;
      const attract = res.interaction === 'attract';
      o.pF1.position.x = -half;
      o.pF2.position.x = half;
      o.pF1.rotation.z = attract ? -Math.PI / 2 : Math.PI / 2;
      o.pF2.rotation.z = attract ? Math.PI / 2 : -Math.PI / 2;
      const fLen = THREE.MathUtils.clamp(0.26 + res.F_uN * 0.004, 0.25, 0.85);
      o.pF1.setLength(fLen);
      o.pF2.setLength(fLen);
      const s1Sign = s.s2Current >= 0 ? 1 : -1;
      const s2Sign = s.s2SameDir ? s1Sign : -s1Sign;
      o.pBeads1.forEach((b, i) => {
        b.visible = !hideI && Math.abs(s.s2Current) > 0.05 && animFlow;
        const u = ((this.pulseTime * 0.4 * s1Sign + i / o.pBeads1.length) % 1 + 1) % 1;
        b.position.set(-half, u * 2.6 - 1.3, 0);
      });
      o.pBeads2.forEach((b, i) => {
        b.visible = !hideI && Math.abs(s.s2Current2) > 0.05 && animFlow;
        const u = ((this.pulseTime * 0.4 * s2Sign + i / o.pBeads2.length) % 1 + 1) % 1;
        b.position.set(half, u * 2.6 - 1.3, 0);
      });
    } else {
      o.chargeBArrows.forEach((a) => { a.visible = showB; });
      const sinT = Math.abs(Math.sin((s.s2AngleDeg * Math.PI) / 180));
      const up = new THREE.Vector3(0, 1, 0);
      if (sinT < 0.03) {
        // Straight uniform motion parallel to B (-Y) -> F = 0
        o.track.visible = false;
        const yPos = -(((this.pulseTime * 1.1) % 2.0 + 2.0) % 2.0) + 1.0;
        o.particle.position.set(0, yPos, 0);
        o.vArr.visible = !mask.F && (!p || p.showVectors !== false);
        o.vArr.position.copy(o.particle.position);
        o.vArr.quaternion.setFromUnitVectors(up, new THREE.Vector3(0, -1, 0));
        o.vArr.setLength(0.65);
        o.fArr.visible = false;
      } else {
        o.track.visible = true;
        const rScale = THREE.MathUtils.clamp((0.25 / Math.max(0.05, s.fieldB)) * sinT, 0.42, 1.32);
        const rCur = o.orbitR * rScale;
        o.track.scale.setScalar(rScale);
        const a = this.pulseTime * (1.1 + s.fieldB * 1.6);
        const px = Math.cos(a) * rCur;
        const pz = Math.sin(a) * rCur;
        o.particle.position.set(px, 0, pz);
        // Velocity tangent CW from +Y: (-sin a, 0, cos a)
        const vDir = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)).normalize();
        // Force inward for electron (q<0) in B=-Y: q(v x B) = (-cos a, 0, -sin a)
        const fDir = new THREE.Vector3(-Math.cos(a), 0, -Math.sin(a)).normalize();
        o.vArr.visible = !mask.F && (!p || p.showVectors !== false);
        o.vArr.position.copy(o.particle.position);
        o.vArr.quaternion.setFromUnitVectors(up, vDir);
        o.vArr.setLength(0.65);
        o.fArr.visible = showV;
        o.fArr.position.copy(o.particle.position);
        o.fArr.quaternion.setFromUnitVectors(up, fDir);
        o.fArr.setLength(THREE.MathUtils.clamp(0.35 + s.fieldB * 0.7 * sinT, 0.35, 0.72));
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
    m.leadLeft.visible = !isDirect && explodeT <= 0.12 && state.station !== 0;
    m.leadRight.visible = !isDirect && explodeT <= 0.12 && state.station !== 0;

    // External polarity visuals
    m.nFlat.material.color.setHex(s.polesSwapped ? VEC_COLORS.S : VEC_COLORS.N);
    m.sFlat.material.color.setHex(s.polesSwapped ? VEC_COLORS.N : VEC_COLORS.S);
    m.nCurved.material.color.setHex(s.polesSwapped ? VEC_COLORS.S : VEC_COLORS.N);
    m.sCurved.material.color.setHex(s.polesSwapped ? VEC_COLORS.N : VEC_COLORS.S);
    m.nFlatD.material.map = s.polesSwapped ? this.tex.decalS : this.tex.decalN;
    m.sFlatD.material.map = s.polesSwapped ? this.tex.decalN : this.tex.decalS;
    m.nCurvedD.material.map = s.polesSwapped ? this.tex.decalS : this.tex.decalN;
    m.sCurvedD.material.map = s.polesSwapped ? this.tex.decalN : this.tex.decalS;
    m.fieldGroup.rotation.y = s.polesSwapped ? Math.PI : 0;

    // External coupling switch (Motor DC Pack vs Generator Crank + Glowing Bulb)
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

    // 3D Orange Eye front marker
    m.eyeGroup.visible = (state.station === 3 || state.station === 4) && Boolean(p.showEye) && showOverlays;

    // Direct twisting flexible leads (S3 ringType === 'direct')
    m.directLeadsGroup.visible = isDirect && explodeT <= 0.12;
    if (isDirect) {
      if (!Number.isFinite(this._lastDirectTheta) || Math.abs(theta - this._lastDirectTheta) > 1e-4) {
        this._updateDirectLeads(theta);
      }
      const dOpen = !s.circuitClosed;
      m.directWireB.material = dOpen ? m.leadMatOpen : (s.batteryReversed ? m.leadMatNeg : m.leadMatPos);
      m.directWireA.material = dOpen ? m.leadMatOpen : (s.batteryReversed ? m.leadMatPos : m.leadMatNeg);
    }

    // Compute exact SSOT physics state
    if (isGen) {
      m.inertiaGroup.visible = false;
      m.leadLeft.material = s.genLoadConnected ? m.leadMatPos : m.leadMatOpen;
      m.leadRight.material = s.genLoadConnected ? m.leadMatNeg : m.leadMatOpen;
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
      // Glow filament bulb proportional to instantaneous electrical load power
      const pNorm = THREE.MathUtils.clamp(gs.P_load / Math.max(0.05, s.genOmega * 0.25), 0, 2.2);
      m.filamentMat.emissiveIntensity = s.genLoadConnected ? 0.15 + pNorm * 2.4 : 0.02;
      m.bulbLight.intensity = s.genLoadConnected ? pNorm * 1.4 : 0;

      // Badges (open dashed when open-circuit!) & always-alive current beads
      const iDir = s.genLoadConnected ? gs.iA_sign : 0;
      m.badgeA.visible = showOverlays && p.showVectors && !mask.I && !isPractical;
      m.badgeB.visible = showOverlays && p.showVectors && !mask.I && !isPractical;
      m.badgeA.material.map = iDir > 0 ? this.tex.odot : iDir < 0 ? this.tex.otimes : this.tex.open;
      m.badgeB.material.map = iDir > 0 ? this.tex.otimes : iDir < 0 ? this.tex.odot : this.tex.open;
      m.currentBeads.forEach((b, idx) => {
        b.visible = showOverlays && !mask.I && iDir !== 0 && p.animateCurrent !== false;
        const t = ((this.flowTime * 0.8 * Math.sign(iDir) + idx / m.currentBeads.length) % 1 + 1) % 1;
        const side = idx < 4 ? -1 : 1;
        b.position.set(side * 0.45, 0, side < 0 ? -0.58 + t * 0.88 : 0.3 - t * 0.88);
      });

      // Velocity arrows (emerald v) & Lenz opposing force arrows (violet F)
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      const rA = 0.45;
      m.vArrowA.position.set(-rA * cosT, rA * sinT, 0);
      m.vArrowB.position.set(rA * cosT, -rA * sinT, 0);
      m.vArrowA.rotation.z = -theta; // tangent CW at Left is +Y
      m.vArrowB.rotation.z = -theta + Math.PI;
      m.vArrowA.setLength(0.45 + s.genOmega * 0.03);
      m.vArrowB.setLength(0.45 + s.genOmega * 0.03);
      m.vArrowA.visible = showOverlays && p.showVectors && s.genOmega > 0.05;
      m.vArrowB.visible = showOverlays && p.showVectors && s.genOmega > 0.05;

      m.fArrowA.position.set(-rA * cosT, rA * sinT, 0.14);
      m.fArrowB.position.set(rA * cosT, -rA * sinT, 0.14);
      m.fArrowA.rotation.z = gs.fLenzA_sign >= 0 ? 0 : Math.PI;
      m.fArrowB.rotation.z = gs.fLenzA_sign >= 0 ? Math.PI : 0;
      const fLen = THREE.MathUtils.clamp(0.2 + gs.lenzTorque * 4.5, 0.22, 0.72);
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
      const leadsOpen = !s.circuitClosed || ms.allInGap;
      m.leadRight.material = leadsOpen ? m.leadMatOpen : (s.batteryReversed ? m.leadMatNeg : m.leadMatPos);
      m.leadLeft.material = leadsOpen ? m.leadMatOpen : (s.batteryReversed ? m.leadMatPos : m.leadMatNeg);

      const iDir = ms.iA;
      m.badgeA.visible = showOverlays && p.showVectors && !mask.I && !isPractical && state.station !== 0;
      m.badgeB.visible = showOverlays && p.showVectors && !mask.I && !isPractical && state.station !== 0;
      m.badgeA.material.map = iDir > 0 ? this.tex.odot : iDir < 0 ? this.tex.otimes : this.tex.open;
      m.badgeB.material.map = iDir > 0 ? this.tex.otimes : iDir < 0 ? this.tex.odot : this.tex.open;
      const spd = Math.min(2.0, 0.25 + s.motorCurrent * 0.28);
      m.currentBeads.forEach((b, idx) => {
        b.visible = showOverlays && !mask.I && iDir !== 0 && p.animateCurrent !== false;
        const t = ((this.flowTime * spd * Math.sign(iDir) + idx / m.currentBeads.length) % 1 + 1) % 1;
        const side = idx < 4 ? -1 : 1;
        b.position.set(side * 0.45, 0, side < 0 ? -0.58 + t * 0.88 : 0.3 - t * 0.88);
      });

      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      const rA = 0.45;
      const xA = -rA * cosT;
      const yA = rA * sinT;
      const xB = rA * cosT;
      const yB = -rA * sinT;

      m.fArrowA.position.set(xA, yA, 0);
      m.fArrowB.position.set(xB, yB, 0);
      m.fArrowA.rotation.z = ms.fA_sign >= 0 ? 0 : Math.PI;
      m.fArrowB.rotation.z = ms.fA_sign >= 0 ? Math.PI : 0;
      const fLen = THREE.MathUtils.clamp(0.26 + Math.abs(ms.torque) * 32.0, 0.24, 0.82);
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

  _syncS5(s, p) {
    const o = this.s5;
    o.txExploder.set(p.explode);
    const tx = computeTransformer({
      Vp: s.txVp,
      Np: s.txNp,
      Ns: s.txNs,
      coreType: s.s5Laminated ? 'laminated' : 'solid',
    });
    o.coreMeshes.forEach((m) => {
      m.material = s.s5Laminated ? o.lamMat : o.solidCoreMat;
    });
    // Solid core shows strong glowing orange eddy loops; laminated suppresses them dramatically
    o.eddyRings.visible = true;
    o.eddyMat.opacity = s.s5Laminated ? 0.14 : 0.9;
    o.eddyMat.emissiveIntensity = s.s5Laminated ? 0.15 : 0.8 + 0.35 * Math.sin(this.pulseTime * 4);
    o.solidCoreMat.emissiveIntensity = s.s5Laminated ? 0.0 : 0.14 + 0.08 * Math.sin(this.pulseTime * 3);
    o.eddyRings.rotation.y = this.pulseTime * (s.s5Laminated ? 0.4 : 2.2);
    // Keep visual turn count proportion legible
    o.sCoil.scale.y = THREE.MathUtils.clamp(0.45 + (tx.Ns / Math.max(100, tx.Np)) * 0.75, 0.45, 1.35);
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

  getMetrics() {
    const s1 = this.s1 || {};
    const s2 = this.s2 || {};
    return {
      calls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
      geometries: this.renderer.info.memory.geometries,
      textures: this.renderer.info.memory.textures,
      activeStation: this.activeStation,
      explode: this.machine.exploder.t,
      txExplode: this.s5 && this.s5.txExploder ? this.s5.txExploder.t : 0,
      xray: this.machine.xray.on,
      sectionActive: this.machine.section.active,
      hasFlemingLeftGlb: Boolean(this.flemingLeftGlb),
      hasFlemingRightGlb: Boolean(this.flemingRightGlb),
      hasRightGripGlb: Boolean(this.rightGripGlb),
      skinSssShaderActive: isSkinSssShaderActive(),
      s1BFieldVisible: Boolean(
        (s1.straight && s1.straight.visible && s1.straightRings && s1.straightRings.some((r) => r.visible)) ||
        (s1.coilGrp && s1.coilGrp.visible && s1.coilAxisArrow && s1.coilAxisArrow.visible) ||
        (s1.solenoid && s1.solenoid.visible && s1.solFieldGroup && s1.solFieldGroup.visible)
      ),
      s1VectorsVisible: Boolean(s1.probeVec && s1.probeVec.visible),
      s1HandVisible: Boolean((s1.gripCue && s1.gripCue.visible) || (s1.gripHandSlot && s1.gripHandSlot.visible)),
      s1SolenoidHandVisible: Boolean(s1.solGripSlot && s1.solGripSlot.visible),
      s1SolenoidVisTurns: Number(s1.solVisTurns || 0),
      s1SolenoidSceneLen: Number(s1.solSceneLen || 0),
      s1SolenoidActiveArrows: Number(s1.solActiveArrows || 0),
      s1SolenoidActiveLoops: Number(s1.solActiveLoops || 0),
      s2CatapultVisible: Boolean(s2.catapultGroup && s2.catapultGroup.visible),
      s2BFieldVisible: Boolean(
        (s2.single && s2.single.visible && s2.singleBArrows && s2.singleBArrows.some((a) => a.visible)) ||
        (s2.single && s2.single.visible && s2.catapultGroup && s2.catapultGroup.visible) ||
        (s2.parallel && s2.parallel.visible && s2.pRing && s2.pRing.visible) ||
        (s2.charge && s2.charge.visible && s2.chargeBArrows && s2.chargeBArrows.some((a) => a.visible))
      ),
      s2VectorsVisible: Boolean(
        (s2.single && s2.single.visible && s2.forceArrow && s2.forceArrow.visible) ||
        (s2.parallel && s2.parallel.visible && s2.pF1 && s2.pF1.visible) ||
        (s2.charge && s2.charge.visible && s2.vArr && s2.vArr.visible)
      ),
    };
  }
}
