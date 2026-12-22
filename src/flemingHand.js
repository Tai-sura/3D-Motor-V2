// Meshopt-aware realistic Fleming's Left-Hand GLB rig with exact orthonormal basis alignment.
// Adapted from V1 flemingHand.js with V2 vector color palette (F violet, B cyan, I amber).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const COLOR_F = 0xa855f7; // Vivid Violet for Force F
const COLOR_B = 0x22d3ee; // Cyan for Magnetic Field B
const COLOR_I = 0xf59e0b; // Amber Gold for Current I

const SKIN_WARM = new THREE.Color(0xffd8bd);

let cachedTemplatePromise = null;

function createLoader() {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  return loader;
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

function classifyAndStyleHand(sceneRoot) {
  const vectorGroups = { F: [], B: [], I: [] };
  const colorMap = { F: COLOR_F, B: COLOR_B, I: COLOR_I };

  sceneRoot.traverse((obj) => {
    const name = obj.name || '';
    const match = /^(letter|arrow)-([FBI])/.exec(name);
    if (match) {
      const key = match[2];
      vectorGroups[key].push(obj);
      obj.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          child.castShadow = true;
          child.receiveShadow = false;
          const col = colorMap[key];
          child.material = new THREE.MeshStandardMaterial({
            color: col,
            roughness: 0.34,
            metalness: 0.08,
            emissive: col,
            emissiveIntensity: 0.24,
          });
        }
      });
      return;
    }

    if (name === 'hand' || name.startsWith('mesh-hand')) {
      obj.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          child.castShadow = true;
          child.receiveShadow = true;
          const src = Array.isArray(child.material) ? child.material[0] : child.material;
          if (src && src.isMeshStandardMaterial) {
            if (src.map) src.map.colorSpace = THREE.SRGBColorSpace;
            const hasMap = Boolean(src.map);
            child.material = new THREE.MeshPhysicalMaterial({
              map: src.map || null,
              roughnessMap: src.roughnessMap || null,
              normalMap: src.normalMap || null,
              normalScale: src.normalScale
                ? src.normalScale.clone()
                : new THREE.Vector2(hasMap ? 1 : 0.4, hasMap ? 1 : 0.4),
              color: hasMap
                ? new THREE.Color(0xffffff)
                : new THREE.Color(0xffffff).lerp(SKIN_WARM, 0.16),
              metalness: 0,
              roughness: src.roughnessMap ? 1 : Math.max(0.45, src.roughness || 0.65),
              sheen: hasMap ? 0.08 : 0.42,
              sheenColor: new THREE.Color(0xc87a5c),
              sheenRoughness: hasMap ? 0.7 : 0.55,
              clearcoat: hasMap ? 0.02 : 0.08,
              clearcoatRoughness: 0.55,
              envMapIntensity: hasMap ? 0.35 : 0.45,
              vertexColors: false,
            });
          }
        }
      });
    }
  });

  return vectorGroups;
}

/**
 * Wraps the realistic Fleming's Left Hand GLB with exact orthonormal basis alignment
 * so orientTo(B, I, F) points Index=B, Middle=I, Thumb=F accurately in 3D space.
 */
export class FlemingLeftHandRig {
  constructor(templateData) {
    this.group = new THREE.Group();
    this.pose = new THREE.Group();
    this.group.add(this.pose);

    this.model = templateData.scene.clone(true);
    this.vectorGroups = classifyAndStyleHand(this.model);

    this.model.position.set(0, 0, 0);
    this.model.scale.set(1, 1, 1);
    this.model.updateWorldMatrix(true, true);

    const box = new THREE.Box3().setFromObject(this.model);
    const size = box.getSize(new THREE.Vector3());
    const span = Math.max(size.x, size.y, size.z, 1e-4);
    const normScale = 1.0 / span;

    const handObj = this.model.getObjectByName('hand') || this.model;
    const handCenter = new THREE.Box3().setFromObject(handObj).getCenter(new THREE.Vector3());

    this.model.scale.setScalar(normScale);
    this.model.position.copy(handCenter).multiplyScalar(-normScale);
    this.pose.add(this.model);

    // Baked orthonormal source basis (measured on unrotated model)
    this.srcMatrixInv = templateData.srcMatrix.clone().transpose();
    this.tmpDst = new THREE.Matrix4();
    this.tmpRot = new THREE.Matrix4();
  }

  /**
   * Aligns the physical left hand so:
   *   Index finger points along bVec (Magnetic Field B)
   *   Thumb points along fVec (Magnetic Force F)
   *   Middle finger points along iVec (Current I)
   */
  orientTo(bVec, iVec, fVec) {
    const b = bVec.clone().normalize();
    const f = fVec.clone().addScaledVector(b, -fVec.dot(b)).normalize();
    const crossBF = new THREE.Vector3().crossVectors(b, f).normalize();
    if (crossBF.dot(iVec) < 0) {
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
}

export async function loadFlemingLeftHandTemplate(url = './assets/models/fleming-left.glb') {
  if (!cachedTemplatePromise) {
    cachedTemplatePromise = (async () => {
      const loader = createLoader();
      const gltf = await loader.loadAsync(url);
      const scene = gltf.scene;
      scene.updateWorldMatrix(true, true);

      const dirB = findArrowDirection(scene, 'B') || new THREE.Vector3(0, 0, 1);
      const dirF = findArrowDirection(scene, 'F') || new THREE.Vector3(0, 1, 0);
      const dirI = findArrowDirection(scene, 'I') || new THREE.Vector3(1, 0, 0);

      const b0 = dirB.clone().normalize();
      const f0 = dirF.clone().addScaledVector(b0, -dirF.dot(b0)).normalize();
      const i0 = new THREE.Vector3().crossVectors(b0, f0).normalize();
      if (i0.dot(dirI) < 0) {
        console.warn('FlemingLeftHand GLB basis check: i0 opposes dirI');
      }
      const srcMatrix = new THREE.Matrix4().makeBasis(b0, f0, i0);

      return { scene, srcMatrix, dirB, dirF, dirI };
    })();
  }
  return cachedTemplatePromise;
}

export async function createFlemingLeftHandRig(url = './assets/models/fleming-left.glb') {
  const tpl = await loadFlemingLeftHandTemplate(url);
  return new FlemingLeftHandRig(tpl);
}
