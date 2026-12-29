import {
  CameraAngleId,
  GenderGroup,
  ViewSelection,
  WorkoutId,
  WorkoutPhaseKey,
} from '../types/sports';

export const MIN_SPEED = 0.5;
export const MAX_SPEED = 2.0;
export const SPEED_OPTIONS = [0.5, 1.0, 1.5] as const;

export interface CameraGoalSpec {
  id: CameraAngleId;
  labelAr: string;
  labelEn: string;
  pos: [number, number, number];
  target: [number, number, number];
}

export interface WorkoutMeta {
  id: WorkoutId;
  labelAr: string;
  labelEn: string;
  targetMusclesAr: string;
  targetMusclesEn: string;
  totalReps: number;
}

export const WORKOUT_CATALOG: WorkoutMeta[] = [
  {
    id: 'dumbbell_curl',
    labelAr: 'دمبل',
    labelEn: 'Dumbbell',
    targetMusclesAr: 'الذراعان والبايسبس',
    targetMusclesEn: 'Arms & Biceps',
    totalReps: 3,
  },
  {
    id: 'barbell_curl',
    labelAr: 'بار',
    labelEn: 'Barbell',
    targetMusclesAr: 'الذراعان والساعدان',
    targetMusclesEn: 'Biceps & Forearms',
    totalReps: 3,
  },
  {
    id: 'pushup',
    labelAr: 'ضغط',
    labelEn: 'Push-Up',
    targetMusclesAr: 'الصدر والكتف والجذع',
    targetMusclesEn: 'Chest, Shoulders & Core',
    totalReps: 3,
  },
];

export const CAMERA_ANGLES: CameraGoalSpec[] = [
  {
    id: 'front',
    labelAr: 'أمامي',
    labelEn: 'Front',
    pos: [0, 1.15, 3.4],
    target: [0, 0.88, 0],
  },
  {
    id: 'three_quarter',
    labelAr: 'مائل',
    labelEn: '3/4',
    pos: [1.8, 1.25, 2.6],
    target: [0, 0.88, 0],
  },
  {
    id: 'left',
    labelAr: 'يسار',
    labelEn: 'Left',
    pos: [-3.0, 1.15, 0.1],
    target: [0, 0.88, 0],
  },
  {
    id: 'back',
    labelAr: 'خلفي',
    labelEn: 'Back',
    pos: [0, 1.15, -3.4],
    target: [0, 0.88, 0],
  },
  {
    id: 'right',
    labelAr: 'يمين',
    labelEn: 'Right',
    pos: [3.0, 1.15, 0.1],
    target: [0, 0.88, 0],
  },
  {
    id: 'upper',
    labelAr: 'علوي',
    labelEn: 'Upper',
    pos: [0.2, 1.45, 1.7],
    target: [0, 1.25, 0],
  },
  {
    id: 'face',
    labelAr: 'وجه',
    labelEn: 'Face',
    pos: [0.1, 1.68, 0.95],
    target: [0, 1.64, 0],
  },
];

export function resolveCameraGoal(
  angleId: CameraAngleId,
  viewSelection: ViewSelection,
  lang: 'ar' | 'en' = 'ar',
  gender: GenderGroup = 'female',
  aspect = 16 / 9,
  drawerOpen = false,
): { pos: [number, number, number]; target: [number, number, number] } {
  const base = CAMERA_ANGLES.find((a) => a.id === angleId) ?? CAMERA_ANGLES[0];
  const isAll = viewSelection === 'all';
  const isMale = gender === 'male';
  const safeAspect = Number.isFinite(aspect) && aspect > 0.25 ? aspect : 16 / 9;
  const isPortrait = safeAspect < 0.95;

  // Compute horizontal FOV compensation so characters fit fully on narrow mobile screens
  const vFovRad = (36 * Math.PI) / 180;
  const tanHalfVFov = Math.tan(vFovRad * 0.5);
  const tanHalfHFov = tanHalfVFov * safeAspect;

  if (isAll) {
    // 10 pedestals spaced 1.04m apart span ~10.12m outer edge-to-edge (+ breathing margin = 10.9m)
    const lineupSpanWidth = 10.9;
    const distToFitWidth = (lineupSpanWidth * 0.5) / Math.max(0.11, tanHalfHFov);
    const distToFitHeight = 3.2 / tanHalfVFov;
    const neededFrontZ = Math.max(11.6, Math.min(44.0, Math.max(distToFitWidth, distToFitHeight)));

    // Only shift horizontally clear of the floating drawer when drawer is open on desktop
    const sideOffset = drawerOpen && !isPortrait ? (lang === 'ar' ? 0.55 : -0.55) : 0;
    const wideScale = neededFrontZ / 3.4;
    const allX = angleId === 'front' ? sideOffset : base.pos[0] * wideScale * 0.65 + sideOffset;
    const allY = isPortrait ? 2.15 : Math.max(1.55, base.pos[1] * 1.48);
    const allZ = angleId === 'front' ? neededFrontZ : base.pos[2] * wideScale * 0.85;
    return {
      pos: [allX, allY, allZ],
      target: [sideOffset, isPortrait ? 0.88 : 0.94, 0.15],
    };
  }

  // Solo athlete framing: target heights calibrated to male (~1.80m) vs female (~1.70m)
  const faceY = isMale ? 1.72 : 1.64;
  const upperY = isMale ? 1.32 : 1.24;
  const bodyY = isMale ? 0.93 : 0.88;
  const totalHeight = isMale ? 2.15 : 2.02;

  if (angleId === 'face') {
    const faceZoom = isPortrait ? 1.28 : 1.0;
    return {
      pos: [base.pos[0] * faceZoom, faceY + 0.04, base.pos[2] * faceZoom],
      target: [0, faceY, 0],
    };
  }

  if (angleId === 'upper') {
    const upperZoom = isPortrait ? 1.45 : 1.0;
    return {
      pos: [base.pos[0] * upperZoom, upperY + 0.2, base.pos[2] * upperZoom],
      target: [0, upperY, 0],
    };
  }

  // Ensure full body (head to pedestal plaque + open arms) fits cleanly on desktop and mobile portrait
  const soloMinHeightDist = (totalHeight * (isPortrait ? 0.66 : 0.56)) / tanHalfVFov;
  const soloMinWidthDist = (isPortrait ? 0.85 : 0.65) / Math.max(0.14, tanHalfHFov);
  const baseDist = Math.hypot(base.pos[0], base.pos[2]);
  const desiredDist = Math.max(baseDist, soloMinHeightDist, soloMinWidthDist);
  const scaleXZ = desiredDist / Math.max(0.01, baseDist);
  const sideOffset = drawerOpen && !isPortrait && angleId === 'front' ? (lang === 'ar' ? 0.22 : -0.22) : 0;

  return {
    pos: [base.pos[0] * scaleXZ + sideOffset, Math.max(base.pos[1], isPortrait ? 1.24 : 1.15), base.pos[2] * scaleXZ],
    target: [sideOffset, isPortrait ? bodyY - 0.04 : bodyY, 0],
  };
}

