import * as THREE from 'three';
import { AthleteDesignMeta, OutfitId } from '../types/sports';
import { getOutfitMeta } from '../sports/outfitCatalog';

export interface RigLandmarks {
  height: number;
  neckY: number;
  hipsY: number;
  waistY: number;
  chestY: number;
  ankleY: number;
  armX: number;
  armY: number;
  armZ: number;
  handX: number;
  handZ: number;
  footX: number;
  footZ: number;
  frontSign: number;
}

export interface AthleteOutfitController {
  setOutfit: (outfitId: OutfitId) => void;
  getOutfit: () => OutfitId;
}

const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _lat = new THREE.Vector3();
const _fwd = new THREE.Vector3();
const _worldFwd = new THREE.Vector3(0, 0, 1);

function findNamedBone(root: THREE.Object3D, candidateNames: string[]): THREE.Object3D | null {
  for (const name of candidateNames) {
    const variants = [
      name,
      `mixamorig:${name}`,
      `mixamorig${name}`,
      name.replace(/ /g, '_'),
    ];
    for (const v of variants) {
      const obj = root.getObjectByName(v);
      if (obj) return obj;
    }
  }
  return null;
}

/**
 * Normalizes a loaded GLTF scene so feet rest flush at y = 0, centered on X/Z,
 * scaled proportionally to `meta.targetHeightM`, and returns anatomical landmarks in meters.
 */
export function normalizeAthleteRoot(
  modelRoot: THREE.Object3D,
  meta: Pick<AthleteDesignMeta, 'targetHeightM'>,
  isSoftwareGl: boolean,
): RigLandmarks {
  modelRoot.position.set(0, 0, 0);
  modelRoot.rotation.set(0, 0, 0);
  modelRoot.scale.set(1, 1, 1);
  modelRoot.updateMatrixWorld(true);

  const rawBox = new THREE.Box3().setFromObject(modelRoot);
  const rawH = Math.max(0.4, rawBox.max.y - rawBox.min.y);
  const scale = meta.targetHeightM / rawH;
  modelRoot.scale.setScalar(scale);
  modelRoot.updateMatrixWorld(true);

  const scaledBox = new THREE.Box3().setFromObject(modelRoot);
  const centerX = (scaledBox.min.x + scaledBox.max.x) * 0.5;
  const centerZ = (scaledBox.min.z + scaledBox.max.z) * 0.5;
  modelRoot.position.set(-centerX, -scaledBox.min.y, -centerZ);
  modelRoot.updateMatrixWorld(true);

  const finalBox = new THREE.Box3().setFromObject(modelRoot);
  const height = finalBox.max.y - finalBox.min.y;

  const getBoneWorld = (
    names: string[],
    fallbackX: number,
    fallbackY: number,
    fallbackZ = 0,
  ): THREE.Vector3 => {
    const b = findNamedBone(modelRoot, names);
    if (!b) return new THREE.Vector3(fallbackX, fallbackY, fallbackZ);
    return new THREE.Vector3().setFromMatrixPosition(b.matrixWorld);
  };

  const neck = getBoneWorld(['Neck', 'neck', 'Bip01 Neck'], 0, height * 0.82, 0);
  const hips = getBoneWorld(['Hips', 'hips', 'Bip01 Pelvis'], 0, height * 0.53, 0);
  const spine = getBoneWorld(['Spine', 'Bip01 Spine'], 0, height * 0.58, 0);
  const spine2 = getBoneWorld(['Spine2', 'Bip01 Spine2'], 0, height * 0.72, 0);
  const lFoot = getBoneWorld(['LeftFoot', 'leftFoot', 'Bip01 L Foot'], 0.11, height * 0.06, -0.02);
  const lToe = getBoneWorld(['LeftToeBase', 'Bip01 L Toe0'], 0.11, 0.02, 0.12);
  const lHand = getBoneWorld(['LeftHand', 'leftHand', 'Bip01 L Hand'], 0.28, height * 0.50, 0.03);
  const lArm = getBoneWorld(
    ['LeftArm', 'leftArm', 'Bip01 L UpperArm'],
    0.18,
    height * 0.80,
    -0.02,
  );

  const frontSign = lToe.z >= lFoot.z ? 1 : -1;

  modelRoot.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const m = obj as THREE.Mesh;
      m.castShadow = !isSoftwareGl;
      m.receiveShadow = !isSoftwareGl;
      m.frustumCulled = false;
    }
  });

  return {
    height,
    neckY: neck.y,
    hipsY: hips.y,
    waistY: spine.y > hips.y ? spine.y : hips.y + 0.08,
    chestY: spine2.y > spine.y ? spine2.y : height * 0.73,
    ankleY: Math.max(0.06, lFoot.y - 0.008),
    armX: Math.abs(lArm.x),
    armY: lArm.y,
    armZ: lArm.z,
    handX: Math.abs(lHand.x),
    handZ: lHand.z,
    footX: Math.abs(lFoot.x),
    footZ: lFoot.z,
    frontSign,
  };
}

/**
 * Samples the athlete's real face texture (central cheek/forehead pixels) so bare neck,
 * arms, hands, ankles, and feet match the head skin seamlessly without baked clothing bleed.
 */
