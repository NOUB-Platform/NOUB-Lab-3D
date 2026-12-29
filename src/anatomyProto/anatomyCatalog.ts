/**
 * Scientific catalog & provenance definitions for the isolated NOUB LAB
 * layered-anatomy prototype.
 *
 * Strictly separates four domains:
 *   1. Geometry reference (GLB node key, mesh source, triangle/fiber status)
 *   2. Medical / anatomical metadata (verified source labels & system)
 *   3. Simulation model role (kinematic/neuromuscular placeholder tags)
 *   4. Educational estimates (illustrative neural-to-muscle pathways — NEVER
 *      presented as measured EMG or clinical diagnostics)
 */

import { AnatomyLayerId, AnatomySex, DataProvenance } from './layerRules';

export interface UpstreamCatalogEntry {
  key: string;
  label: string;
  system: string;
  category: string;
  color: string;
  sex?: AnatomySex;
  anchor?: [number, number, number];
  anchorFemale?: [number, number, number];
}

export interface AnatomyAttribution {
  projectName: string;
  repoUrl: string;
  commitSha: string;
  modelsLicense: string;
  modelsLicenseUrl: string;
  codeLicense: string;
  creditLine: string;
  sources: Array<{
    name: string;
    scope: string;
    license: string;
    url: string;
    notes: string;
  }>;
  limitations: string[];
}

export const OPEN_ANATOMY_ATTRIBUTION: AnatomyAttribution = {
  projectName: 'open-anatomy-3d (prototype dataset)',
  repoUrl: 'https://github.com/MervinR07/open-anatomy-3d',
  commitSha: 'c050aa7b1bc56ceed668199b01ea017341928d7b',
  modelsLicense: 'CC BY 4.0',
  modelsLicenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
  codeLicense: 'MIT',
  creditLine:
    'Anatomy: BodyParts3D © The Database Center for Life Science (CC BY 4.0); female organs: Human Reference Atlas 3D Reference Organs, HuBMAP (CC BY 4.0); female body: MakeHuman hm08 (CC0 1.0). Modified by open-anatomy-3d (CC BY 4.0).',
  sources: [
    {
      name: 'BodyParts3D 4.0 (DBCLS)',
      scope: 'الهيكل العظمي، العضلات المجمّعة، الأعضاء، الأوعية، الدماغ والأعصاب القحفية، جلد الذكر',
      license: 'CC BY 4.0',
      url: 'https://dbarchive.biosciencedbc.jp/data/bodyparts3d/LATEST/',
      notes: 'ملاحظة قانونية موثقة: ملفات OBJ الأصلية لعام 2013 تحمل ترويسة CC BY-SA 2.1 JP، بينما يعتمد README الرسمي بتاريخ 2025-02-27 ترخيص CC BY 4.0.',
    },
    {
      name: 'MakeHuman hm08 (Female base body)',
      scope: 'سطح الجلد الطبيعي للأنثى بدون ملابس (موضوع في نفس الوضعية التشريحية)',
      license: 'CC0 1.0',
      url: 'https://github.com/makehumancommunity/makehuman',
      notes: 'تم توفيق الأعضاء والعظام والعضلات داخل هذا المجسم عبر Thin-Plate Spline بـ 600 علامة مرجعية.',
    },
    {
      name: 'HuBMAP Human Reference Atlas (v1.10 United Female)',
      scope: 'الأعضاء الأنثوية (الثدي، الرحم، المبايض، قنوات فالوب، المهبل)',
      license: 'CC BY 4.0',
      url: 'https://cdn.humanatlas.io/digital-objects/ref-organ/united-female/v1.10/',
      notes: 'مستخرجة ومخففة لتناسب نفس نظام الإحداثيات (متر، محور Y للأعلى).',
    },
  ],
  limitations: [
    'العضلات الحالية 41 مجموعة تشريحية (ليست 600+ عضلة منفردة بعد)، ولا توجد هندسة ثلاثية الأبعاد منفصلة للألياف العضلية (Muscle Fibers).',
    'ملف spinal_cord الأصلي في هذا النموذج يمثل جزءًا عنقيًا علويًا قصيرًا (~3.5–4 سم) فقط؛ لا يتضمن الحبل الشوكي الكامل أو الأعصاب الطرفية (الضفيرة العضدية/الوركية).',
    'امتداد الحبل الشوكي ومسارات الأعصاب الطرفية في هذا النموذج الأولي هما رسم تخطيطي تعليمي (educational_schematic) مستند إلى مراكز الفقرات والعضلات المحمّلة، وليس مسحًا طبيًا.',
    'طبقة الملابس الاختيارية هي قشرة تجريبية مستقلة (+8 مم من سطح الجلد) لإثبات فصل الملابس عن الجلد؛ الإنتاج النهائي يحتاج أصول ملابس مخصّصة.',
    'لا يحتوي النموذج على أرقام نشاط EMG مقاسة؛ أي تلوين للنشاط هو تقدير تعليمي منفصل تمامًا عن اللون التشريحي الأساسي.',
  ],
};

