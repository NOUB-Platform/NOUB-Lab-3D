import * as THREE from 'three';
import { AthleteRigFamily, GenderGroup, WorkoutId, WorkoutStatus } from '../types/sports';
import { buildWorkoutChoreography, WORKOUT_STATION } from './workoutChoreography';
import { BONE_INDEX, BoneName } from './humanSkeletonRig';

type MixamoRigMap = Partial<Record<BoneName, THREE.Bone>>;

const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vC = new THREE.Vector3();
const _vDir = new THREE.Vector3();
const _vTarget = new THREE.Vector3();
const _p0 = new THREE.Vector3();
const _p1 = new THREE.Vector3();
const _vDeltaLocal = new THREE.Vector3();
const _qDeltaWorld = new THREE.Quaternion();
const _qParentWorld = new THREE.Quaternion();
const _qParentInv = new THREE.Quaternion();
const _qChildWorld = new THREE.Quaternion();
const _qGrip = new THREE.Quaternion();
const _xAxis = new THREE.Vector3(1, 0, 0);
const _matInv = new THREE.Matrix4();
const _hipsWorld = new THREE.Vector3();

function findRigBone(root: THREE.Object3D, name: BoneName): THREE.Bone | undefined {
  const candidatesByBone: Record<BoneName, string[]> = {
    Hips: ['mixamorigHips', 'mixamorig:Hips', 'Hips', 'Bip01_Pelvis', 'Bip01 Pelvis'],
    Spine: ['mixamorigSpine', 'mixamorig:Spine', 'Spine', 'Bip01_Spine', 'Bip01 Spine'],
    Chest: [
      'mixamorigSpine2',
      'mixamorig:Spine2',
      'Spine2',
      'Bip01_Spine2',
      'Bip01 Spine2',
      'mixamorigSpine1',
      'mixamorig:Spine1',
      'Spine1',
      'Bip01_Spine1',
      'Bip01 Spine1',
      'Chest',
    ],
    Neck: ['mixamorigNeck', 'mixamorig:Neck', 'Neck', 'Bip01_Neck', 'Bip01 Neck'],
    Head: ['mixamorigHead', 'mixamorig:Head', 'Head', 'Bip01_Head', 'Bip01 Head'],
    LeftShoulder: [
      'mixamorigLeftArm',
      'mixamorig:LeftArm',
      'LeftArm',
      'Bip01_L_UpperArm',
      'Bip01 L UpperArm',
      'mixamorigLeftShoulder',
      'LeftShoulder',
    ],
    LeftForeArm: [
      'mixamorigLeftForeArm',
      'mixamorig:LeftForeArm',
      'LeftForeArm',
      'Bip01_L_Forearm',
      'Bip01 L Forearm',
    ],
    LeftHand: [
      'mixamorigLeftHand',
      'mixamorig:LeftHand',
      'LeftHand',
      'Bip01_L_Hand',
      'Bip01 L Hand',
    ],
    LeftHandTip: [
      'mixamorigLeftHandIndex1',
      'mixamorig:LeftHandIndex1',
      'LeftHandIndex1',
      'Bip01_L_Finger2',
      'Bip01 L Finger2',
      'mixamorigLeftHand',
      'mixamorig:LeftHand',
      'LeftHand',
      'Bip01_L_Hand',
      'Bip01 L Hand',
    ],
    RightShoulder: [
      'mixamorigRightArm',
      'mixamorig:RightArm',
      'RightArm',
      'Bip01_R_UpperArm',
      'Bip01 R UpperArm',
      'mixamorigRightShoulder',
      'RightShoulder',
    ],
    RightForeArm: [
      'mixamorigRightForeArm',
      'mixamorig:RightForeArm',
      'RightForeArm',
      'Bip01_R_Forearm',
      'Bip01 R Forearm',
    ],
    RightHand: [
      'mixamorigRightHand',
      'mixamorig:RightHand',
      'RightHand',
      'Bip01_R_Hand',
      'Bip01 R Hand',
    ],
    RightHandTip: [
      'mixamorigRightHandIndex1',
      'mixamorig:RightHandIndex1',
      'RightHandIndex1',
      'Bip01_R_Finger2',
      'Bip01 R Finger2',
      'mixamorigRightHand',
      'mixamorig:RightHand',
      'RightHand',
      'Bip01_R_Hand',
      'Bip01 R Hand',
    ],
    LeftUpLeg: [
      'mixamorigLeftUpLeg',
      'mixamorig:LeftUpLeg',
      'LeftUpLeg',
      'Bip01_L_Thigh',
      'Bip01 L Thigh',
    ],
    LeftLeg: [
      'mixamorigLeftLeg',
      'mixamorig:LeftLeg',
      'LeftLeg',
      'Bip01_L_Calf',
      'Bip01 L Calf',
    ],
    LeftFoot: [
      'mixamorigLeftFoot',
      'mixamorig:LeftFoot',
      'LeftFoot',
      'Bip01_L_Foot',
      'Bip01 L Foot',
    ],
    LeftToeBase: [
      'mixamorigLeftToeBase',
      'mixamorig:LeftToeBase',
      'LeftToeBase',
      'Bip01_L_Toe0',
      'Bip01 L Toe0',
      'Bip01_L_Foot',
      'Bip01 L Foot',
    ],
    RightUpLeg: [
      'mixamorigRightUpLeg',
      'mixamorig:RightUpLeg',
      'RightUpLeg',
      'Bip01_R_Thigh',
      'Bip01 R Thigh',
    ],
    RightLeg: [
      'mixamorigRightLeg',
      'mixamorig:RightLeg',
      'RightLeg',
      'Bip01_R_Calf',
      'Bip01 R Calf',
    ],
    RightFoot: [
      'mixamorigRightFoot',
      'mixamorig:RightFoot',
      'RightFoot',
      'Bip01_R_Foot',
      'Bip01 R Foot',
    ],
    RightToeBase: [
      'mixamorigRightToeBase',
      'mixamorig:RightToeBase',
      'RightToeBase',
      'Bip01_R_Toe0',
      'Bip01 R Toe0',
      'Bip01_R_Foot',
      'Bip01 R Foot',
    ],
  };

  for (const c of candidatesByBone[name] ?? [name]) {
    const obj = root.getObjectByName(c);
    if (obj && (obj as THREE.Bone).isBone) return obj as THREE.Bone;
  }
  return undefined;
}