function extractHeadSkinColor(modelRoot: THREE.Object3D): THREE.Color {
  let sampled: THREE.Color | null = null;

  modelRoot.traverse((child) => {
    if (sampled || !(child as THREE.Mesh).isMesh) return;
    const mesh = child as THREE.Mesh;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) {
      if (!(m instanceof THREE.MeshStandardMaterial)) continue;
      if (!/head/i.test(m.name || '')) continue;
      const img = m.map?.image as CanvasImageSource & { width?: number; height?: number } | undefined;
      if (!img || !img.width || !img.height) continue;

      try {
        const canvas = document.createElement('canvas');
        canvas.width = 48;
        canvas.height = 48;
        const ctx = canvas.getContext('2d');
        if (!ctx) continue;
        ctx.drawImage(img, 0, 0, 48, 48);
        const data = ctx.getImageData(0, 0, 48, 48).data;

        let rSum = 0;
        let gSum = 0;
        let bSum = 0;
        let count = 0;
        // Sample across mid-face/cheek bands typical in Rocketbox UV layouts
        for (let y = 10; y < 38; y++) {
          for (let x = 10; x < 38; x++) {
            const idx = (y * 48 + x) * 4;
            const r = data[idx] / 255;
            const g = data[idx + 1] / 255;
            const b = data[idx + 2] / 255;
            const lum = 0.299 * r + 0.587 * g + 0.114 * b;
            // Filter out hair/eyes (dark), glints (very bright), and non-skin hues
            if (lum < 0.22 || lum > 0.88) continue;
            if (r < b * 1.12 || r < g * 1.02) continue;
            if (g < b * 0.94) continue;
            rSum += r;
            gSum += g;
            bSum += b;
            count += 1;
          }
        }
        if (count >= 12) {
          const avg = new THREE.Color().setRGB(
            rSum / count,
            gSum / count,
            bSum / count,
            THREE.SRGBColorSpace,
          );
          // Slightly warm/brighten median tone for even studio lighting
          const hsl = { h: 0, s: 0, l: 0 };
          avg.getHSL(hsl);
          avg.setHSL(hsl.h, Math.min(0.55, Math.max(0.24, hsl.s)), Math.min(0.72, Math.max(0.22, hsl.l * 1.03)));
          sampled = avg;
          return;
        }
      } catch {
        // fallback below
      }
    }
  });

  return sampled ?? new THREE.Color(0xd2a180);
}

const enum BoneZone {
  TORSO = 0,
  NECK_HEAD = 1,
  L_UPPER_ARM = 2,
  L_FOREARM = 3,
  L_HAND = 4,
  R_UPPER_ARM = 5,
  R_FOREARM = 6,
  R_HAND = 7,
  L_THIGH = 8,
  L_CALF = 9,
  L_FOOT = 10,
  R_THIGH = 11,
  R_CALF = 12,
  R_FOOT = 13,
}

function classifyBoneName(name: string): BoneZone {
  const n = name.toLowerCase();
  const isRight = /(?:^|[\s_:-])(r|right)(?:$|[\s_:-])|bip01r/.test(n);

  if (/finger|hand|wrist/.test(n)) return isRight ? BoneZone.R_HAND : BoneZone.L_HAND;
  if (/forearm|elbow/.test(n)) return isRight ? BoneZone.R_FOREARM : BoneZone.L_FOREARM;
  if (/upperarm/.test(n)) return isRight ? BoneZone.R_UPPER_ARM : BoneZone.L_UPPER_ARM;
  if (/toe|foot/.test(n)) return isRight ? BoneZone.R_FOOT : BoneZone.L_FOOT;
  if (/calf|shin|knee/.test(n)) return isRight ? BoneZone.R_CALF : BoneZone.L_CALF;
  if (/thigh|upleg/.test(n)) return isRight ? BoneZone.R_THIGH : BoneZone.L_THIGH;
  if (/neck|head|jaw|eye|lip|cheek|nose|mouth|caninus|masseter|tongue|eyebrow/.test(n)) {
    return BoneZone.NECK_HEAD;
  }
  return BoneZone.TORSO;
}

interface SegmentMetrics {
  t: number; // 0..1 along chain (0 -> 0.5 upper, 0.5 -> 1 lower)
  outward: number; // -1..+1 lateral outward normal dot
  fwd: number; // -1..+1 front-back dot
}

function projectToTwoSegments(
  p: THREE.Vector3,
  a: THREE.Vector3,
  b: THREE.Vector3,
  c: THREE.Vector3,
  sideSign: number,
  frontSign: number,
): SegmentMetrics {
  // Segment 1: a -> b
  _dir.subVectors(b, a);
  const len1Sq = Math.max(1e-6, _dir.lengthSq());
  _v2.subVectors(p, a);
  const t1 = Math.max(0, Math.min(1, _v2.dot(_dir) / len1Sq));
  const c1x = a.x + _dir.x * t1;
  const c1y = a.y + _dir.y * t1;
  const c1z = a.z + _dir.z * t1;
  const d1Sq = (p.x - c1x) ** 2 + (p.y - c1y) ** 2 + (p.z - c1z) ** 2;

  // Segment 2: b -> c
  _dir.subVectors(c, b);
  const len2Sq = Math.max(1e-6, _dir.lengthSq());
  _v2.subVectors(p, b);
  const t2 = Math.max(0, Math.min(1, _v2.dot(_dir) / len2Sq));
  const c2x = b.x + _dir.x * t2;
  const c2y = b.y + _dir.y * t2;
  const c2z = b.z + _dir.z * t2;
  const d2Sq = (p.x - c2x) ** 2 + (p.y - c2y) ** 2 + (p.z - c2z) ** 2;

  let t: number;
  if (d1Sq <= d2Sq) {
    t = t1 * 0.5;
    _v3.set(p.x - c1x, p.y - c1y, p.z - c1z);
    _dir.subVectors(b, a).normalize();
  } else {
    t = 0.5 + t2 * 0.5;
    _v3.set(p.x - c2x, p.y - c2y, p.z - c2z);
    _dir.subVectors(c, b).normalize();
  }

  const radLen = _v3.length();
  if (radLen > 1e-5) _v3.divideScalar(radLen);
  else _v3.set(sideSign, 0, 0);

  // Lateral outward axis perpendicular to bone segment
  _lat.set(sideSign, 0, 0);
  _lat.addScaledVector(_dir, -_lat.dot(_dir));
  if (_lat.lengthSq() > 1e-5) _lat.normalize();
  else _lat.set(sideSign, 0, 0);

  // Forward axis perpendicular to bone segment
  _fwd.copy(_worldFwd).multiplyScalar(frontSign);
  _fwd.addScaledVector(_dir, -_fwd.dot(_dir));
  if (_fwd.lengthSq() > 1e-5) _fwd.normalize();
  else _fwd.set(0, 0, frontSign);

  return {
    t,
    outward: _v3.dot(_lat),
    fwd: _v3.dot(_fwd),
  };
}