export const LAYER_LABELS: Record<
  AnatomyLayerId,
  { ar: string; en: string; color: string; provenanceAr: string; provenanceEn: string }
> = {
  skin: {
    ar: 'الجلد الخارجي (بدون ملابس)',
    en: 'External Skin (Unclothed)',
    color: '#d9a88c',
    provenanceAr: 'هندسة أصلية (BodyParts3D / MakeHuman)',
    provenanceEn: 'Sourced base mesh (BodyParts3D / MakeHuman)',
  },
  clothing: {
    ar: 'ملابس رياضية اختيارية',
    en: 'Optional Removable Clothing',
    color: '#2563eb',
    provenanceAr: 'قشرة مستقلة تجريبية (+8 مم من الجلد)',
    provenanceEn: 'Derived independent shell (+8 mm offset)',
  },
  muscles: {
    ar: 'العضلات (41 مجموعة)',
    en: 'Muscles (41 Groups)',
    color: '#b8473f',
    provenanceAr: 'هندسة مجمّعة (بدون ألياف 3D منفصلة)',
    provenanceEn: 'Grouped muscles (no separate 3D myofibers)',
  },
  skeleton: {
    ar: 'الهيكل العظمي (28 منطقة)',
    en: 'Skeleton (28 Regions)',
    color: '#e5dcc5',
    provenanceAr: 'هندسة أصلية (BodyParts3D)',
    provenanceEn: 'Sourced skeletal regions (BodyParts3D)',
  },
  organs: {
    ar: 'الأعضاء الداخلية',
    en: 'Internal Organs',
    color: '#c97b74',
    provenanceAr: 'هندسة أصلية (BodyParts3D / HRA)',
    provenanceEn: 'Sourced visceral organs (BodyParts3D / HRA)',
  },
  vessels: {
    ar: 'الأوعية الدموية',
    en: 'Vessels',
    color: '#9b2c2c',
    provenanceAr: 'هندسة أصلية (BodyParts3D)',
    provenanceEn: 'Sourced cardiovascular vessels (BodyParts3D)',
  },
  nerves: {
    ar: 'الجهاز العصبي',
    en: 'Nervous System',
    color: '#eab308',
    provenanceAr: 'دماغ وأعصاب قحفية موثقة + مسار تخطيطي تعليمي',
    provenanceEn: 'Sourced CNS + educational schematic pathways',
  },
};

