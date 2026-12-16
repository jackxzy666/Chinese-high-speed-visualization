import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { getLang, onLanguageChange, t } from "../utils/i18n.js?v=20261216f";
import { motionPreference, onMotionChange, adaptiveDamp } from "./scrollEngine.js?v=20261216f";
import { isPageHidden, onPageVisibilityChange } from "../utils/lifecycle.js?v=20261216f";

const MODEL_URL = "./public/models/cr400af.glb";
const MODEL_CACHE_NAME = "crh-models-20261216f";
const CAR_PITCH = 26.256; // Exact CR400AF CAD car pitch (m)

const SUBSYSTEMS = {
  body: {
    id: "body",
    code: "SYS-01 // AERODYNAMIC SHELL",
    name: "流线型铝合金车体",
    accent: "#7ad8c5",
    edgeColor: 0x7ad8c5,
    explode: [0, 0, 0],
    stage: 0, // anchor
    delay: 0.0,
    focus: { pos: [19, 6.2, 23], target: [2.5, 2.0, 0] },
    specs: [
      ["结构材料", "中空挤压大型铝合金型材"],
      ["气动减阻", "整车运行阻力降低 12%"],
      ["车体断面", "鼓形流线断面 · 宽 3.36 m"],
    ],
  },
  roof: {
    id: "roof",
    code: "SYS-02 // ROOF FAIRING & HVAC",
    name: "车顶导流罩与空调舱",
    accent: "#e6f2ef",
    edgeColor: 0xbfece2,
    explode: [0, 3.9, 0],
    stage: 1, // opens first during Phase 2 Cabin Reveal!
    delay: 0.0,
    focus: { pos: [14, 10.5, 26], target: [-4.0, 5.2, 0] },
    specs: [
      ["气动构型", "全平顺嵌入式车顶导流"],
      ["环控系统", "双冗余变频空调 · 压力波保护"],
      ["降噪表现", "客室噪声 ≤ 65 dB(A)"],
    ],
  },
  panto: {
    id: "panto",
    code: "SYS-03 // CURRENT COLLECTION",
    name: "高压单臂受电弓系统",
    accent: "#f4ae60",
    edgeColor: 0xf4ae60,
    explode: [0, 6.5, 0],
    stage: 1, // rises with roof in Phase 2
    delay: 0.08,
    focus: { pos: [-10, 13.4, 12], target: [-17.9, 10.6, 0] },
    specs: [
      ["牵引网压", "AC 25 kV / 50 Hz"],
      ["主动控制", "动态弓网接触力自适应调节"],
      ["受流上限", "持续 350 km/h · 试验 420 km/h"],
    ],
  },
  seats_biz: {
    id: "seats_biz",
    code: "SYS-04 // BUSINESS CABIN",
    name: "商务座舱总成",
    accent: "#f4ae60",
    edgeColor: 0xf4ae60,
    explode: [0.3, 2.2, 0.55],
    stage: 2, // separates in Phase 3 Full Disassembly
    delay: 0.04,
    focus: { pos: [11, 7.5, 10], target: [4.6, 4.05, 0.4] },
    specs: [
      ["布置位置", "01 / 08 头车前部独立舱室"],
      ["姿态调节", "电动零重力平躺 · 180° 旋转"],
      ["人机配置", "降噪包厢感隔断与无线供电"],
    ],
  },
  seats_2nd: {
    id: "seats_2nd",
    code: "SYS-05 // PASSENGER CABIN",
    name: "二等客室座椅系统",
    accent: "#7ad8c5",
    edgeColor: 0x7ad8c5,
    explode: [0, 2.1, 0.35],
    stage: 2,
    delay: 0.08,
    focus: { pos: [6, 7.6, 17.5], target: [-5.5, 3.4, 0.2] },
    specs: [
      ["列编定员", "8 节标准编组定员 576 人"],
      ["排布方式", "3 + 2 人体工学轻量化座椅"],
      ["座椅间距", "1,020 mm 宽适腿部空间"],
    ],
  },
  bogie: {
    id: "bogie",
    code: "SYS-06 // RUNNING GEAR",
    name: "无摇枕高速转向架",
    accent: "#7ad8c5",
    edgeColor: 0x7ad8c5,
    explode: [0, -2.5, 0],
    stage: 2,
    delay: 0.06,
    // Frame the front assembly. The midpoint between both bogies is empty.
    focus: { pos: [13.2, 0.35, 9.3], target: [7.88, -1.75, 0] },
    specs: [
      ["悬挂体系", "空气弹簧 + 抗蛇行油压减振器"],
      ["动力学指标", "脱轨系数 ≤ 0.35 · 平稳性优级"],
      ["动力配置", "4 动 4 拖（4M4T）· 10,140 kW"],
    ],
  },
  wheels: {
    id: "wheels",
    code: "SYS-07 // WHEELSET & BRAKE",
    name: "锻钢轮对与轴盘制动",
    accent: "#f4ae60",
    edgeColor: 0xf4ae60,
    explode: [0, -4.75, 0],
    stage: 2,
    delay: 0.14,
    focus: { pos: [13.2, -2.2, 9.3], target: [7.88, -4.25, 0] },
    specs: [
      ["标准轨距", "1,435 mm · 车轮直径 920 mm"],
      ["制动体系", "再生制动优先 + 复合轴盘制动"],
      ["紧急制动", "350 km/h 初速制动距离 ≤ 6,500 m"],
    ],
  },
};

/**
 * Orbital Stealth Titanium material palette harmonizing CR400AF with our dark aerospace site.
 */
