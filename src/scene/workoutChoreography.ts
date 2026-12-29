import * as THREE from 'three';
import {
  AnatomicalSkeletonRig,
  BONE_INDEX,
  BoneName,
} from './humanSkeletonRig';
import { WorkoutId } from '../types/sports';

export const WORKOUT_STATION = {
  walkEndZ: 0.80,
  barbellZ: 1.24,
  barbellGripHalfX: 0.22,
  barbellRestHeight: 0.23, // Shaft Y above floor on raised bumper cradles
  dumbbellZ: 1.22,
  dumbbellHalfX: 0.25,
  dumbbellRestHeight: 0.16, // Handle Y above floor on raised cradles
  stepMarks: [0.27, 0.54, 0.80] as const,
};

export interface WorkoutTiming {
  walkInEnd: number;
  gripTouchStart: number;
  gripLock: number;
  standReady: number;
  repsEnd: number;
  repDuration: number;
  putdownTouch: number;
  putdownRelease: number;
  standAfterPutdown: number;
  walkBackEnd: number;
}

export interface WorkoutLiveState {
  active: boolean;
  finished: boolean;
  time: number;
  duration: number;
  repCount: number;
  targetReps: number;
  currentSet: number;
  targetSets: number;
  phaseAr: string;
  phaseKey: 'idle' | 'walk_in' | 'pickup' | 'rep' | 'putdown' | 'walk_back' | 'done';
  // Live IK blend weights (0..1) so real athlete palms physically lock onto the bar/dumbbells or floor
  gripIkBlend: number;
  pushupIkBlend: number;
  // Live physiological EMG / pump intensities (0..1)
  bicepsPump: number;
  chestTricepsPump: number;
  legCorePump: number;
  hipsBodyM: THREE.Vector3;
  weightsHeld: boolean;
}

export interface WorkoutBundle {
  propsGroup: THREE.Group;
  runwayGroup: THREE.Group;
  barbellGroup: THREE.Group;
  barbellCradleGroup: THREE.Group;
  leftDumbbell: THREE.Group;
  rightDumbbell: THREE.Group;
  dumbbellCradleGroup: THREE.Group;
  mixer: THREE.AnimationMixer;
  materials: THREE.Material[];
  getTiming: () => WorkoutTiming;
  update: (
    dt: number,
    workoutId: WorkoutId | null,
    playing: boolean,
    version: number,
    targetReps?: number,
    targetSets?: number,
  ) => WorkoutLiveState;
  setFloorOffsetY: (baseFloorY: number) => void;
  resetPose: () => void;
  dispose: () => void;
}

const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const _quat = new THREE.Quaternion();
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _hipsTmp = new THREE.Vector3();
const _footWorld = new THREE.Vector3();

interface PoseSpec {
  hipsOffset?: [number, number, number];
  hipsRot?: [number, number, number];
  bones?: Partial<Record<BoneName, [number, number, number]>>;
}

function buildClipFromPoses(
  name: string,
  restHipsPos: THREE.Vector3,
  keyframes: Array<{ t: number; pose: PoseSpec }>,
): THREE.AnimationClip {
  const times = keyframes.map((k) => k.t);
  const hipsPosValues: number[] = [];
  const boneNames = Object.keys(BONE_INDEX) as BoneName[];
  const boneQuats: Record<BoneName, number[]> = {} as Record<BoneName, number[]>;
  for (const b of boneNames) boneQuats[b] = [];

  for (const kf of keyframes) {
    const off = kf.pose.hipsOffset ?? [0, 0, 0];
    hipsPosValues.push(restHipsPos.x + off[0], restHipsPos.y + off[1], restHipsPos.z + off[2]);

    for (const b of boneNames) {
      let rx = 0;
      let ry = 0;
      let rz = 0;
      if (b === 'Hips' && kf.pose.hipsRot) {
        [rx, ry, rz] = kf.pose.hipsRot;
      } else if (kf.pose.bones?.[b]) {
        [rx, ry, rz] = kf.pose.bones[b]!;
      }
      _euler.set(rx, ry, rz, b === 'Hips' ? 'YXZ' : 'XYZ');
      _quat.setFromEuler(_euler);
      boneQuats[b].push(_quat.x, _quat.y, _quat.z, _quat.w);
    }
  }

  const tracks: THREE.KeyframeTrack[] = [];
  const hipsTrack = new THREE.VectorKeyframeTrack('Hips.position', times, hipsPosValues);
  hipsTrack.setInterpolation(THREE.InterpolateSmooth);
  tracks.push(hipsTrack);

  for (const b of boneNames) {
    const trackName = b === 'Hips' ? '.quaternion' : `${b}.quaternion`;
    const qTrack = new THREE.QuaternionKeyframeTrack(trackName, times, boneQuats[b]);
    tracks.push(qTrack);
  }

  const duration = times[times.length - 1] || 1;
  return new THREE.AnimationClip(name, duration, tracks);
}

/**
 * Crisp 3-step forward walk advancing straight along +Z (0.00 -> 0.34 -> 0.68 -> 1.00m).
 * Alternating left -> right -> left stride cycles with natural knee bend, foot roll & arm swing.
 */