export const ARABIC_STRUCTURE_NAMES: Record<string, string> = {
  skin: 'الجلد الخارجي (بدون ملابس)',
  skull: 'الجمجمة',
  mandible: 'الفك السفلي',
  teeth: 'الأسنان واللثة',
  spine_cervical: 'العمود الفقري العنقي',
  spine_thoracic: 'العمود الفقري الصدري',
  spine_lumbar: 'العمود الفقري القطني',
  pelvis: 'الحوض والعجز',
  sternum: 'عظم القص',
  ribs_l: 'الأضلاع (يسار)',
  ribs_r: 'الأضلاع (يمين)',
  clavicle_l: 'الترقوة (يسار)',
  clavicle_r: 'الترقوة (يمين)',
  scapula_l: 'لوح الكتف (يسار)',
  scapula_r: 'لوح الكتف (يمين)',
  humerus_l: 'عظم العضد (يسار)',
  humerus_r: 'عظم العضد (يمين)',
  forearm_l: 'عظما الساعد (يسار)',
  forearm_r: 'عظما الساعد (يمين)',
  hand_l: 'عظام اليد (يسار)',
  hand_r: 'عظام اليد (يمين)',
  femur_l: 'عظم الفخذ (يسار)',
  femur_r: 'عظم الفخذ (يمين)',
  patella_l: 'الرضفة (يسار)',
  patella_r: 'الرضفة (يمين)',
  lower_leg_l: 'عظما الساق (يسار)',
  lower_leg_r: 'عظما الساق (يمين)',
  foot_l: 'عظام القدم (يسار)',
  foot_r: 'عظام القدم (يمين)',
  brain: 'الدماغ (المخ)',
  brainstem: 'جذع الدماغ',
  cerebellum: 'المخيخ',
  pituitary: 'الغدة النخامية',
  cranial_nerves: 'الأعصاب القحفية والعينية',
  spinal_cord: 'النخاع الشوكي (الجزء العنقي العلوي فقط في النموذج)',
  heart: 'القلب',
  lung_l: 'الرئة (يسار)',
  lung_r: 'الرئة (يمين)',
  liver: 'الكبد',
  stomach: 'المعدة',
  spleen: 'الطحال',
  pancreas: 'البنكرياس',
  kidney_l: 'الكلية (يسار)',
  kidney_r: 'الكلية (يمين)',
  colon: 'الأمعاء الغليظة (القولون)',
  small_intestine: 'الأمعاء الدقيقة',
  bladder: 'المثانة البولية',
  abdominal_muscles: 'عضلات جدار البطن',
  chest_muscles_l: 'عضلات الصدر (يسار)',
  chest_muscles_r: 'عضلات الصدر (يمين)',
  deltoid_l: 'العضلة الدالية / الكتف (يسار)',
  deltoid_r: 'العضلة الدالية / الكتف (يمين)',
  trapezius_l: 'العضلة شبه المنحرفة (يسار)',
  trapezius_r: 'العضلة شبه المنحرفة (يمين)',
  back_muscles_l: 'عضلات الظهر (يسار)',
  back_muscles_r: 'عضلات الظهر (يمين)',
  upper_arm_muscles_l: 'عضلات أعلى الذراع (يسار)',
  upper_arm_muscles_r: 'عضلات أعلى الذراع (يمين)',
  forearm_muscles_l: 'عضلات الساعد (يسار)',
  forearm_muscles_r: 'عضلات الساعد (يمين)',
  hand_muscles_l: 'عضلات اليد (يسار)',
  hand_muscles_r: 'عضلات اليد (يمين)',
  gluteal_l: 'عضلات الألوية (يسار)',
  gluteal_r: 'عضلات الألوية (يمين)',
  quadriceps_l: 'العضلة الرباعية / أمام الفخذ (يسار)',
  quadriceps_r: 'العضلة الرباعية / أمام الفخذ (يمين)',
  hamstrings_l: 'أوتار الركبة / خلف الفخذ (يسار)',
  hamstrings_r: 'أوتار الركبة / خلف الفخذ (يمين)',
  adductors_l: 'مقربات الفخذ / الداخل (يسار)',
  adductors_r: 'مقربات الفخذ / الداخل (يمين)',
  calf_l: 'عضلة السمانة (يسار)',
  calf_r: 'عضلة السمانة (يمين)',
  shin_muscles_l: 'عضلات مقدمة الساق (يسار)',
  shin_muscles_r: 'عضلات مقدمة الساق (يمين)',
  foot_muscles_l: 'عضلات القدم (يسار)',
  foot_muscles_r: 'عضلات القدم (يمين)',
  diaphragm: 'الحجاب الحاجز',
  rotator_cuff_l: 'الكفة المدورة (يسار)',
  rotator_cuff_r: 'الكفة المدورة (يمين)',
  iliopsoas_l: 'عضلة ثني الورك (يسار)',
  iliopsoas_r: 'عضلة ثني الورك (يمين)',
  neck_muscles_l: 'عضلات الرقبة (يسار)',
  neck_muscles_r: 'عضلات الرقبة (يمين)',
  shoulder_muscles_l: 'عضلات حزام الكتف (يسار)',
  shoulder_muscles_r: 'عضلات حزام الكتف (يمين)',
  intercostals_l: 'العضلات الوربية (يسار)',
  intercostals_r: 'العضلات الوربية (يمين)',
  pelvic_floor: 'قاع الحوض',
  aorta: 'الشريان الأبهر',
  coronary_arteries: 'الشرايين التاجية',
  pulmonary_vessels: 'الأوعية الرئوية',
  vena_cava_superior: 'الوريد الأجوف العلوي',
  vena_cava_inferior: 'الوريد الأجوف السفلي',
  breast_l: 'الثدي / النسيج الغدي (يسار)',
  breast_r: 'الثدي / النسيج الغدي (يمين)',
  uterus: 'الرحم',
  ovary_l: 'المبيض (يسار)',
  ovary_r: 'المبيض (يمين)',
  fallopian_tubes: 'قناتا فالوب',
  vagina: 'المهبل',
  prostate: 'البروستاتا',
  reproductive: 'الأعضاء التناسلية الذكرية',
};

