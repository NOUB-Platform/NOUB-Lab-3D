/**
 * Clearly labeled EDUCATIONAL SCHEMATIC neural-to-muscle overlay for the
 * isolated NOUB LAB anatomy prototype.
 *
 * IMPORTANT SCIENTIFIC DISTINCTION:
 * - The sourced BodyParts3D GLBs include real meshes for `brain`, `brainstem`,
 *   `cerebellum`, `cranial_nerves`, and a short (~4 cm) upper-cervical
 *   `spinal_cord` stub. They do NOT include a full thoracic/lumbar spinal cord
 *   or peripheral limb nerve meshes.
 * - This module constructs an illustrative `TubeGeometry` schematic anchored to
 *   the real loaded vertebral & muscle mesh centers so the user can inspect
 *   the neural-to-muscle signaling concept. Every mesh created here carries
 *   `userData.provenance = 'educational_schematic'` and uses an activity color
 *   strictly separated from the base anatomical palette.
 */

import * as THREE from 'three';
import { NeuralMusclePathwayDef } from './anatomyCatalog';
import { computePulseSegmentWeights } from './layerRules';

export interface SchematicNeuralController {
  group: THREE.Group;
  updatePulse: (progress: number, isActive: boolean) => void;
  setActivePathway: (pathwayId: NeuralMusclePathwayDef['id']) => void;
  dispose: () => void;
}

function getBoxCenter(boxes: Map<string, THREE.Box3>, key: string): THREE.Vector3 | null {
  const box = boxes.get(key);
  if (!box) return null;
  return box.getCenter(new THREE.Vector3());
}

function makeTube(
  points: THREE.Vector3[],
  radius: number,
  colorHex: number,
  opacity: number,
  name: string,
): { mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial; curve: THREE.CatmullRomCurve3 } {
  const curve = new THREE.CatmullRomCurve3(points, false, 'catmullrom', 0.45);
  const geom = new THREE.TubeGeometry(curve, 36, radius, 10, false);
  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    emissive: colorHex,
    emissiveIntensity: 0.14,
    roughness: 0.42,
    metalness: 0.08,
    transparent: opacity < 1,
    opacity,
  });
  const mesh = new THREE.Mesh(geom, mat);
  mesh.name = name;
  mesh.userData = {
    isSchematicNeural: true,
    provenance: 'educational_schematic',
  };
  return { mesh, mat, curve };
}