function makeThreeStepWalkInFrames(
  startZ = 0,
  step1Z: number = WORKOUT_STATION.stepMarks[0],
  step2Z: number = WORKOUT_STATION.stepMarks[1],
  step3Z: number = WORKOUT_STATION.stepMarks[2],
): Array<{ t: number; pose: PoseSpec }> {
  const L_ARM_DROP = -0.44;
  const R_ARM_DROP = 0.44;
  return [
    {
      t: 0.0,
      pose: {
        hipsOffset: [0, 0, startZ],
        bones: {
          LeftShoulder: [0, 0, L_ARM_DROP],
          RightShoulder: [0, 0, R_ARM_DROP],
          LeftForeArm: [-0.08, 0, 0],
          RightForeArm: [-0.08, 0, 0],
        },
      },
    },
    // Step 1: Left foot leads forward
    {
      t: 0.36,
      pose: {
        hipsOffset: [0.012, 0.012, startZ + 0.16],
        hipsRot: [0.03, 0.04, -0.015],
        bones: {
          Spine: [0.03, -0.03, 0],
          Chest: [0.03, -0.05, 0],
          LeftUpLeg: [-0.46, 0, 0],
          LeftLeg: [0.58, 0, 0],
          LeftFoot: [-0.12, 0, 0],
          RightUpLeg: [0.22, 0, 0],
          RightLeg: [0.16, 0, 0],
          RightFoot: [0.16, 0, 0],
          RightShoulder: [-0.26, 0, R_ARM_DROP],
          RightForeArm: [-0.22, 0, 0],
          LeftShoulder: [0.20, 0, L_ARM_DROP],
          LeftForeArm: [-0.14, 0, 0],
        },
      },
    },
    {
      t: 0.72,
      pose: {
        hipsOffset: [-0.01, -0.012, step1Z],
        hipsRot: [0.025, 0.02, 0.01],
        bones: {
          Spine: [0.03, -0.02, 0],
          LeftUpLeg: [-0.20, 0, 0],
          LeftLeg: [0.18, 0, 0],
          LeftFoot: [0.02, 0, 0],
          RightUpLeg: [0.22, 0, 0],
          RightLeg: [0.28, 0, 0],
          RightFoot: [0.18, 0, 0],
          RightShoulder: [-0.16, 0, R_ARM_DROP],
          LeftShoulder: [0.12, 0, L_ARM_DROP],
        },
      },
    },
    // Step 2: Right foot swings through
    {
      t: 1.12,
      pose: {
        hipsOffset: [-0.012, 0.012, step1Z + 0.17],
        hipsRot: [0.03, -0.04, 0.015],
        bones: {
          Spine: [0.03, 0.03, 0],
          Chest: [0.03, 0.05, 0],
          RightUpLeg: [-0.46, 0, 0],
          RightLeg: [0.58, 0, 0],
          RightFoot: [-0.12, 0, 0],
          LeftUpLeg: [0.22, 0, 0],
          LeftLeg: [0.16, 0, 0],
          LeftFoot: [0.16, 0, 0],
          LeftShoulder: [-0.26, 0, L_ARM_DROP],
          LeftForeArm: [-0.22, 0, 0],
          RightShoulder: [0.20, 0, R_ARM_DROP],
          RightForeArm: [-0.14, 0, 0],
        },
      },
    },
    {
      t: 1.48,
      pose: {
        hipsOffset: [0.01, -0.012, step2Z],
        hipsRot: [0.025, -0.02, -0.01],
        bones: {
          Spine: [0.03, 0.02, 0],
          RightUpLeg: [-0.20, 0, 0],
          RightLeg: [0.18, 0, 0],
          RightFoot: [0.02, 0, 0],
          LeftUpLeg: [0.22, 0, 0],
          LeftLeg: [0.28, 0, 0],
          LeftFoot: [0.18, 0, 0],
          LeftShoulder: [-0.16, 0, L_ARM_DROP],
          RightShoulder: [0.12, 0, R_ARM_DROP],
        },
      },
    },
    // Step 3: Left foot finishes final step, bringing feet planted evenly at step3Z
    {
      t: 1.88,
      pose: {
        hipsOffset: [0.01, 0.01, step2Z + 0.16],
        hipsRot: [0.025, 0.03, -0.012],
        bones: {
          Spine: [0.03, -0.02, 0],
          LeftUpLeg: [-0.40, 0, 0],
          LeftLeg: [0.50, 0, 0],
          LeftFoot: [-0.10, 0, 0],
          RightUpLeg: [0.16, 0, 0],
          RightLeg: [0.14, 0, 0],
          RightFoot: [0.14, 0, 0],
          RightShoulder: [-0.20, 0, R_ARM_DROP],
          LeftShoulder: [0.16, 0, L_ARM_DROP],
        },
      },
    },
    {
      t: 2.22,
      pose: {
        hipsOffset: [0, -0.01, step3Z - 0.02],
        hipsRot: [0.015, 0, 0],
        bones: {
          LeftUpLeg: [-0.10, 0, 0],
          LeftLeg: [0.16, 0, 0],
          RightUpLeg: [-0.10, 0, 0],
          RightLeg: [0.16, 0, 0],
          LeftShoulder: [-0.05, 0, L_ARM_DROP],
          RightShoulder: [-0.05, 0, R_ARM_DROP],
        },
      },
    },
    {
      t: 2.45,
      pose: {
        hipsOffset: [0, 0, step3Z],
        bones: {
          LeftShoulder: [0, 0, L_ARM_DROP],
          RightShoulder: [0, 0, R_ARM_DROP],
        },
      },
    },
  ];
}

/**
 * Turn around 180°, walk 3 crisp steps straight back to pedestal (1.00 -> 0.68 -> 0.34 -> 0.00m),
 * and turn back smoothly to face the camera.
 */
