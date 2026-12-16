import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { BLOOD_GROUP_MAP } from '../data/bloodGroups';
import { canDonateTo } from '../utils/bloodLogic';

export type CameraPreset = 'overview' | 'antigens' | 'top' | 'compatibility';

export interface Blood3DConfig {
  bloodGroupId: string;
  compareMode: boolean;
  recipientGroupId: string;
  explodeAmount: number; // 0 to 1
  cameraPreset: CameraPreset;
}

export interface AntigenProfile {
  hasHPrecursor: boolean;
  hasA: boolean;
  hasB: boolean;
  hasRhD: boolean;
  isRhNull: boolean;
  isBombay: boolean;
  rareMarkerLabel: string | null;
  rareMarkerColor: number;
  summary: string;
}

export function getAntigenProfile(groupId: string): AntigenProfile {
  switch (groupId) {
    case 'O+':
      return {
        hasHPrecursor: true,
        hasA: false,
        hasB: false,
        hasRhD: true,
        isRhNull: false,
        isBombay: false,
        rareMarkerLabel: null,
        rareMarkerColor: 0x38bdf8,
        summary: 'H-antigen precursor stalks + Rh(D) transmembrane proteins; no A or B terminal sugars.',
      };
    case 'O-':
      return {
        hasHPrecursor: true,
        hasA: false,
        hasB: false,
        hasRhD: false,
        isRhNull: false,
        isBombay: false,
        rareMarkerLabel: null,
        rareMarkerColor: 0x38bdf8,
        summary: 'H-antigen precursor only; lacks A, B, and Rh(D) surface antigens (universal ABO/Rh donor).',
      };
    case 'A+':
      return {
        hasHPrecursor: true,
        hasA: true,
        hasB: false,
        hasRhD: true,
        isRhNull: false,
        isBombay: false,
        rareMarkerLabel: null,
        rareMarkerColor: 0x38bdf8,
        summary: 'A-antigen terminal sugars (gold diamonds) + Rh(D) protein complexes on membrane.',
      };
    case 'A-':
      return {
        hasHPrecursor: true,
        hasA: true,
        hasB: false,
        hasRhD: false,
        isRhNull: false,
        isBombay: false,
        rareMarkerLabel: null,
        rareMarkerColor: 0x38bdf8,
        summary: 'A-antigen terminal sugars on H-stalks; Rh(D) protein complex absent.',
      };
    case 'B+':
      return {
        hasHPrecursor: true,
        hasA: false,
        hasB: true,
        hasRhD: true,
        isRhNull: false,
        isBombay: false,
        rareMarkerLabel: null,
        rareMarkerColor: 0x38bdf8,
        summary: 'B-antigen galactose rings (cyan) + Rh(D) protein complexes on membrane.',
      };
    case 'B-':
      return {
        hasHPrecursor: true,
        hasA: false,
        hasB: true,
        hasRhD: false,
        isRhNull: false,
        isBombay: false,
        rareMarkerLabel: null,
        rareMarkerColor: 0x38bdf8,
        summary: 'B-antigen galactose rings on H-stalks; Rh(D) protein complex absent.',
      };
    case 'AB+':
      return {
        hasHPrecursor: true,
        hasA: true,
        hasB: true,
        hasRhD: true,
        isRhNull: false,
        isBombay: false,
        rareMarkerLabel: null,
        rareMarkerColor: 0x38bdf8,
        summary: 'Co-expresses A-antigens, B-antigens, and Rh(D) transmembrane complexes.',
      };
    case 'AB-':
      return {
        hasHPrecursor: true,
        hasA: true,
        hasB: true,
        hasRhD: false,
        isRhNull: false,
        isBombay: false,
        rareMarkerLabel: null,
        rareMarkerColor: 0x38bdf8,
        summary: 'Co-expresses both A and B surface antigens; lacks Rh(D) complex.',
      };
    case 'Rh-null':
      return {
        hasHPrecursor: true,
        hasA: false,
        hasB: false,
        hasRhD: false,
        isRhNull: true,
        isBombay: false,
        rareMarkerLabel: 'Zero Rh system proteins (Golden blood)',
        rareMarkerColor: 0xf59e0b,
        summary: 'Complete absence of all 61 Rh system antigens; distinctive stomatocyte-like golden membrane rim.',
      };
    case 'Bombay (Oh)':
      return {
        hasHPrecursor: false,
        hasA: false,
        hasB: false,
        hasRhD: true,
        isRhNull: false,
        isBombay: true,
        rareMarkerLabel: 'No H-antigen precursor (hh)',
        rareMarkerColor: 0xa855f7,
        summary: 'Completely lacks H-antigen stalks — even normal O- cells trigger anti-H immune rejection.',
      };
    case 'Cis-AB':
      return {
        hasHPrecursor: true,
        hasA: true,
        hasB: true,
        hasRhD: true,
        isRhNull: false,
        isBombay: false,
        rareMarkerLabel: 'Linked cis-AB chimeric transferase',
        rareMarkerColor: 0xec4899,
        summary: 'Rare single-chromosome cis-AB variant producing hybrid A/B glycosyltransferase complexes.',
      };
    default: {
      const info = BLOOD_GROUP_MAP[groupId];
      return {
        hasHPrecursor: true,
        hasA: false,
        hasB: false,
        hasRhD: false,
        isRhNull: false,
        isBombay: false,
        rareMarkerLabel: `${info?.shortLabel ?? groupId} rare phenotype receptor`,
        rareMarkerColor: 0x14b8a6,
        summary:
          info?.summary ??
          'Ultra-rare surface antigen profile requiring exact phenotype-matched donors.',
      };
    }
  }
}

