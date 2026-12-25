// Realistic WebGL human hand rigs (Fleming Left, Fleming Right, S1 Right-Hand Grip)
// with real-time Wrap-Lighting + Beer-Lambert Skin SSS Shader, Fresnel X-Ray shell,
// lazy 27-bone BodyParts3D X-Ray support, and exact orthonormal basis alignment.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const COLOR_F = 0xa855f7; // Vivid Violet for Force F (Motor / Left Hand)
const COLOR_V = 0x10b981; // Emerald Green for Motion v (Generator / Right Hand)
const COLOR_B = 0x22d3ee; // Cyan for Magnetic Field B
const COLOR_I = 0xf59e0b; // Amber Gold for Current I

const SKIN_WARM = new THREE.Color(0xffd8bd);
const DEFAULT_MANIFEST_URL = './assets/models/hands_manifest.json';

let manifestPromise = null;
const templatePromises = new Map();
const boneTemplatePromises = new Map();
let skinSssActiveCount = 0;

export function isSkinSssShaderActive() {
  return skinSssActiveCount > 0;
}

function createLoader() {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  return loader;
}

/**
 * Injects real-time dermal Wrap-Lighting SSS + back-light Beer-Lambert translucency
 * into a MeshPhysicalMaterial without breaking standard PBR shadows or tone mapping.
 * Optional sssMap packs (R = normalized thickness [0..1], G = nailMask [0..1], B = BloodFlush [0..1]).
 */
export function applyRealisticSkinSSS(material, { sssMap = null, isBakedMpfb = false } = {}) {
  if (!material || material.userData?.skinSssApplied) return material;
  const hasSssMap = Boolean(sssMap);
  const cacheKey = isBakedMpfb
    ? hasSssMap
      ? 'uniplus-skin-sss-mpfb-map-v1'
      : 'uniplus-skin-sss-mpfb-v1'
    : 'uniplus-skin-sss-std-v1';

  material.userData = material.userData || {};
  material.userData.skinSssApplied = true;
  skinSssActiveCount += 1;

  material.customProgramCacheKey = () => cacheKey;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSssColor = { value: new THREE.Color(0.92, 0.28, 0.14) };
    shader.uniforms.uSssWrap = { value: 0.44 };
    shader.uniforms.uSssStrength = { value: isBakedMpfb ? 0.34 : 0.26 };
    shader.uniforms.uTranslucency = { value: isBakedMpfb ? 0.28 : 0.18 };
    shader.uniforms.uMicroPore = { value: isBakedMpfb ? 0.035 : 0.075 };
    shader.uniforms.uHasSssMap = { value: hasSssMap ? 1.0 : 0.0 };
    shader.uniforms.uSkinSssMap = { value: sssMap || null };

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform vec3 uSssColor;
uniform float uSssWrap;
uniform float uSssStrength;
uniform float uTranslucency;
uniform float uMicroPore;
uniform float uHasSssMap;
uniform sampler2D uSkinSssMap;`
      )
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
{
  vec2 sssUv = vec2(0.5);
  #ifdef USE_MAP
    sssUv = vMapUv;
  #endif
  vec3 sssPack = (uHasSssMap > 0.5)
    ? texture2D(uSkinSssMap, sssUv).rgb
    : vec3(0.56, 0.0, 0.34);
  float skinThick = clamp(sssPack.r, 0.05, 1.0);
  float nailMask = clamp(sssPack.g, 0.0, 1.0);
  float bloodFlush = clamp(sssPack.b, 0.0, 1.0);
  float skinWeight = 1.0 - nailMask;

  // Gentle organic micro-pore tonal modulation for non-baked fallback maps
  float poreGrain = fract(sin(dot(sssUv * 1240.0, vec2(12.9898, 78.233))) * 43758.5453);
  diffuseColor.rgb *= 1.0 + (poreGrain - 0.5) * uMicroPore * skinWeight;

  float thinness = exp(-2.2 * (1.0 - skinThick));
  vec3 scatterTint = mix(uSssColor, vec3(0.98, 0.36, 0.22), bloodFlush * 0.45);
  vec3 sssAccum = vec3(0.0);

  #if ( NUM_DIR_LIGHTS > 0 )
    vec3 lDir0 = normalize(directionalLights[0].direction);
    vec3 lCol0 = directionalLights[0].color;
    float ndl0 = dot(geometryNormal, lDir0);
    // Wrap-lighting terminator warmth: eliminates dead grey plastic shadow falloff
    float wrapDiff = max(0.0, (ndl0 + uSssWrap) / (1.0 + uSssWrap)) - max(0.0, ndl0);
    float terminatorBand = clamp(wrapDiff * 1.45, 0.0, 1.0) * (0.45 + 0.55 * bloodFlush);
    // Back-light subsurface transmission through thin fingers & edges
    vec3 backH = normalize(-lDir0 + geometryNormal * 0.28);
    float backDot = pow(clamp(dot(geometryViewDir, backH), 0.0, 1.0), 3.0);
    sssAccum += lCol0 * scatterTint * (
      terminatorBand * uSssStrength +
      backDot * uTranslucency * (0.42 + 0.58 * thinness)
    );
  #endif

  // Soft view-edge warmth so skin remains lifelike under fill/rim lighting
  float rimFres = pow(1.0 - clamp(dot(geometryNormal, geometryViewDir), 0.0, 1.0), 2.8);
  sssAccum += scatterTint * diffuseColor.rgb * rimFres * (0.14 + 0.14 * bloodFlush) * uSssStrength * 2.2;

  reflectedLight.directDiffuse += diffuseColor.rgb * sssAccum * skinWeight;
}`
      );
  };
  material.needsUpdate = true;
  return material;
}

