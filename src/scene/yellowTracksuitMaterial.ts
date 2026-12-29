import * as THREE from 'three';
import { AthleteDesignMeta } from '../types/sports';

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

interface NativePaletteUniforms {
  uTopColor: { value: THREE.Color };
  uBottomColor: { value: THREE.Color };
  uShoeColor: { value: THREE.Color };
  uSkinColor: { value: THREE.Color };
  uTintStrength: { value: number };
  uWaistY: { value: number };
  uAnkleY: { value: number };
}

function attachNativeOutfitShader(
  mat: THREE.MeshStandardMaterial,
  meta: AthleteDesignMeta,
  uniforms: NativePaletteUniforms,
): void {
  mat.metalness = 0.0;
  mat.roughness = 0.80;
  mat.envMapIntensity = 0.34;
  mat.color.setHex(0xffffff);
  mat.customProgramCacheKey = () => `noub_native_outfit_v1_${meta.gender}_${meta.id}`;

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTopColor = uniforms.uTopColor;
    shader.uniforms.uBottomColor = uniforms.uBottomColor;
    shader.uniforms.uShoeColor = uniforms.uShoeColor;
    shader.uniforms.uSkinColor = uniforms.uSkinColor;
    shader.uniforms.uTintStrength = uniforms.uTintStrength;
    shader.uniforms.uWaistY = uniforms.uWaistY;
    shader.uniforms.uAnkleY = uniforms.uAnkleY;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute vec3 aBodyPos;
        attribute vec4 aBoneGrpA;
        attribute vec4 aBoneGrpB;
        attribute vec4 aLimbCoord;
        varying vec3 vBodyPos;
        varying vec4 vBoneGrpA;
        varying vec4 vBoneGrpB;
        varying vec4 vLimbCoord;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vBodyPos = aBodyPos;
        vBoneGrpA = aBoneGrpA;
        vBoneGrpB = aBoneGrpB;
        vLimbCoord = aLimbCoord;`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uTopColor;
        uniform vec3 uBottomColor;
        uniform vec3 uShoeColor;
        uniform vec3 uSkinColor;
        uniform float uTintStrength;
        uniform float uWaistY;
        uniform float uAnkleY;
        varying vec3 vBodyPos;
        varying vec4 vBoneGrpA;
        varying vec4 vBoneGrpB;
        varying vec4 vLimbCoord;

        float colorHueMatchSkin(vec3 col, vec3 skinRef) {
          float lum = dot(col, vec3(0.299, 0.587, 0.114));
          if (lum < 0.15 || lum > 0.90) return 0.0;
          vec3 nCol = col / max(0.001, length(col));
          vec3 nSkin = skinRef / max(0.001, length(skinRef));
          float dirSim = dot(nCol, nSkin);
          float warmRatio = step(col.b * 1.09, col.r) * step(col.g * 0.99, col.r) * step(col.b * 0.92, col.g);
          float cMax = max(col.r, max(col.g, col.b));
          float cMin = min(col.r, min(col.g, col.b));
          float sat = (cMax - cMin) / max(0.001, cMax);
          float skinSatBand = smoothstep(0.10, 0.18, sat) * (1.0 - smoothstep(0.54, 0.70, sat));
          return smoothstep(0.955, 0.988, dirSim) * warmRatio * skinSatBand;
        }`,
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        vec3 origCol = diffuseColor.rgb;
        float origLum = dot(origCol, vec3(0.299, 0.587, 0.114));

        float wTorso = vBoneGrpA.x;
        float wUpperArm = vBoneGrpA.y;
        float wForearm = vBoneGrpA.z;
        float wHand = vBoneGrpA.w;
        float wNeck = vBoneGrpB.x;
        float wThigh = vBoneGrpB.y;
        float wCalf = vBoneGrpB.z;
        float wFoot = vBoneGrpB.w;
        float tArm = vLimbCoord.x;

        float wArm = wUpperArm + wForearm + wHand;
        float wLeg = wThigh + wCalf + wFoot;

        // Detect exposed skin pixels from the original photographic texture + anatomical safety zones
        float texSkin = colorHueMatchSkin(origCol, uSkinColor);
        float handSafety = smoothstep(0.18, 0.45, wHand) + smoothstep(0.86, 0.93, tArm) * smoothstep(0.3, 0.6, wArm);
        float neckSafety = smoothstep(0.18, 0.46, wNeck);
        float isSkin = clamp(max(texSkin, max(handSafety, neckSafety * texSkin)), 0.0, 1.0);

        // Preserve each athlete's original folds, collars, skirts, seams & fabric texture detail
        float shading = mix(0.58, 1.18, clamp(pow(max(0.0, origLum), 0.72) * 1.15, 0.0, 1.0));

        float isShoe = smoothstep(0.32, 0.62, wFoot) * (1.0 - smoothstep(uAnkleY + 0.012, uAnkleY + 0.042, vBodyPos.y));
        float isBottomZone = clamp(
          smoothstep(uWaistY + 0.025, uWaistY - 0.025, vBodyPos.y) * smoothstep(0.25, 0.55, wTorso + wLeg) +
          smoothstep(0.35, 0.65, wThigh + wCalf),
          0.0,
          1.0
        ) * (1.0 - isShoe);
        float isTopZone = clamp(1.0 - isBottomZone - isShoe, 0.0, 1.0);

        vec3 targetTint = uTopColor * isTopZone + uBottomColor * isBottomZone + uShoeColor * isShoe;
        vec3 styledGarment = mix(origCol, targetTint * shading, uTintStrength);

        diffuseColor.rgb = mix(styledGarment, origCol, isSkin);
        `,
      );
  };

  mat.needsUpdate = true;
}

/**
 * Preserves each athlete's own original built-in outfit mesh & fabric details
 * while applying varied, harmonious natural clothing colors without altering skin, face, or hair.
 */
export function applyNativeOutfitStyleToAthlete(
  modelRoot: THREE.Object3D,
  meta: AthleteDesignMeta,
  landmarks: RigLandmarks,
  track: <T extends { dispose: () => void }>(res: T) => T,
): void {
  modelRoot.updateMatrixWorld(true);
  const skinColor = extractHeadSkinColor(modelRoot);

  const uniforms: NativePaletteUniforms = {
    uTopColor: { value: new THREE.Color(meta.topColorHex) },
    uBottomColor: { value: new THREE.Color(meta.bottomColorHex) },
    uShoeColor: { value: new THREE.Color(meta.shoeColorHex) },
    uSkinColor: { value: skinColor },
    uTintStrength: { value: meta.tintStrength },
    uWaistY: { value: landmarks.waistY },
    uAnkleY: { value: landmarks.ankleY },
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
          roughness: 0.65,
          metalness: 0.02,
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
          cloned.roughness = Math.max(0.50, cloned.roughness || 0.54);
          cloned.metalness = 0.0;
          cloned.envMapIntensity = 0.45;
        } else {
          attachNativeOutfitShader(cloned, meta, uniforms);
        }
        cloned.needsUpdate = true;
      }

      return cloned;
    });

    mesh.material = Array.isArray(mesh.material) ? clonedMats : clonedMats[0];
  });
}