function makeThreeStepWalkBackFrames(
  tStart: number,
  fromZ = WORKOUT_STATION.walkEndZ,
): Array<{ t: number; pose: PoseSpec }> {
  const L_ARM_DROP = -0.44;
  const R_ARM_DROP = 0.44;
  return [
    {
      t: tStart + 0.40,
      pose: {
        hipsOffset: [0, -0.01, fromZ],
        hipsRot: [0, Math.PI * 0.55, 0],
        bones: {
          LeftUpLeg: [-0.16, 0, 0],
          LeftLeg: [0.24, 0, 0],
          RightUpLeg: [-0.08, 0, 0],
          RightLeg: [0.14, 0, 0],
          LeftShoulder: [0, 0, L_ARM_DROP],
          RightShoulder: [0, 0, R_ARM_DROP],
        },
      },
    },
    {
      t: tStart + 0.78,
      pose: {
        hipsOffset: [0, 0, fromZ - 0.02],
        hipsRot: [0.02, Math.PI, 0],
        bones: {
          LeftShoulder: [0, 0, L_ARM_DROP],
          RightShoulder: [0, 0, R_ARM_DROP],
        },
      },
    },
    // Step 1 back
    {
      t: tStart + 1.18,
      pose: {
        hipsOffset: [0.012, 0.012, fromZ * 0.72],
        hipsRot: [0.03, Math.PI + 0.04, -0.015],
        bones: {
          Chest: [0.03, -0.05, 0],
          LeftUpLeg: [-0.44, 0, 0],
          LeftLeg: [0.56, 0, 0],
          LeftFoot: [-0.12, 0, 0],
          RightUpLeg: [0.20, 0, 0],
          RightLeg: [0.14, 0, 0],
          RightShoulder: [-0.22, 0, R_ARM_DROP],
          LeftShoulder: [0.18, 0, L_ARM_DROP],
        },
      },
    },
    // Step 2 back
    {
      t: tStart + 1.62,
      pose: {
        hipsOffset: [-0.012, 0.012, fromZ * 0.42],
        hipsRot: [0.03, Math.PI - 0.04, 0.015],
        bones: {
          Chest: [0.03, 0.05, 0],
          RightUpLeg: [-0.44, 0, 0],
          RightLeg: [0.56, 0, 0],
          RightFoot: [-0.12, 0, 0],
          LeftUpLeg: [0.20, 0, 0],
          LeftLeg: [0.14, 0, 0],
          LeftShoulder: [-0.22, 0, L_ARM_DROP],
          RightShoulder: [0.18, 0, R_ARM_DROP],
        },
      },
    },
    // Step 3 back onto pedestal
    {
      t: tStart + 2.04,
      pose: {
        hipsOffset: [0.01, 0.01, fromZ * 0.14],
        hipsRot: [0.025, Math.PI + 0.02, -0.01],
        bones: {
          LeftUpLeg: [-0.36, 0, 0],
          LeftLeg: [0.46, 0, 0],
          RightUpLeg: [0.12, 0, 0],
          RightLeg: [0.12, 0, 0],
          RightShoulder: [-0.18, 0, R_ARM_DROP],
          LeftShoulder: [0.14, 0, L_ARM_DROP],
        },
      },
    },
    {
      t: tStart + 2.40,
      pose: {
        hipsOffset: [0, -0.01, 0.01],
        hipsRot: [0, Math.PI, 0],
        bones: {
          LeftShoulder: [0, 0, L_ARM_DROP],
          RightShoulder: [0, 0, R_ARM_DROP],
        },
      },
    },
    {
      t: tStart + 2.78,
      pose: {
        hipsOffset: [0, -0.008, 0.0],
        hipsRot: [0, Math.PI * 0.35, 0],
        bones: {
          RightUpLeg: [-0.10, 0, 0],
          RightLeg: [0.18, 0, 0],
          LeftShoulder: [0, 0, L_ARM_DROP],
          RightShoulder: [0, 0, R_ARM_DROP],
        },
      },
    },
    {
      t: tStart + 3.15,
      pose: {
        hipsOffset: [0, 0, 0],
        bones: {
          LeftShoulder: [0, 0, L_ARM_DROP],
          RightShoulder: [0, 0, R_ARM_DROP],
        },
      },
    },
  ];
}