export function buildSchematicNeuralLayer(
  boxes: Map<string, THREE.Box3>,
  initialPathway: NeuralMusclePathwayDef,
): SchematicNeuralController {
  const group = new THREE.Group();
  group.name = 'neural_schematic_overlay';

  const brainC = getBoxCenter(boxes, 'brain') ?? new THREE.Vector3(0, 1.62, -0.02);
  const brainstemBox = boxes.get('brainstem');
  const brainstemC = brainstemBox
    ? brainstemBox.getCenter(new THREE.Vector3())
    : new THREE.Vector3(0, 1.56, -0.03);
  const cervicalBox = boxes.get('spine_cervical');
  const thoracicBox = boxes.get('spine_thoracic');
  const lumbarBox = boxes.get('spine_lumbar');
  const pelvisBox = boxes.get('pelvis');
  const upperArmBox = boxes.get('upper_arm_muscles_l');
  const deltoidBox = boxes.get('deltoid_l');
  const quadBox = boxes.get('quadriceps_l');

  // Anchor points slightly posterior inside the vertebral canal
  const canalZ = (b: THREE.Box3 | undefined, fallbackZ: number) =>
    b ? THREE.MathUtils.lerp(b.min.z, b.max.z, 0.34) : fallbackZ;

  const cordTop = new THREE.Vector3(
    brainstemC.x,
    brainstemBox ? brainstemBox.min.y : brainstemC.y - 0.03,
    canalZ(cervicalBox, brainstemC.z),
  );
  const cordC5 = new THREE.Vector3(
    0,
    cervicalBox ? THREE.MathUtils.lerp(cervicalBox.min.y, cervicalBox.max.y, 0.42) : 1.48,
    canalZ(cervicalBox, -0.045),
  );
  const cordT4 = new THREE.Vector3(
    0,
    thoracicBox ? THREE.MathUtils.lerp(thoracicBox.min.y, thoracicBox.max.y, 0.72) : 1.36,
    canalZ(thoracicBox, -0.068),
  );
  const cordT12 = new THREE.Vector3(
    0,
    thoracicBox ? thoracicBox.min.y : 1.13,
    canalZ(thoracicBox, -0.055),
  );
  const cordL2 = new THREE.Vector3(
    0,
    lumbarBox ? THREE.MathUtils.lerp(lumbarBox.min.y, lumbarBox.max.y, 0.52) : 1.07,
    canalZ(lumbarBox, -0.045),
  );
  const cordCaudaEnd = new THREE.Vector3(
    0,
    pelvisBox ? THREE.MathUtils.lerp(pelvisBox.min.y, pelvisBox.max.y, 0.6) : 0.94,
    canalZ(pelvisBox, -0.05),
  );

  // Full schematic spinal cord extending from the real upper-cervical stub to L2/cauda
  const cordTube = makeTube(
    [cordTop, cordC5, cordT4, cordT12, cordL2, cordCaudaEnd],
    0.0062,
    0xd9b329,
    0.92,
    'schematic_spinal_cord_extension',
  );
  group.add(cordTube.mesh);

  // Symmetric faint peripheral nerve guides (brachial & femoral/sciatic schematics)
  const armTargetL = upperArmBox
    ? upperArmBox.getCenter(new THREE.Vector3())
    : new THREE.Vector3(0.18, 1.24, -0.02);
  const shoulderL = deltoidBox
    ? new THREE.Vector3(deltoidBox.min.x + 0.03, THREE.MathUtils.lerp(deltoidBox.min.y, deltoidBox.max.y, 0.55), THREE.MathUtils.lerp(deltoidBox.min.z, deltoidBox.max.z, 0.45))
    : new THREE.Vector3(0.14, 1.37, -0.03);

  const legTargetL = quadBox
    ? quadBox.getCenter(new THREE.Vector3())
    : new THREE.Vector3(0.09, 0.68, 0.015);
  const hipPassL = new THREE.Vector3(
    pelvisBox ? pelvisBox.max.x * 0.58 : 0.085,
    pelvisBox ? pelvisBox.min.y + 0.08 : 0.91,
    pelvisBox ? pelvisBox.max.z * 0.45 : 0.01,
  );

  // Segment-by-segment tubes for Upper Limb Motor Pathway (Left)
  const cortexPoint = new THREE.Vector3(
    brainC.x + 0.024,
    brainC.y + 0.038,
    brainC.z + 0.01,
  );
  const upperPathPoints = [
    cortexPoint,
    brainstemC.clone(),
    cordC5.clone(),
    new THREE.Vector3(cordC5.x + 0.06, cordC5.y - 0.03, shoulderL.z),
    shoulderL.clone(),
    armTargetL.clone(),
  ];

  // Segment-by-segment tubes for Lower Limb Motor Pathway (Left)
  const lowerPathPoints = [
    cortexPoint.clone().add(new THREE.Vector3(-0.008, 0.005, 0)),
    brainstemC.clone(),
    cordC5.clone(),
    cordT4.clone(),
    cordT12.clone(),
    cordL2.clone(),
    hipPassL.clone(),
    legTargetL.clone(),
  ];

  // Right-side quiet anatomical reference nerve branches (subtle gold)
  const armRightRef = makeTube(
    [
      cordC5.clone(),
      new THREE.Vector3(-0.06, cordC5.y - 0.03, shoulderL.z),
      new THREE.Vector3(-shoulderL.x, shoulderL.y, shoulderL.z),
      new THREE.Vector3(-armTargetL.x, armTargetL.y, armTargetL.z),
    ],
    0.0032,
    0xd4a72c,
    0.45,
    'schematic_brachial_ref_r',
  );
  const legRightRef = makeTube(
    [
      cordL2.clone(),
      new THREE.Vector3(-hipPassL.x, hipPassL.y, hipPassL.z),
      new THREE.Vector3(-legTargetL.x, legTargetL.y, legTargetL.z),
    ],
    0.0035,
    0xd4a72c,
    0.45,
    'schematic_femoral_ref_r',
  );
  group.add(armRightRef.mesh, legRightRef.mesh);

  const upperMain = makeTube(upperPathPoints, 0.0055, 0x22d3ee, 0.96, 'schematic_pathway_upper_limb');
  const lowerMain = makeTube(lowerPathPoints, 0.0055, 0xf59e0b, 0.96, 'schematic_pathway_lower_limb');
  group.add(upperMain.mesh, lowerMain.mesh);

  // Subtle traveling educational impulse sphere (distinct high-contrast beacon)
  const pulseGeom = new THREE.SphereGeometry(0.018, 16, 16);
  const pulseMat = new THREE.MeshBasicMaterial({ color: 0x67e8f9 });
  const pulseOrb = new THREE.Mesh(pulseGeom, pulseMat);
  pulseOrb.name = 'educational_signal_pulse';
  group.add(pulseOrb);

  // Outer halo ring around the pulse orb
  const haloGeom = new THREE.SphereGeometry(0.029, 14, 14);
  const haloMat = new THREE.MeshBasicMaterial({
    color: 0x22d3ee,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
  });
  const haloOrb = new THREE.Mesh(haloGeom, haloMat);
  pulseOrb.add(haloOrb);

  // Small waypoint markers at key relay hubs
  const hubGeom = new THREE.SphereGeometry(0.0095, 10, 10);
  const hubMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xd97706,
    emissiveIntensity: 0.35,
    roughness: 0.3,
  });
  const hubs: THREE.Mesh[] = [];
  for (const pt of [cortexPoint, brainstemC, cordC5, cordL2]) {
    const h = new THREE.Mesh(hubGeom, hubMat);
    h.position.copy(pt);
    group.add(h);
    hubs.push(h);
  }

  let activeId: NeuralMusclePathwayDef['id'] = initialPathway.id;

  const setActivePathway = (pathwayId: NeuralMusclePathwayDef['id']) => {
    activeId = pathwayId;
    const isUpper = pathwayId === 'upper_limb_flexion';
    upperMain.mat.opacity = isUpper ? 0.98 : 0.25;
    upperMain.mat.transparent = !isUpper;
    upperMain.mat.color.setHex(isUpper ? 0x22d3ee : 0xb59528);
    upperMain.mat.emissive.setHex(isUpper ? 0x06b6d4 : 0x7c610e);

    lowerMain.mat.opacity = !isUpper ? 0.98 : 0.25;
    lowerMain.mat.transparent = isUpper;
    lowerMain.mat.color.setHex(!isUpper ? 0xf59e0b : 0xb59528);
    lowerMain.mat.emissive.setHex(!isUpper ? 0xd97706 : 0x7c610e);

    pulseMat.color.setHex(isUpper ? 0xa5f3fc : 0xfde68a);
    haloMat.color.setHex(isUpper ? 0x22d3ee : 0xf59e0b);
  };

  setActivePathway(initialPathway.id);

  const updatePulse = (progress: number, isActive: boolean) => {
    pulseOrb.visible = isActive;
    if (!isActive) {
      upperMain.mat.emissiveIntensity = 0.14;
      lowerMain.mat.emissiveIntensity = 0.14;
      return;
    }
    const isUpper = activeId === 'upper_limb_flexion';
    const curve = isUpper ? upperMain.curve : lowerMain.curve;
    const t = ((progress % 1) + 1) % 1;
    pulseOrb.position.copy(curve.getPointAt(t));

    const weights = computePulseSegmentWeights(t, 4);
    const midEnergy = Math.max(...weights, 0.2);
    if (isUpper) {
      upperMain.mat.emissiveIntensity = 0.24 + midEnergy * 0.55;
      lowerMain.mat.emissiveIntensity = 0.08;
    } else {
      lowerMain.mat.emissiveIntensity = 0.24 + midEnergy * 0.55;
      upperMain.mat.emissiveIntensity = 0.08;
    }
  };

  const dispose = () => {
    for (const item of [cordTube, armRightRef, legRightRef, upperMain, lowerMain]) {
      item.mesh.geometry.dispose();
      item.mat.dispose();
    }
    pulseGeom.dispose();
    pulseMat.dispose();
    haloGeom.dispose();
    haloMat.dispose();
    hubGeom.dispose();
    hubMat.dispose();
  };

  return { group, updatePulse, setActivePathway, dispose };
}
