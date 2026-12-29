/**
 * Independent removable clothing shell builder + optional procedural
 * muscle-fiber striation texture generator for the isolated anatomy prototype.
 *
 * IMPORTANT:
 * - The unclothed `skin` mesh is NEVER modified or baked.
 * - Removable clothing is extracted as a separate `THREE.Group` by copying
 *   torso/pelvis/upper-thigh triangles from the real skin surface (bounded by
 *   the actual ribcage/pelvis skeleton extents so arms are excluded) and
 *   offsetting vertices outward along their real surface normals by ~8–9 mm.
 * - Visible muscle striations produced by `createProceduralFiberMaps()` are
 *   strictly procedural visual textures (NOT 3D myofiber geometry).
 */

import * as THREE from 'three';
import { AnatomySex } from './layerRules';

export interface ClothingFitBounds {
  skinBox: THREE.Box3;
  ribsBox?: THREE.Box3;
  pelvisBox?: THREE.Box3;
  femurBox?: THREE.Box3;
  clavicleBox?: THREE.Box3;
  forearmMinAbsX?: number;
}

interface ShellFilterOptions {
  minY: number;
  maxY: number;
  maxAbsX: number;
  offsetM: number;
  colorHex: number;
  trimColorHex: number;
  name: string;
}

interface ClipVertex {
  p: THREE.Vector3;
  n: THREE.Vector3;
}

function clipPolyAgainstY(poly: ClipVertex[], yPlane: number, keepAbove: boolean): ClipVertex[] {
  if (poly.length === 0) return [];
  const out: ClipVertex[] = [];
  const inside = (v: ClipVertex) => (keepAbove ? v.p.y >= yPlane : v.p.y <= yPlane);
  for (let i = 0; i < poly.length; i++) {
    const cur = poly[i];
    const prev = poly[(i + poly.length - 1) % poly.length];
    const curIn = inside(cur);
    const prevIn = inside(prev);
    if (curIn !== prevIn) {
      const denom = cur.p.y - prev.p.y;
      const t = Math.abs(denom) > 1e-6 ? (yPlane - prev.p.y) / denom : 0.5;
      out.push({
        p: new THREE.Vector3().lerpVectors(prev.p, cur.p, t),
        n: new THREE.Vector3().lerpVectors(prev.n, cur.n, t).normalize(),
      });
    }
    if (curIn) out.push(cur);
  }
  return out;
}