function makeCurlClip(
  id: 'dumbbell_curl' | 'barbell_curl',
  restHipsPos: THREE.Vector3,
  targetReps: number,
  targetSets: number,
): { clip: THREE.AnimationClip; timing: WorkoutTiming } {
  const isBar = id === 'barbell_curl';
  const adduction = isBar ? 0.44 : 0.46;
  const supinateY = isBar ? -1.42 : -1.28;
  const readySupY = isBar ? -1.18 : -0.58;
  const stepZ = WORKOUT_STATION.walkEndZ;
  const repDuration = 1.50;

  // Elbows tucked slightly forward (-0.28 X) so bar/dumbbells hang cleanly IN FRONT of thighs (no pelvis clip!)
  const standingReady: PoseSpec = {
    hipsOffset: [0, 0, stepZ],
    bones: {
      Chest: [-0.03, 0, 0],
      LeftShoulder: [-0.28, -0.14, -adduction],
      RightShoulder: [-0.28, 0.14, adduction],
      LeftForeArm: [-0.36, readySupY, 0],
      RightForeArm: [-0.36, -readySupY, 0],
      LeftHand: [0.12, 0, 0],
      RightHand: [0.12, 0, 0],
    },
  };

  // Athletic deadlift-style squat keeping toes cleanly BEHIND the resting barbell at z = 1.24m
  const pickupSquat: PoseSpec = {
    hipsOffset: [0, -0.42, stepZ - 0.02],
    bones: {
      Spine: [0.58, 0, 0],
      Chest: [0.42, 0, 0],
      Neck: [-0.26, 0, 0],
      Head: [-0.32, 0, 0],
      LeftUpLeg: [-1.20, 0, 0.08],
      RightUpLeg: [-1.20, 0, -0.08],
      LeftLeg: [1.50, 0, 0],
      RightLeg: [1.50, 0, 0],
      LeftFoot: [-0.28, 0, 0],
      RightFoot: [-0.28, 0, 0],
      LeftShoulder: [-1.18, -0.10, -0.28],
      RightShoulder: [-1.18, 0.10, 0.28],
      LeftForeArm: [-0.14, -0.55, 0],
      RightForeArm: [-0.14, 0.55, 0],
      LeftHand: [0.16, 0, 0],
      RightHand: [0.16, 0, 0],
    },
  };

  const curlPeak: PoseSpec = {
    hipsOffset: [0, 0, stepZ],
    bones: {
      Spine: [-0.04, 0, 0],
      Chest: [-0.05, 0, 0],
      Head: [0.05, 0, 0],
      LeftShoulder: [-0.36, -0.18, -adduction],
      RightShoulder: [-0.36, 0.18, adduction],
      LeftForeArm: [-1.96, supinateY, 0],
      RightForeArm: [-1.96, -supinateY, 0],
      LeftHand: [-0.08, 0, 0],
      RightHand: [-0.08, 0, 0],
    },
  };

  const walkInEnd = 2.45;
  const gripTouchStart = 2.95;
  const gripLock = 3.65;
  const standReady = 4.45;

  const frames: Array<{ t: number; pose: PoseSpec }> = [
    ...makeThreeStepWalkInFrames(0, WORKOUT_STATION.stepMarks[0], WORKOUT_STATION.stepMarks[1], stepZ),
    {
      t: gripTouchStart,
      pose: {
        hipsOffset: [0, -0.22, stepZ - 0.02],
        bones: {
          Spine: [0.28, 0, 0],
          Chest: [0.24, 0, 0],
          Head: [-0.22, 0, 0],
          LeftUpLeg: [-0.74, 0, 0.06],
          RightUpLeg: [-0.74, 0, -0.06],
          LeftLeg: [1.04, 0, 0],
          RightLeg: [1.04, 0, 0],
          LeftFoot: [-0.24, 0, 0],
          RightFoot: [-0.24, 0, 0],
          LeftShoulder: [-0.62, 0, -0.28],
          RightShoulder: [-0.62, 0, 0.28],
        },
      },
    },
    { t: 3.35, pose: pickupSquat },
    { t: gripLock, pose: pickupSquat }, // Hands locked tightly on resting bar shaft before lift!
    { t: standReady, pose: standingReady },
  ];

  let cursor = standReady;
  for (let s = 0; s < targetSets; s++) {
    for (let r = 0; r < targetReps; r++) {
      frames.push({ t: cursor + 0.72, pose: curlPeak });
      frames.push({ t: cursor + 0.88, pose: curlPeak });
      frames.push({ t: cursor + repDuration, pose: standingReady });
      cursor += repDuration;
    }
    if (s < targetSets - 1) {
      // Brief controlled rest between sets
      frames.push({ t: cursor + 0.85, pose: standingReady });
      cursor += 0.85;
    }
  }

  const repsEnd = cursor;
  const putdownTouch = repsEnd + 0.82;
  const putdownRelease = putdownTouch + 0.30;
  const standAfterPutdown = putdownRelease + 0.65;

  frames.push({ t: putdownTouch, pose: pickupSquat });
  frames.push({ t: putdownRelease, pose: pickupSquat });
  frames.push({
    t: standAfterPutdown,
    pose: {
      hipsOffset: [0, 0, stepZ],
      bones: { LeftShoulder: [0, 0, -0.44], RightShoulder: [0, 0, 0.44] },
    },
  });
  frames.push(...makeThreeStepWalkBackFrames(standAfterPutdown, stepZ));

  const walkBackEnd = frames[frames.length - 1].t;
  return {
    clip: buildClipFromPoses(id, restHipsPos, frames),
    timing: {
      walkInEnd,
      gripTouchStart,
      gripLock,
      standReady,
      repsEnd,
      repDuration,
      putdownTouch,
      putdownRelease,
      standAfterPutdown,
      walkBackEnd,
    },
  };
}

function makePushupClip(
  restHipsPos: THREE.Vector3,
  targetReps: number,
  targetSets: number,
): { clip: THREE.AnimationClip; timing: WorkoutTiming } {
  const stepZ = WORKOUT_STATION.walkEndZ;
  const repDuration = 1.60;

  const plankTop: PoseSpec = {
    hipsOffset: [0, -0.58, stepZ - 0.22],
    hipsRot: [1.28, 0, 0],
    bones: {
      Spine: [0.05, 0, 0],
      Chest: [0.04, 0, 0],
      Neck: [-0.35, 0, 0],
      Head: [-0.45, 0, 0],
      LeftUpLeg: [-0.04, 0, 0.03],
      RightUpLeg: [-0.04, 0, -0.03],
      LeftLeg: [0.06, 0, 0],
      RightLeg: [0.06, 0, 0],
      LeftFoot: [1.18, 0, 0],
      RightFoot: [1.18, 0, 0],
      LeftToeBase: [-1.05, 0, 0],
      RightToeBase: [-1.05, 0, 0],
      LeftShoulder: [-1.42, 0.06, -0.34],
      RightShoulder: [-1.42, -0.06, 0.34],
      LeftForeArm: [-0.12, 0, 0],
      RightForeArm: [-0.12, 0, 0],
      LeftHand: [-1.10, 0, 0],
      RightHand: [-1.10, 0, 0],
    },
  };

  const plankBottom: PoseSpec = {
    hipsOffset: [0, -0.78, stepZ - 0.20],
    hipsRot: [1.46, 0, 0],
    bones: {
      Spine: [0.04, 0, 0],
      Chest: [0.03, 0, 0],
      Neck: [-0.40, 0, 0],
      Head: [-0.50, 0, 0],
      LeftUpLeg: [-0.02, 0, 0.03],
      RightUpLeg: [-0.02, 0, -0.03],
      LeftLeg: [0.05, 0, 0],
      RightLeg: [0.05, 0, 0],
      LeftFoot: [1.28, 0, 0],
      RightFoot: [1.28, 0, 0],
      LeftToeBase: [-1.15, 0, 0],
      RightToeBase: [-1.15, 0, 0],
      LeftShoulder: [-0.88, 0.14, 0.12],
      RightShoulder: [-0.88, -0.14, -0.12],
      LeftForeArm: [-1.52, 0, 0],
      RightForeArm: [-1.52, 0, 0],
      LeftHand: [-0.70, 0, 0],
      RightHand: [-0.70, 0, 0],
    },
  };

  const squatTrans: PoseSpec = {
    hipsOffset: [0, -0.44, stepZ - 0.04],
    hipsRot: [0.22, 0, 0],
    bones: {
      Spine: [0.46, 0, 0],
      Chest: [0.36, 0, 0],
      Head: [-0.45, 0, 0],
      LeftUpLeg: [-1.38, 0, 0.08],
      RightUpLeg: [-1.38, 0, -0.08],
      LeftLeg: [1.72, 0, 0],
      RightLeg: [1.72, 0, 0],
      LeftFoot: [-0.28, 0, 0],
      RightFoot: [-0.28, 0, 0],
      LeftShoulder: [-1.22, 0, 0.14],
      RightShoulder: [-1.22, 0, -0.14],
      LeftHand: [-0.75, 0, 0],
      RightHand: [-0.75, 0, 0],
    },
  };

  const walkInEnd = 2.45;
  const standReady = 4.05;

  const frames: Array<{ t: number; pose: PoseSpec }> = [
    ...makeThreeStepWalkInFrames(0, WORKOUT_STATION.stepMarks[0], WORKOUT_STATION.stepMarks[1], stepZ),
    { t: 3.05, pose: squatTrans },
    { t: 3.78, pose: plankTop },
    { t: standReady, pose: plankTop },
  ];

  let cursor = standReady;
  for (let s = 0; s < targetSets; s++) {
    for (let r = 0; r < targetReps; r++) {
      frames.push({ t: cursor + 0.80, pose: plankBottom });
      frames.push({ t: cursor + repDuration, pose: plankTop });
      cursor += repDuration;
    }
    if (s < targetSets - 1) {
      frames.push({ t: cursor + 0.85, pose: plankTop });
      cursor += 0.85;
    }
  }

  const repsEnd = cursor;
  const putdownTouch = repsEnd + 0.80;
  const standAfterPutdown = putdownTouch + 0.72;

  frames.push({ t: putdownTouch, pose: squatTrans });
  frames.push({
    t: standAfterPutdown,
    pose: {
      hipsOffset: [0, 0, stepZ],
      bones: { LeftShoulder: [0, 0, -0.44], RightShoulder: [0, 0, 0.44] },
    },
  });
  frames.push(...makeThreeStepWalkBackFrames(standAfterPutdown, stepZ));

  const walkBackEnd = frames[frames.length - 1].t;
  return {
    clip: buildClipFromPoses('pushup', restHipsPos, frames),
    timing: {
      walkInEnd,
      gripTouchStart: 3.05,
      gripLock: standReady,
      standReady,
      repsEnd,
      repDuration,
      putdownTouch,
      putdownRelease: putdownTouch,
      standAfterPutdown,
      walkBackEnd,
    },
  };
}

