/**
 * Layered Anatomical View for NOUB LAB.
 *
 * Uses the unified mobile-first floating side icon rail & collapsible
 * bottom-sheet / compact side drawers matching the main 3D studio UI.
 *
 * Supports male (1.72 m) and female (1.62 m) anatomical models with:
 *   - Unclothed External Skin (independent mesh)
 *   - Optional Removable Clothing Shell (+8–9 mm derived surface shell)
 *   - Muscles (41 grouped meshes + optional procedural 2D fiber texture toggle)
 *   - Skeleton (28 bone regions)
 *   - Internal Organs & Vessels
 *   - Nervous System (sourced CNS + cranial nerves + labeled educational schematic)
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import {
  Activity,
  Camera,
  CheckCircle2,
  Eye,
  EyeOff,
  Layers,
  LayoutGrid,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  Users,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { AthleteDesignMeta, AthleteId } from '../types/sports';
import { getAthletesByGender } from '../sports/athleteCatalog';
import {
  LangId,
  LanguageToggle,
  PaletteRibbon,
  ThemeDefinition,
  ThemeId,
  ThemeSwitcher,
} from '../components/ThemeSystem';
import {
  ALL_ANATOMY_LAYERS,
  ALIGNMENT_PRESETS,
  AlignmentPresetId,
  AlignmentReport,
  AnatomyLayerId,
  AnatomySex,
  BoundingBoxSummary,
  DEFAULT_PRESET_ID,
  LayerState,
  cloneLayerState,
  computeAlignmentReport,
  computePulseSegmentWeights,
  getPresetById,
  resolveLogicalLayer,
  resolveStructureAppearance,
} from './layerRules';
import {
  ARABIC_STRUCTURE_NAMES,
  EDUCATIONAL_NEURAL_PATHWAYS,
  LAYER_LABELS,
  NeuralMusclePathwayDef,
  OPEN_ANATOMY_ATTRIBUTION,
  UpstreamCatalogEntry,
  getStructureSourceNote,
} from './anatomyCatalog';
import {
  ProceduralFiberMaps,
  buildRemovableClothingLayer,
  createProceduralFiberMaps,
  disposeGroupResources,
} from './clothingLayer';
import {
  SchematicNeuralController,
  buildSchematicNeuralLayer,
} from './neuralPathwayLayer';
import { resolveAssetUrl } from '../utils/assetUrl';

export type AnatomyDrawerId = 'layers' | 'presets' | 'neural' | 'camera' | 'audit' | null;

interface AnatomyPrototypeViewProps {
  lang: LangId;
  onToggleLang: () => void;
  theme: ThemeId;
  themeDef: ThemeDefinition;
  onSelectTheme: (id: ThemeId) => void;
  sex: AnatomySex;
  onChangeSex: (sex: AnatomySex) => void;
  selectedAthlete: AthleteDesignMeta | null;
  onSelectAthlete?: (id: AthleteId) => void;
  onExit: () => void;
}

interface MeshRecord {
  key: string;
  mesh: THREE.Mesh;
  material: THREE.MeshStandardMaterial;
  baseColorHex: string;
  layer: AnatomyLayerId;
  upstreamSystem: string;
  englishLabel: string;
  arabicLabel: string;
  triangles: number;
  sizeM: [number, number, number];
}

interface SelectedStructureInfo {
  key: string;
  englishLabel: string;
  arabicLabel: string;
  layer: AnatomyLayerId;
  upstreamSystem: string;
  baseColorHex: string;
  triangles: number;
  sizeM: [number, number, number];
  sourceName: string;
  license: string;
  fiberNoteAr: string;
  fiberNoteEn: string;
  provenanceLabelAr: string;
  provenanceLabelEn: string;
}

const MODEL_PATHS: Record<AnatomySex, string> = {
  male: '/models/anatomy_proto/anatomy-male.glb',
  female: '/models/anatomy_proto/anatomy-female.glb',
};

const panelSurfaceStyle: React.CSSProperties = {
  backgroundColor: 'color-mix(in srgb, var(--topbar-bg) 88%, transparent)',
  borderColor: 'var(--topbar-border)',
  color: 'var(--topbar-text)',
};

const iconBtnBase: React.CSSProperties = {
  backgroundColor: 'color-mix(in srgb, var(--topbar-bg) 72%, transparent)',
  borderColor: 'var(--topbar-border)',
  color: 'var(--topbar-text)',
};

const iconBtnActive: React.CSSProperties = {
  backgroundColor: '#FACC15',
  borderColor: '#FEF08A',
  color: '#03263B',
  boxShadow: '0 0 16px rgba(250, 204, 21, 0.58), 0 0 4px rgba(254, 240, 138, 0.75)',
};

const iconBtnHintGlow: React.CSSProperties = {
  backgroundColor: 'color-mix(in srgb, var(--topbar-bg) 78%, transparent)',
  borderColor: '#FACC15',
  color: '#FDE047',
  boxShadow: '0 0 10px rgba(250, 204, 21, 0.35)',
};

function makeAnatomyMaterial(
  layer: AnatomyLayerId,
  baseColorHex: string,
): THREE.MeshStandardMaterial {
  const baseColor = new THREE.Color(baseColorHex);
  switch (layer) {
    case 'skin':
      return new THREE.MeshStandardMaterial({
        color: new THREE.Color('#cfa084'),
        roughness: 0.62,
        metalness: 0.0,
        envMapIntensity: 0.55,
      });
    case 'muscles':
      return new THREE.MeshStandardMaterial({
        color: baseColor.clone().lerp(new THREE.Color('#9e3630'), 0.25),
        roughness: 0.56,
        metalness: 0.02,
        envMapIntensity: 0.45,
      });
    case 'skeleton':
      return new THREE.MeshStandardMaterial({
        color: new THREE.Color('#e6dec9'),
        roughness: 0.48,
        metalness: 0.02,
        envMapIntensity: 0.5,
      });
    case 'nerves':
      return new THREE.MeshStandardMaterial({
        color: baseColor.clone().lerp(new THREE.Color('#facc15'), 0.3),
        roughness: 0.38,
        metalness: 0.05,
        envMapIntensity: 0.6,
      });
    case 'vessels':
      return new THREE.MeshStandardMaterial({
        color: baseColor,
        roughness: 0.36,
        metalness: 0.06,
        envMapIntensity: 0.55,
      });
    case 'organs':
    default:
      return new THREE.MeshStandardMaterial({
        color: baseColor,
        roughness: 0.42,
        metalness: 0.03,
        envMapIntensity: 0.5,
      });
  }
}

export function AnatomyPrototypeView({
  lang,
  onToggleLang,
  theme,
  themeDef,
  onSelectTheme,
  sex,
  onChangeSex,
  selectedAthlete,
  onSelectAthlete,
  onExit,
}: AnatomyPrototypeViewProps) {
  const isAr = lang === 'ar';
  const athletesInGroup = useMemo(() => getAthletesByGender(sex), [sex]);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [railVisible, setRailVisible] = useState(true);
  const [activeDrawer, setActiveDrawer] = useState<AnatomyDrawerId>(null);
  const [activePreset, setActivePreset] = useState<AlignmentPresetId>(DEFAULT_PRESET_ID);
  const [layerState, setLayerState] = useState<LayerState>(() =>
    cloneLayerState(getPresetById(DEFAULT_PRESET_ID).state),
  );
  const [showFiberTexture, setShowFiberTexture] = useState(false);
  const [showSchematicNerves, setShowSchematicNerves] = useState(true);
  const [activePathwayId, setActivePathwayId] =
    useState<NeuralMusclePathwayDef['id']>('upper_limb_flexion');
  const [pulsePlaying, setPulsePlaying] = useState(false);
  const [modalView, setModalView] = useState<'none' | 'attribution' | 'alignment'>('none');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [selectedInfo, setSelectedInfo] = useState<SelectedStructureInfo | null>(null);
  const [alignmentReport, setAlignmentReport] = useState<AlignmentReport | null>(null);
  const [meshStats, setMeshStats] = useState<{ count: number; tris: number }>({
    count: 0,
    tris: 0,
  });

  const activePathway = useMemo(
    () =>
      EDUCATIONAL_NEURAL_PATHWAYS.find((p) => p.id === activePathwayId) ??
      EDUCATIONAL_NEURAL_PATHWAYS[0],
    [activePathwayId],
  );

  // Refs for imperative Three.js scene orchestration
  const sceneRef = useRef<THREE.Scene | null>(null);
  const floorMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const requestRenderRef = useRef<() => void>(() => {});
  const modelRootRef = useRef<THREE.Group | null>(null);
  const clothingGroupRef = useRef<THREE.Group | null>(null);
  const neuralCtrlRef = useRef<SchematicNeuralController | null>(null);
  const recordsRef = useRef<Map<string, MeshRecord>>(new Map());
  const fiberMapsRef = useRef<ProceduralFiberMaps | null>(null);
  const catalogRef = useRef<Map<string, UpstreamCatalogEntry>>(new Map());
  const pulseProgressRef = useRef(0.28);
  const isSoftwareGlRef = useRef(false);

  // Live state mirror refs for render callbacks
  const layerStateRef = useRef(layerState);
  layerStateRef.current = layerState;
  const selectedKeyRef = useRef(selectedKey);
  selectedKeyRef.current = selectedKey;
  const showFiberRef = useRef(showFiberTexture);
  showFiberRef.current = showFiberTexture;
  const showSchematicRef = useRef(showSchematicNerves);
  showSchematicRef.current = showSchematicNerves;
  const pathwayRef = useRef(activePathway);
  pathwayRef.current = activePathway;
  const pulsePlayingRef = useRef(pulsePlaying);
  pulsePlayingRef.current = pulsePlaying;
  const stageBgHexRef = useRef(themeDef.stageBgHex);
  stageBgHexRef.current = themeDef.stageBgHex;
  const isDarkThemeRef = useRef(themeDef.isDark);
  isDarkThemeRef.current = themeDef.isDark;
  const sexRef = useRef(sex);
  sexRef.current = sex;
  const drawerOpenRef = useRef(railVisible && activeDrawer !== null);
  drawerOpenRef.current = railVisible && activeDrawer !== null;

  const applyVisualState = useCallback(() => {
    const state = layerStateRef.current;
    const sel = selectedKeyRef.current;
    const useFibers = showFiberRef.current;
    const showSch = showSchematicRef.current;
    const pathway = pathwayRef.current;
    const isPulseOn = pulsePlayingRef.current;
    const fiberMaps = fiberMapsRef.current;

    const pulseWeights = isPulseOn
      ? computePulseSegmentWeights(pulseProgressRef.current, pathway.stages.length)
      : [];

    for (const rec of recordsRef.current.values()) {
      const cfg = state[rec.layer];
      rec.mesh.visible = cfg.visible;
      if (!cfg.visible) continue;

      const transparent = cfg.opacity < 0.99;
      rec.material.transparent = transparent;
      rec.material.opacity = cfg.opacity;
      rec.material.depthWrite = !transparent || cfg.opacity > 0.5;

      // Procedural muscle-fiber visual texture toggle (strictly 2D texture)
      if (rec.layer === 'muscles' && fiberMaps) {
        if (useFibers && rec.material.map !== fiberMaps.map) {
          rec.material.map = fiberMaps.map;
          rec.material.bumpMap = fiberMaps.bumpMap;
          rec.material.bumpScale = 0.008;
          rec.material.needsUpdate = true;
        } else if (!useFibers && rec.material.map !== null) {
          rec.material.map = null;
          rec.material.bumpMap = null;
          rec.material.needsUpdate = true;
        }
      }

      // Compute educational activity level for neural pathway demo stages
      let activityLevel = 0;
      if (isPulseOn) {
        pathway.stages.forEach((stage, idx) => {
          if (stage.nodeKey === rec.key) {
            activityLevel = Math.max(activityLevel, pulseWeights[idx] ?? 0);
          }
        });
      }

      const appearance = resolveStructureAppearance({
        baseColorHex: rec.baseColorHex,
        isSelected: sel === rec.key,
        activityLevel,
        activityColorHex: pathway.activityColorHex,
      });

      rec.material.emissive.set(appearance.emissiveHex);
      rec.material.emissiveIntensity = appearance.emissiveIntensity;
    }

    if (clothingGroupRef.current) {
      const cCfg = state.clothing;
      clothingGroupRef.current.visible = cCfg.visible;
      clothingGroupRef.current.traverse((obj) => {
        if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshStandardMaterial) {
          obj.material.transparent = cCfg.opacity < 0.99;
          obj.material.opacity = cCfg.opacity;
        }
      });
    }

    if (neuralCtrlRef.current) {
      const showOverlay = state.nerves.visible && showSch;
      neuralCtrlRef.current.group.visible = showOverlay;
      neuralCtrlRef.current.setActivePathway(pathway.id);
      neuralCtrlRef.current.updatePulse(pulseProgressRef.current, showOverlay && isPulseOn);
    }

    requestRenderRef.current();
  }, []);

  const resetCamera = useCallback(
    (view: 'front' | 'back' | 'side' | 'head' = 'front') => {
      const cam = cameraRef.current;
      const ctrl = controlsRef.current;
      const container = containerRef.current;
      if (!cam || !ctrl) return;
      const aspect =
        container && container.clientHeight > 0
          ? container.clientWidth / container.clientHeight
          : 16 / 9;
      const isPortrait = aspect < 0.95;
      const h = sexRef.current === 'female' ? 1.62 : 1.72;
      const centerY = isPortrait ? h * 0.455 : h * 0.485;
      const dist = isPortrait ? 3.55 : 3.28;

      if (view === 'head') {
        ctrl.target.set(0, h * 0.87, 0);
        cam.position.set(0.32, h * 0.91, isPortrait ? 0.92 : 0.72);
      } else if (view === 'back') {
        ctrl.target.set(0, centerY, 0);
        cam.position.set(0, h * 0.53, -dist);
      } else if (view === 'side') {
        ctrl.target.set(0, centerY, 0);
        cam.position.set(dist, h * 0.53, 0.08);
      } else {
        ctrl.target.set(0, centerY, 0);
        cam.position.set(isPortrait ? 0.18 : 0.36, h * 0.53, dist);
      }
      ctrl.update();
      requestRenderRef.current();
    },
    [],
  );

  const handleZoom = useCallback((direction: 'in' | 'out') => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;
    const offset = cam.position.clone().sub(ctrl.target);
    const factor = direction === 'in' ? 0.78 : 1.26;
    const nextDist = THREE.MathUtils.clamp(offset.length() * factor, 0.45, 6.2);
    offset.setLength(nextDist);
    cam.position.copy(ctrl.target).add(offset);
    ctrl.update();
    requestRenderRef.current();
  }, []);

  // Sync theme background & stage floor immediately without reloading models
  useEffect(() => {
    const scene = sceneRef.current;
    if (scene) {
      scene.background = new THREE.Color(themeDef.stageBgHex);
    }
    if (floorMatRef.current) {
      floorMatRef.current.color
        .set(themeDef.stageBgHex)
        .lerp(new THREE.Color(0xffffff), themeDef.isDark ? 0.12 : 0.08);
    }
    requestRenderRef.current();
  }, [themeDef.stageBgHex, themeDef.isDark]);

  // Initialize Three.js WebGL scene once
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(stageBgHexRef.current);
    sceneRef.current = scene;

    const initAspect = container.clientWidth / Math.max(1, container.clientHeight);
    const camera = new THREE.PerspectiveCamera(38, initAspect, 0.04, 30);
    camera.position.set(initAspect < 0.95 ? 0.18 : 0.36, 0.92, initAspect < 0.95 ? 3.55 : 3.28);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    const gl = renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const glRendererStr = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
    const isSoftwareGl = /swiftshader|llvmpipe|software/i.test(glRendererStr);
    isSoftwareGlRef.current = isSoftwareGl;

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isSoftwareGl ? 1 : 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;
    container.appendChild(renderer.domElement);

    // Subtle scientific stage lighting + RoomEnvironment IBL
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmrem.dispose();

    const hemi = new THREE.HemisphereLight('#dceeff', '#1c2938', 0.85);
    scene.add(hemi);
    const keyLight = new THREE.DirectionalLight('#fff6ea', 2.0);
    keyLight.position.set(2.2, 3.6, 2.8);
    scene.add(keyLight);
    const fillLight = new THREE.DirectionalLight('#9ec5fe', 0.72);
    fillLight.position.set(-2.6, 1.8, 1.4);
    scene.add(fillLight);
    const rimLight = new THREE.DirectionalLight('#7dd3fc', 0.85);
    rimLight.position.set(0.3, 2.2, -3.2);
    scene.add(rimLight);

    // Calibrated reference floor platform at Y = 0.000 m matching studio podium aesthetic
    const floorGeom = new THREE.CylinderGeometry(0.68, 0.72, 0.016, 48);
    const floorMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(stageBgHexRef.current).lerp(
        new THREE.Color(0xffffff),
        isDarkThemeRef.current ? 0.12 : 0.08,
      ),
      roughness: 0.65,
      metalness: 0.18,
    });
    floorMatRef.current = floorMat;
    const floor = new THREE.Mesh(floorGeom, floorMat);
    floor.position.y = -0.008;
    scene.add(floor);

    const ringGeom = new THREE.RingGeometry(0.64, 0.665, 56);
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#D9A441',
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(ringGeom, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.001;
    scene.add(ring);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minDistance = 0.35;
    controls.maxDistance = 6.5;
    controls.maxPolarAngle = Math.PI * 0.495;
    controls.target.set(0, initAspect < 0.95 ? 0.82 : 0.88, 0);
    controls.update();
    controlsRef.current = controls;

    fiberMapsRef.current = createProceduralFiberMaps();

    let renderQueued = false;
    const drawFrame = () => {
      renderQueued = false;
      controls.update();
      renderer.render(scene, camera);
    };
    const requestRender = () => {
      if (!renderQueued) {
        renderQueued = true;
        requestAnimationFrame(drawFrame);
      }
    };
    requestRenderRef.current = requestRender;
    controls.addEventListener('change', requestRender);

    // Raycast click-to-inspect (distinguish click vs orbit drag)
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downX = 0;
    let downY = 0;
    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };
    const onPointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);

      const visibleTargets: THREE.Mesh[] = [];
      for (const rec of recordsRef.current.values()) {
        if (rec.mesh.visible) visibleTargets.push(rec.mesh);
      }
      const hits = raycaster.intersectObjects(visibleTargets, false);
      if (hits.length > 0) {
        const hitMesh = hits[0].object as THREE.Mesh;
        const key = String(hitMesh.userData.catalogKey || hitMesh.name);
        setSelectedKey(key);
      } else {
        setSelectedKey(null);
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const ro = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth;
      const h = Math.max(1, container.clientHeight);
      const nextAspect = w / h;
      const aspectChanged = Math.abs(camera.aspect - nextAspect) > 0.05;
      camera.aspect = nextAspect;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      if (aspectChanged) {
        resetCamera('front');
      } else {
        requestRender();
      }
    });
    ro.observe(container);
    requestRender();

    return () => {
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      controls.dispose();
      fiberMapsRef.current?.dispose();
      fiberMapsRef.current = null;
      if (neuralCtrlRef.current) {
        scene.remove(neuralCtrlRef.current.group);
        neuralCtrlRef.current.dispose();
        neuralCtrlRef.current = null;
      }
      if (clothingGroupRef.current) {
        scene.remove(clothingGroupRef.current);
        disposeGroupResources(clothingGroupRef.current);
        clothingGroupRef.current = null;
      }
      if (modelRootRef.current) {
        scene.remove(modelRootRef.current);
        disposeGroupResources(modelRootRef.current);
        modelRootRef.current = null;
      }
      floorGeom.dispose();
      floorMat.dispose();
      floorMatRef.current = null;
      ringGeom.dispose();
      ringMat.dispose();
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [resetCamera]);

  // Load selected anatomy GLB (male or female) + catalog metadata
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;

    let cancelled = false;
    setLoading(true);
    setLoadError(null);
    setSelectedKey(null);
    setSelectedInfo(null);

    const clearCurrentModel = () => {
      if (neuralCtrlRef.current) {
        scene.remove(neuralCtrlRef.current.group);
        neuralCtrlRef.current.dispose();
        neuralCtrlRef.current = null;
      }
      if (clothingGroupRef.current) {
        scene.remove(clothingGroupRef.current);
        disposeGroupResources(clothingGroupRef.current);
        clothingGroupRef.current = null;
      }
      if (modelRootRef.current) {
        scene.remove(modelRootRef.current);
        disposeGroupResources(modelRootRef.current);
        modelRootRef.current = null;
      }
      recordsRef.current.clear();
    };

    (async () => {
      try {
        if (catalogRef.current.size === 0) {
          const res = await fetch(resolveAssetUrl('/models/anatomy_proto/catalog.json'));
          if (!res.ok) throw new Error(`Catalog HTTP ${res.status}`);
          const entries = (await res.json()) as UpstreamCatalogEntry[];
          const map = new Map<string, UpstreamCatalogEntry>();
          for (const e of entries) map.set(e.key, e);
          catalogRef.current = map;
        }

        const loader = new GLTFLoader();
        loader.setMeshoptDecoder(MeshoptDecoder);
        const gltf = await loader.loadAsync(resolveAssetUrl(MODEL_PATHS[sex]));
        if (cancelled) {
          disposeGroupResources(gltf.scene);
          return;
        }

        clearCurrentModel();

        const root = gltf.scene;
        root.name = `anatomy_${sex}`;
        scene.add(root);
        root.updateMatrixWorld(true);
        modelRootRef.current = root;

        const boundsByLayer: Partial<Record<AnatomyLayerId, BoundingBoxSummary>> = {};
        const boxesByKey = new Map<string, THREE.Box3>();
        let totalTris = 0;
        let meshCount = 0;
        let skinMesh: THREE.Mesh | null = null;
        const ribsBox = new THREE.Box3();
        let hasRibs = false;
        let pelvisBox: THREE.Box3 | undefined;
        const femurBox = new THREE.Box3();
        let hasFemur = false;
        const clavicleBox = new THREE.Box3();
        let hasClavicle = false;

        root.traverse((obj) => {
          if (!(obj instanceof THREE.Mesh)) return;
          const rawName = obj.name || '';
          const strippedName = rawName.replace(/_\d+$/, '');
          const parentName = obj.parent?.name?.replace(/_\d+$/, '') ?? '';
          const key = catalogRef.current.has(rawName)
            ? rawName
            : catalogRef.current.has(strippedName)
              ? strippedName
              : catalogRef.current.has(parentName)
                ? parentName
                : rawName || parentName;
          const entry = catalogRef.current.get(key);
          const upstreamSystem = entry?.system ?? 'organs';
          const logicalLayer = resolveLogicalLayer(upstreamSystem, key);
          const baseColorHex = entry?.color ?? '#c97b74';

          const oldMat = obj.material;
          const mat = makeAnatomyMaterial(logicalLayer, baseColorHex);
          obj.material = mat;
          if (Array.isArray(oldMat)) oldMat.forEach((m) => m.dispose());
          else oldMat?.dispose();

          const idx = obj.geometry.index;
          const pos = obj.geometry.getAttribute('position');
          const tris = idx ? Math.round(idx.count / 3) : pos ? Math.round(pos.count / 3) : 0;
          totalTris += tris;
          meshCount += 1;

          const box = new THREE.Box3().setFromObject(obj);
          boxesByKey.set(key, box);
          const sz = box.getSize(new THREE.Vector3());

          if (key === 'skin') skinMesh = obj;
          if (key === 'ribs_l' || key === 'ribs_r') {
            ribsBox.union(box);
            hasRibs = true;
          }
          if (key === 'pelvis') pelvisBox = box.clone();
          if (key === 'femur_l' || key === 'femur_r') {
            femurBox.union(box);
            hasFemur = true;
          }
          if (key === 'clavicle_l' || key === 'clavicle_r') {
            clavicleBox.union(box);
            hasClavicle = true;
          }

          const agg = boundsByLayer[logicalLayer];
          if (!agg) {
            boundsByLayer[logicalLayer] = {
              minX: box.min.x,
              maxX: box.max.x,
              minY: box.min.y,
              maxY: box.max.y,
              minZ: box.min.z,
              maxZ: box.max.z,
              count: 1,
            };
          } else {
            agg.minX = Math.min(agg.minX, box.min.x);
            agg.maxX = Math.max(agg.maxX, box.max.x);
            agg.minY = Math.min(agg.minY, box.min.y);
            agg.maxY = Math.max(agg.maxY, box.max.y);
            agg.minZ = Math.min(agg.minZ, box.min.z);
            agg.maxZ = Math.max(agg.maxZ, box.max.z);
            agg.count += 1;
          }

          obj.userData.catalogKey = key;
          obj.userData.layer = logicalLayer;
          obj.userData.provenance = 'sourced_mesh';

          recordsRef.current.set(key, {
            key,
            mesh: obj,
            material: mat,
            baseColorHex,
            layer: logicalLayer,
            upstreamSystem,
            englishLabel: entry?.label ?? key,
            arabicLabel: ARABIC_STRUCTURE_NAMES[key] ?? entry?.label ?? key,
            triangles: tris,
            sizeM: [Number(sz.x.toFixed(3)), Number(sz.y.toFixed(3)), Number(sz.z.toFixed(3))],
          });
        });

        // Build independent removable clothing shell from real unclothed skin mesh
        if (skinMesh) {
          const sBox = boxesByKey.get('skin') ?? new THREE.Box3().setFromObject(skinMesh);
          const armL = boxesByKey.get('forearm_muscles_l') ?? boxesByKey.get('forearm_l');
          const armR = boxesByKey.get('forearm_muscles_r') ?? boxesByKey.get('forearm_r');
          const forearmMinAbsX =
            armL && armR
              ? Math.min(Math.abs(armL.min.x), Math.abs(armR.max.x))
              : undefined;
          const clothingGroup = buildRemovableClothingLayer(
            skinMesh,
            {
              skinBox: sBox,
              ribsBox: hasRibs ? ribsBox : undefined,
              pelvisBox,
              femurBox: hasFemur ? femurBox : undefined,
              clavicleBox: hasClavicle ? clavicleBox : undefined,
              forearmMinAbsX,
            },
            sex,
          );
          clothingGroupRef.current = clothingGroup;
          scene.add(clothingGroup);
        }

        // Ensure nervous system & schematic overlay draw cleanly over ghosted skull/muscles
        for (const rec of recordsRef.current.values()) {
          if (rec.layer === 'nerves') rec.mesh.renderOrder = 3;
        }

        // Build clearly labeled educational schematic neural-to-muscle overlay
        const neuralCtrl = buildSchematicNeuralLayer(boxesByKey, pathwayRef.current);
        neuralCtrl.group.renderOrder = 4;
        neuralCtrlRef.current = neuralCtrl;
        scene.add(neuralCtrl.group);

        setMeshStats({ count: meshCount, tris: totalTris });
        setAlignmentReport(computeAlignmentReport(boundsByLayer));
        setLoading(false);
        applyVisualState();
        resetCamera('front');
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load anatomy GLB');
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [sex, reloadNonce, applyVisualState, resetCamera]);

  // Sync visual appearance whenever controls change
  useEffect(() => {
    applyVisualState();
  }, [layerState, selectedKey, showFiberTexture, showSchematicNerves, activePathway, pulsePlaying, applyVisualState]);

  // Update inspector card whenever selectedKey changes
  useEffect(() => {
    if (!selectedKey) {
      setSelectedInfo(null);
      return;
    }
    const rec = recordsRef.current.get(selectedKey);
    if (!rec) {
      setSelectedInfo(null);
      return;
    }
    const sourceNote = getStructureSourceNote(sex, rec.key, rec.upstreamSystem);
    setSelectedInfo({
      key: rec.key,
      englishLabel: rec.englishLabel,
      arabicLabel: rec.arabicLabel,
      layer: rec.layer,
      upstreamSystem: rec.upstreamSystem,
      baseColorHex: rec.baseColorHex,
      triangles: rec.triangles,
      sizeM: rec.sizeM,
      sourceName: sourceNote.sourceName,
      license: sourceNote.license,
      fiberNoteAr: sourceNote.fiberNoteAr,
      fiberNoteEn: sourceNote.fiberNoteEn,
      provenanceLabelAr:
        rec.layer === 'nerves' && rec.key === 'spinal_cord'
          ? 'هندسة جزئية موثّقة (~4 سم فقط)'
          : 'هندسة تشريحية موثّقة (sourced_mesh)',
      provenanceLabelEn:
        rec.layer === 'nerves' && rec.key === 'spinal_cord'
          ? 'Partial sourced geometry (~4 cm cervical stub only)'
          : 'Verified anatomical geometry (sourced_mesh)',
    });
  }, [selectedKey, sex]);

  // Traveling educational neural impulse loop (throttled under software GL so UI stays responsive)
  useEffect(() => {
    if (!pulsePlaying) return;
    if (isSoftwareGlRef.current) {
      applyVisualState();
      const timerId = window.setInterval(() => {
        pulseProgressRef.current = (pulseProgressRef.current + 0.14) % 1;
        applyVisualState();
      }, 900);
      return () => window.clearInterval(timerId);
    }
    let rafId = 0;
    let lastTs = performance.now();
    const tick = (ts: number) => {
      const dt = Math.min(0.1, (ts - lastTs) / 1000);
      lastTs = ts;
      pulseProgressRef.current = (pulseProgressRef.current + dt * 0.34) % 1;
      applyVisualState();
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [pulsePlaying, applyVisualState]);

  // Keyboard shortcuts matching studio: H toggles rail, Esc closes drawer/modal
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'h' || e.key === 'H') {
        setRailVisible((prev) => {
          if (prev) setActiveDrawer(null);
          return !prev;
        });
      } else if (e.key === 'Escape') {
        if (modalView !== 'none') setModalView('none');
        else setActiveDrawer(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [modalView]);

  const handleSelectPreset = (id: AlignmentPresetId) => {
    const preset = getPresetById(id);
    setActivePreset(id);
    setLayerState(cloneLayerState(preset.state));
    if (preset.showFiberTexture !== undefined) setShowFiberTexture(preset.showFiberTexture);
    if (preset.showSchematicNerves !== undefined) setShowSchematicNerves(preset.showSchematicNerves);
    if (id === 'nervous_system') {
      setPulsePlaying(true);
    } else if (id !== 'full_layered') {
      setPulsePlaying(false);
    }
  };

  const toggleLayerVisibility = (layer: AnatomyLayerId) => {
    setLayerState((prev) => ({
      ...prev,
      [layer]: { ...prev[layer], visible: !prev[layer].visible },
    }));
  };

  const setLayerOpacity = (layer: AnatomyLayerId, opacity: number) => {
    setLayerState((prev) => ({
      ...prev,
      [layer]: { ...prev[layer], opacity, visible: true },
    }));
  };

  const toggleDrawer = (id: Exclude<AnatomyDrawerId, null>) => {
    setActiveDrawer((prev) => (prev === id ? null : id));
  };

  const toggleRailVisible = () => {
    setRailVisible((prev) => {
      if (prev) setActiveDrawer(null);
      return !prev;
    });
  };

  const drawerTitle =
    activeDrawer === 'layers'
      ? isAr
        ? 'الطبقات التشريحية'
        : 'Anatomical Layers'
      : activeDrawer === 'presets'
        ? isAr
          ? 'أوضاع العرض السريعة'
          : 'Display Presets'
        : activeDrawer === 'neural'
          ? isAr
            ? 'المسار العصبي والألياف'
            : 'Neural & Muscle Fibers'
          : activeDrawer === 'camera'
            ? isAr
              ? 'زوايا الكاميرا'
              : 'Camera & Zoom'
            : isAr
              ? 'المحاذاة والمصادر'
              : 'Alignment & Sources';

  const headerSubtitle = selectedAthlete
    ? isAr
      ? `${selectedAthlete.nameAr} #${selectedAthlete.id} · الطبقات التشريحية`
      : `${selectedAthlete.nameEn} #${selectedAthlete.id} · Anatomy Layers`
    : isAr
      ? `الطبقات التشريحية · ${sex === 'male' ? 'ذكر' : 'أنثى'}`
      : `Anatomy Layers · ${sex === 'male' ? 'Male' : 'Female'}`;

  return (
    <div
      className="relative h-screen w-screen overflow-hidden select-none"
      style={{ backgroundColor: themeDef.stageBgHex }}
      dir={isAr ? 'rtl' : 'ltr'}
    >
      {/* Full-bleed unobstructed 3D anatomy viewport */}
      <div ref={containerRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      {/* Unified Minimal Top Chrome (exact parity with main studio) */}
      <header className="fixed top-0 inset-x-0 z-30 pointer-events-none">
        <PaletteRibbon />
        <div className="flex items-center justify-between px-3 pt-2 sm:px-3.5 sm:pt-2.5">
          <div
            className="pointer-events-auto rounded-xl border px-3 py-1.5 sm:px-3.5 sm:py-2 shadow-lg flex items-center gap-2"
            style={{
              backgroundColor: 'color-mix(in srgb, var(--topbar-bg) 76%, transparent)',
              borderColor: 'var(--topbar-border)',
              color: 'var(--topbar-text)',
            }}
          >
            <span
              className="w-2 h-5 rounded-sm shrink-0"
              style={{ backgroundColor: '#FACC15' }}
              aria-hidden="true"
            />
            <div className="leading-tight">
              <h1 className="text-xs sm:text-sm font-extrabold tracking-tight whitespace-nowrap">
                NOUB LAB
              </h1>
              <p className="hidden sm:block text-[10px] opacity-80 whitespace-nowrap">
                {headerSubtitle}
              </p>
            </div>
          </div>

          <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2">
            <LanguageToggle lang={lang} onToggle={onToggleLang} />
            <ThemeSwitcher theme={theme} lang={lang} onSelectTheme={onSelectTheme} />
          </div>
        </div>
      </header>

      {/* Loading / Error overlay */}
      {(loading || loadError) && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center p-6 pointer-events-auto"
          style={{ backgroundColor: `color-mix(in srgb, ${themeDef.stageBgHex} 86%, transparent)` }}
        >
          <div
            style={panelSurfaceStyle}
            className="rounded-2xl border px-6 py-5 text-center max-w-sm space-y-2 shadow-2xl"
          >
            {loadError ? (
              <>
                <p className="text-sm font-bold text-rose-300">
                  {isAr ? 'تعذر تحميل النموذج التشريحي' : 'Could not load anatomy model'}
                </p>
                <p className="text-xs opacity-80 font-mono">{loadError}</p>
                <button
                  type="button"
                  onClick={() => setReloadNonce((n) => n + 1)}
                  className="mt-2 rounded-lg bg-amber-400 px-4 py-1.5 text-xs font-extrabold text-slate-950"
                >
                  {isAr ? 'إعادة المحاولة' : 'Retry'}
                </button>
              </>
            ) : (
              <>
                <p className="text-sm font-bold text-amber-300">
                  {isAr
                    ? `جارٍ تجهيز الطبقات التشريحية (${sex === 'male' ? 'ذكر' : 'أنثى'})…`
                    : `Preparing anatomy layers (${sex === 'male' ? 'Male' : 'Female'})…`}
                </p>
                <p className="text-[11px] opacity-75">
                  {isAr
                    ? 'تحميل الجلد، العضلات، الهيكل العظمي، الأعضاء والأعصاب'
                    : 'Loading skin, muscles, skeleton, organs & nervous system'}
                </p>
              </>
            )}
          </div>
        </div>
      )}

      {/* Zen hidden state: tiny glowing eye button matching Studio */}
      {!railVisible ? (
        <div className={`fixed top-14 z-40 pointer-events-auto ${isAr ? 'right-3' : 'left-3'}`}>
          <button
            type="button"
            onClick={toggleRailVisible}
            style={iconBtnHintGlow}
            title={isAr ? 'إظهار شريط الأدوات' : 'Show toolbar'}
            aria-label={isAr ? 'إظهار شريط الأدوات' : 'Show toolbar'}
            className="w-10 h-10 rounded-full border flex items-center justify-center transition-transform active:scale-95 hover:opacity-95 shadow-lg"
          >
            <Eye className="w-[18px] h-[18px]" />
          </button>
        </div>
      ) : (
        <>
          {/* Slim Glowing Floating Side Icon Rail (100% consistent with Studio) */}
          <nav
            aria-label={isAr ? 'شريط أدوات التشريح' : 'Anatomy tool rail'}
            className={`fixed top-16 sm:top-1/2 sm:-translate-y-1/2 z-40 pointer-events-auto flex flex-col gap-1.5 sm:gap-2 ${
              isAr ? 'right-2.5 sm:right-3.5' : 'left-2.5 sm:left-3.5'
            }`}
          >
            <button
              type="button"
              onClick={onExit}
              title={isAr ? 'العودة للشخصيات والاستوديو' : 'Back to Athletes Studio'}
              aria-label={isAr ? 'العودة للشخصيات والاستوديو' : 'Back to Athletes Studio'}
              style={iconBtnBase}
              className="w-9 h-9 sm:w-11 sm:h-11 rounded-full border flex items-center justify-center transition-all duration-150 active:scale-95 shadow-lg hover:border-amber-300"
            >
              <Users className="w-[17px] h-[17px] sm:w-[18px] sm:h-[18px]" />
            </button>

            <button
              type="button"
              onClick={() => toggleDrawer('layers')}
              title={isAr ? 'الطبقات التشريحية' : 'Anatomical Layers'}
              aria-label={isAr ? 'الطبقات التشريحية' : 'Anatomical Layers'}
              aria-pressed={activeDrawer === 'layers'}
              style={activeDrawer === 'layers' ? iconBtnActive : iconBtnHintGlow}
              className="w-9 h-9 sm:w-11 sm:h-11 rounded-full border flex items-center justify-center transition-all duration-150 active:scale-95 shadow-lg"
            >
              <Layers className="w-[17px] h-[17px] sm:w-[18px] sm:h-[18px]" />
            </button>

            <button
              type="button"
              onClick={() => toggleDrawer('presets')}
              title={isAr ? 'أوضاع العرض السريعة' : 'Display Presets'}
              aria-label={isAr ? 'أوضاع العرض السريعة' : 'Display Presets'}
              aria-pressed={activeDrawer === 'presets'}
              style={activeDrawer === 'presets' ? iconBtnActive : iconBtnBase}
              className="w-9 h-9 sm:w-11 sm:h-11 rounded-full border flex items-center justify-center transition-all duration-150 active:scale-95 shadow-lg"
            >
              <LayoutGrid className="w-[17px] h-[17px] sm:w-[18px] sm:h-[18px]" />
            </button>

            <button
              type="button"
              onClick={() => toggleDrawer('neural')}
              title={isAr ? 'المسار العصبي والألياف' : 'Neural Pathway & Fibers'}
              aria-label={isAr ? 'المسار العصبي والألياف' : 'Neural Pathway & Fibers'}
              aria-pressed={activeDrawer === 'neural'}
              style={
                activeDrawer === 'neural'
                  ? iconBtnActive
                  : pulsePlaying
                    ? iconBtnHintGlow
                    : iconBtnBase
              }
              className="w-9 h-9 sm:w-11 sm:h-11 rounded-full border flex items-center justify-center transition-all duration-150 active:scale-95 shadow-lg"
            >
              <Activity className="w-[17px] h-[17px] sm:w-[18px] sm:h-[18px]" />
            </button>

            <button
              type="button"
              onClick={() => toggleDrawer('camera')}
              title={isAr ? 'زوايا الكاميرا' : 'Camera Angles'}
              aria-label={isAr ? 'زوايا الكاميرا' : 'Camera Angles'}
              aria-pressed={activeDrawer === 'camera'}
              style={activeDrawer === 'camera' ? iconBtnActive : iconBtnBase}
              className="w-9 h-9 sm:w-11 sm:h-11 rounded-full border flex items-center justify-center transition-all duration-150 active:scale-95 shadow-lg"
            >
              <Camera className="w-[17px] h-[17px] sm:w-[18px] sm:h-[18px]" />
            </button>

            <button
              type="button"
              onClick={() => toggleDrawer('audit')}
              title={isAr ? 'المحاذاة والمصادر' : 'Alignment & Sources'}
              aria-label={isAr ? 'المحاذاة والمصادر' : 'Alignment & Sources'}
              aria-pressed={activeDrawer === 'audit'}
              style={activeDrawer === 'audit' ? iconBtnActive : iconBtnBase}
              className="w-9 h-9 sm:w-11 sm:h-11 rounded-full border flex items-center justify-center transition-all duration-150 active:scale-95 shadow-lg"
            >
              <ShieldCheck className="w-[17px] h-[17px] sm:w-[18px] sm:h-[18px]" />
            </button>

            <button
              type="button"
              onClick={toggleRailVisible}
              title={isAr ? 'إخفاء كل القوائم' : 'Hide all controls'}
              aria-label={isAr ? 'إخفاء كل القوائم' : 'Hide all controls'}
              style={iconBtnBase}
              className="w-9 h-9 sm:w-11 sm:h-11 rounded-full border flex items-center justify-center transition-all duration-150 active:scale-95 opacity-80 hover:opacity-100 shadow-lg"
            >
              <EyeOff className="w-4 h-4" />
            </button>
          </nav>

          {/* Collapsible Contextual Drawer: bottom sheet on mobile, compact card on desktop */}
          {activeDrawer && (
            <aside
              aria-label={drawerTitle}
              style={panelSurfaceStyle}
              className={`fixed z-40 pointer-events-auto border shadow-2xl flex flex-col overflow-hidden sheet-enter
                bottom-0 inset-x-0 rounded-t-2xl max-h-[44vh]
                sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2 sm:rounded-2xl sm:w-[272px] sm:max-h-[76vh]
                ${isAr ? 'sm:right-[68px] sm:left-auto' : 'sm:left-[68px] sm:right-auto'}`}
            >
              {/* Drawer Header */}
              <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-white/10 shrink-0">
                <h2 className="text-xs font-extrabold tracking-tight truncate">{drawerTitle}</h2>
                <button
                  type="button"
                  onClick={() => setActiveDrawer(null)}
                  aria-label={isAr ? 'إغلاق القائمة' : 'Close panel'}
                  className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Drawer Body */}
              <div className="p-3 overflow-y-auto neuro-scroll space-y-2.5">
                {activeDrawer === 'layers' && (
                  <>
                    {/* Women / Men Reference Group Switcher */}
                    <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-black/25 border border-white/10">
                      <button
                        type="button"
                        onClick={() => onChangeSex('female')}
                        className={`min-h-[36px] rounded-md text-xs font-extrabold transition-colors whitespace-nowrap ${
                          sex === 'female'
                            ? 'bg-amber-400 text-slate-950 shadow-sm'
                            : 'hover:bg-white/10 opacity-85'
                        }`}
                      >
                        {isAr ? 'السيدات · 1.62 م' : 'Women · 1.62m'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onChangeSex('male')}
                        className={`min-h-[36px] rounded-md text-xs font-extrabold transition-colors whitespace-nowrap ${
                          sex === 'male'
                            ? 'bg-amber-400 text-slate-950 shadow-sm'
                            : 'hover:bg-white/10 opacity-85'
                        }`}
                      >
                        {isAr ? 'الرجال · 1.72 م' : 'Men · 1.72m'}
                      </button>
                    </div>

                    {onSelectAthlete && (
                      <div className="flex items-center gap-2">
                        <label
                          htmlFor="anatomy-athlete-select"
                          className="text-[10.5px] font-bold opacity-80 whitespace-nowrap shrink-0"
                        >
                          {isAr ? 'الشخصية:' : 'Athlete:'}
                        </label>
                        <select
                          id="anatomy-athlete-select"
                          value={selectedAthlete?.id ?? '01'}
                          onChange={(e) => onSelectAthlete(e.target.value as AthleteId)}
                          className="flex-1 min-w-0 min-h-[34px] rounded-lg border border-white/15 bg-black/30 px-2 text-[11px] font-bold text-amber-200 focus:border-amber-300"
                        >
                          {athletesInGroup.map((a) => (
                            <option key={a.id} value={a.id} className="bg-slate-900 text-slate-100">
                              #{a.id} {isAr ? `${a.nameAr} — ${a.sportAr}` : `${a.nameEn} — ${a.sportEn}`}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div className="space-y-1.5">
                      {ALL_ANATOMY_LAYERS.map((layer) => {
                        const meta = LAYER_LABELS[layer];
                        const cfg = layerState[layer];
                        return (
                          <div
                            key={layer}
                            className={`rounded-xl border px-2.5 py-1.5 transition-colors ${
                              cfg.visible
                                ? 'border-amber-300/40 bg-white/8'
                                : 'border-white/10 bg-black/20 opacity-75'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => toggleLayerVisibility(layer)}
                                className="flex items-center gap-2 text-start flex-1 min-w-0 cursor-pointer"
                              >
                                <span
                                  className="w-2.5 h-2.5 rounded-sm shrink-0 border border-white/25"
                                  style={{ backgroundColor: meta.color }}
                                />
                                <div className="min-w-0">
                                  <div className="text-[11px] font-bold truncate">
                                    {isAr ? meta.ar : meta.en}
                                  </div>
                                  <div className="text-[9px] opacity-65 truncate">
                                    {isAr ? meta.provenanceAr : meta.provenanceEn}
                                  </div>
                                </div>
                              </button>
                              <button
                                type="button"
                                onClick={() => toggleLayerVisibility(layer)}
                                className={`p-1 rounded-md cursor-pointer ${
                                  cfg.visible ? 'text-amber-300 bg-amber-400/15' : 'opacity-50'
                                }`}
                                aria-label={cfg.visible ? `إخفاء ${meta.ar}` : `إظهار ${meta.ar}`}
                              >
                                {cfg.visible ? (
                                  <Eye className="w-3.5 h-3.5" />
                                ) : (
                                  <EyeOff className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                            {cfg.visible && (
                              <div className="mt-1.5 flex items-center gap-2">
                                <span className="text-[9px] opacity-70 shrink-0">
                                  {isAr ? 'الشفافية' : 'Opacity'}
                                </span>
                                <input
                                  type="range"
                                  min={0.08}
                                  max={1}
                                  step={0.02}
                                  value={cfg.opacity}
                                  onChange={(e) => setLayerOpacity(layer, Number(e.target.value))}
                                  className="neuro-slider flex-1"
                                  aria-label={isAr ? `شفافية ${meta.ar}` : `${meta.en} opacity`}
                                />
                                <span className="text-[9px] tabular-nums opacity-85 w-7 text-end">
                                  {Math.round(cfg.opacity * 100)}%
                                </span>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}

                {activeDrawer === 'presets' && (
                  <div className="grid grid-cols-2 gap-1.5">
                    {ALIGNMENT_PRESETS.map((preset) => {
                      const active = activePreset === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => handleSelectPreset(preset.id)}
                          className={`min-h-[42px] px-2 py-1.5 rounded-xl border text-[11px] font-bold transition-colors text-center ${
                            active
                              ? 'bg-amber-400 text-slate-950 border-amber-300 shadow-sm'
                              : 'bg-white/5 hover:bg-white/15 border-white/12'
                          }`}
                        >
                          {isAr ? preset.labelAr : preset.labelEn}
                        </button>
                      );
                    })}
                  </div>
                )}

                {activeDrawer === 'neural' && (
                  <div className="space-y-2.5">
                    <div className="rounded-xl border border-white/12 bg-black/20 p-2.5 space-y-1.5">
                      <label className="flex items-center justify-between gap-2 text-[11px] font-bold cursor-pointer">
                        <span>
                          {isAr ? 'ملمس ألياف عضلية (2D إجرائي)' : '2D Procedural Muscle Fibers'}
                        </span>
                        <input
                          type="checkbox"
                          checked={showFiberTexture}
                          onChange={(e) => setShowFiberTexture(e.target.checked)}
                          className="accent-amber-400"
                        />
                      </label>
                      <p className="text-[9.5px] opacity-70 leading-relaxed">
                        {isAr
                          ? '41 مجموعة عضلية بدون ألياف 3D منفصلة؛ هذا الخيار يضيف تخطيطاً سطحياً 2D فقط.'
                          : '41 muscle groups without 3D fiber meshes; adds a 2D surface striation texture.'}
                      </p>
                    </div>

                    <div className="rounded-xl border border-cyan-400/35 bg-black/25 p-2.5 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-extrabold text-cyan-300">
                          {isAr ? 'المسار العصبي ← العضلة' : 'Neural → Muscle Pathway'}
                        </span>
                        <span className="rounded bg-amber-400/20 px-1.5 py-0.5 text-[9px] font-bold text-amber-200">
                          {isAr ? 'تقدير تعليمي' : 'Educational'}
                        </span>
                      </div>

                      <label className="flex items-center justify-between gap-2 text-[10.5px] cursor-pointer">
                        <span>
                          {isAr
                            ? 'إظهار الامتداد التخطيطي للنخاع والأعصاب'
                            : 'Show schematic spinal & nerve extension'}
                        </span>
                        <input
                          type="checkbox"
                          checked={showSchematicNerves}
                          onChange={(e) => setShowSchematicNerves(e.target.checked)}
                          className="accent-cyan-400"
                        />
                      </label>

                      <div className="flex flex-col gap-1">
                        {EDUCATIONAL_NEURAL_PATHWAYS.map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => {
                              setActivePathwayId(p.id);
                              if (!layerState.nerves.visible) {
                                setLayerState((prev) => ({
                                  ...prev,
                                  nerves: { visible: true, opacity: 1 },
                                  skeleton: {
                                    visible: true,
                                    opacity: Math.min(prev.skeleton.opacity, 0.3),
                                  },
                                  muscles: {
                                    visible: true,
                                    opacity: Math.min(prev.muscles.opacity, 0.28),
                                  },
                                }));
                              }
                              setShowSchematicNerves(true);
                              setPulsePlaying(true);
                            }}
                            className={`rounded-lg border px-2.5 py-1.5 text-start text-[10.5px] font-semibold transition-colors cursor-pointer ${
                              activePathwayId === p.id
                                ? 'border-cyan-400/75 bg-cyan-500/20 text-cyan-100'
                                : 'border-white/10 bg-white/5 hover:bg-white/12'
                            }`}
                          >
                            {isAr ? p.labelAr : p.labelEn}
                          </button>
                        ))}
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          if (!layerState.nerves.visible) {
                            handleSelectPreset('nervous_system');
                          } else {
                            setPulsePlaying((v) => !v);
                          }
                        }}
                        className="w-full min-h-[38px] flex items-center justify-center gap-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 px-3 text-xs font-bold text-white cursor-pointer transition-colors"
                      >
                        {pulsePlaying ? (
                          <Pause className="w-3.5 h-3.5" />
                        ) : (
                          <Play className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {pulsePlaying
                            ? isAr
                              ? 'إيقاف الإشارة التعليمية'
                              : 'Pause Signal Demo'
                            : isAr
                              ? 'تشغيل مسار الإشارة'
                              : 'Play Signal Pathway'}
                        </span>
                      </button>

                      <p className="text-[9.5px] leading-relaxed text-amber-200/85">
                        {isAr ? activePathway.caveatAr : activePathway.caveatEn}
                      </p>
                    </div>
                  </div>
                )}

                {activeDrawer === 'camera' && (
                  <div className="space-y-2.5">
                    <div className="grid grid-cols-4 gap-1.5">
                      {(
                        [
                          ['front', isAr ? 'أمامي' : 'Front'],
                          ['side', isAr ? 'جانبي' : 'Side'],
                          ['back', isAr ? 'خلفي' : 'Back'],
                          ['head', isAr ? 'الدماغ' : 'Brain'],
                        ] as const
                      ).map(([view, label]) => (
                        <button
                          key={view}
                          type="button"
                          onClick={() => resetCamera(view)}
                          className="min-h-[38px] px-1 rounded-lg border border-white/15 bg-white/5 hover:bg-white/15 text-[11px] font-bold whitespace-nowrap"
                        >
                          {label}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => resetCamera('front')}
                        className="flex-1 min-h-[38px] rounded-lg border border-white/15 bg-white/5 hover:bg-white/15 text-xs font-bold flex items-center justify-center gap-1.5"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>{isAr ? 'ضبط العرض' : 'Reset View'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleZoom('in')}
                        aria-label={isAr ? 'تقريب' : 'Zoom in'}
                        className="w-10 h-10 rounded-lg border border-white/15 bg-white/5 hover:bg-white/15 flex items-center justify-center"
                      >
                        <ZoomIn className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleZoom('out')}
                        aria-label={isAr ? 'إبعاد' : 'Zoom out'}
                        className="w-10 h-10 rounded-lg border border-white/15 bg-white/5 hover:bg-white/15 flex items-center justify-center"
                      >
                        <ZoomOut className="w-4 h-4" />
                      </button>
                    </div>

                    <p className="text-[10px] opacity-70 leading-relaxed">
                      {isAr
                        ? 'اسحب للتدوير، قرّب بإصبعين، أو اضغط مباشرة على أي عضلة أو عظمة لعرض بياناتها.'
                        : 'Drag to orbit, pinch to zoom, or tap any muscle/bone mesh to inspect metadata.'}
                    </p>
                  </div>
                )}

                {activeDrawer === 'audit' && (
                  <div className="space-y-2.5">
                    <div className="rounded-xl border border-white/12 bg-black/20 p-2.5 space-y-1 text-[11px]">
                      <div className="flex items-center justify-between">
                        <span className="opacity-75">{isAr ? 'المجسمات المحمّلة' : 'Loaded Meshes'}</span>
                        <span className="font-mono font-bold text-amber-300">
                          {meshStats.count} ({Math.round(meshStats.tris / 1000)}k tris)
                        </span>
                      </div>
                      {alignmentReport && (
                        <div className="flex items-center gap-1.5 text-emerald-300 text-[10.5px] pt-1">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            {alignmentReport.allAlignedWithinTolerance
                              ? isAr
                                ? `جميع الطبقات محاذية داخل الجلد (${alignmentReport.skinHeightM} م)`
                                : `All layers aligned inside skin (${alignmentReport.skinHeightM}m)`
                              : isAr
                                ? 'راجع جدول المحاذاة التفصيلي'
                                : 'Check full alignment table'}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => setModalView('alignment')}
                        className="min-h-[40px] px-2 rounded-xl border border-emerald-400/45 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200 text-[11px] font-bold"
                      >
                        {isAr ? 'جدول المحاذاة' : 'Alignment Table'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setModalView('attribution')}
                        className="min-h-[40px] px-2 rounded-xl border border-amber-400/45 bg-amber-400/15 hover:bg-amber-400/25 text-amber-200 text-[11px] font-bold"
                      >
                        {isAr ? 'المصادر والتراخيص' : 'Sources & CC BY'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </aside>
          )}
        </>
      )}

      {/* Compact Selected Structure Click-to-Inspect Card (opposite side rail, zero bottom overlap) */}
      {selectedInfo && (
        <section
          aria-label={isAr ? 'تفاصيل البنية التشريحية' : 'Selected structure details'}
          style={panelSurfaceStyle}
          className={`fixed top-16 z-30 w-[232px] sm:w-[272px] max-w-[calc(100vw-68px)] ${
            activeDrawer ? 'max-h-[34vh]' : 'max-h-[42vh]'
          } sm:max-h-[70vh] overflow-y-auto neuro-scroll rounded-2xl border p-3 shadow-2xl space-y-2 ${
            isAr ? 'left-2.5 sm:left-3.5' : 'right-2.5 sm:right-3.5'
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-extrabold text-amber-300 truncate">
                {isAr ? selectedInfo.arabicLabel : selectedInfo.englishLabel}
              </div>
              {isAr && (
                <div className="text-[10.5px] font-semibold opacity-80 truncate" dir="ltr">
                  {selectedInfo.englishLabel}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => setSelectedKey(null)}
              className="rounded-md p-1 opacity-75 hover:opacity-100 cursor-pointer shrink-0"
              aria-label={isAr ? 'إغلاق بطاقة الفحص' : 'Close inspector card'}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1.5 text-[10px]">
            <div className="rounded-lg bg-black/25 border border-white/10 p-1.5">
              <div className="text-[9px] opacity-65">{isAr ? 'معرّف المجسم' : 'Node Key'}</div>
              <div className="font-mono text-sky-300 truncate" dir="ltr">
                {selectedInfo.key}
              </div>
            </div>
            <div className="rounded-lg bg-black/25 border border-white/10 p-1.5">
              <div className="text-[9px] opacity-65">{isAr ? 'المثلثات' : 'Triangles'}</div>
              <div className="tabular-nums font-bold">
                {selectedInfo.triangles.toLocaleString()}
              </div>
            </div>
            <div className="rounded-lg bg-black/25 border border-white/10 p-1.5 col-span-2">
              <div className="text-[9px] opacity-65">
                {isAr ? 'الأبعاد المقاسة (متر، X × Y × Z)' : 'Measured Size (m, X × Y × Z)'}
              </div>
              <div className="font-mono" dir="ltr">
                {selectedInfo.sizeM[0]} × {selectedInfo.sizeM[1]} × {selectedInfo.sizeM[2]} m
              </div>
            </div>
          </div>

          <div className="rounded-lg bg-black/25 border border-white/10 p-2 space-y-1 text-[10px]">
            <div className="font-bold">
              {isAr ? selectedInfo.provenanceLabelAr : selectedInfo.provenanceLabelEn}
            </div>
            <div className="opacity-85">
              {isAr ? 'المصدر:' : 'Source:'} {selectedInfo.sourceName}
            </div>
            <div className="text-emerald-300">
              {isAr ? 'الترخيص:' : 'License:'} {selectedInfo.license}
            </div>
            <div className="opacity-70 leading-relaxed">
              {isAr ? selectedInfo.fiberNoteAr : selectedInfo.fiberNoteEn}
            </div>
          </div>
        </section>
      )}

      {/* Modals: Full Alignment Report & Attribution / Licenses */}
      {modalView !== 'none' && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 p-0 sm:p-4"
          onClick={() => setModalView('none')}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={panelSurfaceStyle}
            className="w-full sm:max-w-xl max-h-[82vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl border p-4 sm:p-5 shadow-2xl space-y-3"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-amber-300">
                {modalView === 'alignment'
                  ? isAr
                    ? `تقرير المحاذاة الفعلي — نموذج ${sex === 'male' ? 'الذكر' : 'الأنثى'}`
                    : `Measured Alignment Report — ${sex === 'male' ? 'Male' : 'Female'}`
                  : isAr
                    ? 'مصادر الأصول والتراخيص المفتوحة'
                    : 'Open Asset Sources & Licenses'}
              </h2>
              <button
                type="button"
                onClick={() => setModalView('none')}
                className="rounded-lg p-1.5 bg-white/10 hover:bg-white/20 cursor-pointer"
                aria-label={isAr ? 'إغلاق' : 'Close'}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {modalView === 'alignment' && alignmentReport && (
              <div className="space-y-3 text-xs">
                <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-emerald-200">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    {alignmentReport.allAlignedWithinTolerance
                      ? isAr
                        ? `جميع الطبقات الداخلية محاذية داخل حدود الجلد (ارتفاع الجلد ${alignmentReport.skinHeightM} م).`
                        : `All inner layers aligned inside skin bounds (height ${alignmentReport.skinHeightM}m).`
                      : isAr
                        ? 'توجد طبقة تتجاوز حد التفاوت المسموح به.'
                        : 'A layer exceeds the alignment tolerance.'}
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-[11px] border-collapse">
                    <thead>
                      <tr className="border-b border-white/15 opacity-70">
                        <th className="py-1.5 text-start">{isAr ? 'الطبقة' : 'Layer'}</th>
                        <th className="py-1.5 text-center">{isAr ? 'الارتفاع' : 'Height'}</th>
                        <th className="py-1.5 text-center">{isAr ? 'فرق القدم' : 'Foot Gap'}</th>
                        <th className="py-1.5 text-center">{isAr ? 'المركز X' : 'Center X'}</th>
                        <th className="py-1.5 text-center">{isAr ? 'داخل الجلد' : 'Bounds'}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {alignmentReport.checks.map((c) => (
                        <tr key={c.layer} className="border-b border-white/10">
                          <td className="py-1.5 font-bold">
                            {isAr ? LAYER_LABELS[c.layer].ar : LAYER_LABELS[c.layer].en}
                          </td>
                          <td className="py-1.5 text-center tabular-nums">{c.heightM}</td>
                          <td className="py-1.5 text-center tabular-nums">{c.footGapM}</td>
                          <td className="py-1.5 text-center tabular-nums">{c.centerXM}</td>
                          <td className="py-1.5 text-center">
                            {c.insideSkinX && c.insideSkinY ? '✓' : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {modalView === 'attribution' && (
              <div className="space-y-3 text-xs">
                <div className="rounded-xl border border-white/15 bg-black/25 p-3 space-y-1">
                  <div className="font-bold text-sky-300">{OPEN_ANATOMY_ATTRIBUTION.projectName}</div>
                  <div className="font-mono text-[10px] opacity-70 break-all" dir="ltr">
                    {OPEN_ANATOMY_ATTRIBUTION.repoUrl} @ {OPEN_ANATOMY_ATTRIBUTION.commitSha.slice(0, 7)}
                  </div>
                  <div className="text-[10.5px] text-emerald-300">
                    {OPEN_ANATOMY_ATTRIBUTION.modelsLicense} · {OPEN_ANATOMY_ATTRIBUTION.codeLicense}
                  </div>
                </div>

                <div className="space-y-2">
                  {OPEN_ANATOMY_ATTRIBUTION.sources.map((src) => (
                    <div key={src.name} className="rounded-xl border border-white/15 bg-black/20 p-2.5 space-y-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold">{src.name}</span>
                        <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[9.5px] font-bold text-emerald-300">
                          {src.license}
                        </span>
                      </div>
                      <div className="text-[10.5px] opacity-85">{src.scope}</div>
                      <div className="text-[10px] opacity-65">{src.notes}</div>
                    </div>
                  ))}
                </div>

                <div className="rounded-xl border border-amber-400/40 bg-amber-400/10 p-3 space-y-1">
                  <div className="font-bold text-amber-300">
                    {isAr ? 'ملاحظات علمية وشفافية النموذج' : 'Scientific Transparency & Limitations'}
                  </div>
                  <ul className="list-disc ps-4 space-y-1 text-[10.5px] opacity-90 leading-relaxed">
                    {OPEN_ANATOMY_ATTRIBUTION.limitations.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