function buildOffsetSkinShell(
  skinMesh: THREE.Mesh,
  opts: ShellFilterOptions,
): THREE.Mesh | null {
  const sourceGeom = skinMesh.geometry;
  const posAttr = sourceGeom.getAttribute('position');
  if (!posAttr) return null;

  skinMesh.updateWorldMatrix(true, false);
  const worldMat = skinMesh.matrixWorld;
  const normalMat = new THREE.Matrix3().getNormalMatrix(worldMat);

  if (!sourceGeom.getAttribute('normal')) {
    sourceGeom.computeVertexNormals();
  }
  const srcNorm = sourceGeom.getAttribute('normal');
  const srcIndex = sourceGeom.index;

  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vC = new THREE.Vector3();
  const nA = new THREE.Vector3();
  const nB = new THREE.Vector3();
  const nC = new THREE.Vector3();

  const outPositions: number[] = [];
  const outNormals: number[] = [];

  const triCount = srcIndex ? Math.floor(srcIndex.count / 3) : Math.floor(posAttr.count / 3);
  const getIdx = (k: number) => (srcIndex ? srcIndex.getX(k) : k);

  for (let t = 0; t < triCount; t++) {
    const i0 = getIdx(t * 3);
    const i1 = getIdx(t * 3 + 1);
    const i2 = getIdx(t * 3 + 2);

    vA.fromBufferAttribute(posAttr, i0).applyMatrix4(worldMat);
    vB.fromBufferAttribute(posAttr, i1).applyMatrix4(worldMat);
    vC.fromBufferAttribute(posAttr, i2).applyMatrix4(worldMat);

    // Quick vertical reject before clipping
    if (Math.max(vA.y, vB.y, vC.y) < opts.minY || Math.min(vA.y, vB.y, vC.y) > opts.maxY) continue;

    // Exclude hanging arms/wrists strictly by horizontal trunk envelope
    const maxVertexAbsX = Math.max(Math.abs(vA.x), Math.abs(vB.x), Math.abs(vC.x));
    if (maxVertexAbsX > opts.maxAbsX) continue;

    if (srcNorm) {
      nA.fromBufferAttribute(srcNorm, i0).applyMatrix3(normalMat).normalize();
      nB.fromBufferAttribute(srcNorm, i1).applyMatrix3(normalMat).normalize();
      nC.fromBufferAttribute(srcNorm, i2).applyMatrix3(normalMat).normalize();
    } else {
      nA.copy(vB).sub(vA).cross(vC.clone().sub(vA)).normalize();
      nB.copy(nA);
      nC.copy(nA);
    }

    // Offset outward along real skin surface normals first, then clip cleanly at horizontal hems
    const triPoly: ClipVertex[] = [
      { p: vA.clone().addScaledVector(nA, opts.offsetM), n: nA.clone() },
      { p: vB.clone().addScaledVector(nB, opts.offsetM), n: nB.clone() },
      { p: vC.clone().addScaledVector(nC, opts.offsetM), n: nC.clone() },
    ];
    let clipped = clipPolyAgainstY(triPoly, opts.minY, true);
    clipped = clipPolyAgainstY(clipped, opts.maxY, false);
    if (clipped.length < 3) continue;

    for (let k = 1; k < clipped.length - 1; k++) {
      const p0 = clipped[0];
      const p1 = clipped[k];
      const p2 = clipped[k + 1];
      outPositions.push(p0.p.x, p0.p.y, p0.p.z, p1.p.x, p1.p.y, p1.p.z, p2.p.x, p2.p.y, p2.p.z);
      outNormals.push(p0.n.x, p0.n.y, p0.n.z, p1.n.x, p1.n.y, p1.n.z, p2.n.x, p2.n.y, p2.n.z);
    }
  }

  if (outPositions.length === 0) return null;

  const shellGeom = new THREE.BufferGeometry();
  shellGeom.setAttribute('position', new THREE.Float32BufferAttribute(outPositions, 3));
  shellGeom.setAttribute('normal', new THREE.Float32BufferAttribute(outNormals, 3));
  shellGeom.computeBoundingSphere();
  shellGeom.computeBoundingBox();

  const fabricMat = new THREE.MeshStandardMaterial({
    color: opts.colorHex,
    roughness: 0.78,
    metalness: 0.04,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const mesh = new THREE.Mesh(shellGeom, fabricMat);
  mesh.name = opts.name;
  mesh.userData = {
    isClothingShell: true,
    provenance: 'derived_shell',
    offsetM: opts.offsetM,
  };
  return mesh;
}

/**
 * Generates an independent removable athletic outfit (`THREE.Group`) fitted to
 * the exact loaded unclothed skin surface for male or female reference bodies.
 */
export function buildRemovableClothingLayer(
  skinMesh: THREE.Mesh,
  bounds: ClothingFitBounds,
  sex: AnatomySex,
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'clothing';

  const skinH = bounds.skinBox.max.y - bounds.skinBox.min.y;
  const skinMinY = bounds.skinBox.min.y;

  const ribHalfW = bounds.ribsBox
    ? Math.max(Math.abs(bounds.ribsBox.min.x), Math.abs(bounds.ribsBox.max.x))
    : skinH * 0.088;
  const pelvisHalfW = bounds.pelvisBox
    ? Math.max(Math.abs(bounds.pelvisBox.min.x), Math.abs(bounds.pelvisBox.max.x))
    : skinH * 0.085;
  const armGuard = bounds.forearmMinAbsX
    ? bounds.forearmMinAbsX - 0.004
    : Infinity;

  // Vertical anatomical garment bands derived from actual skeleton landmarks
  const pelvisTopY = bounds.pelvisBox
    ? bounds.pelvisBox.max.y - 0.008
    : skinMinY + skinH * 0.59;
  const chestTopY = bounds.clavicleBox
    ? bounds.clavicleBox.min.y - 0.015
    : skinMinY + skinH * 0.815;
  const shortsBottomY = bounds.femurBox
    ? THREE.MathUtils.lerp(bounds.femurBox.min.y, bounds.femurBox.max.y, 0.52)
    : skinMinY + skinH * 0.37;

  // Keep trunk clothing strictly narrower than inner forearm surface so arms stay bare
  const topMinY =
    sex === 'female'
      ? THREE.MathUtils.lerp(pelvisTopY, chestTopY, 0.38)
      : pelvisTopY - 0.012;
  const topMaxY = sex === 'female' ? chestTopY - 0.015 : chestTopY + 0.005;
  const topHalfW = Math.min(ribHalfW + (sex === 'female' ? 0.025 : 0.036), armGuard);

  const topMesh = buildOffsetSkinShell(skinMesh, {
    minY: topMinY,
    maxY: topMaxY,
    maxAbsX: topHalfW,
    offsetM: 0.0085,
    colorHex: sex === 'female' ? 0x0f766e : 0x1e3a8a,
    trimColorHex: 0xfacc15,
    name: sex === 'female' ? 'clothing_sports_top' : 'clothing_athletic_tank',
  });
  if (topMesh) group.add(topMesh);

  const shortsHalfW = Math.min(pelvisHalfW + (sex === 'female' ? 0.022 : 0.032), armGuard);
  const shortsMesh = buildOffsetSkinShell(skinMesh, {
    minY: shortsBottomY,
    maxY: pelvisTopY + 0.018,
    maxAbsX: shortsHalfW,
    offsetM: 0.0095,
    colorHex: 0x1e293b,
    trimColorHex: 0xfacc15,
    name: 'clothing_training_shorts',
  });
  if (shortsMesh) group.add(shortsMesh);

  return group;
}

export interface ProceduralFiberMaps {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  dispose: () => void;
}

/**
 * Generates subtle directional striation textures representing muscle-fiber
 * visual direction ONLY (procedural 2D texture — NOT 3D fiber geometry).
 */
export function createProceduralFiberMaps(): ProceduralFiberMaps {
  const size = 256;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  cCtx.fillStyle = '#d8d0ce';
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  for (let x = 0; x < size; x++) {
    const wave =
      Math.sin((x / size) * Math.PI * 2 * 18) * 0.55 +
      Math.sin((x / size) * Math.PI * 2 * 41 + 0.9) * 0.3 +
      Math.sin((x / size) * Math.PI * 2 * 7) * 0.15;
    const shade = Math.round(196 + wave * 42);
    const tintR = Math.min(255, shade + 12);
    const tintG = Math.max(0, shade - 18);
    const tintB = Math.max(0, shade - 22);
    cCtx.fillStyle = `rgb(${tintR},${tintG},${tintB})`;
    cCtx.fillRect(x, 0, 1, size);

    const bShade = Math.round(128 + wave * 90);
    bCtx.fillStyle = `rgb(${bShade},${bShade},${bShade})`;
    bCtx.fillRect(x, 0, 1, size);
  }

  // Slight organic cross-band variation so fibers read cleanly from distance
  for (let y = 0; y < size; y += 4) {
    const alpha = 0.04 + 0.03 * Math.sin(y * 0.23);
    cCtx.fillStyle = `rgba(90, 20, 18, ${alpha})`;
    cCtx.fillRect(0, y, size, 2);
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3, 2);
  map.colorSpace = THREE.SRGBColorSpace;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(3, 2);

  return {
    map,
    bumpMap,
    dispose: () => {
      map.dispose();
      bumpMap.dispose();
    },
  };
}

export function disposeGroupResources(group: THREE.Group): void {
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry.dispose();
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) m.dispose();
    }
  });
}