export interface NeuralPathwayStage {
  id: string;
  labelAr: string;
  labelEn: string;
  nodeKey: string | null;
  provenance: DataProvenance;
}

export interface NeuralMusclePathwayDef {
  id: 'upper_limb_flexion' | 'lower_limb_extension';
  labelAr: string;
  labelEn: string;
  descriptionAr: string;
  descriptionEn: string;
  activityColorHex: string;
  targetMuscleKey: string;
  stages: NeuralPathwayStage[];
  caveatAr: string;
  caveatEn: string;
}

export const EDUCATIONAL_NEURAL_PATHWAYS: NeuralMusclePathwayDef[] = [
  {
    id: 'upper_limb_flexion',
    labelAr: 'مسار الذراع العلوي (ثني المرفق — تخطيطي)',
    labelEn: 'Upper Arm Pathway (Elbow Flexion — Schematic)',
    descriptionAr:
      'يوضّح تسلسل الإشارة الحركية من القشرة الدماغية عبر جذع الدماغ والنخاع الرقبي نحو مجموعة عضلات أعلى الذراع اليسرى.',
    descriptionEn:
      'Illustrates the descending motor signal from motor cortex through brainstem and cervical cord toward the left upper arm muscle group.',
    activityColorHex: '#22d3ee',
    targetMuscleKey: 'upper_arm_muscles_l',
    stages: [
      { id: 'cortex', labelAr: 'القشرة الحركية (الدماغ)', labelEn: 'Motor Cortex (Brain)', nodeKey: 'brain', provenance: 'sourced_mesh' },
      { id: 'brainstem', labelAr: 'جذع الدماغ', labelEn: 'Brainstem', nodeKey: 'brainstem', provenance: 'sourced_mesh' },
      { id: 'cord_c', labelAr: 'النخاع الرقبي (تخطيطي C5–C6)', labelEn: 'Cervical Cord (Schematic C5–C6)', nodeKey: 'spinal_cord', provenance: 'educational_schematic' },
      { id: 'nerve_arm', labelAr: 'عصب طرفي تخطيطي للذراع', labelEn: 'Schematic Brachial/Musculocutaneous Path', nodeKey: null, provenance: 'educational_schematic' },
      { id: 'muscle_arm', labelAr: 'عضلات أعلى الذراع (يسار)', labelEn: 'Upper Arm Muscles (L)', nodeKey: 'upper_arm_muscles_l', provenance: 'educational_estimate' },
    ],
    caveatAr: 'تنبيه علمي: هذا المسار واللون يمثلان تقديرًا تعليميًا وتخطيطيًا فقط، وليس بيانات EMG مقاسة أو مسحًا للأعصاب الطرفية.',
    caveatEn: 'Scientific notice: pathway geometry & highlight color are illustrative educational estimates, not measured EMG or scanned peripheral nerves.',
  },
  {
    id: 'lower_limb_extension',
    labelAr: 'مسار الفخذ الأمامي (بسط الركبة — تخطيطي)',
    labelEn: 'Quadriceps Pathway (Knee Extension — Schematic)',
    descriptionAr:
      'يوضّح تسلسل الإشارة الحركية من الدماغ مرورًا بالنخاع الصدري والقطني نحو العضلة الرباعية اليسرى.',
    descriptionEn:
      'Illustrates the descending motor signal through the thoracic and lumbar cord toward the left quadriceps group.',
    activityColorHex: '#f59e0b',
    targetMuscleKey: 'quadriceps_l',
    stages: [
      { id: 'cortex', labelAr: 'القشرة الحركية (الدماغ)', labelEn: 'Motor Cortex (Brain)', nodeKey: 'brain', provenance: 'sourced_mesh' },
      { id: 'brainstem', labelAr: 'جذع الدماغ', labelEn: 'Brainstem', nodeKey: 'brainstem', provenance: 'sourced_mesh' },
      { id: 'cord_tl', labelAr: 'النخاع الصدري والقطني (تخطيطي)', labelEn: 'Thoracolumbar Cord (Schematic)', nodeKey: 'spine_lumbar', provenance: 'educational_schematic' },
      { id: 'nerve_leg', labelAr: 'عصب طرفي تخطيطي للفخذ', labelEn: 'Schematic Femoral Nerve Path', nodeKey: null, provenance: 'educational_schematic' },
      { id: 'muscle_quad', labelAr: 'العضلة الرباعية (يسار)', labelEn: 'Quadriceps (L)', nodeKey: 'quadriceps_l', provenance: 'educational_estimate' },
    ],
    caveatAr: 'تنبيه علمي: لا توجد ألياف عضلية ثلاثية الأبعاد أو قياسات EMG داخل هذا النموذج؛ التلوين توضيحي فقط.',
    caveatEn: 'Scientific notice: no 3D myofibers or measured EMG data are included; highlighting is strictly illustrative.',
  },
];

