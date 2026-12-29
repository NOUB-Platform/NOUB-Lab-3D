export type GenderGroup = 'female' | 'male';

export type AthleteId = '01' | '02' | '03' | '04' | '05' | '06' | '07' | '08' | '09' | '10';

export type ViewSelection = 'all' | AthleteId;

export type AthleteRigFamily = 'rocketbox' | 'dolores' | 'bip01' | 'rpm';

export type WorkoutId = 'dumbbell_curl' | 'barbell_curl' | 'pushup';

export type OutfitId = 'kill_bill' | 'bruce_lee' | 'taekwondo' | 'wetsuit' | 'base_skin';

export interface OutfitMeta {
  id: OutfitId;
  shaderIndex: number;
  labelAr: string;
  labelEn: string;
  descAr: string;
  descEn: string;
  swatchPrimary: string;
  swatchSecondary: string;
  swatchAccent: string;
}

export type ControlMode = 'rotate' | 'pan';

export type CameraAngleId =
  | 'front'
  | 'three_quarter'
  | 'left'
  | 'back'
  | 'right'
  | 'upper'
  | 'face';

export type WorkoutPhaseKey =
  | 'idle'
  | 'walk_in'
  | 'pickup'
  | 'rep'
  | 'putdown'
  | 'walk_back'
  | 'done';

export interface WorkoutStatus {
  active: boolean;
  finished: boolean;
  time: number;
  duration: number;
  repCount: number;
  targetReps: number;
  currentSet: number;
  targetSets: number;
  phaseKey: WorkoutPhaseKey;
}

export type VoiceProviderMode = 'auto' | 'local';
export type VoiceServerProvider = 'gemini' | 'openai_compatible' | 'none';

export interface VoiceCommand {
  action?:
    | 'start_workout'
    | 'stop'
    | 'pause'
    | 'resume'
    | 'replay'
    | 'hide_ui'
    | 'show_ui'
    | 'set_view_all'
    | 'open_anatomy';
  workout?: WorkoutId;
  reps?: number;
  sets?: number;
  speed?: number;
  angle?: CameraAngleId;
  gender?: GenderGroup;
  athleteId?: AthleteId;
  rawText: string;
  replyAr: string;
  replyEn: string;
  source: 'local' | 'ai';
  provider?: VoiceServerProvider;
}

export interface VoiceServerStatus {
  aiConfigured: boolean;
  provider: VoiceServerProvider;
}

export interface AthleteDesignMeta {
  id: AthleteId;
  index: number;
  gender: GenderGroup;
  family: AthleteRigFamily;
  modelUrl: string;
  nameAr: string;
  nameEn: string;
  sportAr: string;
  sportEn: string;
  archetypeAr: string;
  archetypeEn: string;
  targetHeightM: number;
  topColorHex: string;
  bottomColorHex: string;
  shoeColorHex: string;
  tintStrength: number;
}