/**
 * Stamps true resting body coordinates PLUS exact skeletal anatomical bone-group weights
 * and bone-segment outer seam directions onto every vertex so outfits and bare skin stay
 * cleanly separated with zero stripe bleed on hands, wrists, necks, or thighs.
 */
function stampAnatomicalAttributes(
  mesh: THREE.Mesh,
  modelRoot: THREE.Object3D,
  landmarks: RigLandmarks,
): void {
  const geom = mesh.geometry;
  const posAttr = geom.getAttribute('position');
  if (!posAttr) return;

  const count = posAttr.count;
  const rootInv = new THREE.Matrix4().copy(modelRoot.matrixWorld).invert();
  const meshToBody = new THREE.Matrix4().multiplyMatrices(rootInv, mesh.matrixWorld);
  const skinned = (mesh as THREE.SkinnedMesh).isSkinnedMesh ? (mesh as THREE.SkinnedMesh) : null;

  const bonePosInBody = (names: string[], fx: number, fy: number, fz: number): THREE.Vector3 => {
    const b = findNamedBone(modelRoot, names);
    if (!b) return new THREE.Vector3(fx, fy, fz);
    return new THREE.Vector3().setFromMatrixPosition(b.matrixWorld).applyMatrix4(rootInv);
  };

  const lUpper = bonePosInBody(['Bip01 L UpperArm', 'LeftArm'], 0.18, landmarks.armY, landmarks.armZ);
  const lFore = bonePosInBody(['Bip01 L Forearm', 'LeftForeArm'], 0.25, landmarks.hipsY + 0.12, landmarks.armZ);
  const lHand = bonePosInBody(['Bip01 L Hand', 'LeftHand'], 0.30, landmarks.hipsY - 0.10, landmarks.handZ);
  const rUpper = bonePosInBody(['Bip01 R UpperArm', 'RightArm'], -0.18, landmarks.armY, landmarks.armZ);
  const rFore = bonePosInBody(['Bip01 R Forearm', 'RightForeArm'], -0.25, landmarks.hipsY + 0.12, landmarks.armZ);
  const rHand = bonePosInBody(['Bip01 R Hand', 'RightHand'], -0.30, landmarks.hipsY - 0.10, landmarks.handZ);

  const lThigh = bonePosInBody(['Bip01 L Thigh', 'LeftUpLeg'], 0.10, landmarks.hipsY, 0);
  const lCalf = bonePosInBody(['Bip01 L Calf', 'LeftLeg'], 0.10, landmarks.hipsY * 0.52, 0);
  const lFoot = bonePosInBody(['Bip01 L Foot', 'LeftFoot'], 0.10, landmarks.ankleY, landmarks.footZ);
  const rThigh = bonePosInBody(['Bip01 R Thigh', 'RightUpLeg'], -0.10, landmarks.hipsY, 0);
  const rCalf = bonePosInBody(['Bip01 R Calf', 'RightLeg'], -0.10, landmarks.hipsY * 0.52, 0);
  const rFoot = bonePosInBody(['Bip01 R Foot', 'RightFoot'], -0.10, landmarks.ankleY, landmarks.footZ);

  const lArmSideSign = lUpper.x >= 0 ? 1 : -1;
  const rArmSideSign = rUpper.x >= 0 ? 1 : -1;
  const lLegSideSign = lThigh.x >= 0 ? 1 : -1;
  const rLegSideSign = rThigh.x >= 0 ? 1 : -1;

  const skinIndexAttr = geom.getAttribute('skinIndex');
  const skinWeightAttr = geom.getAttribute('skinWeight');
  const boneZones: BoneZone[] = [];
  if (skinned && skinned.skeleton) {
    for (let i = 0; i < skinned.skeleton.bones.length; i++) {
      boneZones.push(classifyBoneName(skinned.skeleton.bones[i]?.name || ''));
    }
  }

  const bodyPosArr = new Float32Array(count * 3);
  const boneGrpAArr = new Float32Array(count * 4); // (torso, upperArm, forearm, hand)
  const boneGrpBArr = new Float32Array(count * 4); // (neckHead, thigh, calf, foot)
  const limbCoordArr = new Float32Array(count * 4); // (tArm, outwardArm, tLeg, outwardLeg)
  const limbFwdArr = new Float32Array(count * 2); // (armFwd, legFwd)

  for (let i = 0; i < count; i++) {
    if (skinned) {
      skinned.getVertexPosition(i, _v);
    } else {
      _v.fromBufferAttribute(posAttr, i);
    }
    _v.applyMatrix4(meshToBody);
    bodyPosArr[i * 3] = _v.x;
    bodyPosArr[i * 3 + 1] = _v.y;
    bodyPosArr[i * 3 + 2] = _v.z;

    let wTorso = 0;
    let wNeck = 0;
    let wLArmU = 0;
    let wLArmF = 0;
    let wLHand = 0;
    let wRArmU = 0;
    let wRArmF = 0;
    let wRHand = 0;
    let wLThigh = 0;
    let wLCalf = 0;
    let wLFoot = 0;
    let wRThigh = 0;
    let wRCalf = 0;
    let wRFoot = 0;

    if (skinIndexAttr && skinWeightAttr && boneZones.length > 0) {
      for (let k = 0; k < 4; k++) {
        const w =
          k === 0
            ? skinWeightAttr.getX(i)
            : k === 1
              ? skinWeightAttr.getY(i)
              : k === 2
                ? skinWeightAttr.getZ(i)
                : skinWeightAttr.getW(i);
        if (w <= 0.0001) continue;
        const bi = Math.round(
          k === 0
            ? skinIndexAttr.getX(i)
            : k === 1
              ? skinIndexAttr.getY(i)
              : k === 2
                ? skinIndexAttr.getZ(i)
                : skinIndexAttr.getW(i),
        );
        const zone = boneZones[bi] ?? BoneZone.TORSO;
        switch (zone) {
          case BoneZone.TORSO: wTorso += w; break;
          case BoneZone.NECK_HEAD: wNeck += w; break;
          case BoneZone.L_UPPER_ARM: wLArmU += w; break;
          case BoneZone.L_FOREARM: wLArmF += w; break;
          case BoneZone.L_HAND: wLHand += w; break;
          case BoneZone.R_UPPER_ARM: wRArmU += w; break;
          case BoneZone.R_FOREARM: wRArmF += w; break;
          case BoneZone.R_HAND: wRHand += w; break;
          case BoneZone.L_THIGH: wLThigh += w; break;
          case BoneZone.L_CALF: wLCalf += w; break;
          case BoneZone.L_FOOT: wLFoot += w; break;
          case BoneZone.R_THIGH: wRThigh += w; break;
          case BoneZone.R_CALF: wRCalf += w; break;
          case BoneZone.R_FOOT: wRFoot += w; break;
        }
      }
    } else {
      wTorso = 1;
    }

    const wUpper = wLArmU + wRArmU;
    const wFore = wLArmF + wRArmF;
    const wHand = wLHand + wRHand;
    const wThigh = wLThigh + wRThigh;
    const wCalf = wLCalf + wRCalf;
    const wFoot = wLFoot + wRFoot;

    const total = wTorso + wUpper + wFore + wHand + wNeck + wThigh + wCalf + wFoot;
    const invTotal = total > 1e-4 ? 1 / total : 1;

    boneGrpAArr[i * 4] = wTorso * invTotal;
    boneGrpAArr[i * 4 + 1] = wUpper * invTotal;
    boneGrpAArr[i * 4 + 2] = wFore * invTotal;
    boneGrpAArr[i * 4 + 3] = wHand * invTotal;

    boneGrpBArr[i * 4] = wNeck * invTotal;
    boneGrpBArr[i * 4 + 1] = wThigh * invTotal;
    boneGrpBArr[i * 4 + 2] = wCalf * invTotal;
    boneGrpBArr[i * 4 + 3] = wFoot * invTotal;

    const isLeftArm = wLArmU + wLArmF + wLHand >= wRArmU + wRArmF + wRHand;
    const armSeg = isLeftArm
      ? projectToTwoSegments(_v, lUpper, lFore, lHand, lArmSideSign, landmarks.frontSign)
      : projectToTwoSegments(_v, rUpper, rFore, rHand, rArmSideSign, landmarks.frontSign);

    const isLeftLeg = wLThigh + wLCalf + wLFoot >= wRThigh + wRCalf + wRFoot;
    const legSeg = isLeftLeg
      ? projectToTwoSegments(_v, lThigh, lCalf, lFoot, lLegSideSign, landmarks.frontSign)
      : projectToTwoSegments(_v, rThigh, rCalf, rFoot, rLegSideSign, landmarks.frontSign);

    limbCoordArr[i * 4] = armSeg.t;
    limbCoordArr[i * 4 + 1] = armSeg.outward;
    limbCoordArr[i * 4 + 2] = legSeg.t;
    limbCoordArr[i * 4 + 3] = legSeg.outward;

    limbFwdArr[i * 2] = armSeg.fwd;
    limbFwdArr[i * 2 + 1] = legSeg.fwd;
  }

  geom.setAttribute('aBodyPos', new THREE.BufferAttribute(bodyPosArr, 3));
  geom.setAttribute('aBoneGrpA', new THREE.BufferAttribute(boneGrpAArr, 4));
  geom.setAttribute('aBoneGrpB', new THREE.BufferAttribute(boneGrpBArr, 4));
  geom.setAttribute('aLimbCoord', new THREE.BufferAttribute(limbCoordArr, 4));
  geom.setAttribute('aLimbFwd', new THREE.BufferAttribute(limbFwdArr, 2));
}