/**
 * Creates a clean cyan-rimmed Fresnel translucent shell matching Playbook §6 X-Ray lookdev.
 */
export function createXRaySkinMaterial() {
  const mat = new THREE.MeshBasicMaterial({
    color: 0x5cc9ff,
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
    side: THREE.FrontSide,
    blending: THREE.NormalBlending,
  });
  mat.customProgramCacheKey = () => 'uniplus-hand-xray-fresnel-v1';
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vXRayN;
varying vec3 vXRayV;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vec4 mvPosXR = modelViewMatrix * vec4(transformed, 1.0);
vXRayN = normalize(normalMatrix * normal);
vXRayV = normalize(-mvPosXR.xyz);`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vXRayN;
varying vec3 vXRayV;`
      )
      .replace(
        '#include <opaque_fragment>',
        `float ndv = abs(dot(normalize(vXRayN), normalize(vXRayV)));
float fres = pow(clamp(1.0 - ndv, 0.0, 1.0), 1.85);
vec3 xrCol = mix(vec3(0.08, 0.32, 0.48), vec3(0.38, 0.84, 1.0), fres);
float xrAlpha = mix(0.06, 0.72, fres);
gl_FragColor = vec4(xrCol, xrAlpha);`
      );
  };
  return mat;
}

function findArrowDirection(root, key) {
  let head = null;
  let shaft = null;
  root.traverse((obj) => {
    const n = obj.name || '';
    if (!n.startsWith(`arrow-${key}`)) return;
    obj.traverse((sub) => {
      if (!(sub instanceof THREE.Mesh)) return;
      const c = new THREE.Box3().setFromObject(sub).getCenter(new THREE.Vector3());
      if (sub.name.includes('head')) head = c;
      else if (sub.name.includes('shaft')) shaft = c;
    });
  });
  if (!head || !shaft) return null;
  const dir = head.clone().sub(shaft);
  if (dir.lengthSq() < 1e-10) return null;
  return dir.normalize();
}

function isHandMeshNode(name) {
  return name === 'hand' || name.startsWith('mesh-hand');
}