// Pre-allocated scratch objects to guarantee zero GC inside animation loop
const _dummy = new THREE.Object3D();
const _targetPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();
const _vec3 = new THREE.Vector3();
const _color = new THREE.Color();

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

/**
 * Evans-Fung mathematical biconcave erythrocyte surface height for normalized radius r in [0, 1].
 */
function erythrocyteHalfHeight(rNorm: number): number {
  const clamped = Math.min(0.9999, Math.max(0, rNorm));
  const r2 = clamped * clamped;
  const r4 = r2 * r2;
  return 0.5 * Math.sqrt(1 - r2) * (0.207 + 2.003 * r2 - 1.123 * r4);
}

/**
 * Build procedural biconcave red blood cell LatheGeometry with computed normals & tangents.
 */
function createErythrocyteGeometry(radius = 2.0, radialSteps = 32, latheSegments = 64): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [];
  // Bottom-to-top profile so LatheGeometry generates outward-facing front normals
  for (let i = 0; i <= radialSteps; i++) {
    const t = i / radialSteps;
    const r = t * radius;
    const y = -erythrocyteHalfHeight(t) * radius * 0.92;
    pts.push(new THREE.Vector2(Math.max(0.0005, r), y));
  }
  for (let i = radialSteps - 1; i >= 0; i--) {
    const t = i / radialSteps;
    const r = t * radius;
    const y = erythrocyteHalfHeight(t) * radius * 0.92;
    pts.push(new THREE.Vector2(Math.max(0.0005, r), y));
  }
  const geo = new THREE.LatheGeometry(pts, latheSegments);
  geo.computeVertexNormals();
  return geo;
}

function createMembraneTextures(maxAnisotropy: number): {
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 256;
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d');

  if (bCtx && rCtx) {
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#626262';
    rCtx.fillRect(0, 0, size, size);

    // Deterministic organic spectrin micro-dimples (no Math.random flicker)
    for (let i = 0; i < 240; i++) {
      const seed = Math.sin(i * 127.1 + 311.7) * 43758.5453;
      const fx = seed - Math.floor(seed);
      const seed2 = Math.sin(i * 269.5 + 183.3) * 43758.5453;
      const fy = seed2 - Math.floor(seed2);
      const x = fx * size;
      const y = fy * size;
      const rad = 4 + (i % 7) * 2.2;

      const grad = bCtx.createRadialGradient(x, y, 0, x, y, rad);
      grad.addColorStop(0, i % 2 === 0 ? 'rgba(210,210,210,0.28)' : 'rgba(60,60,60,0.28)');
      grad.addColorStop(1, 'rgba(128,128,128,0)');
      bCtx.fillStyle = grad;
      bCtx.beginPath();
      bCtx.arc(x, y, rad, 0, Math.PI * 2);
      bCtx.fill();

      const rGrad = rCtx.createRadialGradient(x, y, 0, x, y, rad);
      rGrad.addColorStop(0, i % 3 === 0 ? 'rgba(150,150,150,0.25)' : 'rgba(70,70,70,0.25)');
      rGrad.addColorStop(1, 'rgba(98,98,98,0)');
      rCtx.fillStyle = rGrad;
      rCtx.beginPath();
      rCtx.arc(x, y, rad, 0, Math.PI * 2);
      rCtx.fill();
    }
  }

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(3, 3);
  bumpMap.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(3, 3);
  roughnessMap.anisotropy = maxAnisotropy;

  return { bumpMap, roughnessMap };
}

function createRadialShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, 14, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
    grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.28)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createReticleTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    const c = size / 2;
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
    ctx.lineWidth = 1.5;
    for (const r of [75, 140, 205, 245]) {
      ctx.beginPath();
      ctx.arc(c, c, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(c + Math.cos(a) * 65, c + Math.sin(a) * 65);
      ctx.lineTo(c + Math.cos(a) * 245, c + Math.sin(a) * 245);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Create a composite 6-part Y-shaped plasma antibody (IgG/IgM arm unit).
 */
function createAntibodyGroup(
  stemMat: THREE.Material,
  tipMat: THREE.Material,
  collarMat: THREE.Material
): THREE.Group {
  const group = new THREE.Group();

  // 1. Fc Stem
  const stemGeo = new THREE.CylinderGeometry(0.06, 0.075, 0.48, 12);
  const stem = new THREE.Mesh(stemGeo, stemMat);
  stem.position.y = -0.22;
  group.add(stem);

  // 2. Disulfide Hinge Collar
  const hingeGeo = new THREE.TorusGeometry(0.09, 0.03, 10, 20);
  const hinge = new THREE.Mesh(hingeGeo, collarMat);
  hinge.rotation.x = Math.PI / 2;
  hinge.position.y = 0.02;
  group.add(hinge);

  // 3 & 4. Two angled Fab arms via TubeGeometry
  const leftCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.02, 0),
    new THREE.Vector3(-0.14, 0.18, 0),
    new THREE.Vector3(-0.28, 0.36, 0),
  ]);
  const rightCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.02, 0),
    new THREE.Vector3(0.14, 0.18, 0),
    new THREE.Vector3(0.28, 0.36, 0),
  ]);
  const leftArm = new THREE.Mesh(new THREE.TubeGeometry(leftCurve, 12, 0.048, 10, false), stemMat);
  const rightArm = new THREE.Mesh(new THREE.TubeGeometry(rightCurve, 12, 0.048, 10, false), stemMat);
  group.add(leftArm, rightArm);

  // 5 & 6. Twin antigen-binding cups
  const cupGeo = new THREE.CylinderGeometry(0.1, 0.055, 0.12, 14);
  const leftCup = new THREE.Mesh(cupGeo, tipMat);
  leftCup.position.set(-0.31, 0.4, 0);
  leftCup.rotation.z = 0.65;
  const rightCup = new THREE.Mesh(cupGeo, tipMat);
  rightCup.position.set(0.31, 0.4, 0);
  rightCup.rotation.z = -0.65;
  group.add(leftCup, rightCup);

  return group;
}

const CAMERA_PRESETS: Record<
  CameraPreset,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  overview: { pos: [4.2, 2.7, 5.2], target: [0, 0.1, 0] },
  antigens: { pos: [2.2, 1.85, 2.35], target: [0.55, 0.45, 0.35] },
  top: { pos: [0.05, 6.2, 0.85], target: [0, 0, 0] },
  compatibility: { pos: [5.4, 2.9, 5.8], target: [0, 0.15, 0] },
};

export interface Blood3DSceneController {
  updateConfig: (config: Blood3DConfig) => void;
  setCameraPreset: (preset: CameraPreset) => void;
  dispose: () => void;
}

