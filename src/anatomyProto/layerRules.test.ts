import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ALIGNMENT_PRESETS,
  computeAlignmentReport,
  computePulseSegmentWeights,
  getPresetById,
  resolveLogicalLayer,
  resolveStructureAppearance,
} from './layerRules.ts';

test('resolveLogicalLayer separates CNS structures from organs without losing other organs', () => {
  assert.equal(resolveLogicalLayer('organs', 'brain'), 'nerves');
  assert.equal(resolveLogicalLayer('organs', 'brainstem'), 'nerves');
  assert.equal(resolveLogicalLayer('organs', 'cerebellum'), 'nerves');
  assert.equal(resolveLogicalLayer('nerves', 'spinal_cord'), 'nerves');
  assert.equal(resolveLogicalLayer('nerves', 'cranial_nerves'), 'nerves');
  assert.equal(resolveLogicalLayer('organs', 'heart'), 'organs');
  assert.equal(resolveLogicalLayer('organs', 'liver'), 'organs');
  assert.equal(resolveLogicalLayer('skin', 'skin'), 'skin');
  assert.equal(resolveLogicalLayer('muscles', 'deltoid_l'), 'muscles');
  assert.equal(resolveLogicalLayer('skeleton', 'femur_l'), 'skeleton');
  assert.equal(resolveLogicalLayer('vessels', 'aorta'), 'vessels');
});

test('alignment presets keep clothing independent from unclothed skin', () => {
  const skinOnly = getPresetById('skin_only');
  assert.equal(skinOnly.state.skin.visible, true);
  assert.equal(skinOnly.state.clothing.visible, false);

  const skinClothing = getPresetById('skin_clothing');
  assert.equal(skinClothing.state.skin.visible, true);
  assert.equal(skinClothing.state.clothing.visible, true);

  const musclesBones = getPresetById('muscles_bones');
  assert.equal(musclesBones.state.muscles.visible, true);
  assert.equal(musclesBones.state.skeleton.visible, true);
  assert.equal(musclesBones.state.skin.visible, false);
  assert.equal(ALIGNMENT_PRESETS.length >= 7, true);
});

test('resolveStructureAppearance keeps base anatomical color strictly separate from activity color', () => {
  const base = resolveStructureAppearance({
    baseColorHex: '#c66c63',
    isSelected: false,
    activityLevel: 0,
    activityColorHex: '#22d3ee',
  });
  assert.equal(base.role, 'anatomical_base');
  assert.equal(base.baseColorHex, '#c66c63');
  assert.equal(base.emissiveIntensity, 0);

  const active = resolveStructureAppearance({
    baseColorHex: '#c66c63',
    isSelected: false,
    activityLevel: 0.85,
    activityColorHex: '#22d3ee',
  });
  assert.equal(active.role, 'educational_activity');
  assert.equal(active.baseColorHex, '#c66c63');
  assert.equal(active.emissiveHex, '#22d3ee');
  assert.equal(active.emissiveIntensity > 0.5, true);

  const selected = resolveStructureAppearance({
    baseColorHex: '#c66c63',
    isSelected: true,
    activityLevel: 0.5,
    activityColorHex: '#22d3ee',
  });
  assert.equal(selected.role, 'selected');
  assert.equal(selected.baseColorHex, '#c66c63');
});

test('computePulseSegmentWeights produces smooth traveling pulse across neural stages', () => {
  const startWeights = computePulseSegmentWeights(0.08, 4);
  assert.equal(startWeights.length, 4);
  assert.equal(startWeights[0] > startWeights[3], true);

  const endWeights = computePulseSegmentWeights(0.82, 4);
  assert.equal(endWeights[3] > endWeights[0], true);
  assert.deepEqual(computePulseSegmentWeights(0.5, 0), []);
});

test('computeAlignmentReport verifies inner layers stay inside skin bounds', () => {
  const aligned = computeAlignmentReport({
    skin: { minX: -0.33, maxX: 0.33, minY: 0, maxY: 1.72, minZ: -0.15, maxZ: 0.15, count: 1 },
    muscles: { minX: -0.31, maxX: 0.31, minY: 0.005, maxY: 1.58, minZ: -0.12, maxZ: 0.12, count: 41 },
    skeleton: { minX: -0.32, maxX: 0.32, minY: 0.008, maxY: 1.71, minZ: -0.13, maxZ: 0.13, count: 28 },
    organs: { minX: -0.12, maxX: 0.12, minY: 0.77, maxY: 1.70, minZ: -0.11, maxZ: 0.11, count: 30 },
  });
  assert.equal(aligned.allAlignedWithinTolerance, true);
  assert.equal(aligned.skinHeightM, 1.72);

  const misaligned = computeAlignmentReport({
    skin: { minX: -0.33, maxX: 0.33, minY: 0, maxY: 1.72, minZ: -0.15, maxZ: 0.15, count: 1 },
    skeleton: { minX: -0.60, maxX: 0.60, minY: 0.008, maxY: 1.71, minZ: -0.13, maxZ: 0.13, count: 28 },
  });
  assert.equal(misaligned.allAlignedWithinTolerance, false);
});