interface OutfitUniforms {
  uOutfitIndex: { value: number };
  uSkinColor: { value: THREE.Color };
  uNeckY: { value: number };
  uChestY: { value: number };
  uWaistY: { value: number };
  uHipsY: { value: number };
  uAnkleY: { value: number };
  uFrontSign: { value: number };
}

function attachOutfitShader(
  mat: THREE.MeshStandardMaterial,
  meta: AthleteDesignMeta,
  landmarks: RigLandmarks,
  skinColor: THREE.Color,
  uniforms: OutfitUniforms,
): void {
  mat.metalness = 0.0;
  mat.roughness = 0.82;
  mat.envMapIntensity = 0.28;
  mat.color.setHex(0xffffff);
  mat.customProgramCacheKey = () => `noub_outfit_sys_v6_${meta.gender}_${meta.id}`;

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uOutfitIndex = uniforms.uOutfitIndex;
    shader.uniforms.uSkinColor = uniforms.uSkinColor;
    shader.uniforms.uNeckY = uniforms.uNeckY;
    shader.uniforms.uChestY = uniforms.uChestY;
    shader.uniforms.uWaistY = uniforms.uWaistY;
    shader.uniforms.uHipsY = uniforms.uHipsY;
    shader.uniforms.uAnkleY = uniforms.uAnkleY;
    shader.uniforms.uFrontSign = uniforms.uFrontSign;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute vec3 aBodyPos;
        attribute vec4 aBoneGrpA;
        attribute vec4 aBoneGrpB;
        attribute vec4 aLimbCoord;
        attribute vec2 aLimbFwd;
        varying vec3 vBodyPos;
        varying vec4 vBoneGrpA;
        varying vec4 vBoneGrpB;
        varying vec4 vLimbCoord;
        varying vec2 vLimbFwd;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vBodyPos = aBodyPos;
        vBoneGrpA = aBoneGrpA;
        vBoneGrpB = aBoneGrpB;
        vLimbCoord = aLimbCoord;
        vLimbFwd = aLimbFwd;`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uOutfitIndex;
        uniform vec3 uSkinColor;
        uniform float uNeckY;
        uniform float uChestY;
        uniform float uWaistY;
        uniform float uHipsY;
        uniform float uAnkleY;
        uniform float uFrontSign;
        varying vec3 vBodyPos;
        varying vec4 vBoneGrpA;
        varying vec4 vBoneGrpB;
        varying vec4 vLimbCoord;
        varying vec2 vLimbFwd;
        float noubRoughnessOut;

        // Crisp low-cut athletic running sneaker (كوتشي رياضي):
        // thin rubber outsole, thick white cushioned midsole, breathable mesh upper, side accent & laces
        vec3 buildAthleticSneaker(
          vec3 upperCol,
          vec3 stripeCol,
          float y,
          float frontZ,
          float outLeg
        ) {
          float isOutsole = step(y, 0.008);
          float isMidsole = step(0.008, y) * step(y, 0.032);
          float isSock = smoothstep(0.072, 0.078, y);
          float laceZone = smoothstep(0.036, 0.044, y)
            * (1.0 - smoothstep(0.068, 0.074, y))
            * smoothstep(0.015, 0.045, frontZ)
            * smoothstep(0.032, 0.016, abs(fract(abs(vBodyPos.x) * 4.0) - 0.0))
            * (1.0 - smoothstep(0.45, 0.65, outLeg));
          float sideAccent = smoothstep(0.036, 0.044, y)
            * (1.0 - smoothstep(0.062, 0.068, y))
            * smoothstep(0.42, 0.66, outLeg)
            * smoothstep(-0.02, 0.03, frontZ);
          float laceBars = step(0.55, fract(frontZ * 42.0)) * smoothstep(0.035, 0.055, y) * step(y, 0.070) * smoothstep(0.01, 0.08, frontZ) * (1.0 - smoothstep(0.25, 0.55, outLeg));
          vec3 col = mix(upperCol, stripeCol, sideAccent);
          col = mix(col, vec3(0.95, 0.96, 0.98), clamp(laceZone * 0.45 + laceBars * 0.85, 0.0, 1.0));
          col = mix(col, vec3(0.94, 0.95, 0.97), isMidsole);
          col = mix(col, vec3(0.18, 0.20, 0.24), isOutsole);
          col = mix(col, vec3(0.92, 0.93, 0.96), isSock);
          return col;
        }`,
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        vec3 origCol = diffuseColor.rgb;
        float origLum = dot(origCol, vec3(0.299, 0.587, 0.114));
        // Subtle natural form shading that removes baked original shirt/jeans colors
        float softSkinForm = clamp(0.90 + (origLum - 0.44) * 0.22, 0.78, 1.08);
        float fabricFold = clamp(0.84 + (origLum - 0.42) * 0.34, 0.70, 1.12);
        vec3 skinTone = uSkinColor * softSkinForm;

        // Exact anatomical bone weights from Bip01 skeleton (zero cross-bleed!)
        float wTorso = vBoneGrpA.x;
        float wUpperArm = vBoneGrpA.y;
        float wForearm = vBoneGrpA.z;
        float wHand = vBoneGrpA.w;
        float wNeck = vBoneGrpB.x;
        float wThigh = vBoneGrpB.y;
        float wCalf = vBoneGrpB.z;
        float wFoot = vBoneGrpB.w;

        float wArm = wUpperArm + wForearm + wHand;
        float wLeg = wThigh + wCalf + wFoot;
        float tArm = vLimbCoord.x;
        float outArm = vLimbCoord.y;
        float tLeg = vLimbCoord.z;
        float outLeg = vLimbCoord.w;
        float armFwd = vLimbFwd.x;
        float legFwd = vLimbFwd.y;

        float frontZ = vBodyPos.z * uFrontSign;
        float isFront = smoothstep(-0.02, 0.04, frontZ);
        float isArmPixel = smoothstep(0.32, 0.62, wArm);
        float isLegPixel = smoothstep(0.34, 0.64, wLeg) * (1.0 - isArmPixel);
        float isTorsoPixel = clamp(1.0 - isArmPixel - isLegPixel, 0.0, 1.0);
        float isSneakerPixel = clamp(
          smoothstep(0.25, 0.56, wFoot) * step(vBodyPos.y, 0.115)
          + smoothstep(0.112, 0.088, vBodyPos.y) * isLegPixel,
          0.0,
          1.0
        );

        // Guaranteed bare hand/wrist/neck masks driven by true bone weights
        float strictHandMask = clamp(smoothstep(0.10, 0.34, wHand) + isArmPixel * smoothstep(0.84, 0.90, tArm), 0.0, 1.0);
        float strictNeckMask = smoothstep(0.16, 0.44, wNeck) * (1.0 - isArmPixel);

        // V-neck collar geometry for crisp neck-to-outfit separation
        float vDepth = clamp((uNeckY - vBodyPos.y) / 0.14, 0.0, 1.0);
        float vHalfWidth = (1.0 - vDepth) * 0.072;
        float insideVNeck = isTorsoPixel * isFront * step(abs(vBodyPos.x), vHalfWidth) * step(uNeckY - 0.135, vBodyPos.y);
        float vNeckBorder = isTorsoPixel * isFront
          * step(uNeckY - 0.155, vBodyPos.y)
          * smoothstep(vHalfWidth + 0.026, vHalfWidth + 0.016, abs(vBodyPos.x))
          * (1.0 - step(abs(vBodyPos.x), vHalfWidth));

        vec3 outCol = skinTone;
        float isSkinFinal = 1.0;
        noubRoughnessOut = 0.80;

        if (uOutfitIndex < 0.5) {
          // 0: KILL BILL YELLOW TRACKSUIT + classic yellow/white athletic sneakers
          vec3 suitY = vec3(0.95, 0.77, 0.06) * fabricFold;
          vec3 stripeB = vec3(0.055, 0.065, 0.085) * (0.85 + fabricFold * 0.15);
          float armSkin = strictHandMask;
          float neckSkin = clamp(max(strictNeckMask, insideVNeck * 0.45), 0.0, 1.0);
          isSkinFinal = clamp(max(armSkin, neckSkin), 0.0, 1.0);

          vec3 suitCol = suitY;
          float armCuff = isArmPixel * smoothstep(0.79, 0.815, tArm) * (1.0 - smoothstep(0.84, 0.865, tArm));
          float armStripe = isArmPixel * smoothstep(0.58, 0.78, outArm) * (1.0 - armSkin);
          float torsoSideStripe = isTorsoPixel * smoothstep(0.148, 0.178, abs(vBodyPos.x)) * step(vBodyPos.y, uChestY + 0.04);
          float chestZip = isTorsoPixel * isFront * smoothstep(0.0085, 0.004, abs(vBodyPos.x)) * step(uHipsY - 0.01, vBodyPos.y);
          float collarTrim = isTorsoPixel * smoothstep(uNeckY - 0.040, uNeckY - 0.018, vBodyPos.y) * step(abs(vBodyPos.x), 0.10) * (1.0 - strictNeckMask);
          float legStripe = isLegPixel * smoothstep(0.58, 0.80, outLeg) * (1.0 - isSneakerPixel);
          float waistSeam = isTorsoPixel * smoothstep(0.008, 0.003, abs(vBodyPos.y - uWaistY));

          float blk = clamp(max(max(armCuff, armStripe), max(max(torsoSideStripe * 0.30, chestZip), max(collarTrim, max(legStripe, waistSeam * 0.45)))), 0.0, 1.0);
          suitCol = mix(suitY, stripeB, blk);

          if (isSneakerPixel > 0.5) {
            outCol = buildAthleticSneaker(vec3(0.94, 0.76, 0.06), vec3(0.07, 0.08, 0.11), vBodyPos.y, frontZ, outLeg);
            isSkinFinal = 0.0;
            noubRoughnessOut = 0.78;
          } else {
            outCol = mix(suitCol, skinTone, isSkinFinal);
            noubRoughnessOut = mix(0.78, 0.80, isSkinFinal);
          }
        } else if (uOutfitIndex < 1.5) {
          // 1: BRUCE LEE GOLDEN JUMPSUIT + twin black stripes + gold/white runners
          vec3 suitY = vec3(0.94, 0.68, 0.03) * fabricFold;
          vec3 stripeB = vec3(0.05, 0.055, 0.065) * (0.86 + fabricFold * 0.14);
          float armSkin = strictHandMask;
          float neckSkin = strictNeckMask;
          isSkinFinal = clamp(max(armSkin, neckSkin), 0.0, 1.0);

          float twinArmBand = smoothstep(0.32, 0.58, outArm)
            * smoothstep(0.11, 0.18, abs(armFwd))
            * (1.0 - smoothstep(0.42, 0.54, abs(armFwd)));
          float armStripe = isArmPixel * twinArmBand * (1.0 - armSkin);
          float armCuff = isArmPixel * smoothstep(0.80, 0.82, tArm) * (1.0 - smoothstep(0.84, 0.86, tArm));

          float twinLegBand = smoothstep(0.32, 0.58, outLeg)
            * smoothstep(0.11, 0.18, abs(legFwd))
            * (1.0 - smoothstep(0.42, 0.54, abs(legFwd)));
          float legStripe = isLegPixel * twinLegBand * (1.0 - isSneakerPixel);

          float shoulderBridge = isTorsoPixel * smoothstep(0.115, 0.145, abs(vBodyPos.x)) * step(uChestY - 0.03, vBodyPos.y)
            * smoothstep(0.008, 0.015, abs(vBodyPos.z)) * (1.0 - smoothstep(0.042, 0.056, abs(vBodyPos.z)));
          float waistBand = isTorsoPixel * smoothstep(0.014, 0.006, abs(vBodyPos.y - uWaistY));
          float mandarinZip = isTorsoPixel * isFront * smoothstep(0.006, 0.002, abs(vBodyPos.x)) * step(uChestY + 0.01, vBodyPos.y);

          float blk = clamp(max(max(armStripe, armCuff), max(legStripe, max(shoulderBridge, max(waistBand, mandarinZip)))), 0.0, 1.0);
          vec3 suitCol = mix(suitY, stripeB, blk);

          if (isSneakerPixel > 0.5) {
            outCol = buildAthleticSneaker(vec3(0.92, 0.68, 0.04), vec3(0.08, 0.09, 0.12), vBodyPos.y, frontZ, outLeg);
            isSkinFinal = 0.0;
            noubRoughnessOut = 0.78;
          } else {
            outCol = mix(suitCol, skinTone, isSkinFinal);
            noubRoughnessOut = mix(0.76, 0.80, isSkinFinal);
          }
        } else if (uOutfitIndex < 2.5) {
          // 2: TAEKWONDO DOBOK (pure white cotton uniform, black belt, bare forearms, white training sneakers)
          vec3 dobokWhite = vec3(0.90, 0.92, 0.95) * fabricFold;
          vec3 beltBlack = vec3(0.06, 0.065, 0.075) * (0.88 + fabricFold * 0.12);

          float armSkin = clamp(smoothstep(0.10, 0.30, wHand) + isArmPixel * smoothstep(0.70, 0.75, tArm), 0.0, 1.0);
          float legSkin = isLegPixel * smoothstep(0.86, 0.90, tLeg) * (1.0 - isSneakerPixel);
          float neckSkin = clamp(max(strictNeckMask, insideVNeck), 0.0, 1.0);
          isSkinFinal = clamp(max(max(armSkin, legSkin), neckSkin), 0.0, 1.0);

          float beltBand = isTorsoPixel * smoothstep(0.030, 0.024, abs(vBodyPos.y - uWaistY));
          float beltKnot = isTorsoPixel * isFront * step(abs(vBodyPos.x), 0.034) * step(abs(vBodyPos.y - (uWaistY - 0.01)), 0.038);
          float tailSpan = clamp((uWaistY - 0.02 - vBodyPos.y) / 0.22, 0.0, 1.0);
          float tailL = step(vBodyPos.y, uWaistY - 0.015) * step(uWaistY - 0.24, vBodyPos.y)
            * smoothstep(0.020, 0.012, abs(vBodyPos.x - (0.018 + tailSpan * 0.055)));
          float tailR = step(vBodyPos.y, uWaistY - 0.015) * step(uWaistY - 0.24, vBodyPos.y)
            * smoothstep(0.020, 0.012, abs(vBodyPos.x + (0.018 + tailSpan * 0.055)));
          float beltTail = (isTorsoPixel + isLegPixel) * isFront * clamp(tailL + tailR, 0.0, 1.0);

          float sleeveHem = isArmPixel * smoothstep(0.675, 0.69, tArm) * (1.0 - smoothstep(0.70, 0.72, tArm));
          float pantHem = isLegPixel * smoothstep(0.84, 0.855, tLeg) * (1.0 - smoothstep(0.865, 0.88, tLeg));
          float blackMask = clamp(max(max(vNeckBorder, beltBand), max(max(beltKnot, beltTail), max(sleeveHem, pantHem) * 0.18)), 0.0, 1.0);

          if (isSneakerPixel > 0.5) {
            outCol = buildAthleticSneaker(vec3(0.92, 0.94, 0.96), vec3(0.10, 0.13, 0.18), vBodyPos.y, frontZ, outLeg);
            isSkinFinal = 0.0;
            noubRoughnessOut = 0.80;
          } else {
            vec3 suitCol = mix(dobokWhite, beltBlack, blackMask);
            outCol = mix(suitCol, skinTone, isSkinFinal * (1.0 - beltTail));
            noubRoughnessOut = mix(0.94, 0.80, isSkinFinal * (1.0 - beltTail));
          }
        } else if (uOutfitIndex < 3.5) {
          // 3: DIVER WETSUIT (matte navy neoprene, aqua seams, sporty water sneakers — no leather boots!)
          vec3 neoDark = vec3(0.07, 0.13, 0.19) * (0.82 + fabricFold * 0.26);
          vec3 neoPanel = vec3(0.12, 0.22, 0.32) * (0.84 + fabricFold * 0.22);
          vec3 neoPad = vec3(0.055, 0.075, 0.10) * (0.88 + fabricFold * 0.18);
          vec3 seamAqua = vec3(0.10, 0.78, 0.90);
          vec3 zipGold = vec3(0.92, 0.70, 0.08);

          float armSkin = strictHandMask;
          float neckSkin = strictNeckMask;
          isSkinFinal = clamp(max(armSkin, neckSkin), 0.0, 1.0);

          float sidePanel = isTorsoPixel * smoothstep(0.095, 0.115, abs(vBodyPos.x)) * step(vBodyPos.y, uChestY + 0.02);
          float aquaSeamTorso = isTorsoPixel * smoothstep(0.010, 0.004, abs(abs(vBodyPos.x) - 0.105)) * step(vBodyPos.y, uChestY + 0.02) * step(uHipsY - 0.02, vBodyPos.y);
          float aquaSeamArm = isArmPixel * smoothstep(0.76, 0.88, outArm) * (1.0 - armSkin);
          float aquaWristRing = isArmPixel * smoothstep(0.80, 0.818, tArm) * (1.0 - smoothstep(0.832, 0.85, tArm));
          float aquaSeamLeg = isLegPixel * smoothstep(0.78, 0.89, outLeg) * (1.0 - isSneakerPixel);
          float aquaCollarRing = isTorsoPixel * smoothstep(0.012, 0.004, abs(vBodyPos.y - (uNeckY - 0.045))) * step(abs(vBodyPos.x), 0.115);

          float elbowPad = isArmPixel * smoothstep(0.42, 0.46, tArm) * (1.0 - smoothstep(0.55, 0.59, tArm)) * smoothstep(0.25, 0.55, -armFwd);
          float kneePad = isLegPixel * smoothstep(0.43, 0.47, tLeg) * (1.0 - smoothstep(0.56, 0.60, tLeg)) * smoothstep(0.15, 0.45, legFwd);
          float chestZip = isTorsoPixel * isFront * smoothstep(0.007, 0.003, abs(vBodyPos.x)) * step(uHipsY + 0.05, vBodyPos.y) * step(vBodyPos.y, uNeckY - 0.05);

          vec3 suitCol = mix(neoDark, neoPanel, sidePanel);
          suitCol = mix(suitCol, neoPad, clamp(elbowPad + kneePad, 0.0, 1.0));
          float aquaMask = clamp(max(max(aquaSeamTorso, aquaSeamArm), max(aquaWristRing, max(aquaSeamLeg, aquaCollarRing))), 0.0, 1.0);
          suitCol = mix(suitCol, seamAqua, aquaMask);
          suitCol = mix(suitCol, zipGold, chestZip);

          if (isSneakerPixel > 0.5) {
            outCol = buildAthleticSneaker(vec3(0.10, 0.24, 0.36), seamAqua, vBodyPos.y, frontZ, outLeg);
            isSkinFinal = 0.0;
            noubRoughnessOut = 0.76;
          } else {
            outCol = mix(suitCol, skinTone, isSkinFinal);
            noubRoughnessOut = mix(0.58, 0.80, isSkinFinal);
          }
        } else {
          // 4: HUMAN SKIN FOUNDATION (الجلد البشري)
          // Pure matte natural human skin matching the face & fingers across arms, shoulders, legs & neck,
          // paired ONLY with soft matte cotton athletic tank top, heather cotton shorts & white running sneakers!
          vec3 cottonTank = vec3(0.84, 0.87, 0.90) * fabricFold;
          vec3 cottonShorts = vec3(0.28, 0.33, 0.39) * fabricFold;
          vec3 cottonTrim = vec3(0.58, 0.65, 0.72);

          // Rounded cotton sports tank top with narrow shoulder straps
          float scoopDepth = max(0.0, 1.0 - abs(vBodyPos.x) / 0.075);
          float topCutY = (uNeckY - 0.072) - scoopDepth * 0.055 * isFront;
          float strapWidth = smoothstep(0.135, 0.120, abs(vBodyPos.x)) * smoothstep(0.060, 0.078, abs(vBodyPos.x));
          float tankBody = isTorsoPixel
            * smoothstep(uWaistY + 0.004, uWaistY + 0.016, vBodyPos.y)
            * smoothstep(topCutY + 0.012, topCutY - 0.004, vBodyPos.y)
            * (1.0 - isArmPixel);
          float tankStraps = isTorsoPixel
            * step(topCutY - 0.01, vBodyPos.y)
            * smoothstep(uNeckY - 0.020, uNeckY - 0.034, vBodyPos.y)
            * strapWidth
            * (1.0 - isArmPixel);
          float tankMask = clamp(max(tankBody, tankStraps), 0.0, 1.0);

          // Soft mid-thigh cotton gym shorts (exposing knees, calves & ankles as natural human skin!)
          float shortsMask = clamp(
            (isTorsoPixel * smoothstep(uWaistY + 0.028, uWaistY + 0.014, vBodyPos.y)
            + isLegPixel * smoothstep(0.25, 0.22, tLeg)) * (1.0 - isArmPixel),
            0.0,
            1.0
          );

          if (isSneakerPixel > 0.5) {
            outCol = buildAthleticSneaker(vec3(0.90, 0.92, 0.95), vec3(0.25, 0.56, 0.78), vBodyPos.y, frontZ, outLeg);
            isSkinFinal = 0.0;
            noubRoughnessOut = 0.80;
          } else {
            float waistTrim = isTorsoPixel * smoothstep(0.009, 0.003, abs(vBodyPos.y - (uWaistY + 0.014)));
            vec3 shortsCol = mix(cottonShorts, cottonTrim, waistTrim * 0.55);
            vec3 col = mix(skinTone, cottonTank, tankMask);
            col = mix(col, shortsCol, shortsMask);
            float baseCover = clamp(max(tankMask, shortsMask), 0.0, 1.0);
            outCol = col;
            isSkinFinal = 1.0 - baseCover;
            noubRoughnessOut = mix(0.94, 0.80, isSkinFinal);
          }
        }

        diffuseColor.rgb = outCol;
        `,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        roughnessFactor = noubRoughnessOut;`,
      );
  };

  mat.needsUpdate = true;
}

