/**
 * Pure layer-visibility, provenance separation, alignment checks, and
 * educational neural-pathway calculation rules for the isolated NOUB LAB
 * layered-anatomy prototype.
 *
 * Kept strictly free of DOM / Three.js imports so it can be unit-tested with
 * `node:test`.
 */

export type AnatomySex = 'male' | 'female';

export type AnatomyLayerId =
  | 'skin'
  | 'clothing'
  | 'muscles'
  | 'skeleton'
  | 'organs'
  | 'vessels'
  | 'nerves';

/**
 * Strict provenance classification so real geometry, verified ontology data,
 * procedural visuals, mathematical models, and educational estimates are never
 * mixed or misrepresented as clinical/EMG measurements.
 */
export type DataProvenance =
  | 'sourced_mesh'
  | 'derived_shell'
  | 'procedural_texture'
  | 'educational_schematic'
  | 'simulation_model'
  | 'educational_estimate';

export interface LayerConfig {
  visible: boolean;
  opacity: number; // 0..1
}

export type LayerState = Record<AnatomyLayerId, LayerConfig>;

export type AlignmentPresetId =
  | 'skin_only'
  | 'skin_clothing'
  | 'muscles_only'
  | 'bones_only'
  | 'muscles_bones'
  | 'organs_only'
  | 'nervous_system'
  | 'full_layered';

export interface AlignmentPreset {
  id: AlignmentPresetId;
  labelAr: string;
  labelEn: string;
  state: LayerState;
  showSchematicNerves?: boolean;
  showFiberTexture?: boolean;
}

export interface BoundingBoxSummary {
  minY: number;
  maxY: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  count: number;
}

export interface LayerAlignmentCheck {
  layer: AnatomyLayerId;
  heightM: number;
  centerXM: number;
  footGapM: number;
  insideSkinX: boolean;
  insideSkinY: boolean;
}

export interface AlignmentReport {
  skinHeightM: number;
  skinCenterXM: number;
  checks: LayerAlignmentCheck[];
  allAlignedWithinTolerance: boolean;
}

export const ALL_ANATOMY_LAYERS: AnatomyLayerId[] = [
  'skin',
  'clothing',
  'muscles',
  'skeleton',
  'organs',
  'vessels',
  'nerves',
];

/**
 * Structures whose upstream catalog `system` is `"organs"` but belong to the
 * Central Nervous System for layered inspection. The original upstream system
 * label is always preserved in the inspector metadata.
 */
export const CNS_KEYS_FROM_ORGANS = new Set<string>([
  'brain',
  'brainstem',
  'cerebellum',
  'pituitary',
]);

export function resolveLogicalLayer(
  upstreamSystem: string,
  catalogKey: string,
): AnatomyLayerId {
  if (upstreamSystem === 'nerves' || CNS_KEYS_FROM_ORGANS.has(catalogKey)) {
    return 'nerves';
  }
  switch (upstreamSystem) {
    case 'skin':
      return 'skin';
    case 'muscles':
      return 'muscles';
    case 'skeleton':
      return 'skeleton';
    case 'vessels':
      return 'vessels';
    case 'organs':
    default:
      return 'organs';
  }
}

export function clampOpacity(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.max(0.05, Math.min(1, value));
}

function makeState(overrides: Partial<Record<AnatomyLayerId, Partial<LayerConfig>>>): LayerState {
  const base: LayerState = {
    skin: { visible: false, opacity: 1 },
    clothing: { visible: false, opacity: 1 },
    muscles: { visible: false, opacity: 1 },
    skeleton: { visible: false, opacity: 1 },
    organs: { visible: false, opacity: 1 },
    vessels: { visible: false, opacity: 1 },
    nerves: { visible: false, opacity: 1 },
  };
  for (const layer of ALL_ANATOMY_LAYERS) {
    const patch = overrides[layer];
    if (patch) {
      base[layer] = {
        visible: patch.visible ?? base[layer].visible,
        opacity: patch.opacity !== undefined ? clampOpacity(patch.opacity) : base[layer].opacity,
      };
    }
  }
  return base;
}

export const ALIGNMENT_PRESETS: AlignmentPreset[] = [
  {
    id: 'skin_only',
    labelAr: 'الجلد فقط',
    labelEn: 'Skin Only',
    state: makeState({
      skin: { visible: true, opacity: 1 },
    }),
  },
  {
    id: 'skin_clothing',
    labelAr: 'الجلد + ملابس',
    labelEn: 'Skin + Clothing',
    state: makeState({
      skin: { visible: true, opacity: 1 },
      clothing: { visible: true, opacity: 1 },
    }),
  },
  {
    id: 'muscles_only',
    labelAr: 'العضلات فقط',
    labelEn: 'Muscles Only',
    state: makeState({
      muscles: { visible: true, opacity: 1 },
    }),
    showFiberTexture: true,
  },
  {
    id: 'bones_only',
    labelAr: 'العظام فقط',
    labelEn: 'Bones Only',
    state: makeState({
      skeleton: { visible: true, opacity: 1 },
    }),
  },
  {
    id: 'muscles_bones',
    labelAr: 'عضلات + عظام',
    labelEn: 'Muscles + Bones',
    state: makeState({
      muscles: { visible: true, opacity: 0.62 },
      skeleton: { visible: true, opacity: 1 },
    }),
    showFiberTexture: false,
  },
  {
    id: 'organs_only',
    labelAr: 'الأعضاء + الأوعية',
    labelEn: 'Organs & Vessels',
    state: makeState({
      organs: { visible: true, opacity: 1 },
      vessels: { visible: true, opacity: 0.85 },
      skeleton: { visible: true, opacity: 0.24 },
    }),
  },
  {
    id: 'nervous_system',
    labelAr: 'الجهاز العصبي',
    labelEn: 'Nervous System',
    state: makeState({
      nerves: { visible: true, opacity: 1 },
      skeleton: { visible: true, opacity: 0.14 },
      muscles: { visible: true, opacity: 0.12 },
    }),
    showSchematicNerves: true,
  },
  {
    id: 'full_layered',
    labelAr: 'كل الطبقات',
    labelEn: 'Full Layered',
    state: makeState({
      skin: { visible: true, opacity: 0.22 },
      muscles: { visible: true, opacity: 0.55 },
      skeleton: { visible: true, opacity: 0.95 },
      organs: { visible: true, opacity: 0.92 },
      vessels: { visible: true, opacity: 0.78 },
      nerves: { visible: true, opacity: 1 },
    }),
    showSchematicNerves: true,
  },
];