function buildDumbbellGroup(
  materials: THREE.Material[],
  track: <T extends { dispose: () => void }>(r: T) => T,
): THREE.Group {
  const grp = new THREE.Group();

  const chromeMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      metalness: 0.92,
      roughness: 0.22,
    }),
  );
  const ironMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1a202c,
      metalness: 0.35,
      roughness: 0.68,
    }),
  );
  const accentMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      metalness: 0.65,
      roughness: 0.3,
    }),
  );
  materials.push(chromeMat, ironMat, accentMat);

  const bar = new THREE.Mesh(track(new THREE.CylinderGeometry(0.015, 0.015, 0.145, 14)), chromeMat);
  bar.rotation.z = Math.PI / 2;
  bar.castShadow = true;
  grp.add(bar);

  for (const side of [-1, 1]) {
    const collar = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.022, 0.022, 0.014, 16)),
      chromeMat,
    );
    collar.rotation.z = Math.PI / 2;
    collar.position.x = side * 0.068;
    grp.add(collar);

    const head = new THREE.Mesh(track(new THREE.CylinderGeometry(0.062, 0.056, 0.048, 6)), ironMat);
    head.rotation.z = Math.PI / 2;
    head.position.x = side * 0.098;
    head.castShadow = true;
    grp.add(head);

    const cap = new THREE.Mesh(track(new THREE.CylinderGeometry(0.032, 0.032, 0.006, 16)), accentMat);
    cap.rotation.z = Math.PI / 2;
    cap.position.x = side * 0.123;
    grp.add(cap);
  }

  return grp;
}

function buildBarbellGroup(
  materials: THREE.Material[],
  track: <T extends { dispose: () => void }>(r: T) => T,
): THREE.Group {
  const grp = new THREE.Group();

  const barMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xdbe4ee,
      metalness: 0.94,
      roughness: 0.2,
    }),
  );
  const plateMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x171c26,
      metalness: 0.28,
      roughness: 0.66,
    }),
  );
  const collarMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      metalness: 0.85,
      roughness: 0.28,
    }),
  );
  materials.push(barMat, plateMat, collarMat);

  const shaft = new THREE.Mesh(track(new THREE.CylinderGeometry(0.014, 0.014, 0.92, 16)), barMat);
  shaft.rotation.z = Math.PI / 2;
  shaft.castShadow = true;
  grp.add(shaft);

  // Subtle knurled grip bands so hand placement reads clearly
  const gripMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x475569,
      metalness: 0.72,
      roughness: 0.55,
    }),
  );
  materials.push(gripMat);
  for (const s of [-1, 1]) {
    const gripBand = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.0155, 0.0155, 0.14, 14)),
      gripMat,
    );
    gripBand.rotation.z = Math.PI / 2;
    gripBand.position.x = s * WORKOUT_STATION.barbellGripHalfX;
    grp.add(gripBand);

    const sleeve = new THREE.Mesh(track(new THREE.CylinderGeometry(0.022, 0.022, 0.14, 16)), barMat);
    sleeve.rotation.z = Math.PI / 2;
    sleeve.position.x = s * 0.40;
    grp.add(sleeve);

    const collar = new THREE.Mesh(track(new THREE.CylinderGeometry(0.030, 0.030, 0.018, 16)), collarMat);
    collar.rotation.z = Math.PI / 2;
    collar.position.x = s * 0.33;
    grp.add(collar);

    const bigPlate = new THREE.Mesh(track(new THREE.CylinderGeometry(0.145, 0.145, 0.032, 28)), plateMat);
    bigPlate.rotation.z = Math.PI / 2;
    bigPlate.position.x = s * 0.375;
    bigPlate.castShadow = true;
    grp.add(bigPlate);

    const rim = new THREE.Mesh(track(new THREE.TorusGeometry(0.12, 0.006, 8, 28)), collarMat);
    rim.rotation.y = Math.PI / 2;
    rim.position.x = s * 0.392;
    grp.add(rim);

    const smallPlate = new THREE.Mesh(track(new THREE.CylinderGeometry(0.105, 0.105, 0.024, 24)), plateMat);
    smallPlate.rotation.z = Math.PI / 2;
    smallPlate.position.x = s * 0.412;
    smallPlate.castShadow = true;
    grp.add(smallPlate);
  }

  return grp;
}