function classifyAndStyleHand(sceneRoot, { handedness = 'left', isMirrored = false, isBakedMpfb = false, hasSssPack = false, isGripModel = false } = {}) {
  const vectorGroups = { F: [], B: [], I: [] };
  const thumbColor = handedness === 'right' ? COLOR_V : COLOR_F;
  const colorMap = { F: thumbColor, B: COLOR_B, I: COLOR_I };
  const skinEntries = [];
  const xrayMat = createXRaySkinMaterial();

  const styleSkinMesh = (child) => {
    child.castShadow = true;
    child.receiveShadow = true;
    const src = Array.isArray(child.material) ? child.material[0] : child.material;
    if (src && src.isMeshStandardMaterial) {
      if (src.map) src.map.colorSpace = THREE.SRGBColorSpace;
      const hasMap = Boolean(src.map);
      // Extract silent packed SSS map carried in emissiveTexture when emissiveFactor is [0,0,0]
      let sssMap = null;
      if (hasSssPack && src.emissiveMap) {
        sssMap = src.emissiveMap;
        sssMap.colorSpace = THREE.NoColorSpace;
      }
      const skinMat = new THREE.MeshPhysicalMaterial({
        map: src.map || null,
        roughnessMap: src.roughnessMap || null,
        aoMap: src.aoMap || null,
        aoMapIntensity: src.aoMap ? 0.85 : 0.0,
        normalMap: src.normalMap || null,
        normalScale: src.normalScale
          ? src.normalScale.clone()
          : new THREE.Vector2(hasMap ? 1 : 0.4, hasMap ? 1 : 0.4),
        color: hasMap
          ? new THREE.Color(0xffffff)
          : new THREE.Color(0xffffff).lerp(SKIN_WARM, 0.16),
        metalness: 0,
        roughness: src.roughnessMap ? 1.0 : isGripModel ? 0.52 : Math.max(0.42, src.roughness || 0.62),
        ior: 1.40,
        sheen: isGripModel ? 0.22 : hasMap ? 0.18 : 0.42,
        sheenColor: new THREE.Color(0xc87a5c),
        sheenRoughness: hasMap ? 0.54 : 0.52,
        clearcoat: src.clearcoatMap ? 1.0 : hasMap ? 0.08 : 0.08,
        clearcoatMap: src.clearcoatMap || null,
        clearcoatRoughness: src.clearcoatRoughnessMap ? 1.0 : 0.36,
        clearcoatRoughnessMap: src.clearcoatRoughnessMap || null,
        envMapIntensity: isGripModel ? 0.55 : hasMap ? 0.42 : 0.48,
        vertexColors: false,
        side: isMirrored ? THREE.DoubleSide : THREE.FrontSide,
      });
      applyRealisticSkinSSS(skinMat, { sssMap, isBakedMpfb });
      child.material = skinMat;
      skinEntries.push({ mesh: child, opaqueMat: skinMat, xrayMat });
    }
  };

  const hasOverlayAncestor = (node, stopAt = null) => {
    let anc = node;
    while (anc) {
      if (/^(arrow|letter|triad)-/.test(anc.name || '')) return true;
      if (stopAt && anc === stopAt) break;
      anc = anc.parent;
    }
    return false;
  };

  sceneRoot.traverse((obj) => {
    const name = obj.name || '';
    const match = /^(letter|arrow)-([FBI])/.exec(name);
    if (match) {
      const kind = match[1];
      const key = match[2];
      if (isMirrored && kind === 'letter') {
        obj.visible = false;
        return;
      }
      vectorGroups[key].push(obj);
      obj.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          child.castShadow = true;
          child.receiveShadow = false;
          const col = colorMap[key];
          child.material = new THREE.MeshStandardMaterial({
            color: col,
            roughness: 0.30,
            metalness: 0.10,
            emissive: col,
            emissiveIntensity: 0.28,
            side: isMirrored ? THREE.DoubleSide : THREE.FrontSide,
          });
        }
      });
      return;
    }

    if (name.startsWith('triad-')) {
      obj.traverse((child) => {
        if (child instanceof THREE.Mesh && child.material && isMirrored) {
          child.material = child.material.clone();
          child.material.side = THREE.DoubleSide;
        }
      });
      return;
    }

    if (isGripModel && obj instanceof THREE.Mesh) {
      if (!hasOverlayAncestor(obj)) styleSkinMesh(obj);
      return;
    }

    if (isHandMeshNode(name)) {
      obj.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          if (hasOverlayAncestor(child, obj)) return;
          styleSkinMesh(child);
        }
      });
    }
  });

  return { vectorGroups, skinEntries };
}