export const DEFAULT_PRESET_ID: AlignmentPresetId = 'muscles_bones';

export function getPresetById(id: AlignmentPresetId): AlignmentPreset {
  return ALIGNMENT_PRESETS.find((p) => p.id === id) ?? ALIGNMENT_PRESETS[0];
}

export function cloneLayerState(state: LayerState): LayerState {
  const next = {} as LayerState;
  for (const layer of ALL_ANATOMY_LAYERS) {
    next[layer] = { ...state[layer] };
  }
  return next;
}

export interface StructureColorDecision {
  baseColorHex: string;
  emissiveHex: string;
  emissiveIntensity: number;
  role: 'anatomical_base' | 'selected' | 'educational_activity';
}

/**
 * Strictly separates the base anatomical color from educational activation
 * color and selection highlights. Base color is never overwritten.
 */
export function resolveStructureAppearance(params: {
  baseColorHex: string;
  isSelected: boolean;
  activityLevel: number; // 0..1 illustrative/educational only
  activityColorHex: string;
}): StructureColorDecision {
  const clampedActivity = Math.max(0, Math.min(1, params.activityLevel));
  if (params.isSelected) {
    return {
      baseColorHex: params.baseColorHex,
      emissiveHex: '#facc15',
      emissiveIntensity: 0.52,
      role: 'selected',
    };
  }
  if (clampedActivity > 0.02) {
    return {
      baseColorHex: params.baseColorHex,
      emissiveHex: params.activityColorHex,
      emissiveIntensity: 0.18 + clampedActivity * 0.62,
      role: 'educational_activity',
    };
  }
  return {
    baseColorHex: params.baseColorHex,
    emissiveHex: '#000000',
    emissiveIntensity: 0,
    role: 'anatomical_base',
  };
}

/**
 * Computes normalized traveling impulse weights (0..1) across a neural pathway
 * with `segmentCount` discrete stages (e.g. Cortex → Brainstem → Spinal Cord →
 * Peripheral Nerve → Target Muscle).
 */
export function computePulseSegmentWeights(
  progress: number,
  segmentCount: number,
): number[] {
  if (segmentCount <= 0) return [];
  const wrapped = ((progress % 1) + 1) % 1;
  const cursor = wrapped * (segmentCount + 0.5);
  const weights: number[] = [];
  for (let i = 0; i < segmentCount; i++) {
    const dist = Math.abs(cursor - (i + 0.5));
    const w = Math.max(0, 1 - dist / 1.15);
    weights.push(Number((w * w * (3 - 2 * w)).toFixed(4)));
  }
  return weights;
}

/**
 * Evaluates mathematical coordinate alignment of inner anatomical layers
 * against the outer unclothed skin surface bounds (in meters, Y-up).
 */
export function computeAlignmentReport(
  boundsByLayer: Partial<Record<AnatomyLayerId, BoundingBoxSummary>>,
  toleranceM = 0.025,
): AlignmentReport {
  const skin = boundsByLayer.skin;
  if (!skin) {
    return {
      skinHeightM: 0,
      skinCenterXM: 0,
      checks: [],
      allAlignedWithinTolerance: false,
    };
  }
  const skinHeightM = skin.maxY - skin.minY;
  const skinCenterXM = (skin.minX + skin.maxX) / 2;
  const layersToCheck: AnatomyLayerId[] = ['muscles', 'skeleton', 'organs', 'vessels', 'nerves'];
  const checks: LayerAlignmentCheck[] = [];

  for (const layer of layersToCheck) {
    const b = boundsByLayer[layer];
    if (!b || b.count === 0) continue;
    const heightM = b.maxY - b.minY;
    const centerXM = (b.minX + b.maxX) / 2;
    const footGapM = b.minY - skin.minY;
    const insideSkinX =
      b.minX >= skin.minX - toleranceM && b.maxX <= skin.maxX + toleranceM;
    const insideSkinY =
      b.minY >= skin.minY - toleranceM && b.maxY <= skin.maxY + toleranceM;
    checks.push({
      layer,
      heightM: Number(heightM.toFixed(4)),
      centerXM: Number(centerXM.toFixed(4)),
      footGapM: Number(footGapM.toFixed(4)),
      insideSkinX,
      insideSkinY,
    });
  }

  return {
    skinHeightM: Number(skinHeightM.toFixed(4)),
    skinCenterXM: Number(skinCenterXM.toFixed(4)),
    checks,
    allAlignedWithinTolerance:
      checks.length > 0 && checks.every((c) => c.insideSkinX && c.insideSkinY),
  };
}