export interface MixamoWorkoutPlayer {
  propsGroup: THREE.Group;
  update: (
    dt: number,
    elapsed: number,
    workoutId: WorkoutId | null,
    playing: boolean,
    version: number,
    phaseOffset: number,
    targetReps?: number,
    targetSets?: number,
  ) => {
    status: WorkoutStatus;
    followZ: number;
  };
  dispose: () => void;
}

/**
 * Animates every loaded female/male athlete rig:
 * - Correctly converts proxy root displacement from model space into Bip01's rotated local parent
 *   space so ALL 20 athletes walk 3 crisp steps STRAIGHT FORWARD (never sideways!)
 * - Uses analytical 2-bone arm IK right during pickup & putdown so both palms physically lock
 *   onto the resting barbell shaft / dumbbell handles before lifting (zero floating/teleporting!)
 * - Supports dynamic rep counts (1..20) and sets (1..5) driven by voice commands or HUD steppers.
 */
export function createMixamoWorkoutPlayer(
  modelRoot: THREE.Object3D,
  family: AthleteRigFamily,
  gender: GenderGroup,
  clips: THREE.AnimationClip[],
  track: <T extends { dispose: () => void }>(res: T) => T,
): MixamoWorkoutPlayer {
  const propRigBones: MixamoRigMap = {};
  const restQuats = new Map<BoneName, THREE.Quaternion>();
  const restWorldQuats = new Map<BoneName, THREE.Quaternion>();
  const boneRestAimDir = new Map<BoneName, THREE.Vector3>();

  // Finger bones for realistic closed-fist bar/dumbbell gripping
  interface FingerBoneEntry {
    bone: THREE.Bone;
    restQ: THREE.Quaternion;
    isThumb: boolean;
    side: 'L' | 'R';
  }
  const fingerBones: FingerBoneEntry[] = [];

  modelRoot.updateMatrixWorld(true);

  for (const key of Object.keys(BONE_INDEX) as BoneName[]) {
    const b = findRigBone(modelRoot, key);
    if (b) {
      propRigBones[key] = b;
      restQuats.set(key, b.quaternion.clone());
      const wq = new THREE.Quaternion();
      b.getWorldQuaternion(wq);
      restWorldQuats.set(key, wq);
    }
  }

  modelRoot.traverse((obj) => {
    if (!(obj as THREE.Bone).isBone) return;
    const n = obj.name || '';
    const m = /^Bip01\s+([LR])\s+Finger([0-4])([12]?)$/.exec(n);
    if (m) {
      fingerBones.push({
        bone: obj as THREE.Bone,
        restQ: obj.quaternion.clone(),
        isThumb: m[2] === '0',
        side: m[1] as 'L' | 'R',
      });
    }
  });

  const recordAim = (boneKey: BoneName, childKey: BoneName) => {
    const b = propRigBones[boneKey];
    const c = propRigBones[childKey];
    if (!b || !c) return;
    _vA.setFromMatrixPosition(b.matrixWorld);
    _vB.setFromMatrixPosition(c.matrixWorld);
    _vDir.copy(_vB).sub(_vA);
    if (_vDir.lengthSq() > 1e-6) {
      boneRestAimDir.set(boneKey, _vDir.clone().normalize());
    }
  };
  recordAim('LeftShoulder', 'LeftForeArm');
  recordAim('RightShoulder', 'RightForeArm');
  recordAim('LeftForeArm', 'LeftHand');
  recordAim('RightForeArm', 'RightHand');

  const idleClip =
    clips.find((c) => c.name.toLowerCase() === 'idle') ||
    clips[0] ||
    null;
  const idleMixer = idleClip ? new THREE.AnimationMixer(modelRoot) : null;
  const idleAction = idleMixer && idleClip ? idleMixer.clipAction(idleClip) : null;
  if (idleAction) {
    idleAction.play();
  }

  // Build synthetic rig proxy in modelRoot-aligned world space (feet at y = 0, facing +Z)
  const proxyJoints: Record<BoneName, THREE.Vector3> = {} as Record<BoneName, THREE.Vector3>;
  const proxyBones: Record<BoneName, THREE.Bone> = {} as Record<BoneName, THREE.Bone>;
  const proxyBoneList: THREE.Bone[] = [];

  for (const name of Object.keys(BONE_INDEX) as BoneName[]) {
    const pb = new THREE.Bone();
    pb.name = name;
    proxyBones[name] = pb;
    proxyBoneList.push(pb);

    const real = propRigBones[name];
    if (real) {
      const wp = new THREE.Vector3().setFromMatrixPosition(real.matrixWorld);
      modelRoot.worldToLocal(wp);
      proxyJoints[name] = wp;
    } else {
      proxyJoints[name] = new THREE.Vector3(0, 1.0, 0);
    }
  }

  const parentPairs: Array<[BoneName, BoneName]> = [
    ['Spine', 'Hips'],
    ['Chest', 'Spine'],
    ['Neck', 'Chest'],
    ['Head', 'Neck'],
    ['LeftShoulder', 'Chest'],
    ['LeftForeArm', 'LeftShoulder'],
    ['LeftHand', 'LeftForeArm'],
    ['LeftHandTip', 'LeftHand'],
    ['RightShoulder', 'Chest'],
    ['RightForeArm', 'RightShoulder'],
    ['RightHand', 'RightForeArm'],
    ['RightHandTip', 'RightHand'],
    ['LeftUpLeg', 'Hips'],
    ['LeftLeg', 'LeftUpLeg'],
    ['LeftFoot', 'LeftLeg'],
    ['LeftToeBase', 'LeftFoot'],
    ['RightUpLeg', 'Hips'],
    ['RightLeg', 'RightUpLeg'],
    ['RightFoot', 'RightLeg'],
    ['RightToeBase', 'RightFoot'],
  ];
  for (const [child, parent] of parentPairs) {
    proxyBones[parent].add(proxyBones[child]);
    proxyBones[child].position.copy(proxyJoints[child]).sub(proxyJoints[parent]);
  }
  proxyBones.Hips.position.copy(proxyJoints.Hips);

  const proxyGroup = new THREE.Group();
  proxyGroup.add(proxyBones.Hips);
  proxyGroup.updateMatrixWorld(true);

  const proxySkeleton = new THREE.Skeleton(proxyBoneList);
  const proxyRig = {
    rootBone: proxyBones.Hips,
    bones: proxyBoneList,
    byName: proxyBones,
    skeleton: proxySkeleton,
    joints: proxyJoints,
    restHipsPos: proxyJoints.Hips.clone(),
    isFemale: gender === 'female',
  };

  const choreo = buildWorkoutChoreography(proxyRig, 0, track);
  proxyGroup.add(choreo.propsGroup);
  proxyGroup.visible = true;

  const hipsBone = propRigBones.Hips;
  const hipsRestPos = hipsBone ? hipsBone.position.clone() : new THREE.Vector3(0, 0, 0);

  let wasInWorkout = false;

  const restoreRestPose = () => {
    for (const [key, q] of restQuats.entries()) {
      const b = propRigBones[key];
      if (b) b.quaternion.copy(q);
    }
    for (const fb of fingerBones) {
      fb.bone.quaternion.copy(fb.restQ);
    }
    if (hipsBone) hipsBone.position.copy(hipsRestPos);
    modelRoot.updateMatrixWorld(true);
  };

  const _fingerRotQ = new THREE.Quaternion();
  const _fingerEuler = new THREE.Euler(0, 0, 0, 'XYZ');
  const applyGripFist = (gripAmount: number) => {
    const g = Math.max(0, Math.min(1, gripAmount));
    for (const fb of fingerBones) {
      fb.bone.quaternion.copy(fb.restQ);
      if (g <= 0.01) continue;
      if (fb.isThumb) {
        _fingerEuler.set(0.32 * g * (fb.side === 'L' ? 1 : -1), 0.18 * g * (fb.side === 'L' ? -1 : 1), 0.65 * g);
      } else {
        _fingerEuler.set(0, 0, 1.05 * g);
      }
      _fingerRotQ.setFromEuler(_fingerEuler);
      fb.bone.quaternion.multiply(_fingerRotQ);
    }
  };

  const _palmTipTmp = new THREE.Vector3();
  const _palmYAxis = new THREE.Vector3();
  const getPalmGripPointWorld = (
    handKey: 'LeftHand' | 'RightHand',
    tipKey: 'LeftHandTip' | 'RightHandTip',
    out: THREE.Vector3,
  ) => {
    const hand = propRigBones[handKey];
    const tip = propRigBones[tipKey];
    if (!hand) return;
    hand.getWorldPosition(out);
    if (tip && tip !== hand) {
      tip.getWorldPosition(_palmTipTmp);
      // Center of curled knuckles/palm sits ~55% of distance from wrist to middle-finger base + slight palm-inward offset
      out.lerp(_palmTipTmp, 0.52);
    }
    hand.getWorldQuaternion(_qDeltaWorld);
    _palmYAxis.set(0, 1, 0).applyQuaternion(_qDeltaWorld).normalize();
    out.addScaledVector(_palmYAxis, 0.016);
  };

  const relaxNonClipArmPose = (elapsed: number, phaseOffset: number) => {
    restoreRestPose();
    const breath = Math.sin(elapsed * 1.45 + phaseOffset);

    const dropArm = (
      boneKey: BoneName,
      targetDirX: number,
      targetDirY: number,
      targetDirZ: number,
    ) => {
      const b = propRigBones[boneKey];
      const aim = boneRestAimDir.get(boneKey);
      const restWQ = restWorldQuats.get(boneKey);
      if (!b || !b.parent || !aim || !restWQ) return;

      _vTarget.set(targetDirX, targetDirY, targetDirZ).normalize();
      _qDeltaWorld.setFromUnitVectors(aim, _vTarget);
      _qChildWorld.copy(_qDeltaWorld).multiply(restWQ);

      b.parent.updateMatrixWorld(true);
      b.parent.getWorldQuaternion(_qParentWorld);
      _qParentInv.copy(_qParentWorld).invert();
      b.quaternion.copy(_qParentInv).multiply(_qChildWorld);
    };

    dropArm('LeftShoulder', 0.17, -0.97 + breath * 0.008, 0.08);
    dropArm('RightShoulder', -0.17, -0.97 + breath * 0.008, 0.08);
    dropArm('LeftForeArm', 0.08, -0.94, 0.30);
    dropArm('RightForeArm', -0.08, -0.94, 0.30);

    if (propRigBones.Chest) {
      const restQ = restQuats.get('Chest');
      if (restQ) {
        propRigBones.Chest.quaternion.copy(restQ);
        propRigBones.Chest.rotateX(breath * 0.015);
      }
    }
  };

  /**
   * Aligns real Bip01 upperArm & forearm smoothly toward a target palm position in world space
   * using damped 2-segment aim so both hands rest squarely on the barbell shaft / dumbbell handles.
   */
  const aimArmTowardTargetWorld = (
    upperKey: 'LeftShoulder' | 'RightShoulder',
    foreKey: 'LeftForeArm' | 'RightForeArm',
    handKey: 'LeftHand' | 'RightHand',
    targetWorld: THREE.Vector3,
    blend: number,
    customPoleDir?: THREE.Vector3,
  ) => {
    if (blend <= 0.001) return;
    const upper = propRigBones[upperKey];
    const fore = propRigBones[foreKey];
    const hand = propRigBones[handKey];
    if (!upper || !fore || !hand || !upper.parent || !fore.parent) return;

    modelRoot.updateMatrixWorld(true);
    const shoulderW = new THREE.Vector3().setFromMatrixPosition(upper.matrixWorld);
    const elbowW = new THREE.Vector3().setFromMatrixPosition(fore.matrixWorld);
    const wristW = new THREE.Vector3().setFromMatrixPosition(hand.matrixWorld);

    const upperLen = Math.max(0.08, shoulderW.distanceTo(elbowW));
    const foreLen = Math.max(0.08, elbowW.distanceTo(wristW));
    const toTarget = _vDir.subVectors(targetWorld, shoulderW);
    const maxReach = (upperLen + foreLen) * 0.99;
    const minReach = Math.abs(upperLen - foreLen) + 0.02;
    const dist = Math.min(maxReach, Math.max(minReach, toTarget.length()));
    const aimDir = toTarget.clone().normalize();

    // Law of cosines for natural elbow bend
    const cosAngle = THREE.MathUtils.clamp(
      (upperLen * upperLen + dist * dist - foreLen * foreLen) / (2 * upperLen * dist),
      -1,
      1,
    );
    const bendAngle = Math.acos(cosAngle);
    const poleDir = (
      customPoleDir ??
      new THREE.Vector3(upperKey === 'LeftShoulder' ? 0.25 : -0.25, 0.15, -0.95)
    )
      .clone()
      .normalize();
    const perp = poleDir.clone().addScaledVector(aimDir, -poleDir.dot(aimDir));
    if (perp.lengthSq() > 1e-5) perp.normalize();
    else perp.set(0, 0, -1);

    const desiredElbowW = shoulderW
      .clone()
      .addScaledVector(aimDir, Math.cos(bendAngle) * upperLen)
      .addScaledVector(perp, Math.sin(bendAngle) * upperLen);

    // Rotate upper arm toward desired elbow
    const curUpperDir = _vA.subVectors(elbowW, shoulderW).normalize();
    const desUpperDir = _vB.subVectors(desiredElbowW, shoulderW).normalize();
    _qDeltaWorld.setFromUnitVectors(curUpperDir, desUpperDir);
    const curUpperWQ = new THREE.Quaternion();
    upper.getWorldQuaternion(curUpperWQ);
    const desUpperWQ = _qDeltaWorld.clone().multiply(curUpperWQ);
    upper.parent.getWorldQuaternion(_qParentWorld);
    _qParentInv.copy(_qParentWorld).invert();
    const desUpperLocal = _qParentInv.clone().multiply(desUpperWQ);
    upper.quaternion.slerp(desUpperLocal, blend);

    // Update & rotate forearm toward exact target palm point
    modelRoot.updateMatrixWorld(true);
    const newElbowW = new THREE.Vector3().setFromMatrixPosition(fore.matrixWorld);
    const newWristW = new THREE.Vector3().setFromMatrixPosition(hand.matrixWorld);
    const curForeDir = _vA.subVectors(newWristW, newElbowW).normalize();
    const desForeDir = _vC.subVectors(targetWorld, newElbowW).normalize();
    _qDeltaWorld.setFromUnitVectors(curForeDir, desForeDir);
    const curForeWQ = new THREE.Quaternion();
    fore.getWorldQuaternion(curForeWQ);
    const desForeWQ = _qDeltaWorld.clone().multiply(curForeWQ);
    fore.parent.getWorldQuaternion(_qParentWorld);
    _qParentInv.copy(_qParentWorld).invert();
    const desForeLocal = _qParentInv.clone().multiply(desForeWQ);
    fore.quaternion.slerp(desForeLocal, blend);
  };

  /**
   * Maps proxy pose cleanly onto real Bip01 skeleton.
   * CRITICAL FIX: Convert hips displacement from modelRoot/world space INTO hipsBone.parent's
   * local coordinate frame so -90° Y-rotated Bip01 root walks 100% STRAIGHT FORWARD!
   */
  const syncProxyToRealRig = (
    gripIkBlend: number,
    pushupIkBlend: number,
    weightsHeld: boolean,
    workoutId: WorkoutId,
  ) => {
    restoreRestPose();
    proxyGroup.updateMatrixWorld(true);

    if (hipsBone && hipsBone.parent) {
      // Transform both restHipsPos and animated hips position through proxyGroup -> hipsBone.parent local
      hipsBone.parent.updateMatrixWorld(true);
      _matInv.copy(hipsBone.parent.matrixWorld).invert();

      _p0.copy(proxyRig.restHipsPos).applyMatrix4(proxyGroup.matrixWorld).applyMatrix4(_matInv);
      _p1.copy(proxyBones.Hips.position).applyMatrix4(proxyGroup.matrixWorld).applyMatrix4(_matInv);
      _vDeltaLocal.subVectors(_p1, _p0);

      hipsBone.position.copy(hipsRestPos).add(_vDeltaLocal);
    }

    const order: BoneName[] = [
      'Hips',
      'Spine',
      'Chest',
      'Neck',
      'Head',
      'LeftShoulder',
      'LeftForeArm',
      'LeftHand',
      'RightShoulder',
      'RightForeArm',
      'RightHand',
      'LeftUpLeg',
      'LeftLeg',
      'LeftFoot',
      'LeftToeBase',
      'RightUpLeg',
      'RightLeg',
      'RightFoot',
      'RightToeBase',
    ];

    for (const key of order) {
      const realBone = propRigBones[key];
      const proxyBone = proxyBones[key];
      const restWQ = restWorldQuats.get(key);
      if (!realBone || !realBone.parent || !restWQ) continue;

      proxyBone.getWorldQuaternion(_qDeltaWorld);
      _qChildWorld.copy(_qDeltaWorld).multiply(restWQ);

      realBone.parent.updateMatrixWorld(true);
      realBone.parent.getWorldQuaternion(_qParentWorld);
      _qParentInv.copy(_qParentWorld).invert();
      realBone.quaternion.copy(_qParentInv).multiply(_qChildWorld);
    }

    // Apply analytical hand-grip IK toward the resting barbell/dumbbell coordinates right before lift & release
    if (gripIkBlend > 0.001 && (workoutId === 'barbell_curl' || workoutId === 'dumbbell_curl')) {
      proxyGroup.updateMatrixWorld(true);
      const isBar = workoutId === 'barbell_curl';
      const gx = isBar ? WORKOUT_STATION.barbellGripHalfX : WORKOUT_STATION.dumbbellHalfX;
      // Add slight +0.04m wrist offset above bar height so cupped palms wrap cleanly onto bar shaft!
      const gy = (isBar ? WORKOUT_STATION.barbellRestHeight : WORKOUT_STATION.dumbbellRestHeight) + 0.038;
      const gz = isBar ? WORKOUT_STATION.barbellZ : WORKOUT_STATION.dumbbellZ;

      const leftTargetW = new THREE.Vector3(gx, gy, gz).applyMatrix4(proxyGroup.matrixWorld);
      const rightTargetW = new THREE.Vector3(-gx, gy, gz).applyMatrix4(proxyGroup.matrixWorld);

      aimArmTowardTargetWorld('LeftShoulder', 'LeftForeArm', 'LeftHand', leftTargetW, gripIkBlend);
      aimArmTowardTargetWorld('RightShoulder', 'RightForeArm', 'RightHand', rightTargetW, gripIkBlend);
    }

    // Apply analytical floor-palm IK during push-up plank so hands stay planted squarely beneath shoulders!
    if (pushupIkBlend > 0.001 && workoutId === 'pushup') {
      proxyGroup.updateMatrixWorld(true);
      const handZ = WORKOUT_STATION.walkEndZ + 0.36;
      const leftFloorW = new THREE.Vector3(0.21, 0.045, handZ).applyMatrix4(proxyGroup.matrixWorld);
      const rightFloorW = new THREE.Vector3(-0.21, 0.045, handZ).applyMatrix4(proxyGroup.matrixWorld);
      const leftPole = new THREE.Vector3(0.45, 0.65, -0.62);
      const rightPole = new THREE.Vector3(-0.45, 0.65, -0.62);

      aimArmTowardTargetWorld('LeftShoulder', 'LeftForeArm', 'LeftHand', leftFloorW, pushupIkBlend, leftPole);
      aimArmTowardTargetWorld('RightShoulder', 'RightForeArm', 'RightHand', rightFloorW, pushupIkBlend, rightPole);
    }

    // Close fingers smoothly into a firm grip on barbell / dumbbells
    if (workoutId === 'barbell_curl' || workoutId === 'dumbbell_curl') {
      const fistBlend = weightsHeld ? 1 : Math.max(0, (gripIkBlend - 0.35) / 0.65);
      applyGripFist(fistBlend);
    }

    modelRoot.updateMatrixWorld(true);
  };

  let idleInitialized = false;

  const update = (
    dt: number,
    elapsed: number,
    workoutId: WorkoutId | null,
    playing: boolean,
    version: number,
    phaseOffset: number,
    targetReps = 3,
    targetSets = 1,
  ) => {
    if (!workoutId) {
      if (wasInWorkout) {
        choreo.update(0, null, false, version, targetReps, targetSets);
        restoreRestPose();
        wasInWorkout = false;
      }

      if (
        idleMixer &&
        idleAction &&
        (family === 'rocketbox' || family === 'dolores' || family === 'bip01')
      ) {
        if (!idleInitialized) {
          idleMixer.update(phaseOffset);
          idleInitialized = true;
        }
        idleMixer.update(dt);
      } else {
        relaxNonClipArmPose(elapsed, phaseOffset);
      }

      return {
        status: {
          active: false,
          finished: false,
          time: 0,
          duration: 1,
          repCount: 0,
          targetReps,
          currentSet: 1,
          targetSets,
          phaseKey: 'idle' as const,
        },
        followZ: 0,
      };
    }

    wasInWorkout = true;
    const wState = choreo.update(dt, workoutId, playing, version, targetReps, targetSets);
    syncProxyToRealRig(wState.gripIkBlend, wState.pushupIkBlend, wState.weightsHeld, workoutId);

    // Attach barbell/dumbbells strictly inside the athlete's cupped palms (zero wrist offset / zero floating bar!)
    if (wState.weightsHeld) {
      if (workoutId === 'barbell_curl' && propRigBones.LeftHand && propRigBones.RightHand) {
        getPalmGripPointWorld('LeftHand', 'LeftHandTip', _vA);
        getPalmGripPointWorld('RightHand', 'RightHandTip', _vB);
        choreo.propsGroup.worldToLocal(_vA);
        choreo.propsGroup.worldToLocal(_vB);
        choreo.barbellGroup.position.copy(_vA).add(_vB).multiplyScalar(0.5);
        _vDir.subVectors(_vA, _vB);
        if (_vDir.lengthSq() > 1e-5) {
          _vDir.normalize();
          _qGrip.setFromUnitVectors(_xAxis, _vDir);
          choreo.barbellGroup.quaternion.copy(_qGrip);
        }
      } else if (workoutId === 'dumbbell_curl') {
        if (propRigBones.LeftHand) {
          getPalmGripPointWorld('LeftHand', 'LeftHandTip', _vA);
          choreo.propsGroup.worldToLocal(_vA);
          choreo.leftDumbbell.position.copy(_vA);
          choreo.leftDumbbell.quaternion.identity();
        }
        if (propRigBones.RightHand) {
          getPalmGripPointWorld('RightHand', 'RightHandTip', _vB);
          choreo.propsGroup.worldToLocal(_vB);
          choreo.rightDumbbell.position.copy(_vB);
          choreo.rightDumbbell.quaternion.identity();
        }
      }
    }

    if (hipsBone) {
      hipsBone.getWorldPosition(_hipsWorld);
      modelRoot.worldToLocal(_hipsWorld);
    }

    return {
      status: {
        active: wState.active,
        finished: wState.finished,
        time: wState.time,
        duration: wState.duration,
        repCount: wState.repCount,
        targetReps: wState.targetReps,
        currentSet: wState.currentSet,
        targetSets: wState.targetSets,
        phaseKey: wState.phaseKey,
      },
      followZ: Math.max(-0.5, Math.min(1.4, wState.hipsBodyM.z)),
    };
  };

  return {
    propsGroup: proxyGroup,
    update,
    dispose: () => {
      idleMixer?.stopAllAction();
      choreo.dispose();
    },
  };
}