function styleBoneScene(bonesScene, { isRightFleming = false } = {}) {
  bonesScene.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const n = obj.name || '';
    let col = 0xece3d2;
    let em = 0x8fb8d8;
    let emInt = 0.22;
    if (/MC1_Thumb|Thumb_/.test(n)) {
      col = isRightFleming ? 0xd4f2e6 : 0xe6d6f5;
      em = isRightFleming ? COLOR_V : COLOR_F;
      emInt = 0.52;
    } else if (/MC2_Index|Index_/.test(n)) {
      col = 0xcdeaf5;
      em = COLOR_B;
      emInt = 0.52;
    } else if (/MC3_Middle|Middle_/.test(n)) {
      col = 0xf8e8c8;
      em = COLOR_I;
      emInt = 0.52;
    }
    obj.material = new THREE.MeshStandardMaterial({
      color: col,
      roughness: 0.34,
      metalness: 0.0,
      emissive: em,
      emissiveIntensity: emInt,
      side: THREE.DoubleSide,
    });
    obj.castShadow = false;
    obj.receiveShadow = false;
  });
}

function measureAndNormalizeModel(model, isMirrored = false, { preferGripAxis = false } = {}) {
  model.position.set(0, 0, 0);
  model.scale.set(1, 1, 1);
  model.updateWorldMatrix(true, true);

  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const span = Math.max(size.x, size.y, size.z, 1e-4);
  const normScale = 1.0 / span;

  let handCenter;
  const gripAxis = preferGripAxis ? model.getObjectByName('grip-axis') : null;
  if (gripAxis) {
    handCenter = gripAxis.getWorldPosition(new THREE.Vector3());
  } else {
    const handObj = model.getObjectByName('mesh-hand-skin') || model.getObjectByName('hand') || model;
    handCenter = new THREE.Box3().setFromObject(handObj).getCenter(new THREE.Vector3());
  }

  const mirrorWrap = new THREE.Group();
  model.scale.setScalar(normScale);
  model.position.copy(handCenter).multiplyScalar(-normScale);
  mirrorWrap.add(model);
  if (isMirrored) mirrorWrap.scale.x = -1;

  return { mirrorWrap, normScale, handCenter };
}

/**
 * Generalized realistic Fleming's Hand Rig (Left Hand for Motor S2/S3, Right Hand for Generator S4).
 * Exact det=+1 orthonormal basis alignment:
 *   Left Hand:  b x f = +i  (Index=B, Middle=I, Thumb=F)
 *   Right Hand: f x b = +i  (Index=B, Middle=I, Thumb=v)
 */