export function clampSpeed(speed: number): number {
  if (!Number.isFinite(speed)) return 1.0;
  return Math.min(MAX_SPEED, Math.max(MIN_SPEED, Math.round(speed * 100) / 100));
}

export function formatRepProgress(repCount: number, totalReps = 3): string {
  const safeTotal = Math.max(1, Math.floor(totalReps));
  const safeRep = Math.max(0, Math.min(safeTotal, Math.floor(repCount)));
  return `${safeRep}/${safeTotal}`;
}

export function computeWorkoutPercent(time: number, duration: number): number {
  if (!Number.isFinite(time) || !Number.isFinite(duration) || duration <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((time / duration) * 100)));
}

export function getWorkoutPhaseLabel(
  phaseKey: WorkoutPhaseKey,
  workoutId: WorkoutId | null,
  repCount: number,
  lang: 'ar' | 'en',
  targetReps = 3,
  currentSet = 1,
  targetSets = 1,
): string {
  const safeTotal = Math.max(1, Math.min(20, Math.floor(targetReps) || 3));
  const safeRep = Math.max(1, Math.min(safeTotal, Math.floor(repCount) || 1));
  const setSuffixEn = targetSets > 1 ? ` · Set ${currentSet}/${targetSets}` : '';
  const setSuffixAr = targetSets > 1 ? ` · مجموعة ${currentSet}/${targetSets}` : '';

  if (lang === 'en') {
    switch (phaseKey) {
      case 'walk_in':
        return 'Walking 3 steps forward';
      case 'pickup':
        return workoutId === 'pushup' ? 'Lowering into plank' : 'Bending to grip weight';
      case 'rep':
        return `Rep ${safeRep} of ${safeTotal}${setSuffixEn}`;
      case 'putdown':
        return workoutId === 'pushup' ? 'Standing back up' : 'Setting weight down';
      case 'walk_back':
        return 'Returning 3 steps back';
      case 'done':
        return targetSets > 1
          ? `Complete (${targetSets} sets × ${safeTotal})`
          : `Set complete (${safeTotal}/${safeTotal})`;
      default:
        return 'Ready';
    }
  }

  switch (phaseKey) {
    case 'walk_in':
      return 'التقدم ٣ خطوات للأمام';
    case 'pickup':
      return workoutId === 'pushup' ? 'النزول لوضع الضغط' : 'الانحناء لإمساك الوزن';
    case 'rep':
      return `العدة ${safeRep} من ${safeTotal}${setSuffixAr}`;
    case 'putdown':
      return workoutId === 'pushup' ? 'الوقوف باستقامة' : 'إعادة الوزن بهدوء';
    case 'walk_back':
      return 'العودة ٣ خطوات لمكان الوقوف';
    case 'done':
      return targetSets > 1
        ? `تم التمرين (${targetSets} مجموعات × ${safeTotal})`
        : `تمت المجموعة (${safeTotal}/${safeTotal})`;
    default:
      return 'جاهز';
  }
}

export function computeFollowTargetOffset(
  hipsZ: number,
  followEnabled: boolean,
  active: boolean,
): number {
  if (!followEnabled || !active || !Number.isFinite(hipsZ)) return 0;
  return Math.max(-0.5, Math.min(1.4, hipsZ));
}