/**
 * Applies switchable multi-outfit system across all female and male athletes
 * using exact skeletal bone weights for crisp, zero-bleed separation between
 * clothing and natural skin matching each athlete's real face.
 */
export function applyOutfitSystemToAthlete(
  modelRoot: THREE.Object3D,
  meta: AthleteDesignMeta,
  landmarks: RigLandmarks,
  initialOutfit: OutfitId,
  track: <T extends { dispose: () => void }>(res: T) => T,
): AthleteOutfitController {
  modelRoot.updateMatrixWorld(true);
  const skinColor = extractHeadSkinColor(modelRoot);
  let currentOutfit: OutfitId = initialOutfit;

  const uniforms: OutfitUniforms = {
    uOutfitIndex: { value: getOutfitMeta(initialOutfit).shaderIndex },
    uSkinColor: { value: skinColor },
    uNeckY: { value: landmarks.neckY },
    uChestY: { value: landmarks.chestY },
    uWaistY: { value: landmarks.waistY },
    uHipsY: { value: landmarks.hipsY },
    uAnkleY: { value: landmarks.ankleY },
    uFrontSign: { value: landmarks.frontSign },
  };

  modelRoot.traverse((child) => {
    if (!(child as THREE.Mesh).isMesh) return;
    const mesh = child as THREE.Mesh;
    stampAnatomicalAttributes(mesh, modelRoot, landmarks);

    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const clonedMats = mats.map((m) => {
      let cloned: THREE.Material;
      const isBasic =
        m.type === 'MeshBasicMaterial' ||
        (m instanceof THREE.MeshBasicMaterial && !(m instanceof THREE.MeshStandardMaterial));

      if (isBasic) {
        const bm = m as THREE.MeshBasicMaterial;
        cloned = new THREE.MeshStandardMaterial({
          name: bm.name,
          map: bm.map,
          color: 0xffffff,
          roughness: 0.60,
          metalness: 0.04,
          transparent: bm.transparent,
          opacity: bm.opacity,
          alphaTest: bm.alphaTest,
          side: bm.side,
        });
      } else {
        cloned = m.clone();
      }
      track(cloned);

      if (cloned instanceof THREE.MeshStandardMaterial) {
        const matName = (cloned.name || '').toLowerCase();
        if (matName.includes('opacity') || matName.includes('hair')) {
          cloned.alphaTest = 0.32;
          cloned.transparent = true;
          cloned.depthWrite = true;
          cloned.side = THREE.DoubleSide;
          cloned.roughness = 0.56;
          cloned.metalness = 0.02;
          cloned.envMapIntensity = 0.38;
        } else if (matName.includes('head')) {
          // Real photographic head, eyes, lips — keep crisp & natural
          cloned.roughness = Math.max(0.50, cloned.roughness || 0.54);
          cloned.metalness = 0.0;
          cloned.envMapIntensity = 0.45;
        } else {
          // Body mesh: attach anatomical zero-bleed multi-outfit shader
          attachOutfitShader(cloned, meta, landmarks, skinColor, uniforms);
        }
        cloned.needsUpdate = true;
      }

      return cloned;
    });

    mesh.material = Array.isArray(mesh.material) ? clonedMats : clonedMats[0];
  });

  return {
    setOutfit: (outfitId: OutfitId) => {
      if (currentOutfit === outfitId) return;
      currentOutfit = outfitId;
      uniforms.uOutfitIndex.value = getOutfitMeta(outfitId).shaderIndex;
    },
    getOutfit: () => currentOutfit,
  };
}