export function buildWorkoutChoreography(
  rig: AnatomicalSkeletonRig,
  floorOffsetY: number,
  track: <T extends { dispose: () => void }>(r: T) => T,
): WorkoutBundle {
  const materials: THREE.Material[] = [];
  const propsGroup = new THREE.Group();
  let baseFloorY = -floorOffsetY;

  // Grounded Obsidian + Titanium Gym Runway Mat extending straight forward along +Z
  const runwayGroup = new THREE.Group();
  runwayGroup.visible = false;
  runwayGroup.position.y = baseFloorY;

  const matSurface = track(
    new THREE.MeshStandardMaterial({
      color: 0x0d131e,
      roughness: 0.82,
      metalness: 0.10,
    }),
  );
  const railMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x334155,
      metalness: 0.72,
      roughness: 0.35,
    }),
  );
  const stripMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.55,
      roughness: 0.40,
    }),
  );
  materials.push(matSurface, railMat, stripMat);

  const runwayBase = new THREE.Mesh(track(new THREE.BoxGeometry(0.84, 0.012, 1.62)), matSurface);
  runwayBase.position.set(0, -0.005, 0.76);
  runwayBase.receiveShadow = true;
  runwayGroup.add(runwayBase);

  for (const s of [-1, 1]) {
    const rail = new THREE.Mesh(track(new THREE.BoxGeometry(0.016, 0.014, 1.62)), railMat);
    rail.position.set(s * 0.428, -0.004, 0.76);
    runwayGroup.add(rail);
  }

  // Exact Step 1 (0.34m), Step 2 (0.68m), Step 3 (1.00m) & Station strip (1.24m)
  for (const zMark of [...WORKOUT_STATION.stepMarks, WORKOUT_STATION.barbellZ]) {
    const strip = new THREE.Mesh(track(new THREE.BoxGeometry(0.66, 0.002, 0.012)), stripMat);
    strip.position.set(0, 0.001, zMark);
    runwayGroup.add(strip);
  }
  propsGroup.add(runwayGroup);

  // Raised rubber weight cradles holding the barbell/dumbbells flush at reachable grip height
  const cradleMat = track(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.88, metalness: 0.08 }));
  materials.push(cradleMat);

  const barbellCradleGroup = new THREE.Group();
  barbellCradleGroup.position.y = baseFloorY;
  for (const s of [-1, 1]) {
    // Saddle blocks just inside the inner weight plates, matching barbellRestHeight = 0.23m
    const block = new THREE.Mesh(track(new THREE.BoxGeometry(0.055, 0.18, 0.11)), cradleMat);
    block.position.set(s * 0.30, 0.09, WORKOUT_STATION.barbellZ);
    barbellCradleGroup.add(block);
    const lip = new THREE.Mesh(track(new THREE.BoxGeometry(0.055, 0.04, 0.025)), cradleMat);
    lip.position.set(s * 0.30, 0.195, WORKOUT_STATION.barbellZ + 0.042);
    barbellCradleGroup.add(lip);
    const backLip = new THREE.Mesh(track(new THREE.BoxGeometry(0.055, 0.04, 0.025)), cradleMat);
    backLip.position.set(s * 0.30, 0.195, WORKOUT_STATION.barbellZ - 0.042);
    barbellCradleGroup.add(backLip);
  }
  barbellCradleGroup.visible = false;
  propsGroup.add(barbellCradleGroup);

  const dumbbellCradleGroup = new THREE.Group();
  dumbbellCradleGroup.position.y = baseFloorY;
  for (const s of [-1, 1]) {
    const block = new THREE.Mesh(track(new THREE.BoxGeometry(0.24, 0.105, 0.12)), cradleMat);
    block.position.set(s * WORKOUT_STATION.dumbbellHalfX, 0.052, WORKOUT_STATION.dumbbellZ);
    dumbbellCradleGroup.add(block);
  }
  dumbbellCradleGroup.visible = false;
  propsGroup.add(dumbbellCradleGroup);

  const barbellGroup = buildBarbellGroup(materials, track);
  barbellGroup.visible = false;
  propsGroup.add(barbellGroup);

  const leftDumbbell = buildDumbbellGroup(materials, track);
  const rightDumbbell = buildDumbbellGroup(materials, track);
  leftDumbbell.visible = false;
  rightDumbbell.visible = false;
  propsGroup.add(leftDumbbell, rightDumbbell);

  const mixer = new THREE.AnimationMixer(rig.rootBone);

  let currentWorkout: WorkoutId | null = null;
  let lastVersion = -1;
  let activeReps = 3;
  let activeSets = 1;
  let activeAction: THREE.AnimationAction | null = null;
  let activeClip: THREE.AnimationClip | null = null;
  let activeTiming: WorkoutTiming = {
    walkInEnd: 2.45,
    gripTouchStart: 2.95,
    gripLock: 3.65,
    standReady: 4.45,
    repsEnd: 8.95,
    repDuration: 1.5,
    putdownTouch: 9.77,
    putdownRelease: 10.07,
    standAfterPutdown: 10.72,
    walkBackEnd: 13.87,
  };

  const resetPose = () => {
    if (activeAction) {
      activeAction.stop();
      mixer.uncacheAction(activeAction.getClip());
      activeAction = null;
    }
    rig.skeleton.pose();
    rig.rootBone.position.copy(rig.restHipsPos);
    rig.rootBone.updateMatrixWorld(true);
    runwayGroup.visible = false;
    barbellGroup.visible = false;
    barbellCradleGroup.visible = false;
    leftDumbbell.visible = false;
    rightDumbbell.visible = false;
    dumbbellCradleGroup.visible = false;
  };

  const invModel = new THREE.Matrix4();

  const smoothstep01 = (e0: number, e1: number, x: number): number => {
    const t = Math.max(0, Math.min(1, (x - e0) / Math.max(1e-4, e1 - e0)));
    return t * t * (3 - 2 * t);
  };

  const update = (
    dt: number,
    workoutId: WorkoutId | null,
    playing: boolean,
    version: number,
    targetReps = 3,
    targetSets = 1,
  ): WorkoutLiveState => {
    const safeReps = Math.max(1, Math.min(20, Math.round(targetReps) || 3));
    const safeSets = Math.max(1, Math.min(5, Math.round(targetSets) || 1));

    if (!workoutId) {
      if (currentWorkout !== null) {
        currentWorkout = null;
        resetPose();
      }
      return {
        active: false,
        finished: false,
        time: 0,
        duration: 1,
        repCount: 0,
        targetReps: safeReps,
        currentSet: 1,
        targetSets: safeSets,
        phaseAr: 'وضع الاستعداد',
        phaseKey: 'idle',
        gripIkBlend: 0,
        pushupIkBlend: 0,
        bicepsPump: 0,
        chestTricepsPump: 0,
        legCorePump: 0,
        hipsBodyM: rig.restHipsPos.clone(),
        weightsHeld: false,
      };
    }

    if (
      currentWorkout !== workoutId ||
      version !== lastVersion ||
      activeReps !== safeReps ||
      activeSets !== safeSets
    ) {
      if (activeAction) {
        activeAction.stop();
        mixer.uncacheAction(activeAction.getClip());
      }
      currentWorkout = workoutId;
      lastVersion = version;
      activeReps = safeReps;
      activeSets = safeSets;

      const built =
        workoutId === 'pushup'
          ? makePushupClip(rig.restHipsPos, safeReps, safeSets)
          : makeCurlClip(workoutId, rig.restHipsPos, safeReps, safeSets);

      activeClip = built.clip;
      activeTiming = built.timing;
      activeAction = mixer.clipAction(activeClip);
      activeAction.loop = THREE.LoopOnce;
      activeAction.clampWhenFinished = true;
      activeAction.reset();
      activeAction.play();
    }

    if (!activeAction || !activeClip) {
      return {
        active: false,
        finished: false,
        time: 0,
        duration: 1,
        repCount: 0,
        targetReps: safeReps,
        currentSet: 1,
        targetSets: safeSets,
        phaseAr: 'جاهز',
        phaseKey: 'idle',
        gripIkBlend: 0,
        pushupIkBlend: 0,
        bicepsPump: 0,
        chestTricepsPump: 0,
        legCorePump: 0,
        hipsBodyM: rig.restHipsPos.clone(),
        weightsHeld: false,
      };
    }

    activeAction.paused = !playing;
    mixer.update(playing ? dt : 0);

    const t = activeAction.time;
    const dur = activeClip.duration;
    const finished = t >= dur - 0.01;
    const tm = activeTiming;

    // Ground Contact Solver on proxy skeleton
    const parentObj = rig.rootBone.parent;
    if (parentObj) {
      parentObj.updateMatrixWorld(true);
      invModel.copy(parentObj.matrixWorld).invert();

      const getBodyPos = (bone: THREE.Bone, out: THREE.Vector3) => {
        out.setFromMatrixPosition(bone.matrixWorld).applyMatrix4(invModel);
      };

      getBodyPos(rig.byName.LeftToeBase, _vA);
      getBodyPos(rig.byName.RightToeBase, _vB);
      let lowestSurfaceY = Math.min(_vA.y - 0.014, _vB.y - 0.014);

      getBodyPos(rig.byName.LeftFoot, _footWorld);
      lowestSurfaceY = Math.min(lowestSurfaceY, _footWorld.y - 0.068);
      getBodyPos(rig.byName.RightFoot, _footWorld);
      lowestSurfaceY = Math.min(lowestSurfaceY, _footWorld.y - 0.068);

      if (workoutId === 'pushup' && t > tm.gripTouchStart && t < tm.putdownTouch) {
        getBodyPos(rig.byName.LeftHandTip, _vA);
        getBodyPos(rig.byName.RightHandTip, _vB);
        lowestSurfaceY = Math.min(lowestSurfaceY, _vA.y - 0.018, _vB.y - 0.018);
      }

      const deltaGround = baseFloorY - lowestSurfaceY;
      rig.rootBone.position.y += deltaGround;
      parentObj.updateMatrixWorld(true);
    }

    runwayGroup.visible = true;
    const isCurl = workoutId === 'dumbbell_curl' || workoutId === 'barbell_curl';
    barbellGroup.visible = workoutId === 'barbell_curl';
    barbellCradleGroup.visible = workoutId === 'barbell_curl';
    leftDumbbell.visible = workoutId === 'dumbbell_curl';
    rightDumbbell.visible = workoutId === 'dumbbell_curl';
    dumbbellCradleGroup.visible = workoutId === 'dumbbell_curl';

    // Exact grip IK blend: arms smoothly reach and touch the grounded bar/dumbbells before lifting,
    // and smoothly return them to the cradles before letting go!
    let gripIkBlend = 0;
    let pushupIkBlend = 0;
    if (isCurl) {
      if (t >= tm.gripTouchStart && t <= tm.gripLock + 0.14) {
        const blendIn = smoothstep01(tm.gripTouchStart, tm.gripLock - 0.10, t);
        const blendOut = 1 - smoothstep01(tm.gripLock + 0.02, tm.gripLock + 0.18, t);
        gripIkBlend = Math.min(blendIn, blendOut);
      } else if (t >= tm.putdownTouch - 0.25 && t <= tm.putdownRelease + 0.20) {
        const blendIn = smoothstep01(tm.putdownTouch - 0.25, tm.putdownTouch, t);
        const blendOut = 1 - smoothstep01(tm.putdownRelease, tm.putdownRelease + 0.20, t);
        gripIkBlend = Math.min(blendIn, blendOut);
      }
    } else if (workoutId === 'pushup') {
      if (t >= 3.25 && t <= tm.putdownTouch + 0.08) {
        const pIn = smoothstep01(3.25, 3.78, t);
        const pOut = 1 - smoothstep01(tm.repsEnd + 0.02, tm.putdownTouch - 0.06, t);
        pushupIkBlend = Math.min(pIn, pOut);
      }
    }

    // Weight stays flush on cradles until gripLock is complete, and returns to cradles right at putdownRelease
    const weightsHeld = isCurl && t >= tm.gripLock && t <= tm.putdownTouch + 0.04;

    if (workoutId === 'barbell_curl' && !weightsHeld) {
      barbellGroup.position.set(0, baseFloorY + WORKOUT_STATION.barbellRestHeight, WORKOUT_STATION.barbellZ);
      barbellGroup.quaternion.identity();
    } else if (workoutId === 'dumbbell_curl' && !weightsHeld) {
      leftDumbbell.position.set(
        WORKOUT_STATION.dumbbellHalfX,
        baseFloorY + WORKOUT_STATION.dumbbellRestHeight,
        WORKOUT_STATION.dumbbellZ,
      );
      leftDumbbell.quaternion.identity();
      rightDumbbell.position.set(
        -WORKOUT_STATION.dumbbellHalfX,
        baseFloorY + WORKOUT_STATION.dumbbellRestHeight,
        WORKOUT_STATION.dumbbellZ,
      );
      rightDumbbell.quaternion.identity();
    }

    // Compute exact phase, set, rep counter, and EMG muscle pump
    let phaseKey: WorkoutLiveState['phaseKey'] = 'idle';
    let phaseAr = 'وضع الاستعداد';
    let repCount = 0;
    let currentSet = 1;
    let bicepsPump = 0;
    let chestTricepsPump = 0;
    let legCorePump = 0;

    const setSpan = safeReps * tm.repDuration + 0.85;
    if (finished) {
      phaseKey = 'done';
      repCount = safeReps;
      currentSet = safeSets;
      phaseAr = `تم إتمام ${safeReps} عدات والعودة بثبات ✓`;
    } else if (t < tm.walkInEnd) {
      phaseKey = 'walk_in';
      phaseAr = 'التقدم ٣ خطوات للأمام';
      legCorePump = 0.5 + 0.35 * Math.abs(Math.sin(t * 4.8));
    } else if (t < tm.standReady) {
      phaseKey = 'pickup';
      phaseAr = workoutId === 'pushup' ? 'النزول لوضع الضغط' : 'الانحناء لإمساك الوزن';
      legCorePump = 0.8;
      bicepsPump = isCurl ? 0.3 : 0;
      chestTricepsPump = isCurl ? 0 : 0.4;
    } else if (t < tm.repsEnd) {
      phaseKey = 'rep';
      const rel = Math.max(0, t - tm.standReady);
      currentSet = Math.min(safeSets, Math.floor(rel / setSpan) + 1);
      const inSet = rel - (currentSet - 1) * setSpan;
      repCount = Math.min(safeReps, Math.floor(Math.min(inSet, safeReps * tm.repDuration - 0.001) / tm.repDuration) + 1);
      const localPhase = (inSet % tm.repDuration) / tm.repDuration;
      const peak = Math.sin(Math.min(1, localPhase) * Math.PI);
      if (isCurl) {
        bicepsPump = 0.3 + 0.7 * peak;
        phaseAr = `العدة ${repCount} / ${safeReps}`;
      } else {
        chestTricepsPump = 0.35 + 0.65 * peak;
        legCorePump = 0.65;
        phaseAr = `عدة ضغط ${repCount} / ${safeReps}`;
      }
    } else if (t < tm.standAfterPutdown) {
      phaseKey = 'putdown';
      repCount = safeReps;
      currentSet = safeSets;
      phaseAr = workoutId === 'pushup' ? 'الوقوف باستقامة' : 'إعادة الوزن على الحامل';
      legCorePump = 0.75;
    } else {
      phaseKey = 'walk_back';
      repCount = safeReps;
      currentSet = safeSets;
      phaseAr = 'العودة ٣ خطوات لمكان الوقوف';
      legCorePump = 0.5 + 0.35 * Math.abs(Math.sin(t * 4.8));
    }

    _hipsTmp.copy(rig.rootBone.position);
    return {
      active: true,
      finished,
      time: t,
      duration: dur,
      repCount,
      targetReps: safeReps,
      currentSet,
      targetSets: safeSets,
      phaseAr,
      phaseKey,
      gripIkBlend,
      pushupIkBlend,
      bicepsPump,
      chestTricepsPump,
      legCorePump,
      hipsBodyM: _hipsTmp.clone(),
      weightsHeld,
    };
  };

  const setFloorOffsetY = (newBaseY: number) => {
    baseFloorY = newBaseY;
    runwayGroup.position.y = baseFloorY;
    barbellCradleGroup.position.y = baseFloorY;
    dumbbellCradleGroup.position.y = baseFloorY;
  };

  return {
    propsGroup,
    runwayGroup,
    barbellGroup,
    barbellCradleGroup,
    leftDumbbell,
    rightDumbbell,
    dumbbellCradleGroup,
    mixer,
    materials,
    getTiming: () => activeTiming,
    update,
    setFloorOffsetY,
    resetPose,
    dispose: () => {
      mixer.stopAllAction();
      for (const m of materials) m.dispose();
    },
  };
}