export class FlemingHandRig {
  constructor(templateData, { handedness = 'left', mirrorFromLeft = false } = {}) {
    this.handedness = handedness;
    this.isRight = handedness === 'right';
    this.isMirrored = Boolean(mirrorFromLeft);

    this.group = new THREE.Group();
    this.pose = new THREE.Group();
    this.group.add(this.pose);

    this.model = templateData.scene.clone(true);
    const styled = classifyAndStyleHand(this.model, {
      handedness: this.handedness,
      isMirrored: this.isMirrored,
      isBakedMpfb: Boolean(templateData.isBakedMpfb),
      hasSssPack: Boolean(templateData.hasSssPack),
    });
    this.vectorGroups = styled.vectorGroups;
    this.skinEntries = styled.skinEntries;

    const { mirrorWrap, normScale, handCenter } = measureAndNormalizeModel(this.model, this.isMirrored);
    this.mirrorWrap = mirrorWrap;
    this.normScale = normScale;
    this.handCenter = handCenter;
    this.pose.add(this.mirrorWrap);

    this.bonesGroup = null;
    this.xrayEnabled = false;

    // Build orthonormal det=+1 source basis in this.pose space
    const b0 = templateData.dirB.clone();
    const f0 = templateData.dirF.clone();
    if (this.isMirrored) {
      b0.x = -b0.x;
      f0.x = -f0.x;
    }
    b0.normalize();
    f0.addScaledVector(b0, -f0.dot(b0)).normalize();
    const c0 = new THREE.Vector3().crossVectors(b0, f0).normalize();
    this.srcMatrixInv = new THREE.Matrix4().makeBasis(b0, f0, c0).transpose();

    this.tmpDst = new THREE.Matrix4();
    this.tmpRot = new THREE.Matrix4();
  }

  /**
   * Aligns hand so Index=bVec (B), Middle=iVec (I), Thumb=thumbVec (F on Left, v on Right).
   */
  orientTo(bVec, iVec, thumbVec) {
    const b = bVec.clone().normalize();
    const f = thumbVec.clone().addScaledVector(b, -thumbVec.dot(b)).normalize();
    const crossBF = new THREE.Vector3().crossVectors(b, f).normalize();
    // Left hand:  b x f == +i; Right hand: b x f == -i (since f x b == +i)
    if (this.isRight ? crossBF.dot(iVec) > 0 : crossBF.dot(iVec) < 0) {
      f.negate();
      crossBF.negate();
    }
    this.tmpDst.makeBasis(b, f, crossBF);
    this.tmpRot.multiplyMatrices(this.tmpDst, this.srcMatrixInv);
    this.pose.quaternion.setFromRotationMatrix(this.tmpRot);
  }

  setVectorsVisible({ F = true, B = true, I = true } = {}) {
    for (const o of this.vectorGroups.F) o.visible = F;
    for (const o of this.vectorGroups.B) o.visible = B;
    for (const o of this.vectorGroups.I) o.visible = I;
  }

  attachBones(bonesScene) {
    if (this.bonesGroup) return;
    const cloned = bonesScene.clone(true);
    styleBoneScene(cloned, { isRightFleming: this.isRight });
    cloned.scale.setScalar(this.normScale);
    cloned.position.copy(this.handCenter).multiplyScalar(-this.normScale);
    this.mirrorWrap.add(cloned);
    this.bonesGroup = cloned;
    this.bonesGroup.visible = this.xrayEnabled;
  }

  setXRay(enabled) {
    const active = Boolean(enabled && this.bonesGroup);
    this.xrayEnabled = active;
    for (const entry of this.skinEntries) {
      entry.mesh.material = active ? entry.xrayMat : entry.opaqueMat;
    }
    if (this.bonesGroup) {
      this.bonesGroup.visible = active;
    }
  }
}

export const FlemingLeftHandRig = FlemingHandRig;

/**
 * S1 Right-Hand Grip Rule GLB Rig (Wire & Solenoid).
 * Uses a 4-layer rigid non-mirrored hierarchy (axisGroup -> spinGroup -> pivotGroup -> alignGroup)
 * so reversing current performs a true 180-degree rigid flip — never mirroring a right hand into a left hand.
 */
const TRIPO_GRIP_ALIGN_FROM = new THREE.Vector3(0.6909440053946058, 0.7153718685265792, 0.10411278081988638);
const UP_Y = new THREE.Vector3(0, 1, 0);