export function mountBlood3DScene(
  container: HTMLElement,
  initialConfig: Blood3DConfig
): Blood3DSceneController {
  const isSoftwareGl = detectSoftwareWebGL();

  const scene = new THREE.Scene();
  const bgHex = 0x090e18;
  scene.background = new THREE.Color(bgHex);
  scene.fog = new THREE.FogExp2(bgHex, 0.042);

  const width = Math.max(container.clientWidth, 320);
  const height = Math.max(container.clientHeight, 320);

  const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 80);
  const initPreset = CAMERA_PRESETS[initialConfig.cameraPreset];
  camera.position.set(...initPreset.pos);

  const renderer = new THREE.WebGLRenderer({
    antialias: !isSoftwareGl,
    powerPreference: 'high-performance',
  });
  renderer.setSize(width, height);
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  container.appendChild(renderer.domElement);

  // Studio Environment Map (RoomEnvironment + PMREMGenerator)
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = envTarget.texture;
  pmremGenerator.dispose();

  // Balanced 3-Point Studio Lighting Rig (warm key + cool hemisphere + crimson rim)
  const hemiLight = new THREE.HemisphereLight(0xc7dcff, 0x2a1015, 0.85);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xfff1dd, 2.2);
  keyLight.position.set(5.5, 8.0, 5.0);
  keyLight.castShadow = !isSoftwareGl;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.camera.left = -6.5;
  keyLight.shadow.camera.right = 6.5;
  keyLight.shadow.camera.top = 6.5;
  keyLight.shadow.camera.bottom = -6.5;
  keyLight.shadow.camera.near = 1;
  keyLight.shadow.camera.far = 24;
  keyLight.shadow.bias = -0.0005;
  keyLight.shadow.normalBias = 0.02;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0xfb7185, 1.15);
  rimLight.position.set(-5.0, 3.5, -5.5);
  scene.add(rimLight);

  // Controls
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = !isSoftwareGl;
  controls.dampingFactor = 0.07;
  controls.minDistance = 2.6;
  controls.maxDistance = 12.5;
  controls.maxPolarAngle = Math.PI * 0.82;
  controls.target.set(...initPreset.target);
  controls.update();

  let activePresetTransition: {
    pos: THREE.Vector3;
    target: THREE.Vector3;
  } | null = null;

  controls.addEventListener('start', () => {
    activePresetTransition = null;
  });

  // Procedural Textures
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const { bumpMap, roughnessMap } = createMembraneTextures(maxAniso);
  const shadowTex = createRadialShadowTexture();
  const reticleTex = createReticleTexture(maxAniso);

  // Laboratory Optical Stage Pedestal + Contact Shadow (grounded at y = -2.1)
  const stageGroup = new THREE.Group();
  stageGroup.position.y = -2.1;

  const pedestalMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    roughness: 0.72,
    metalness: 0.25,
  });
  const pedestalBase = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.7, 0.16, 48), pedestalMat);
  pedestalBase.position.y = -0.08;
  pedestalBase.receiveShadow = true;
  stageGroup.add(pedestalBase);

  const bezelMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.28,
    metalness: 0.78,
  });
  const pedestalBezel = new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.045, 12, 64), bezelMat);
  pedestalBezel.rotation.x = Math.PI / 2;
  pedestalBezel.position.y = 0.01;
  stageGroup.add(pedestalBezel);

  const reticleMat = new THREE.MeshBasicMaterial({
    map: reticleTex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const reticlePlane = new THREE.Mesh(new THREE.PlaneGeometry(6.2, 6.2), reticleMat);
  reticlePlane.rotation.x = -Math.PI / 2;
  reticlePlane.position.y = 0.025;
  stageGroup.add(reticlePlane);

  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.48,
  });
  const contactShadow = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 4.8), shadowMat);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.045;
  stageGroup.add(contactShadow);

  scene.add(stageGroup);

  // Shared Geometries & Materials
  const heroCellGeo = createErythrocyteGeometry(2.05, 32, 64);
  const bgCellGeo = createErythrocyteGeometry(0.42, 12, 24);

  const membraneMat = new THREE.MeshPhysicalMaterial({
    color: 0xb91c1c,
    roughness: 0.28,
    metalness: 0.06,
    clearcoat: 0.65,
    clearcoatRoughness: 0.22,
    bumpMap,
    bumpScale: 0.035,
    roughnessMap,
    sheen: 0.4,
    sheenColor: new THREE.Color(0xff9999),
  });

  const cytoskeletonMat = new THREE.MeshStandardMaterial({
    color: 0x7f1d1d,
    roughness: 0.68,
    metalness: 0.14,
  });

  const coreBandMat = new THREE.MeshStandardMaterial({
    color: 0x450a0a,
    roughness: 0.78,
    metalness: 0.1,
  });

  const stalkMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.52,
    metalness: 0.18,
  });

  const antigenAMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.24,
    metalness: 0.58,
  });

  const antigenBMat = new THREE.MeshStandardMaterial({
    color: 0x0ea5e9,
    roughness: 0.24,
    metalness: 0.52,
  });

  const rhComplexMat = new THREE.MeshStandardMaterial({
    color: 0xf43f5e,
    roughness: 0.2,
    metalness: 0.68,
  });

  const rareMarkerMat = new THREE.MeshStandardMaterial({
    color: 0x14b8a6,
    roughness: 0.24,
    metalness: 0.62,
  });

  const antibodySafeMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    roughness: 0.35,
    metalness: 0.35,
  });
  const antibodyAlertMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    roughness: 0.28,
    metalness: 0.45,
  });
  const antibodyCollarMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.25,
    metalness: 0.72,
  });

  // Composite Hero Erythrocyte Group
  const heroRoot = new THREE.Group();
  heroRoot.position.y = 0.15;
  scene.add(heroRoot);

  // Part 1: Main Biconcave Membrane
  const cellBody = new THREE.Mesh(heroCellGeo, membraneMat);
  cellBody.castShadow = !isSoftwareGl;
  cellBody.receiveShadow = !isSoftwareGl;
  heroRoot.add(cellBody);

  // Part 2: Equatorial Spectrin Rim Ring (subtle lipid bilayer edge highlight)
  const rimRingGeo = new THREE.TorusGeometry(2.02, 0.045, 16, 72);
  const rimRing = new THREE.Mesh(rimRingGeo, cytoskeletonMat);
  rimRing.rotation.x = Math.PI / 2;
  heroRoot.add(rimRing);

  // Part 3: Inner Hemoglobin Core (smoothly nested inside the biconcave dimple)
  const innerCoreGeo = new THREE.SphereGeometry(0.65, 24, 16);
  const innerCore = new THREE.Mesh(innerCoreGeo, coreBandMat);
  innerCore.scale.set(1, 0.22, 1);
  heroRoot.add(innerCore);

  // Part 4: Antigen Layer Group (populated dynamically per blood group, lifts radially when exploded)
  const antigenLayer = new THREE.Group();
  heroRoot.add(antigenLayer);

  interface AntigenEntry {
    group: THREE.Group;
    basePos: THREE.Vector3;
    normal: THREE.Vector3;
  }
  let antigenEntries: AntigenEntry[] = [];

  // Shared micro-geometries for antigens
  const stalkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.03, 0.14, 0.01),
    new THREE.Vector3(0, 0.28, 0),
  ]);
  const stalkGeo = new THREE.TubeGeometry(stalkCurve, 10, 0.028, 8, false);
  const basePlateGeo = new THREE.CylinderGeometry(0.065, 0.08, 0.04, 12);
  const aCapGeo = new THREE.OctahedronGeometry(0.095, 0);
  const bCapRingGeo = new THREE.TorusGeometry(0.075, 0.03, 10, 18);
  const bCapCoreGeo = new THREE.SphereGeometry(0.045, 12, 12);
  const rhLoopCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.07, 0, 0),
    new THREE.Vector3(-0.05, 0.18, 0.05),
    new THREE.Vector3(0, 0.26, -0.04),
    new THREE.Vector3(0.05, 0.18, 0.05),
    new THREE.Vector3(0.07, 0, 0),
  ]);
  const rhCoilGeo = new THREE.TubeGeometry(rhLoopCurve, 16, 0.028, 8, false);
  const rarePrismGeo = new THREE.CylinderGeometry(0.05, 0.085, 0.18, 6);

  function rebuildAntigens(groupId: string) {
    while (antigenLayer.children.length > 0) {
      antigenLayer.remove(antigenLayer.children[0]);
    }
    antigenEntries = [];

    const profile = getAntigenProfile(groupId);

    // Golden blood visual styling vs classic crimson erythrocyte
    if (profile.isRhNull) {
      membraneMat.color.setHex(0xc27816);
      membraneMat.sheenColor.setHex(0xfde68a);
      cytoskeletonMat.color.setHex(0x92400e);
    } else if (profile.isBombay) {
      membraneMat.color.setHex(0x991b1b);
      membraneMat.sheenColor.setHex(0xd8b4fe);
      cytoskeletonMat.color.setHex(0x581c87);
    } else {
      membraneMat.color.setHex(0xb91c1c);
      membraneMat.sheenColor.setHex(0xff9999);
      cytoskeletonMat.color.setHex(0x7f1d1d);
    }

    rareMarkerMat.color.setHex(profile.rareMarkerColor);

    // Distribute 18 antigen anchor sites cleanly around the upper & lower biconcave ring
    const siteCount = 18;
    for (let i = 0; i < siteCount; i++) {
      const angle = (i / siteCount) * Math.PI * 2;
      const side = i % 2 === 0 ? 1 : -1;
      const rNorm = i % 3 === 0 ? 0.56 : 0.78;
      const radius = rNorm * 2.02;
      const y = side * erythrocyteHalfHeight(rNorm) * 2.02 * 0.92;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;

      const basePos = new THREE.Vector3(x, y, z);
      const normal = new THREE.Vector3(x * 0.35, side * 1.0, z * 0.35).normalize();

      const slot = new THREE.Group();
      slot.position.copy(basePos);
      slot.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal);

      let addedAny = false;

      // Rh(D) Transmembrane Complexes on every 3rd slot if Rh+
      if (profile.hasRhD && i % 3 === 0) {
        const collar = new THREE.Mesh(basePlateGeo, cytoskeletonMat);
        const coil = new THREE.Mesh(rhCoilGeo, rhComplexMat);
        slot.add(collar, coil);
        addedAny = true;
      } else if (profile.hasHPrecursor) {
        // H-antigen glycoprotein stalk + base anchor
        const basePlate = new THREE.Mesh(basePlateGeo, cytoskeletonMat);
        const stalk = new THREE.Mesh(stalkGeo, stalkMat);
        slot.add(basePlate, stalk);
        addedAny = true;

        // Terminal A / B / Rare sugar caps
        const showA = profile.hasA && (!profile.hasB || i % 2 === 0);
        const showB = profile.hasB && (!profile.hasA || i % 2 === 1);

        if (showA) {
          const capA = new THREE.Mesh(aCapGeo, antigenAMat);
          capA.position.y = 0.34;
          slot.add(capA);
        } else if (showB) {
          const ringB = new THREE.Mesh(bCapRingGeo, antigenBMat);
          ringB.position.y = 0.33;
          ringB.rotation.x = Math.PI / 2;
          const coreB = new THREE.Mesh(bCapCoreGeo, antigenBMat);
          coreB.position.y = 0.33;
          slot.add(ringB, coreB);
        } else if (profile.rareMarkerLabel && !profile.isRhNull && !profile.isBombay) {
          const prism = new THREE.Mesh(rarePrismGeo, rareMarkerMat);
          prism.position.y = 0.34;
          slot.add(prism);
        }
      }

      if (addedAny) {
        antigenLayer.add(slot);
        antigenEntries.push({ group: slot, basePos, normal });
      }
    }
  }

  // Part 5: Plasma Antibodies (6 composite Y-shaped antibody groups for Compatibility Simulation)
  const antibodiesRoot = new THREE.Group();
  scene.add(antibodiesRoot);
  const antibodyEntries: Array<{
    group: THREE.Group;
    angle: number;
    yOffset: number;
    phase: number;
  }> = [];

  for (let i = 0; i < 6; i++) {
    const ab = createAntibodyGroup(antibodySafeMat, antibodyAlertMat, antibodyCollarMat);
    const angle = (i / 6) * Math.PI * 2 + 0.3;
    const yOffset = (i % 2 === 0 ? 1 : -1) * 0.72;
    ab.position.set(Math.cos(angle) * 4.2, yOffset, Math.sin(angle) * 4.2);
    antibodiesRoot.add(ab);
    antibodyEntries.push({ group: ab, angle, yOffset, phase: i * 1.1 });
  }

  // Background Erythrocytes (InstancedMesh, 42 floating cells with ±15% scale & crimson hue variation)
  const bgCount = 42;
  const bgMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.42,
    metalness: 0.08,
  });
  const bgCells = new THREE.InstancedMesh(bgCellGeo, bgMat, bgCount);
  bgCells.frustumCulled = false;

  const bgSeeds = Array.from({ length: bgCount }, (_, i) => {
    const s1 = Math.sin(i * 19.3 + 4.1) * 43758.5453;
    const s2 = Math.sin(i * 47.7 + 9.2) * 43758.5453;
    const s3 = Math.sin(i * 91.1 + 1.7) * 43758.5453;
    const f1 = s1 - Math.floor(s1);
    const f2 = s2 - Math.floor(s2);
    const f3 = s3 - Math.floor(s3);
    const dist = 5.4 + f1 * 8.5;
    const angle = (i / bgCount) * Math.PI * 2 + f2 * 0.5;
    const y = (f3 - 0.5) * 6.4;
    const scale = 0.85 + f2 * 0.3; // ±15%
    const speed = 0.08 + f1 * 0.14;
    const tilt = f3 * Math.PI;
    _color.setHSL(0.99 + (f2 - 0.5) * 0.025, 0.72, 0.22 + f1 * 0.14);
    bgCells.setColorAt(i, _color);
    return { dist, angle, y, scale, speed, tilt };
  });
  if (bgCells.instanceColor) bgCells.instanceColor.needsUpdate = true;
  scene.add(bgCells);

  // Runtime mutable state
  let currentConfig: Blood3DConfig = { ...initialConfig };
  let currentExplode = initialConfig.explodeAmount;
  let isIncompatibleSim = false;
  rebuildAntigens(initialConfig.bloodGroupId);

  function syncCompatibilityVisuals() {
    isIncompatibleSim =
      currentConfig.compareMode &&
      !canDonateTo(currentConfig.bloodGroupId, currentConfig.recipientGroupId);

    antibodiesRoot.visible = currentConfig.compareMode;
    antibodySafeMat.color.setHex(isIncompatibleSim ? 0xf97316 : 0x38bdf8);
    antibodyAlertMat.color.setHex(isIncompatibleSim ? 0xef4444 : 0x22c55e);
  }
  syncCompatibilityVisuals();

  // Pre-warm shaders on hardware GPUs
  if (!isSoftwareGl) {
    renderer.compile(scene, camera);
  }

  // Handle WebGL context loss gracefully
  const handleContextLost = (e: Event) => {
    e.preventDefault();
  };
  renderer.domElement.addEventListener('webglcontextlost', handleContextLost);

  // Resize observer
  const resizeObserver = new ResizeObserver(() => {
    const w = Math.max(container.clientWidth, 320);
    const h = Math.max(container.clientHeight, 320);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  });
  resizeObserver.observe(container);

  // Software-WebGL-safe Animation Loop
  let disposed = false;
  let frameId = 0;
  let lastTime = performance.now();
  let elapsed = 0;

  function afterDraw(cb: () => void) {
    const gl = renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
    if (!sync) {
      frameId = window.setTimeout(cb, 80);
      return;
    }
    gl.flush();
    const poll = () => {
      if (disposed) {
        gl.deleteSync(sync);
        return;
      }
      const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        frameId = window.setTimeout(poll, 5);
      } else {
        gl.deleteSync(sync);
        frameId = window.setTimeout(cb, 80);
      }
    };
    frameId = window.setTimeout(poll, 5);
  }

  function tick() {
    if (disposed) return;

    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;
    elapsed += dt;

    const dampFactor = 1 - Math.exp(-6.5 * dt);

    // Smoothly damp exploded view separation
    currentExplode += (currentConfig.explodeAmount - currentExplode) * dampFactor;
    rimRing.position.y = currentExplode * 0.45;
    innerCore.position.y = -currentExplode * 0.65;
    for (let i = 0; i < antigenEntries.length; i++) {
      const entry = antigenEntries[i];
      _vec3.copy(entry.normal).multiplyScalar(currentExplode * 0.72);
      entry.group.position.copy(entry.basePos).add(_vec3);
    }

    // Gentle organic float & rotation of hero erythrocyte
    const tremor = isIncompatibleSim ? Math.sin(elapsed * 22) * 0.035 : 0;
    heroRoot.rotation.y += dt * (isIncompatibleSim ? 0.14 : 0.28);
    heroRoot.rotation.z = Math.sin(elapsed * 0.75) * 0.1 + tremor;
    heroRoot.position.y = 0.15 + Math.sin(elapsed * 1.1) * 0.08;

    // Animate plasma antibodies in Compatibility Simulation mode
    if (antibodiesRoot.visible) {
      for (let i = 0; i < antibodyEntries.length; i++) {
        const ab = antibodyEntries[i];
        const orbitAngle = ab.angle + elapsed * (isIncompatibleSim ? 0.18 : 0.35);
        const targetRadius = isIncompatibleSim ? 2.48 : 3.95;
        const targetY = isIncompatibleSim
          ? ab.yOffset * 0.45 + Math.sin(elapsed * 4 + ab.phase) * 0.08
          : ab.yOffset + Math.sin(elapsed * 1.2 + ab.phase) * 0.24;

        _vec3.set(
          Math.cos(orbitAngle) * targetRadius,
          targetY,
          Math.sin(orbitAngle) * targetRadius
        );
        ab.group.position.lerp(_vec3, dampFactor);
        ab.group.lookAt(heroRoot.position);
        ab.group.rotateX(Math.PI / 2);
      }
    }

    // Animate instanced background erythrocytes (zero GC)
    for (let i = 0; i < bgCount; i++) {
      const s = bgSeeds[i];
      const a = s.angle + elapsed * s.speed;
      _dummy.position.set(
        Math.cos(a) * s.dist,
        s.y + Math.sin(elapsed * 0.8 + i) * 0.22,
        Math.sin(a) * s.dist
      );
      _dummy.rotation.set(s.tilt + elapsed * 0.2, a, s.tilt * 0.5);
      _dummy.scale.setScalar(s.scale);
      _dummy.updateMatrix();
      bgCells.setMatrixAt(i, _dummy.matrix);
    }
    bgCells.instanceMatrix.needsUpdate = true;

    // Smooth camera preset transition
    if (activePresetTransition) {
      const camDamp = 1 - Math.exp(-5.0 * dt);
      camera.position.lerp(activePresetTransition.pos, camDamp);
      controls.target.lerp(activePresetTransition.target, camDamp);
      if (
        camera.position.distanceTo(activePresetTransition.pos) < 0.03 &&
        controls.target.distanceTo(activePresetTransition.target) < 0.03
      ) {
        activePresetTransition = null;
      }
    }

    controls.update();
    renderer.render(scene, camera);

    if (isSoftwareGl) {
      afterDraw(tick);
    } else {
      frameId = window.requestAnimationFrame(tick);
    }
  }

  tick();

  return {
    updateConfig(next: Blood3DConfig) {
      const groupChanged = next.bloodGroupId !== currentConfig.bloodGroupId;
      currentConfig = { ...next };
      if (groupChanged) {
        rebuildAntigens(next.bloodGroupId);
      }
      syncCompatibilityVisuals();
    },
    setCameraPreset(preset: CameraPreset) {
      const spec = CAMERA_PRESETS[preset];
      _targetPos.set(...spec.pos);
      _targetLook.set(...spec.target);
      activePresetTransition = {
        pos: _targetPos.clone(),
        target: _targetLook.clone(),
      };
    },
    dispose() {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      controls.dispose();
      heroCellGeo.dispose();
      bgCellGeo.dispose();
      rimRingGeo.dispose();
      innerCoreGeo.dispose();
      stalkGeo.dispose();
      basePlateGeo.dispose();
      aCapGeo.dispose();
      bCapRingGeo.dispose();
      bCapCoreGeo.dispose();
      rhCoilGeo.dispose();
      rarePrismGeo.dispose();
      membraneMat.dispose();
      cytoskeletonMat.dispose();
      coreBandMat.dispose();
      stalkMat.dispose();
      antigenAMat.dispose();
      antigenBMat.dispose();
      rhComplexMat.dispose();
      rareMarkerMat.dispose();
      antibodySafeMat.dispose();
      antibodyAlertMat.dispose();
      antibodyCollarMat.dispose();
      bgMat.dispose();
      pedestalMat.dispose();
      bezelMat.dispose();
      reticleMat.dispose();
      shadowMat.dispose();
      bumpMap.dispose();
      roughnessMap.dispose();
      shadowTex.dispose();
      reticleTex.dispose();
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    },
  };
}