const TECH_PALETTE = {
  cr_shell_silver: { color: 0x162127, metalness: 0.80, roughness: 0.28, emissive: 0x050c10, emissiveIntensity: 0.25 },
  cr_livery_red:   { color: 0xe58d35, metalness: 0.55, roughness: 0.22, emissive: 0xe58d35, emissiveIntensity: 0.58 },
  cr_glass_dark:   { color: 0x030709, metalness: 0.94, roughness: 0.06, emissive: 0x061618, emissiveIntensity: 0.32 },
  cr_trim_dark:    { color: 0x0d1418, metalness: 0.72, roughness: 0.38, emissive: 0x000000, emissiveIntensity: 0.0 },
  cr_trim_steel:   { color: 0x30424a, metalness: 0.84, roughness: 0.30, emissive: 0x040b0e, emissiveIntensity: 0.15 },
  cr_bogie_iron:   { color: 0x1a262c, metalness: 0.88, roughness: 0.36, emissive: 0x040b0e, emissiveIntensity: 0.18 },
  cr_wheel_steel:  { color: 0x709094, metalness: 0.94, roughness: 0.18, emissive: 0x0b1a1c, emissiveIntensity: 0.22 },
  cr_panto_metal:  { color: 0x567a7a, metalness: 0.88, roughness: 0.24, emissive: 0x0d2220, emissiveIntensity: 0.25 },
  cr_panto_red:    { color: 0xf4ae60, metalness: 0.48, roughness: 0.26, emissive: 0xe58d35, emissiveIntensity: 0.62 },
  cr_seat_biz:     { color: 0x5c3416, metalness: 0.22, roughness: 0.42, emissive: 0xe58d35, emissiveIntensity: 0.20 },
  cr_seat_2nd:     { color: 0x1b3037, metalness: 0.36, roughness: 0.48, emissive: 0x7ad8c5, emissiveIntensity: 0.10 },
};

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function smoothstep(a, b, x) {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

function easeInOutCubic(t) {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function createTrackGroup() {
  const track = new THREE.Group();
  const trackLen = 460;

  // Pitch-black obsidian slab track
  const slabGeo = new THREE.BoxGeometry(trackLen, 0.24, 4.4);
  const slabMat = new THREE.MeshStandardMaterial({
    color: 0x040709,
    roughness: 0.90,
    metalness: 0.20,
  });
  const slab = new THREE.Mesh(slabGeo, slabMat);
  slab.position.set(-40, -0.26, 0);
  track.add(slab);

  // Machined steel rails at standard gauge 1,435mm
  const railGeo = new THREE.BoxGeometry(trackLen, 0.14, 0.085);
  const railMat = new THREE.MeshStandardMaterial({
    color: 0x6c8886,
    roughness: 0.22,
    metalness: 0.92,
  });
  for (const sz of [-0.7175, 0.7175]) {
    const rail = new THREE.Mesh(railGeo, railMat);
    rail.position.set(-40, -0.07, sz);
    track.add(rail);
  }

  // Luminous Orbital Mint & Amber flanking telemetry rails
  const glowGeo = new THREE.BoxGeometry(trackLen, 0.024, 0.036);
  const mintGlowMat = new THREE.MeshBasicMaterial({
    color: 0x7ad8c5,
    transparent: true,
    opacity: 0.52,
  });
  const amberGlowMat = new THREE.MeshBasicMaterial({
    color: 0xe58d35,
    transparent: true,
    opacity: 0.42,
  });
  const guideL = new THREE.Mesh(glowGeo, mintGlowMat);
  guideL.position.set(-40, -0.13, 2.24);
  track.add(guideL);

  const guideR = new THREE.Mesh(glowGeo, amberGlowMat);
  guideR.position.set(-40, -0.13, -2.24);
  track.add(guideR);

  // Dark stealth sleepers
  const sleeperCount = 460;
  const sleeperGeo = new THREE.BoxGeometry(0.28, 0.11, 2.6);
  const sleeperMat = new THREE.MeshStandardMaterial({
    color: 0x0d1518,
    roughness: 0.85,
    metalness: 0.25,
  });
  const sleepers = new THREE.InstancedMesh(sleeperGeo, sleeperMat, sleeperCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < sleeperCount; i++) {
    dummy.position.set(-260 + i * 0.96, -0.15, 0);
    dummy.updateMatrix();
    sleepers.setMatrixAt(i, dummy.matrix);
  }
  sleepers.instanceMatrix.needsUpdate = true;
  track.add(sleepers);

  // Subtle architectural telemetry horizon grid
  const gridVerts = [];
  const halfX = 160;
  const halfZ = 48;
  for (let x = -halfX; x <= halfX; x += 8) {
    gridVerts.push(x - 30, -0.39, -halfZ, x - 30, -0.39, halfZ);
  }
  for (let z = -halfZ; z <= halfZ; z += 6) {
    gridVerts.push(-halfX - 30, -0.39, z, halfX - 30, -0.39, z);
  }
  const gridGeo = new THREE.BufferGeometry();
  gridGeo.setAttribute("position", new THREE.Float32BufferAttribute(gridVerts, 3));
  const gridMat = new THREE.LineBasicMaterial({
    color: 0x7ad8c5,
    transparent: true,
    opacity: 0.085,
  });
  track.add(new THREE.LineSegments(gridGeo, gridMat));

  return track;
}

function createExplodeGuides() {
  const anchors = [
    { x: 9.2, z: 0, y0: -4.7, y1: 7.5 },
    { x: -10.8, z: 0, y0: -4.7, y1: 7.9 },
    { x: 3.8, z: 0.55, y0: 1.4, y1: 5.0 },
    { x: -5.4, z: 0.35, y0: 1.4, y1: 5.1 },
    { x: -18.2, z: 0, y0: 0.0, y1: 10.7 },
    { x: -35.8, z: 0, y0: -4.7, y1: 7.7 },
  ];

  // Split the drawing at the mounting plane. The bogie guides only extend
  // downwards after the roof and pantograph have finished their first lift.
  function guides(below) {
    const verts = [];
    for (const a of anchors) {
      const end = (below ? a.y0 : a.y1) - 1.4;
      if (Math.abs(end) < 0.01) continue;
      const steps = 2 * Math.ceil(Math.abs(end) / 1.45);
      for (let i = 0; i < steps; i += 2) {
        verts.push(a.x, end * i / steps, a.z, a.x, end * (i + 1) / steps, a.z);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
    const mat = new THREE.LineBasicMaterial({
      color: 0x7ad8c5, transparent: true, opacity: 0, depthWrite: false,
    });
    const lines = new THREE.LineSegments(geo, mat);
    lines.position.y = 1.4;
    return lines;
  }
  const roof = guides(false);
  const underframe = guides(true);
  const group = new THREE.Group();
  group.add(roof, underframe);
  function extend(line, progress) {
    line.visible = progress > 0.002;
    line.scale.y = Math.max(0.001, progress);
    line.material.opacity = 0.36 * smoothstep(0, 0.7, progress);
  }
  return {
    group,
    update(roofProgress, chassisProgress) {
      extend(roof, roofProgress);
      extend(underframe, chassisProgress);
    },
  };
}

function createHeadlightGlow() {
  const group = new THREE.Group();
  const lampGeo = new THREE.SphereGeometry(0.14, 12, 12);
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xffd599 });
  for (const sz of [-0.88, 0.88]) {
    const lamp = new THREE.Mesh(lampGeo, lampMat);
    lamp.position.set(12.35, 1.42, sz);
    group.add(lamp);
  }
  return group;
}

// Keep the nose in the opening frame, including portrait screens and direct #train links.
const TRAIN_ARRIVAL_START_X = 16;

export function initTrainShowcase() {
  const section = document.getElementById("train");
  let canvas = document.getElementById("trainCanvas");
  if (!section || !canvas) return null;

  const ui = {
    stage: section.querySelector(".train-sticky"),
    calloutsSvg: document.getElementById("trainCalloutsSvg"),
    phaseTag: document.getElementById("trainPhaseTag"),
    hudTl: section.querySelector(".train-hud-tl"),
    hudTr: section.querySelector(".train-hud-tr"),
    phaseNote: document.getElementById("trainPhaseNote"),
    speedVal: document.getElementById("trainSpeedVal"),
    explodeVal: document.getElementById("trainExplodeVal"),
    progressFill: document.getElementById("trainProgressFill"),
    stepDots: Array.from(section.querySelectorAll("[data-train-step]")),
    partBtns: Array.from(section.querySelectorAll("[data-train-part]")),
    modeBtns: Array.from(section.querySelectorAll("[data-train-mode]")),
    toggleBtn: document.getElementById("btnTrainExplode"),
    loading: document.getElementById("trainLoading"),
    loadingText: document.getElementById("trainLoadingText"),
    loadingFill: document.getElementById("trainLoadingFill"),
    card: document.getElementById("trainTooltip"),
    cardCode: document.getElementById("ttPartCode"),
    cardName: document.getElementById("ttPartName"),
    cardSpecs: document.getElementById("ttPartSpecs"),
  };

  let prefersReduced = motionPreference().matches;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x000000, 0.0044);
  let renderer;
  let gl;
  try {
    const options = { antialias: true, alpha: true, stencil: true, powerPreference: "high-performance" };
    gl = canvas.getContext("webgl2", options) || canvas.getContext("webgl", options);
    if (gl) {
      renderer = new THREE.WebGLRenderer({ canvas, context: gl, ...options });
      const mobileGpuCap = window.innerWidth <= 960 || window.matchMedia?.("(pointer: coarse)")?.matches ? 1.5 : 2;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobileGpuCap));
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.24;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      const pmrem = new THREE.PMREMGenerator(renderer);
      scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      pmrem.dispose();
    }
  } catch (err) {
    console.warn("[CRH Atlas] WebGL init failed:", err);
    renderer?.dispose();
    renderer = null;
    // An existing WebGL context cannot be changed to 2D in place.
    const replacement = canvas.cloneNode(false);
    canvas.replaceWith(replacement);
    canvas = replacement;
  }
  if (!renderer) {
    // Defer the software rasterizer completely on WebGL browsers. Both
    // renderers consume the same camera, animation, labels and picked meshes.
    import("./trainCanvasRenderer.js?v=20261216f").then(({ createTrainCanvasRenderer }) => {
      renderer = createTrainCanvasRenderer(canvas, THREE);
      if (!renderer) throw new Error("Canvas 2D unavailable");
      if (modelReady && ui.loading) ui.loading.hidden = true;
      resize();
      requestFrame();
    }).catch(() => {
      if (ui.loading) {
        ui.loading.hidden = false;
        ui.loading.textContent = "当前浏览器无法显示三维模型";
      }
    });
  }

  // Calibrated Orbital Studio Lighting (sculpts dark brushed titanium & amber ribbon sharply)
  const hemi = new THREE.HemisphereLight(0xbce8e0, 0x05090b, 0.65);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xeef8f6, 2.7);
  keyLight.position.set(28, 26, 22);
  scene.add(keyLight);

  const rimMint = new THREE.DirectionalLight(0x7ad8c5, 2.4);
  rimMint.position.set(-32, 18, -24);
  scene.add(rimMint);

  const underAmber = new THREE.DirectionalLight(0xf4ae60, 1.45);
  underAmber.position.set(16, -9, 18);
  scene.add(underAmber);

  const camera = new THREE.PerspectiveCamera(34, 16 / 9, 0.25, 650);
  camera.position.set(20, 6.4, 28);

  const trackGroup = createTrackGroup();
  scene.add(trackGroup);

  const trainRoot = new THREE.Group();
  scene.add(trainRoot);

  const heroGroup = new THREE.Group();
  trainRoot.add(heroGroup);

  const trailingGroup = new THREE.Group();
  trainRoot.add(trailingGroup);

  const explodeGuides = createExplodeGuides();
  heroGroup.add(explodeGuides.group);

  // Subsystem registries for dual-mode rendering (Stealth Tech Titanium vs CAD Blueprint Wireframe)
  const explodableLayers = [];
  const interactiveMeshes = [];
  const subsystemEntries = new Map(); // subsystemId -> { techMats: [], wireMats: [], edgeLines: [] }
  const trailingEntries = []; // { mesh, techMat, wireMat, edgeLine }

  Object.keys(SUBSYSTEMS).forEach((k) =>
    subsystemEntries.set(k, { meshes: [], edgeLines: [] })
  );

  // Cache EdgesGeometry per BufferGeometry so instanced wheels/bogies/seats only compute edges ONCE!
  const edgeGeoCache = new WeakMap();
  function getCachedEdges(geo, thresholdAngle) {
    let cached = edgeGeoCache.get(geo);
    if (!cached) {
      cached = new THREE.EdgesGeometry(geo, thresholdAngle);
      edgeGeoCache.set(geo, cached);
    }
    return cached;
  }

  function makeTechMaterial(origMat) {
    const preset = TECH_PALETTE[origMat?.name] || TECH_PALETTE.cr_shell_silver;
    return new THREE.MeshStandardMaterial({
      name: origMat?.name || "tech",
      color: preset.color,
      metalness: preset.metalness,
      roughness: preset.roughness,
      emissive: new THREE.Color(preset.emissive),
      emissiveIntensity: preset.emissiveIntensity,
      envMapIntensity: 1.25,
      side: THREE.DoubleSide,
    });
  }

  function makeWireShellMaterial(origMat) {
    const isAccent = origMat?.name === "cr_livery_red" || origMat?.name === "cr_panto_red";
    return new THREE.MeshStandardMaterial({
      name: (origMat?.name || "wire") + "_shell",
      color: isAccent ? 0x261406 : 0x03080b,
      metalness: 0.2,
      roughness: 0.7,
      emissive: new THREE.Color(isAccent ? 0xe58d35 : 0x051418),
      emissiveIntensity: isAccent ? 0.35 : 0.22,
      transparent: true,
      opacity: isAccent ? 0.52 : 0.36,
      depthWrite: true,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    });
  }

  function stylizeHeroSubsystem(obj, subsystemId) {
    if (!obj) return;
    explodableLayers.push({
      obj,
      basePos: obj.position.clone(),
      subsystemId,
    });

    const reg = subsystemEntries.get(subsystemId);
    const sysCfg = SUBSYSTEMS[subsystemId];
    const isDensePart = subsystemId === "seats_2nd" || subsystemId === "bogie" || subsystemId === "wheels";
    const angleThreshold = isDensePart ? 34 : 22;

    obj.traverse((child) => {
      if (!child.isMesh || !child.geometry) return;
      child.userData.subsystemId = subsystemId;
      interactiveMeshes.push(child);

      const origMat = Array.isArray(child.material) ? child.material[0] : child.material;
      const techMat = makeTechMaterial(origMat);
      const wireMat = makeWireShellMaterial(origMat);
      child.userData.techMat = techMat;
      child.userData.wireMat = wireMat;
      child.userData.techBaseEmissive = techMat.emissive.clone();
      child.userData.techBaseIntensity = techMat.emissiveIntensity;
      child.material = techMat;

      // Crisp CAD technical edge wireframe overlay
      const isLivery = origMat?.name === "cr_livery_red" || origMat?.name === "cr_panto_red";
      const baseEdgeHex = isLivery ? 0xf4ae60 : sysCfg.edgeColor;
      const edgeGeo = getCachedEdges(child.geometry, angleThreshold);
      const edgeMat = new THREE.LineBasicMaterial({
        color: baseEdgeHex,
        transparent: true,
        opacity: isLivery ? 0.45 : isDensePart ? 0.16 : 0.24,
      });
      const edgeLine = new THREE.LineSegments(edgeGeo, edgeMat);
      edgeLine.raycast = () => {}; // never interfere with mesh hover picking
      edgeLine.userData.baseColor = new THREE.Color(baseEdgeHex);
      edgeLine.userData.techOpacity = isLivery ? 0.45 : isDensePart ? 0.16 : 0.24;
      edgeLine.userData.wireOpacity = isLivery ? 0.92 : isDensePart ? 0.56 : 0.78;
      child.add(edgeLine);

      reg.meshes.push(child);
      reg.edgeLines.push(edgeLine);
    });
  }

  function stylizeTrailingGroup(group) {
    group.traverse((child) => {
      if (!child.isMesh || !child.geometry) return;
      const origMat = Array.isArray(child.material) ? child.material[0] : child.material;
      const techMat = makeTechMaterial(origMat);
      const wireMat = makeWireShellMaterial(origMat);
      child.material = techMat;

      const isLivery = origMat?.name === "cr_livery_red";
      const edgeGeo = getCachedEdges(child.geometry, 32);
      const edgeMat = new THREE.LineBasicMaterial({
        color: isLivery ? 0xf4ae60 : 0x7ad8c5,
        transparent: true,
        opacity: isLivery ? 0.36 : 0.14,
      });
      const edgeLine = new THREE.LineSegments(edgeGeo, edgeMat);
      edgeLine.raycast = () => {};
      child.add(edgeLine);

      trailingEntries.push({
        mesh: child,
        techMat,
        wireMat,
        edgeLine,
        techEdgeOp: isLivery ? 0.36 : 0.14,
        wireEdgeOp: isLivery ? 0.82 : 0.48,
      });
    });
  }

  let modelReady = false;
  let modelLoadStarted = false;
  let contextLost = false;
  const loader = new GLTFLoader();

  function onModelLoaded(gltf) {
    const root = gltf.scene;
    const carHead = root.getObjectByName("car_head");
    const carMid = root.getObjectByName("car_mid");
    const carPanto = root.getObjectByName("car_panto");

    if (!carHead || !carMid || !carPanto) {
      if (ui.loading) ui.loading.textContent = "模型结构异常";
      return;
    }

    // 0) Clone Car 8 Tail Head BEFORE stylizing Car 1 Hero
    const tailPivot = new THREE.Group();
    const tailBody = carHead.getObjectByName("head_body").clone(true);
    const tailRoof = carHead.getObjectByName("head_roof").clone(true);
    const tailBogie = carHead.getObjectByName("head_bogie").clone(true);
    const tailWheels = carHead.getObjectByName("head_wheels").clone(true);
    tailPivot.add(tailBody, tailRoof, tailBogie, tailWheels);
    tailPivot.rotation.y = Math.PI;
    tailPivot.position.set(-185.04, 0, 0);

    // 1) Hero Car 1 (Real SolidWorks Head Car)
    heroGroup.add(carHead);
    const headBody = carHead.getObjectByName("head_body");
    if (headBody) {
      stylizeHeroSubsystem(headBody, "body");
      headBody.add(createHeadlightGlow());
    }
    stylizeHeroSubsystem(carHead.getObjectByName("head_roof"), "roof");
    stylizeHeroSubsystem(carHead.getObjectByName("head_seats_biz"), "seats_biz");
    stylizeHeroSubsystem(carHead.getObjectByName("head_seats_2nd"), "seats_2nd");
    stylizeHeroSubsystem(carHead.getObjectByName("head_bogie"), "bogie");
    stylizeHeroSubsystem(carHead.getObjectByName("head_wheels"), "wheels");

    // 2) Hero Car 2 (Real SolidWorks Pantograph Car coupled flush behind Car 1)
    const car2Pivot = new THREE.Group();
    const carPantoOffset = new THREE.Group();
    carPantoOffset.position.set(53.04, 0, 0);
    carPantoOffset.add(carPanto);
    car2Pivot.add(carPantoOffset);
    car2Pivot.rotation.y = Math.PI;
    car2Pivot.position.set(-26.78, 0, 0);
    heroGroup.add(car2Pivot);

    stylizeHeroSubsystem(carPanto.getObjectByName("panto_body"), "body");
    stylizeHeroSubsystem(carPanto.getObjectByName("panto_roof"), "roof");
    stylizeHeroSubsystem(carPanto.getObjectByName("panto_unit"), "panto");
    stylizeHeroSubsystem(carPanto.getObjectByName("panto_bogie"), "bogie");
    stylizeHeroSubsystem(carPanto.getObjectByName("panto_wheels"), "wheels");

    // 3) Trailing Cars 3–8 (Authentic 8-car formation)
    for (let idx = 2; idx <= 6; idx++) {
      const cloneCar = carMid.clone(true);
      cloneCar.position.set(-(idx - 1) * CAR_PITCH, 0, 0);
      trailingGroup.add(cloneCar);
    }
    trailingGroup.add(tailPivot);
    stylizeTrailingGroup(trailingGroup);

    modelReady = true;
    if (ui.loading && renderer) ui.loading.hidden = true;
    applyRenderMode(state.renderMode);
    syncViewport();
    updateScrollState(true);
    if (state.inView && !isPageHidden()) applyPoseAndRender(0.016, true);
  }

  function setLoadingState(text, ratio = null) {
    if (ui.loadingText) ui.loadingText.textContent = text;
    else if (ui.loading) ui.loading.textContent = text;
    if (ui.loadingFill && ratio != null) {
      ui.loadingFill.style.transform = `scaleX(${clamp(ratio, 0.04, 1).toFixed(3)})`;
    }
  }

  function onModelError(err) {
    console.error("[CRH Atlas] Failed to load CR400AF GLB:", err);
    if (ui.loading) ui.loading.hidden = false;
    setLoadingState("CR400AF 三维模型加载失败 · 请刷新重试", 0.05);
  }

  async function fetchGlbWithCache(url) {
    let response = null;
    if (typeof caches !== "undefined") {
      try {
        const cache = await caches.open(MODEL_CACHE_NAME);
        const cached = await cache.match(url);
        if (cached && cached.ok) {
          setLoadingState("本地缓存命中 · 解析 CR400AF 装配体…", 0.92);
          return await cached.arrayBuffer();
        }
        response = await fetch(url);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        cache.put(url, response.clone()).catch(() => {});
      } catch {
        response = null;
      }
    }
    if (!response) {
      response = await fetch(url);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
    }

    // A compressed response's Content-Length counts wire bytes, but the
    // reader yields decoded bytes. GLB stores the decoded size in its header.
    let totalBytes = response.headers.get("Content-Encoding") ? 0 : Number(response.headers.get("Content-Length"));
    if (response.body && typeof response.body.getReader === "function") {
      const header = new Uint8Array(12);
      const reader = response.body.getReader();
      const chunks = [];
      let received = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          chunks.push(value);
          if (received < header.length) {
            header.set(value.subarray(0, header.length - received), received);
            if (received + value.length >= header.length) {
              const view = new DataView(header.buffer);
              if (view.getUint32(0, true) === 0x46546c67) totalBytes = view.getUint32(8, true);
            }
          }
          received += value.byteLength;
          if (received < header.length || !(totalBytes > 0)) continue;
          const ratio = Math.min(0.99, received / totalBytes);
          const pct = Math.min(99, Math.round(ratio * 100));
          setLoadingState(`正在载入 CR400AF 三维装配体 · ${pct}%`, ratio * 0.92);
        }
      }
      const merged = new Uint8Array(received);
      let offset = 0;
      for (const chunk of chunks) {
        merged.set(chunk, offset);
        offset += chunk.byteLength;
      }
      setLoadingState("正在解析 CR400AF 工程层级…", 0.95);
      return merged.buffer;
    }

    setLoadingState("正在解析 CR400AF 三维装配体…", 0.72);
    return await response.arrayBuffer();
  }

  function startModelLoad() {
    if (modelLoadStarted) return;
    modelLoadStarted = true;
    fetchGlbWithCache(MODEL_URL)
      .then((buf) => {
        setLoadingState("正在构建 CR400AF 八节编组几何…", 0.97);
        loader.parse(buf, "", onModelLoaded, onModelError);
      })
      .catch(() => {
        loader.load(MODEL_URL, onModelLoaded, undefined, onModelError);
      });
  }

  // Interactive State
  const state = {
    renderMode: "tech", // "tech" (Stealth Orbital Titanium + CAD Edges) | "wireframe" (Holographic CAD Wireframe)
    scrollP: prefersReduced ? 0.84 : 0,
    smoothP: prefersReduced ? 0.84 : 0,
    explodeManual: null,
    visionScrub: false,
    manualAt: 0,
    roofCurrent: prefersReduced ? 1 : 0,
    fullCurrent: prefersReduced ? 1 : 0,
    trainXCurrent: prefersReduced ? 0 : -TRAIN_ARRIVAL_START_X,
    focusedPart: null,
    hoveredPart: null,
    dragYaw: 0,
    dragPitch: 0,
    targetYaw: 0,
    targetPitch: 0,
    inView: false,
    pointerX: 0,
    pointerY: 0,
    pointerActive: false,
    pointerDirty: false,
    isDragging: false,
    dragStartX: 0,
    dragStartY: 0,
    dragMoved: false,
  };

  canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    contextLost = true;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    if (ui.loading) {
      ui.loading.hidden = false;
      setLoadingState("WebGL 渲染上下文暂离 · 正在自动恢复…", 0.05);
    }
  });

  canvas.addEventListener("webglcontextrestored", () => {
    contextLost = false;
    if (ui.loading && modelReady) ui.loading.hidden = true;
    resize();
    if (state.inView && !isPageHidden() && !rafId) {
      lastTime = performance.now();
      rafId = requestAnimationFrame(tick);
    }
  });

  function applyRenderMode(mode) {
    state.renderMode = mode;
    const isWire = mode === "wireframe";

    for (const reg of subsystemEntries.values()) {
      for (const mesh of reg.meshes) {
        mesh.material = isWire ? mesh.userData.wireMat : mesh.userData.techMat;
      }
      for (const line of reg.edgeLines) {
        line.material.opacity = isWire ? line.userData.wireOpacity : line.userData.techOpacity;
      }
    }
    for (const item of trailingEntries) {
      item.mesh.material = isWire ? item.wireMat : item.techMat;
      item.edgeLine.material.opacity = isWire ? item.wireEdgeOp : item.techEdgeOp;
    }

    ui.modeBtns.forEach((btn) => {
      const selected = btn.dataset.trainMode === mode;
      btn.classList.toggle("active", selected);
      btn.setAttribute("aria-pressed", String(selected));
    });
    applyHighlightAndCard(state.hoveredPart);
    requestFrame();
  }

  const camPosCurrent = new THREE.Vector3(24.5, 4.4, 24.0);
  const camTargetCurrent = new THREE.Vector3(2.0, 2.2, 0);
  const desiredCamPos = new THREE.Vector3();
  const desiredCamTarget = new THREE.Vector3();
  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();

  function resize() {
    if (!ui.stage) return;
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));
    renderer?.setSize(w, h, false);
    const aspect = w / h;
    camera.clearViewOffset();
    camera.aspect = aspect;
    // Widen vertical FOV on portrait phones so the full streamlined CR400AF nose & exploded bogies stay framed!
    camera.fov = aspect < 1.15 ? clamp(34 / Math.pow(aspect / 1.15, 0.54), 34, 58) : 34;
    camera.updateProjectionMatrix();
    if (state.focusedPart || state.hoveredPart) applyHighlightAndCard(state.hoveredPart);
    syncViewport();
    requestFrame();
  }

  function computeScrollProgress() {
    const rect = section.getBoundingClientRect();
    const stickyH = ui.stage ? ui.stage.offsetHeight : window.innerHeight;
    const scrollable = Math.max(1, section.offsetHeight - stickyH);
    const navH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--nav-h")) || 56;
    const scrolled = clamp(navH - rect.top, 0, scrollable);
    return scrolled / scrollable;
  }

  let lastHudPhase = "";
  function updateScrollState(force = false) {
    requestFrame();
    if (!prefersReduced) {
      state.scrollP = computeScrollProgress();
    }
    if (ui.progressFill) {
      ui.progressFill.style.transform = `scaleX(${state.scrollP.toFixed(4)})`;
    }

    const p = state.scrollP;
    let phaseKey = "arrive";
    let phaseLabel = "01 // 高速进站";
    let phaseNote = "350 KM/H 达速进站 · 流线车头气动减阻 −12%";
    const manual = state.explodeManual;
    if (manual >= 0.96 || (manual === null && p >= 0.80)) {
      phaseKey = "inspect";
      phaseLabel = "04 // 部件测控";
      phaseNote = "点选部件查看参数 · 拖动旋转视角";
    } else if (manual >= 0.42 || (manual === null && p >= 0.50)) {
      phaseKey = "explode";
      phaseLabel = "03 // 全系拆解";
      phaseNote = "7 大子系统分层展开 · 8 编组 4M4T / 10,140 KW";
    } else if (manual > 0.025 || (manual === null && p >= 0.26)) {
      phaseKey = "reveal";
      phaseLabel = "02 // 车体透视";
      phaseNote = "车顶导流与受电弓开启 · 双冗余环控 ≤ 65 dB(A)";
    }

    if (force || phaseKey !== lastHudPhase) {
      lastHudPhase = phaseKey;
      const step = ["arrive", "reveal", "explode", "inspect"].indexOf(phaseKey) + 1;
      if (getLang() !== "zh") {
        phaseLabel = `0${step} // ${t("train.step" + step)}`;
        const notes = getLang() === "fr"
          ? ["350 km/h · Nez profilé", "Toit et pantographe · ≤ 65 dB(A)", "7 sous-systèmes · 4M4T · 10 140 kW", "Sélectionner une pièce · Glisser pour pivoter"]
          : ["350 km/h · Streamlined nose", "Roof and pantograph · ≤ 65 dB(A)", "7 subsystems · 4M4T · 10,140 kW", "Select a part · Drag to rotate"];
        phaseNote = notes[step - 1];
      }
      if (ui.phaseTag) ui.phaseTag.textContent = phaseLabel;
      // Exploded / inspection views need the full stage: fold the documentary photo out of the title card
      if (ui.hudTl) ui.hudTl.dataset.phase = phaseKey;
      if (ui.phaseNote) ui.phaseNote.textContent = phaseNote;
      ui.stepDots.forEach((el) => {
        const selected = el.dataset.trainStep === phaseKey;
        el.classList.toggle("active", selected);
        if (selected) el.setAttribute("aria-current", "step");
        else el.removeAttribute("aria-current");
      });
    }
  }

  let activeCardPart = null;
  function applyHighlightAndCard(partId) {
    const active = state.focusedPart || partId;
    const isWire = state.renderMode === "wireframe";

    for (const [sysId, reg] of subsystemEntries.entries()) {
      const info = SUBSYSTEMS[sysId];
      const accentColor = new THREE.Color(info.accent);
      const isActive = active === sysId;
      const isDimmed = Boolean(active) && !isActive;

      for (const mesh of reg.meshes) {
        const m = mesh.material;
        if (!m || !m.emissive) continue;
        if (isActive) {
          m.emissive.copy(accentColor);
          m.emissiveIntensity = isWire ? 0.65 : 0.48;
        } else if (!isWire) {
          m.emissive.copy(mesh.userData.techBaseEmissive);
          m.emissiveIntensity = isDimmed
            ? mesh.userData.techBaseIntensity * 0.4
            : mesh.userData.techBaseIntensity;
        } else {
          m.emissive.setHex(0x051418);
          m.emissiveIntensity = isDimmed ? 0.08 : 0.22;
        }
      }

      for (const line of reg.edgeLines) {
        const baseOp = isWire ? line.userData.wireOpacity : line.userData.techOpacity;
        if (isActive) {
          line.material.color.copy(accentColor);
          line.material.opacity = 1.0;
        } else {
          line.material.color.copy(line.userData.baseColor);
          line.material.opacity = isDimmed ? baseOp * 0.35 : baseOp;
        }
      }
    }

    canvas.style.cursor = state.isDragging
      ? "grabbing"
      : state.hoveredPart
        ? "pointer"
        : "grab";

    if (!ui.card) return;
    if (!active || !SUBSYSTEMS[active]) {
      ui.card.hidden = true;
      activeCardPart = null;
      return;
    }

    const spec = SUBSYSTEMS[active];
    if (activeCardPart !== active) {
      activeCardPart = active;
      if (ui.cardCode) ui.cardCode.textContent = spec.code;
      if (ui.cardName) ui.cardName.textContent = spec.name;
      if (ui.cardSpecs) {
        ui.cardSpecs.innerHTML = spec.specs
          .map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`)
          .join("");
      }
    }
    ui.card.hidden = false;

    if (ui.stage) {
      const rect = ui.stage.getBoundingClientRect();
      const cardW = ui.card.offsetWidth || 286;
      const cardH = ui.card.offsetHeight || 168;
      let left;
      let top;
      if (rect.width <= 900) {
        left = (rect.width - cardW) / 2;
        top = rect.height - cardH - 148;
      } else if (!state.focusedPart && state.hoveredPart === active && state.pointerActive) {
        left = state.pointerX + 20;
        top = state.pointerY - cardH * 0.45;
        if (left + cardW > rect.width - 24) {
          left = state.pointerX - cardW - 20;
        }
      } else {
        left = rect.width - cardW - 24;
        top = 88;
      }
      left = clamp(left, 10, Math.max(10, rect.width - cardW - 10));
      top = clamp(top, 84, Math.max(84, rect.height - cardH - 96));
      ui.card.style.transform = `translate3d(${Math.round(left)}px, ${Math.round(top)}px, 0)`;
    }
  }

  function updatePartButtons() {
    const active = state.focusedPart || "overview";
    ui.partBtns.forEach((btn) => {
      const selected = btn.dataset.trainPart === active;
      btn.classList.toggle("active", selected);
      btn.setAttribute("aria-pressed", String(selected));
    });
    if (ui.toggleBtn) {
      const isExp = (state.explodeManual ?? state.fullCurrent) > 0.45;
      ui.toggleBtn.textContent = t(isExp ? "train.assemble" : "train.toggleExplode");
      ui.toggleBtn.classList.toggle("active", isExp);
      ui.toggleBtn.setAttribute("aria-pressed", String(isExp));
    }
    updateScrollState();
  }

  onLanguageChange(() => {
    updatePartButtons();
    updateScrollState(true);
  });

  // A hash jump and a layout change can produce multiple observer entries in a
  // single frame. Read the current rectangle instead of committing a stale entry.
  function syncViewport() {
    if (prefersReduced !== motionPreference().matches) return;
    const rect = section.getBoundingClientRect();
    const visible = rect.top < window.innerHeight && rect.bottom > 0;
    // Return to the scroll narrative after a deliberate move. Keep the camera
    // still while reading a part, even if mobile browser chrome shifts slightly.
    if (state.explodeManual !== null && !prefersReduced &&
        (!visible || Math.abs(computeScrollProgress() - state.manualAt) > 0.04)) {
      state.visionScrub = false;
      state.explodeManual = null;
      state.focusedPart = state.hoveredPart = null;
      state.targetYaw = state.targetPitch = 0;
      updatePartButtons();
      applyHighlightAndCard(null);
    }
    if (visible !== state.inView) {
      state.inView = visible;
      if (!visible) {
        if (rafId) cancelAnimationFrame(rafId);
        rafId = 0;
        return;
      }
      startModelLoad();
      updateScrollState();
    } else if (visible && !prefersReduced) {
      updateScrollState();
    }
  }
  onMotionChange((reduced, frame) => {
    prefersReduced = reduced;
    if (reduced && state.explodeManual === null) state.scrollP = frame ?? 0.84;
    if (!reduced && state.explodeManual !== null) state.manualAt = computeScrollProgress();
    resize();
    updateScrollState(true);
  }, section, () => state.scrollP);
  window.addEventListener("scroll", syncViewport, { passive: true });

  let touchPending = false;
  let touchPointerId = -1;
  let touchOriginX = 0;
  let touchOriginY = 0;
  let activePointerType = "mouse";

  function hitPart() {
    raycaster.setFromCamera(pointerNdc, camera);
    const hit = raycaster.intersectObjects(interactiveMeshes, false).find((item) => item.object.userData.subsystemId);
    return hit?.object.userData.subsystemId || null;
  }

  function focusPart(part) {
    state.visionScrub = false;
    state.manualAt = state.scrollP;
    state.focusedPart = !part || state.focusedPart === part ? null : part;
    state.hoveredPart = null;
    state.pointerDirty = false;
    state.targetYaw = state.targetPitch = 0;
    if (state.focusedPart) state.explodeManual = 1;
    updatePartButtons();
    applyHighlightAndCard(null);
  }

  canvas.addEventListener("pointerdown", (e) => {
    if (!e.isPrimary || (e.button !== 0 && e.pointerType !== "touch")) return;
    activePointerType = e.pointerType || "mouse";
    state.dragMoved = false;
    touchOriginX = e.clientX;
    touchOriginY = e.clientY;
    state.dragStartX = e.clientX;
    state.dragStartY = e.clientY;
    if (activePointerType === "touch") {
      // Never steal vertical page scrolling on touch: wait for clear horizontal orbit intent!
      touchPending = true;
      touchPointerId = e.pointerId;
      state.isDragging = false;
      return;
    }
    state.isDragging = true;
    try { canvas.setPointerCapture(e.pointerId); } catch {}
    canvas.style.cursor = "grabbing";
    requestFrame();
  });

  canvas.addEventListener("pointermove", (e) => {
    if (!e.isPrimary) return;
    const rect = canvas.getBoundingClientRect();
    state.pointerX = e.clientX - rect.left;
    state.pointerY = e.clientY - rect.top;
    state.pointerActive = true;
    pointerNdc.x = (state.pointerX / rect.width) * 2 - 1;
    pointerNdc.y = -(state.pointerY / rect.height) * 2 + 1;

    if (touchPending && e.pointerId === touchPointerId) {
      const tdx = e.clientX - touchOriginX;
      const tdy = e.clientY - touchOriginY;
      if (Math.abs(tdy) > 8 && Math.abs(tdy) >= Math.abs(tdx) * 0.85) {
        // Vertical scroll intent: abort 3D drag immediately and yield 100% to native smooth scrolling
        touchPending = false;
        state.isDragging = false;
        return;
      }
      if (Math.abs(tdx) > 10 && Math.abs(tdx) > Math.abs(tdy) * 1.35) {
        touchPending = false;
        state.isDragging = true;
        state.dragMoved = true;
        state.dragStartX = e.clientX;
        state.dragStartY = e.clientY;
        try { canvas.setPointerCapture(e.pointerId); } catch {}
      } else {
        return;
      }
    }

    if (state.isDragging) {
      const dx = e.clientX - state.dragStartX;
      const dy = e.clientY - state.dragStartY;
      if (Math.hypot(e.clientX - touchOriginX, e.clientY - touchOriginY) > 5) {
        state.dragMoved = true;
        if (activePointerType === "touch") {
          document.getElementById("mobTrainHint")?.classList.add("hint-seen");
        }
      }
      state.dragStartX = e.clientX;
      state.dragStartY = e.clientY;
      state.targetYaw = clamp(state.targetYaw - dx * 0.0042, -0.78, 0.78);
      if (activePointerType !== "touch") {
        state.targetPitch = clamp(state.targetPitch + dy * 0.0028, -0.22, 0.34);
      }
    } else if (e.pointerType !== "touch") {
      state.pointerDirty = true;
    }
    requestFrame();
  });

  function endTrainPointer(e) {
    if (!e.isPrimary) return;
    const canSelect = state.isDragging || (touchPending && e.pointerId === touchPointerId);
    const tolerance = activePointerType === "touch" ? 9 : 5;
    const moved = state.dragMoved || Math.hypot(e.clientX - touchOriginX, e.clientY - touchOriginY) > tolerance;
    touchPending = false;
    touchPointerId = -1;
    state.isDragging = false;
    if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
    canvas.style.cursor = "grab";
    requestFrame();
    // Touch taps have no preceding hover. Raycast at release only after a real tap.
    if (e.type !== "pointerup" || !canSelect || moved || !modelReady) return;
    const rect = canvas.getBoundingClientRect();
    pointerNdc.set((e.clientX - rect.left) * 2 / rect.width - 1, 1 - (e.clientY - rect.top) * 2 / rect.height);
    const hit = hitPart();
    if (hit || state.focusedPart) focusPart(hit);
  }
  canvas.addEventListener("pointerup", endTrainPointer);
  canvas.addEventListener("pointercancel", endTrainPointer);

  canvas.addEventListener("pointerleave", () => {
    state.pointerActive = false;
    state.pointerDirty = false;
    state.hoveredPart = null;
    applyHighlightAndCard(null);
    requestFrame();
  });

  ui.modeBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      applyRenderMode(btn.dataset.trainMode);
    });
  });

  ui.partBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const part = btn.dataset.trainPart;
      if (part === "overview" || SUBSYSTEMS[part]) focusPart(part === "overview" ? null : part);
    });
  });

  if (ui.toggleBtn) {
    ui.toggleBtn.addEventListener("click", () => {
      state.visionScrub = false;
      state.manualAt = state.scrollP;
      const currentlyExploded = (state.explodeManual ?? state.fullCurrent) > 0.45;
      state.explodeManual = currentlyExploded ? 0 : 1;
      if (state.explodeManual === 0) {
        state.focusedPart = null;
      }
      updatePartButtons();
      applyHighlightAndCard(state.hoveredPart);
    });
  }

  ui.stepDots.forEach((el) => {
    el.addEventListener("click", () => {
      const step = el.dataset.trainStep;
      const mapP = { arrive: 0.14, reveal: 0.38, explode: 0.66, inspect: 0.90 };
      const targetP = mapP[step] ?? 0.2;
      const stickyH = ui.stage ? ui.stage.offsetHeight : window.innerHeight;
      const scrollable = Math.max(1, section.offsetHeight - stickyH);
      const navH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--nav-h")) || 56;
      const top = section.offsetTop - navH + scrollable * targetP;
      state.focusedPart = state.hoveredPart = null;
      state.targetYaw = state.targetPitch = 0;
      state.visionScrub = false;
      state.explodeManual = null;
      if (prefersReduced) state.scrollP = targetP;
      updatePartButtons();
      applyHighlightAndCard(null);
      if (!prefersReduced) window.scrollTo({ top, behavior: "smooth" });
    });
  });

  // Pre-allocated 3D->2D Hairline Callouts (R02/R03 editorial blueprint grammar, zero per-frame DOM churn)
  const SVG_NS = "http://www.w3.org/2000/svg";
  const CALLOUT_DEFS = [
    { id: "panto", anchor: [-16.5, 3.6, 0], dx: 62, dy: -16, side: "right", code: "SYS-03", label: "AC 25kV 受电弓", w: 158 },
    { id: "roof", anchor: [-3.2, 3.6, 0], dx: 82, dy: -46, side: "right", code: "SYS-02", label: "≤65dB 车顶空调", w: 156 },
    { id: "seats_biz", anchor: [5.4, 2.1, 0.4], dx: 96, dy: -10, side: "right", code: "SYS-04", label: "180° 商务座舱", w: 150 },
    { id: "bogie", anchor: [-9.75, 0.75, 0], dx: -96, dy: 42, side: "left", code: "SYS-06", label: "4M4T 高速转向架", w: 162 },
    { id: "wheels", anchor: [6.4, 0.45, 0], dx: 68, dy: 34, side: "right", code: "SYS-07", label: "920mm 轴盘轮对", w: 162 },
    { id: "body", anchor: [-11.2, 2.0, 1.5], dx: -90, dy: -48, side: "left", code: "SYS-01", label: "铝合金车体", w: 134 },
    { id: "seats_2nd", anchor: [-4.6, 2.1, 0.4], dx: -60, dy: -52, side: "left", code: "SYS-05", label: "3 + 2 客室座椅", w: 150 },
  ];
  const calloutNodes = [];
  const tmpProj = new THREE.Vector3();

  if (ui.calloutsSvg) {
    for (const def of CALLOUT_DEFS) {
      const accent = SUBSYSTEMS[def.id]?.accent || "#7ad8c5";
      const g = document.createElementNS(SVG_NS, "g");
      g.setAttribute("class", "train-callout-group");

      const poly = document.createElementNS(SVG_NS, "polyline");
      poly.setAttribute("fill", "none");
      poly.setAttribute("stroke", accent);
      poly.setAttribute("stroke-opacity", "0.72");
      poly.setAttribute("stroke-width", "0.85");
      poly.setAttribute("stroke-dasharray", "3 2.5");

      const ring = document.createElementNS(SVG_NS, "circle");
      ring.setAttribute("r", "5.2");
      ring.setAttribute("fill", "none");
      ring.setAttribute("stroke", accent);
      ring.setAttribute("stroke-opacity", "0.45");
      ring.setAttribute("stroke-width", "0.85");

      const dot = document.createElementNS(SVG_NS, "circle");
      dot.setAttribute("r", "2.6");
      dot.setAttribute("fill", accent);

      const hit = document.createElementNS(SVG_NS, "g");
      hit.setAttribute("class", "train-callout-hit");
      hit.dataset.part = def.id;
      hit.addEventListener("click", () => focusPart(def.id));

      const rect = document.createElementNS(SVG_NS, "rect");
      rect.setAttribute("class", "callout-pill-bg");
      rect.setAttribute("width", String(def.w));
      rect.setAttribute("height", "24");
      rect.setAttribute("rx", "3");
      rect.setAttribute("fill", "rgba(3, 6, 8, 0.84)");
      rect.setAttribute("stroke", "rgba(226, 240, 236, 0.22)");
      rect.setAttribute("stroke-width", "0.85");

      const codeText = document.createElementNS(SVG_NS, "text");
      codeText.setAttribute("fill", accent);
      codeText.setAttribute("font-size", "9.5");
      codeText.setAttribute("font-family", '"JetBrains Mono", monospace');
      codeText.textContent = def.code;

      const nameText = document.createElementNS(SVG_NS, "text");
      nameText.setAttribute("fill", "#eef6f4");
      nameText.setAttribute("font-size", "10.5");
      nameText.setAttribute("font-family", '"Space Grotesk", "PingFang SC", sans-serif');
      nameText.textContent = def.label;

      hit.append(rect, codeText, nameText);
      g.append(poly, ring, dot, hit);
      ui.calloutsSvg.appendChild(g);
      calloutNodes.push({ def, g, poly, ring, dot, hit, rect, codeText, nameText });
    }
  }

  function updateCallouts(overallExplode) {
    if (!ui.calloutsSvg || !ui.stage) return;
    const stageW = ui.stage.clientWidth || 0;
    const stageH = ui.stage.clientHeight || 0;
    const compact = stageW < 961;
    const show =
      (!compact || (stageH >= 610 && stageW < stageH)) &&
      overallExplode >= 0.52 &&
      !state.focusedPart &&
      !state.isDragging;

    const visAlpha = show ? (prefersReduced ? 1 : smoothstep(0.52, 0.61, overallExplode)) : 0;
    ui.calloutsSvg.style.opacity = visAlpha.toFixed(3);
    // A transparent SVG label must never intercept a drag or part pick.
    ui.calloutsSvg.style.visibility = visAlpha <= 0.02 ? "hidden" : "visible";
    if (visAlpha <= 0.02) return;

    camera.updateMatrixWorld();
    const pad = compact ? 12 : 24;
    const minX = pad;
    const maxX = stageW - pad;
    const hudBottom = ui.hudTl.offsetTop + ui.hudTl.offsetHeight;
    const hudRight = ui.hudTl.offsetLeft + ui.hudTl.offsetWidth;
    const minY = compact ? hudBottom + 31 : 128;
    const maxY = compact ? ui.hudTr.offsetTop - 34 : stageH - 118;
    const boxes = [];
    const compactPositions = {
      panto: [0, minY + 10],
      seats_biz: [1, minY + 60],
      wheels: [1, maxY - 12],
    };

    for (const item of calloutNodes) {
      const { def, g, poly, ring, dot, hit, rect, codeText, nameText } = item;
      const slot = compactPositions[def.id];
      const visible = !compact || (slot && maxY - minY > 220);
      g.style.display = visible ? "" : "none";
      if (!visible) continue;
      const cfg = SUBSYSTEMS[def.id];
      const driver = cfg.stage === 1 ? state.roofCurrent : cfg.stage === 2 ? state.fullCurrent : 0;
      const localE = smoothstep(cfg.delay, 1.0, driver);
      tmpProj.set(
        def.anchor[0] + cfg.explode[0] * localE + trainRoot.position.x,
        def.anchor[1] + cfg.explode[1] * localE,
        def.anchor[2] + cfg.explode[2] * localE
      );
      tmpProj.project(camera);

      if (tmpProj.z > 1 || Math.abs(tmpProj.x) > 1 || Math.abs(tmpProj.y) > 1) {
        g.style.display = "none";
        continue;
      }

      const sx = (tmpProj.x * 0.5 + 0.5) * stageW;
      const sy = (-tmpProj.y * 0.5 + 0.5) * stageH;
      const boxWidth = compact ? 134 : def.w;
      const boxH = compact ? 38 : 26;
      const right = compact ? Boolean(slot[0]) : def.side === "right";
      const ex = compact ? (right ? maxX - boxWidth : minX + boxWidth)
        : clamp(sx + def.dx, minX + (right ? 0 : boxWidth), maxX - (right ? boxWidth : 0));
      const pillX = right ? ex : ex - boxWidth;
      let ey = compact ? slot[1] : clamp(sy + def.dy, minY, maxY);
      if (!compact) {
        const free = [0, -34, 34, -68, 68].map((dy) => ey + dy).find((y) =>
          y >= minY && y <= maxY &&
          !(pillX < hudRight + 6 && y < hudBottom + 20) &&
          !boxes.some((b) => pillX < b.right + 6 && pillX + boxWidth + 6 > b.left && Math.abs(y - b.y) < boxH + 6));
        if (free == null) {
          g.style.display = "none";
          continue;
        }
        ey = free;
      }
      boxes.push({ left: pillX, right: pillX + boxWidth, y: ey });
      const pillY = ey - boxH / 2;
      const kneeX = sx + (ex - sx) * 0.42;
      const label = compact || getLang() !== "zh"
        ? ui.partBtns.find((button) => button.dataset.trainPart === def.id)?.textContent || def.label
        : def.label;
      // Measure type once per locale/layout. Re-measuring the projected
      // labels on each animation frame forces a synchronous SVG layout.
      if (item.label !== label || item.compact !== compact) {
        item.label = label;
        item.compact = compact;
        nameText.textContent = label;
        rect.setAttribute("width", String(boxWidth));
        rect.setAttribute("height", String(boxH));
        nameText.setAttribute("font-size", compact ? "11.5" : "10.5");
        nameText.removeAttribute("textLength");
        if (nameText.getComputedTextLength() > boxWidth - 58) {
          nameText.setAttribute("lengthAdjust", "spacingAndGlyphs");
          nameText.setAttribute("textLength", String(boxWidth - 58));
        }
      }
      dot.setAttribute("cx", sx.toFixed(1));
      dot.setAttribute("cy", sy.toFixed(1));
      ring.setAttribute("cx", sx.toFixed(1));
      ring.setAttribute("cy", sy.toFixed(1));
      // Trace each leader out from its projected joint. The same slider
      // value must produce the same layout when scrubbing backwards.
      const start = cfg.stage === 1 ? 0.52 : cfg.stage === 2 ? 0.60 + cfg.delay * 0.16 : 0.56;
      const lead = prefersReduced ? 1 : smoothstep(start, start + 0.14, overallExplode);
      const first = Math.min(1, lead / 0.68);
      const second = Math.max(0, (lead - 0.68) / 0.32);
      const kx = lerp(sx, kneeX, first);
      const ky = lerp(sy, ey, first);
      const endX = lerp(kx, ex, second);
      poly.setAttribute("points", `${sx.toFixed(1)},${sy.toFixed(1)} ${kx.toFixed(1)},${ky.toFixed(1)} ${endX.toFixed(1)},${ky.toFixed(1)}`);
      const textAlpha = smoothstep(0.52, 1, lead);
      hit.style.opacity = textAlpha.toFixed(3);
      hit.style.visibility = textAlpha > 0.04 ? "" : "hidden";
      hit.style.pointerEvents = textAlpha >= 0.65 ? "" : "none";
      ring.setAttribute("r", (5.2 + 3.5 * (1 - lead)).toFixed(1));
      ring.setAttribute("stroke-opacity", (0.45 * lead).toFixed(3));
      rect.setAttribute("x", pillX.toFixed(1));
      rect.setAttribute("y", pillY.toFixed(1));
      codeText.setAttribute("x", (pillX + 8).toFixed(1));
      codeText.setAttribute("y", (ey + 3.5).toFixed(1));
      nameText.setAttribute("x", (pillX + 54).toFixed(1));
      nameText.setAttribute("y", (ey + 3.5).toFixed(1));

      const dimOthers = Boolean(state.hoveredPart) && state.hoveredPart !== def.id;
      g.style.opacity = dimOthers ? "0.2" : lead > 0.002 ? "1" : "0";
    }
  }

  let rafId = 0;
  let lastTime = performance.now();
  let lastToggleExpState = null;

  function applyPoseAndRender(dt, snapAll = false) {
    if (!renderer) return false;
    if (!modelReady) {
      renderer.render(scene, camera);
      return;
    }

    state.smoothP =
      snapAll || prefersReduced
        ? state.scrollP
        : adaptiveDamp(state.smoothP, state.scrollP, 9.5, 30, dt, 0.45);
    const p = state.smoothP;
    const isFastCatchup = Math.abs(state.scrollP - state.smoothP) > 0.12;
    const camRate = isFastCatchup ? 22 : 9.5;
    const camDamp = snapAll || prefersReduced ? 1 : 1 - Math.exp(-dt * camRate);

    // Phase 1 (0..0.26): 8-car Arrival glide (350 km/h -> 0 km/h)
    const arriveRaw = state.explodeManual !== null ? 1 : clamp(p / 0.26, 0, 1);
    const arrivalNorm = prefersReduced ? 1 : 1 - Math.pow(1 - arriveRaw, 3);
    const targetTrainX = -TRAIN_ARRIVAL_START_X * (1 - arrivalNorm);
    state.trainXCurrent = snapAll
      ? targetTrainX
      : adaptiveDamp(state.trainXCurrent, targetTrainX, 10, 30, dt, 68);
    trainRoot.position.x = state.trainXCurrent;

    const simSpeed = p < 0.26 ? Math.round(350 * Math.pow(1 - arriveRaw, 1.45)) : 0;
    if (ui.speedVal && ui.speedVal.textContent !== String(simSpeed)) ui.speedVal.textContent = String(simSpeed);

    // Phase 2 (0.26..0.50): Roof & Pantograph open first -> Cabin Reveal!
    // Phase 3 (0.50..0.80): Seats, Bogies & Wheelsets complete full layered disassembly!
    const scrollRoof = easeInOutCubic(clamp((p - 0.26) / 0.24, 0, 1));
    const scrollFull = easeInOutCubic(clamp((p - 0.48) / 0.32, 0, 1));

    const targetRoof = state.explodeManual !== null ? state.explodeManual : scrollRoof;
    const targetFull = state.explodeManual !== null ? state.explodeManual : scrollFull;

    const expSnap = state.explodeManual !== null ? 1.2 : 0.45;
    state.roofCurrent = snapAll || prefersReduced
      ? targetRoof
      : adaptiveDamp(state.roofCurrent, targetRoof, 8.5, 26, dt, expSnap);
    state.fullCurrent = snapAll || prefersReduced
      ? targetFull
      : adaptiveDamp(state.fullCurrent, targetFull, 8.5, 26, dt, expSnap);

    const overallExplode = state.roofCurrent * 0.42 + state.fullCurrent * 0.58;
    if (ui.explodeVal) {
      const percent = `${Math.round(overallExplode * 100)}%`;
      if (ui.explodeVal.textContent !== percent) ui.explodeVal.textContent = percent;
    }
    const isExpNow = state.fullCurrent > 0.45;
    if (isExpNow !== lastToggleExpState) {
      lastToggleExpState = isExpNow;
      updatePartButtons();
    }

    for (const layer of explodableLayers) {
      const cfg = SUBSYSTEMS[layer.subsystemId];
      const driver = cfg.stage === 1 ? state.roofCurrent : cfg.stage === 2 ? state.fullCurrent : 0;
      const localE = smoothstep(cfg.delay, 1.0, driver);
      layer.obj.position.set(
        layer.basePos.x + cfg.explode[0] * localE,
        layer.basePos.y + cfg.explode[1] * localE,
        layer.basePos.z + cfg.explode[2] * localE
      );
    }

    trailingGroup.position.x = -state.fullCurrent * 28.0;
    explodeGuides.update(state.roofCurrent, state.fullCurrent);

    // Camera choreography across 4 phases
    state.dragYaw = lerp(state.dragYaw, state.targetYaw, camDamp);
    state.dragPitch = lerp(state.dragPitch, state.targetPitch, camDamp);

    if (state.focusedPart && SUBSYSTEMS[state.focusedPart]) {
      const f = SUBSYSTEMS[state.focusedPart].focus;
      desiredCamPos.set(f.pos[0], f.pos[1], f.pos[2]);
      desiredCamTarget.set(f.target[0], f.target[1], f.target[2]);
    } else {
      const arriveCamPos = new THREE.Vector3(24.5, 4.4, 24.0);
      const arriveCamTgt = new THREE.Vector3(2.0, 2.2, 0.0);

      const revealCamPos = new THREE.Vector3(19.0, 8.2, 29.0);
      const revealCamTgt = new THREE.Vector3(-1.5, 2.4, 0.0);

      const explodeCamPos = new THREE.Vector3(16.5, 9.6, 36.5);
      const explodeCamTgt = new THREE.Vector3(-4.2, 1.7, 0.0);

      const t1 = Math.max(smoothstep(0.22, 0.48, p), state.roofCurrent * 0.85);
      const t2 = Math.max(smoothstep(0.48, 0.76, p), state.fullCurrent * 0.9);
      desiredCamPos.lerpVectors(arriveCamPos, revealCamPos, t1).lerp(explodeCamPos, t2);
      desiredCamTarget.lerpVectors(arriveCamTgt, revealCamTgt, t1).lerp(explodeCamTgt, t2);

      // Pull back smoothly on portrait phone screens so the ENTIRE streamlined nose tip + exploded layers sit comfortably inside 390px with clear margin
      if (camera.aspect < 1.0) {
        const pull = camera.aspect < 0.75 ? 1.62 : 1.24;
        desiredCamTarget.x += camera.aspect < 0.75 ? 2.8 : 0.8;
        desiredCamTarget.y += 0.65;
        const relPortrait = desiredCamPos.clone().sub(desiredCamTarget).multiplyScalar(pull);
        desiredCamPos.copy(desiredCamTarget).add(relPortrait);
      }

      // Phase 4 (0.80..1.0): Sweeping orbital showcase for telemetry inspection
      if (!prefersReduced && p > 0.80) {
        const orbitT = (p - 0.80) / 0.20;
        const sweepAngle = Math.sin(orbitT * Math.PI) * 0.36;
        const rel = desiredCamPos.clone().sub(desiredCamTarget);
        rel.applyAxisAngle(new THREE.Vector3(0, 1, 0), sweepAngle);
        desiredCamPos.copy(desiredCamTarget).add(rel);
      }
    }

    if (Math.abs(state.dragYaw) > 0.0005 || Math.abs(state.dragPitch) > 0.0005) {
      const offset = desiredCamPos.clone().sub(desiredCamTarget);
      const spherical = new THREE.Spherical().setFromVector3(offset);
      spherical.theta += state.dragYaw;
      spherical.phi = clamp(spherical.phi - state.dragPitch, 0.35, 1.52);
      offset.setFromSpherical(spherical);
      desiredCamPos.copy(desiredCamTarget).add(offset);
    }

    camPosCurrent.lerp(desiredCamPos, camDamp);
    camTargetCurrent.lerp(desiredCamTarget, camDamp);
    camera.position.copy(camPosCurrent);
    camera.lookAt(camTargetCurrent);
    // Keep the selected part in the strip between the header and the data card
    // on short portrait devices. A camera offset also keeps ray picking aligned.
    const lift = Boolean(state.focusedPart) && camera.aspect < 1 && canvas.clientHeight < 690;
    if (lift && !camera.view?.enabled) {
      camera.setViewOffset(canvas.clientWidth, canvas.clientHeight, 0, 56, canvas.clientWidth, canvas.clientHeight);
    } else if (!lift && camera.view?.enabled) {
      camera.clearViewOffset();
    }

    // Hover Raycasting
    if (!snapAll && state.pointerDirty && !state.isDragging) {
      state.pointerDirty = false;
      state.hoveredPart = hitPart();
      applyHighlightAndCard(state.hoveredPart);
    } else if (!snapAll && state.hoveredPart && state.pointerActive) {
      applyHighlightAndCard(state.hoveredPart);
    }

    renderer.render(scene, camera);
    updateCallouts(overallExplode);

    // The scene has no clock-driven motion. Once interpolation settles, leave the
    // last frame in place until scrolling, input, loading or a resize changes it.
    return Math.abs(state.smoothP - state.scrollP) > 0.0001 ||
      Math.abs(state.trainXCurrent - targetTrainX) > 0.0005 ||
      Math.abs(state.roofCurrent - targetRoof) > 0.0001 ||
      Math.abs(state.fullCurrent - targetFull) > 0.0001 ||
      Math.abs(state.dragYaw - state.targetYaw) > 0.0001 ||
      Math.abs(state.dragPitch - state.targetPitch) > 0.0001 ||
      camPosCurrent.distanceToSquared(desiredCamPos) > 0.000001 ||
      camTargetCurrent.distanceToSquared(desiredCamTarget) > 0.000001;
  }

  // Defer 6.7MB GLB download until approaching Act 2 or browser idle after Hero first paint
  if (typeof IntersectionObserver !== "undefined") {
    const preloadIo = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          preloadIo.disconnect();
          startModelLoad();
        }
      },
      { rootMargin: "1200px 0px", threshold: 0.001 }
    );
    preloadIo.observe(section);
  } else {
    startModelLoad();
  }
  if (typeof window.requestIdleCallback === "function") {
    window.requestIdleCallback(() => startModelLoad(), { timeout: 2200 });
  } else {
    setTimeout(() => startModelLoad(), 1400);
  }

  const io = new IntersectionObserver(syncViewport, { threshold: 0.01 });
  io.observe(section);

  onPageVisibilityChange((hidden) => {
    if (hidden) {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    } else {
      syncViewport();
      requestFrame();
    }
  });

  function requestFrame() {
    if (rafId || !state.inView || contextLost || isPageHidden()) return;
    // A camera waking from rest must not count the time spent at rest.
    lastTime = performance.now();
    rafId = requestAnimationFrame(tick);
  }

  function tick(now) {
    if (!state.inView || contextLost || isPageHidden()) {
      rafId = 0;
      return;
    }
    const dt = Math.min(0.15, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;
    rafId = applyPoseAndRender(dt, false) ? requestAnimationFrame(tick) : 0;
  }

  resize();
  updatePartButtons();
  updateScrollState(true);

  return {
    resize,
    supportsWebGL: Boolean(gl),
    ensureModel: startModelLoad,
    setVisionExplode: (val) => {
      if (val == null && !state.visionScrub) return;
      if (val != null) startModelLoad();
      state.visionScrub = val != null;
      state.manualAt = state.scrollP;
      state.explodeManual = val == null ? null : clamp(Number(val), 0, 1);
      if (state.focusedPart || state.hoveredPart) {
        state.focusedPart = state.hoveredPart = null;
        applyHighlightAndCard(null);
      }
      updatePartButtons();
    },
    setVisionYaw: (rad) => {
      if (state.isDragging) return;
      state.targetYaw = clamp(Number(rad) || 0, -1.1, 1.1);
      requestFrame();
    },
    toggleRenderMode: () => {
      startModelLoad();
      applyRenderMode(state.renderMode === "wireframe" ? "tech" : "wireframe");
    },
  };
}