export class RightGripHandRig {
  constructor(templateData, { gripPocketOffset = true } = {}) {
    this.isTripoGrip = templateData.format === 'tripo-grip-v1';
    this.group = new THREE.Group();
    this.axisGroup = new THREE.Group();
    this.spinGroup = new THREE.Group();
    this.pivotGroup = new THREE.Group();
    this.alignGroup = new THREE.Group();

    this.pivotGroup.add(this.alignGroup);
    this.spinGroup.add(this.pivotGroup);
    this.axisGroup.add(this.spinGroup);
    this.group.add(this.axisGroup);

    // Keep alias for external code checking rig.pose
    this.pose = this.axisGroup;

    this.model = templateData.scene.clone(true);
    const styled = classifyAndStyleHand(this.model, {
      handedness: 'right',
      isMirrored: false,
      isBakedMpfb: Boolean(templateData.isBakedMpfb),
      hasSssPack: Boolean(templateData.hasSssPack),
      isGripModel: this.isTripoGrip,
    });
    this.vectorGroups = styled.vectorGroups;
    this.skinEntries = styled.skinEntries;

    if (this.isTripoGrip) {
      // Exact rigid alignment from Phy-B-field (thumb +Y, wrist right, palm/nails facing +Z)
      this.model.position.set(0.0401, -0.5942, -0.0995);
      this.alignGroup.quaternion.setFromUnitVectors(TRIPO_GRIP_ALIGN_FROM, UP_Y);
      this.alignGroup.add(this.model);
      if (gripPocketOffset) {
        // Post-rotation offset places the true enclosed grip pocket (wx=+0.03, wz=-0.14)
        // directly on the (0, y, 0) wire axis inside pivotGroup for coaxial 180° flips & spin.
        this.alignGroup.position.set(-0.03, 0, 0.14);
      }
      this.mirrorWrap = this.alignGroup;
      this.normScale = 1.0;
      this.handCenter = new THREE.Vector3(-0.0401, 0.5942, 0.0995);
      this.srcAxis = UP_Y.clone();
    } else {
      const { mirrorWrap, normScale, handCenter } = measureAndNormalizeModel(this.model, false, { preferGripAxis: true });
      this.mirrorWrap = mirrorWrap;
      this.normScale = normScale;
      this.handCenter = handCenter;
      this.srcAxis = (templateData.dirI || UP_Y).clone().normalize();
      this.alignGroup.quaternion.setFromUnitVectors(this.srcAxis, UP_Y);
      this.alignGroup.add(this.mirrorWrap);
    }

    this.bonesGroup = null;
    this.xrayEnabled = false;
    this.targetPivotX = 0;
    this.curlPhase = 0;
  }

  setAxisDirection(axisDir) {
    const target = axisDir.clone().normalize();
    this.axisGroup.quaternion.setFromUnitVectors(UP_Y, target);
  }

  updateMotion(dtSec, { sign = 1, followB = false, curlPulse = false, reduceMotion = false } = {}) {
    const s = sign >= 0 ? 1 : -1;
    this.targetPivotX = s > 0 ? 0 : Math.PI;
    if (reduceMotion) {
      this.pivotGroup.rotation.x = this.targetPivotX;
      this.spinGroup.rotation.y = 0;
      return;
    }
    const dt = Math.min(0.05, Math.max(0, Number(dtSec) || 0));
    const maxStep = (Math.PI / 0.65) * Math.max(0.008, dt);
    const diff = this.targetPivotX - this.pivotGroup.rotation.x;
    if (Math.abs(diff) <= maxStep) {
      this.pivotGroup.rotation.x = this.targetPivotX;
    } else {
      this.pivotGroup.rotation.x += Math.sign(diff) * maxStep;
    }
    if (followB) {
      this.spinGroup.rotation.y += dt * 0.75 * s;
    } else if (curlPulse) {
      this.curlPhase += dt * 2.4;
      const w = Math.sin(this.curlPhase) + 0.22 * Math.sin(2 * this.curlPhase);
      this.spinGroup.rotation.y = w * 0.20 * s;
    } else {
      this.spinGroup.rotation.y *= Math.exp(-8 * dt);
    }
  }

  orientTo(axisDir) {
    this.setAxisDirection(axisDir);
  }