export function getStructureSourceNote(
  sex: AnatomySex,
  key: string,
  upstreamSystem: string,
): { sourceName: string; license: string; fiberNoteAr: string; fiberNoteEn: string } {
  if (key === 'skin' && sex === 'female') {
    return {
      sourceName: 'MakeHuman hm08 (via open-anatomy-3d)',
      license: 'CC0 1.0 / CC BY 4.0',
      fiberNoteAr: 'سطح جلدي طبيعي بدون ملابس.',
      fiberNoteEn: 'Unclothed external skin surface.',
    };
  }
  if (
    sex === 'female' &&
    ['breast_l', 'breast_r', 'uterus', 'ovary_l', 'ovary_r', 'fallopian_tubes', 'vagina'].includes(key)
  ) {
    return {
      sourceName: 'HuBMAP HRA United Female v1.10',
      license: 'CC BY 4.0',
      fiberNoteAr: 'عضو داخلي موثّق ضمن نموذج HRA.',
      fiberNoteEn: 'Internal organ from HRA reference model.',
    };
  }
  if (upstreamSystem === 'muscles') {
    return {
      sourceName: 'BodyParts3D 4.0 (via open-anatomy-3d)',
      license: 'CC BY 4.0',
      fiberNoteAr:
        'مجموعة عضلية (ليست عضلة منفردة مع ألياف 3D). خطوط الألياف المرئية عند تفعيلها هي ملمس بصري إجرائي فقط.',
      fiberNoteEn:
        'Grouped muscle mesh (no individual 3D fiber geometry). Optional visible striations are a procedural visual texture only.',
    };
  }
  if (key === 'spinal_cord') {
    return {
      sourceName: 'BodyParts3D 4.0 (via open-anatomy-3d)',
      license: 'CC BY 4.0',
      fiberNoteAr:
        'تنبيه: هذا المجسم يحتوي على الجزء العنقي العلوي فقط (~4 سم). الامتداد الكامل يظهر كرسم تخطيطي تعليمي منفصل.',
      fiberNoteEn:
        'Note: sourced mesh covers only the upper cervical stub (~4 cm). The full cord extension is a separate educational schematic.',
    };
  }
  return {
    sourceName: 'BodyParts3D 4.0 (via open-anatomy-3d)',
    license: 'CC BY 4.0',
    fiberNoteAr: 'هندسة تشريحية موثّقة.',
    fiberNoteEn: 'Sourced anatomical mesh.',
  };
}