  attachBones(bonesScene) {
    if (this.bonesGroup) return;
    const cloned = bonesScene.clone(true);
    styleBoneScene(cloned, { isRightFleming: true });
    cloned.scale.setScalar(this.normScale);
    cloned.position.copy(this.handCenter).multiplyScalar(-this.normScale);
    this.mirrorWrap.add(cloned);
    this.bonesGroup = cloned;
    this.bonesGroup.visible = this.xrayEnabled;
  }

  setXRay(enabled) {
    const active = Boolean(enabled && this.bonesGroup);
    this.xrayEnabled = active;
    for (const entry of this.skinEntries) {
      entry.mesh.material = active ? entry.xrayMat : entry.opaqueMat;
    }
    if (this.bonesGroup) {
      this.bonesGroup.visible = active;
    }
  }
}

export async function loadHandsManifest(url = DEFAULT_MANIFEST_URL) {
  if (!manifestPromise) {
    manifestPromise = fetch(url)
      .then((res) => (res.ok ? res.json() : null))
      .catch(() => null);
  }
  return manifestPromise;
}

async function loadHandGlbTemplate(url, meta = {}) {
  const key = `${url}|${meta.format || ''}|${meta.hasSssPack ? 1 : 0}`;
  if (!templatePromises.has(key)) {
    templatePromises.set(
      key,
      (async () => {
        const loader = createLoader();
        const gltf = await loader.loadAsync(url);
        const scene = gltf.scene;
        scene.updateWorldMatrix(true, true);

        const dirB = findArrowDirection(scene, 'B') || new THREE.Vector3(0, 0, 1);
        const dirF = findArrowDirection(scene, 'F') || new THREE.Vector3(0, 1, 0);
        const dirI = findArrowDirection(scene, 'I') || new THREE.Vector3(1, 0, 0);

        return {
          scene,
          dirB,
          dirF,
          dirI,
          format: meta.format || '',
          isBakedMpfb: meta.format === 'mpfb2-baked-pbr-v1',
          hasSssPack: Boolean(meta.hasSssPack),
        };
      })()
    );
  }
  return templatePromises.get(key);
}

export async function loadFlemingHandTemplate(handedness = 'left') {
  const manifest = await loadHandsManifest();
  const entry = manifest?.hands?.[handedness];
  const fallbackUrl = './assets/models/fleming-left.glb';
  const url = entry?.url || fallbackUrl;
  const mirrorFromLeft = Boolean(handedness === 'right' && (entry?.fallbackMirrorLeft || url === fallbackUrl));
  const tpl = await loadHandGlbTemplate(url, entry || {});
  return {
    ...tpl,
    handedness,
    mirrorFromLeft,
    bonesUrl: entry?.bonesUrl || null,
  };
}

export async function loadFlemingLeftHandTemplate(url = './assets/models/fleming-left.glb') {
  if (url === './assets/models/fleming-left.glb') {
    return loadFlemingHandTemplate('left');
  }
  return loadHandGlbTemplate(url, {});
}

export async function loadRightGripTemplate() {
  const manifest = await loadHandsManifest();
  const entry = manifest?.hands?.grip;
  if (!entry?.url) return null;
  const tpl = await loadHandGlbTemplate(entry.url, entry);
  return { ...tpl, bonesUrl: entry.bonesUrl || null };
}

export async function loadBonesTemplate(url) {
  if (!url) return null;
  if (!boneTemplatePromises.has(url)) {
    boneTemplatePromises.set(
      url,
      (async () => {
        const loader = createLoader();
        const gltf = await loader.loadAsync(url);
        return gltf.scene;
      })()
    );
  }
  return boneTemplatePromises.get(url);
}

export async function createFlemingLeftHandRig(url = './assets/models/fleming-left.glb') {
  const tpl = await loadFlemingLeftHandTemplate(url);
  return new FlemingHandRig(tpl, { handedness: 'left', mirrorFromLeft: false });
}
