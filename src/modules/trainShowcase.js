import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

const MODEL_URL = "./public/models/cr400af.glb";
const CAR_PITCH = 26.256; // Exact CR400AF CAD car pitch (m)

const SUBSYSTEMS = {
  body: {
    id: "body",
    code: "SYS-01 // AERODYNAMIC SHELL",
    name: "流线型铝合金车体",
    accent: "#7ad8c5",
    explode: [0, 0, 0],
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
    explode: [0, 3.8, 0],
    delay: 0.06,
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
    explode: [0, 6.4, 0],
    delay: 0.14,
    focus: { pos: [-7, 13.0, 19], target: [-18.5, 8.2, 0] },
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
    explode: [0.3, 2.15, 0.55],
    delay: 0.10,
    focus: { pos: [13, 6.8, 13.5], target: [4.0, 3.5, 0.4] },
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
    explode: [0, 2.05, 0.35],
    delay: 0.12,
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
    explode: [0, -2.45, 0],
    delay: 0.08,
    focus: { pos: [14, 1.8, 22], target: [-2.0, -1.6, 0] },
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
    explode: [0, -4.65, 0],
    delay: 0.16,
    focus: { pos: [13, -1.2, 21], target: [-2.0, -3.9, 0] },
    specs: [
      ["标准轨距", "1,435 mm · 车轮直径 920 mm"],
      ["制动体系", "再生制动优先 + 复合轴盘制动"],
      ["紧急制动", "350 km/h 初速制动距离 ≤ 6,500 m"],
    ],
  },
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

function easeOutQuart(t) {
  const k = 1 - clamp(t, 0, 1);
  return 1 - k * k * k * k;
}

function easeInOutCubic(t) {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function createTrackGroup() {
  const track = new THREE.Group();
  const trackLen = 460;

  // Dark obsidian ballast slab
  const slabGeo = new THREE.BoxGeometry(trackLen, 0.24, 4.4);
  const slabMat = new THREE.MeshStandardMaterial({
    color: 0x090e11,
    roughness: 0.88,
    metalness: 0.15,
  });
  const slab = new THREE.Mesh(slabGeo, slabMat);
  slab.position.set(-40, -0.26, 0);
  track.add(slab);

  // Two standard-gauge 1435mm steel rails (Z = ±0.7175 m)
  const railGeo = new THREE.BoxGeometry(trackLen, 0.14, 0.085);
  const railMat = new THREE.MeshStandardMaterial({
    color: 0x8ea4a0,
    roughness: 0.24,
    metalness: 0.9,
  });
  for (const sz of [-0.7175, 0.7175]) {
    const rail = new THREE.Mesh(railGeo, railMat);
    rail.position.set(-40, -0.07, sz);
    track.add(rail);
  }

  // Subtle glowing mint & amber guide rails flanking the trackbed
  const glowGeo = new THREE.BoxGeometry(trackLen, 0.025, 0.035);
  const mintGlowMat = new THREE.MeshBasicMaterial({
    color: 0x7ad8c5,
    transparent: true,
    opacity: 0.42,
  });
  const amberGlowMat = new THREE.MeshBasicMaterial({
    color: 0xe58d35,
    transparent: true,
    opacity: 0.34,
  });
  const guideL = new THREE.Mesh(glowGeo, mintGlowMat);
  guideL.position.set(-40, -0.13, 2.24);
  track.add(guideL);

  const guideR = new THREE.Mesh(glowGeo, amberGlowMat);
  guideR.position.set(-40, -0.13, -2.24);
  track.add(guideR);

  // Instanced concrete sleepers
  const sleeperCount = 460;
  const sleeperGeo = new THREE.BoxGeometry(0.28, 0.11, 2.6);
  const sleeperMat = new THREE.MeshStandardMaterial({
    color: 0x162024,
    roughness: 0.84,
    metalness: 0.2,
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

  // Architectural telemetry horizon grid under track (pure LineSegments — zero shader NaN risk)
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
    opacity: 0.08,
  });
  track.add(new THREE.LineSegments(gridGeo, gridMat));

  return track;
}

function createExplodeGuides() {
  // Precision vertical engineering alignment hairlines linking exploded layers
  const anchors = [
    // Head car roof & interior & bogie/wheel datum lines
    { x: 9.2, z: 0, y0: -4.6, y1: 7.4 },
    { x: -10.8, z: 0, y0: -4.6, y1: 7.8 },
    { x: 3.8, z: 0.55, y0: 1.4, y1: 4.9 },
    { x: -5.4, z: 0.35, y0: 1.4, y1: 5.0 },
    // Pantograph vertical alignment axis on Car 2
    { x: -18.4, z: 0, y0: 0.0, y1: 10.6 },
    { x: -35.8, z: 0, y0: -4.6, y1: 7.6 },
  ];

  const verts = [];
  for (const a of anchors) {
    const steps = 18;
    for (let i = 0; i < steps; i += 2) {
      const ya = lerp(a.y0, a.y1, i / steps);
      const yb = lerp(a.y0, a.y1, (i + 1) / steps);
      verts.push(a.x, ya, a.z, a.x, yb, a.z);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
  const mat = new THREE.LineBasicMaterial({
    color: 0x7ad8c5,
    transparent: true,
    opacity: 0,
  });
  return new THREE.LineSegments(geo, mat);
}

function createHeadlightGlow() {
  const group = new THREE.Group();
  const lampGeo = new THREE.SphereGeometry(0.14, 12, 12);
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xfff3d6 });
  for (const sz of [-0.88, 0.88]) {
    const lamp = new THREE.Mesh(lampGeo, lampMat);
    lamp.position.set(12.35, 1.42, sz);
    group.add(lamp);
  }
  return group;
}

export function initTrainShowcase() {
  const section = document.getElementById("train");
  const canvas = document.getElementById("trainCanvas");
  if (!section || !canvas) return null;

  const ui = {
    stage: section.querySelector(".train-sticky"),
    phaseTag: document.getElementById("trainPhaseTag"),
    speedVal: document.getElementById("trainSpeedVal"),
    explodeVal: document.getElementById("trainExplodeVal"),
    progressFill: document.getElementById("trainProgressFill"),
    stepDots: Array.from(section.querySelectorAll("[data-train-step]")),
    partBtns: Array.from(section.querySelectorAll("[data-train-part]")),
    toggleBtn: document.getElementById("btnTrainExplode"),
    loading: document.getElementById("trainLoading"),
    card: document.getElementById("trainTooltip"),
    cardCode: document.getElementById("ttPartCode"),
    cardName: document.getElementById("ttPartName"),
    cardSpecs: document.getElementById("ttPartSpecs"),
  };

  const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // WebGL Renderer (clean PBR without NaN-prone bloom pass)
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
    });
  } catch (err) {
    if (ui.loading) ui.loading.textContent = "WebGL 不可用";
    console.warn("[CRH Atlas] WebGL init failed:", err);
    return null;
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.18;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x040709, 0.0042);

  // Studio environment lighting via RoomEnvironment (offline self-hosted)
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  pmrem.dispose();

  // 3-point Orbital studio lights
  const hemi = new THREE.HemisphereLight(0xd8eee9, 0x0a1114, 0.72);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xf3faf8, 2.35);
  keyLight.position.set(28, 26, 22);
  scene.add(keyLight);

  const rimMint = new THREE.DirectionalLight(0x7ad8c5, 1.55);
  rimMint.position.set(-32, 18, -26);
  scene.add(rimMint);

  const underAmber = new THREE.DirectionalLight(0xf4ae60, 1.05);
  underAmber.position.set(16, -8, 18);
  scene.add(underAmber);

  const camera = new THREE.PerspectiveCamera(34, 16 / 9, 0.25, 650);
  camera.position.set(20, 6.4, 28);

  // World groups
  const trackGroup = createTrackGroup();
  scene.add(trackGroup);

  const trainRoot = new THREE.Group();
  scene.add(trainRoot);

  const heroGroup = new THREE.Group();
  trainRoot.add(heroGroup);

  const trailingGroup = new THREE.Group();
  trainRoot.add(trailingGroup);

  const explodeGuides = createExplodeGuides();
  heroGroup.add(explodeGuides);

  // Subsystem tracking for smooth explosion & raycast hover highlighting
  const explodableLayers = []; // { obj, basePos, subsystemId }
  const interactiveMeshes = []; // Mesh[] tagged with userData.subsystemId
  const materialRegistry = new Map(); // subsystemId -> Set<MeshStandardMaterial>
  const meshBaseColors = new WeakMap(); // material -> { emissive, emissiveIntensity }

  Object.keys(SUBSYSTEMS).forEach((k) => materialRegistry.set(k, new Set()));

  function tagSubsystem(obj, subsystemId, isExplodable = true) {
    if (!obj) return;
    if (isExplodable) {
      explodableLayers.push({
        obj,
        basePos: obj.position.clone(),
        subsystemId,
      });
    }
    obj.traverse((child) => {
      if (!child.isMesh) return;
      child.userData.subsystemId = subsystemId;
      interactiveMeshes.push(child);

      // Clone material per subsystem so hover highlight never bleeds across unrelated subsystems
      if (Array.isArray(child.material)) {
        child.material = child.material.map((m) => cloneAndTrackMat(m, subsystemId));
      } else if (child.material) {
        child.material = cloneAndTrackMat(child.material, subsystemId);
      }
    });
  }

  function cloneAndTrackMat(mat, subsystemId) {
    const cloned = mat.clone();
    cloned.envMapIntensity = 0.92;
    if (!meshBaseColors.has(cloned)) {
      meshBaseColors.set(cloned, {
        emissive: cloned.emissive ? cloned.emissive.clone() : new THREE.Color(0x000000),
        emissiveIntensity: cloned.emissiveIntensity ?? 0,
      });
    }
    materialRegistry.get(subsystemId).add(cloned);
    return cloned;
  }

  // Load real SolidWorks CR400AF GLB
  let modelReady = false;
  const loader = new GLTFLoader();
  loader.load(
    MODEL_URL,
    (gltf) => {
      const root = gltf.scene;
      const carHead = root.getObjectByName("car_head");
      const carMid = root.getObjectByName("car_mid");
      const carPanto = root.getObjectByName("car_panto");

      if (!carHead || !carMid || !carPanto) {
        if (ui.loading) ui.loading.textContent = "模型结构异常";
        return;
      }

      // 0) Clone Car 8 Tail Head BEFORE tagging Hero Car 1 materials so hover highlight stays isolated to Hero cars
      const tailPivot = new THREE.Group();
      const tailBody = carHead.getObjectByName("head_body").clone(true);
      const tailRoof = carHead.getObjectByName("head_roof").clone(true);
      const tailBogie = carHead.getObjectByName("head_bogie").clone(true);
      const tailWheels = carHead.getObjectByName("head_wheels").clone(true);
      tailPivot.add(tailBody, tailRoof, tailBogie, tailWheels);
      tailPivot.rotation.y = Math.PI;
      tailPivot.position.set(-185.04, 0, 0);

      // 1) Hero Car 1 (Real SolidWorks Head Car at X ∈ [-13.8, +13.8])
      heroGroup.add(carHead);
      const headBody = carHead.getObjectByName("head_body");
      if (headBody) {
        headBody.add(createHeadlightGlow());
        tagSubsystem(headBody, "body");
      }
      tagSubsystem(carHead.getObjectByName("head_roof"), "roof");
      tagSubsystem(carHead.getObjectByName("head_seats_biz"), "seats_biz");
      tagSubsystem(carHead.getObjectByName("head_seats_2nd"), "seats_2nd");
      tagSubsystem(carHead.getObjectByName("head_bogie"), "bogie");
      tagSubsystem(carHead.getObjectByName("head_wheels"), "wheels");

      // 2) Hero Car 2 (Real SolidWorks Pantograph Car shifted forward & flipped 180° around its own center
      //    so the real CAD Pantograph sits cleanly at X ≈ -17.9 m, right behind the Head Car!)
      const car2Pivot = new THREE.Group();
      const carPantoOffset = new THREE.Group();
      carPantoOffset.position.set(53.04, 0, 0);
      carPantoOffset.add(carPanto);
      car2Pivot.add(carPantoOffset);
      car2Pivot.rotation.y = Math.PI;
      car2Pivot.position.set(-26.78, 0, 0);
      heroGroup.add(car2Pivot);

      tagSubsystem(carPanto.getObjectByName("panto_body"), "body");
      tagSubsystem(carPanto.getObjectByName("panto_roof"), "roof");
      tagSubsystem(carPanto.getObjectByName("panto_unit"), "panto");
      tagSubsystem(carPanto.getObjectByName("panto_bogie"), "bogie");
      tagSubsystem(carPanto.getObjectByName("panto_wheels"), "wheels");

      // 3) Trailing Cars 3–8 (Authentic 8-car CR400AF formation via shared GPU BufferGeometry clones!)
      for (let idx = 2; idx <= 6; idx++) {
        const cloneCar = carMid.clone(true);
        cloneCar.position.set(-(idx - 1) * CAR_PITCH, 0, 0);
        trailingGroup.add(cloneCar);
      }
      trailingGroup.add(tailPivot);

      modelReady = true;
      if (ui.loading) ui.loading.hidden = true;
      updateScrollState(true);
    },
    undefined,
    (err) => {
      console.error("[CRH Atlas] Failed to load CR400AF GLB:", err);
      if (ui.loading) ui.loading.textContent = "CR400AF 三维模型加载失败";
    },
  );

  // Interactive State
  const state = {
    scrollP: prefersReduced ? 0.82 : 0,
    explodeManual: null, // null = scroll-driven, 0 = forced assembled, 1 = forced exploded
    explodeCurrent: prefersReduced ? 1 : 0,
    trainXCurrent: prefersReduced ? 0 : -150,
    focusedPart: null, // clicked subsystem lock or null
    hoveredPart: null, // raycast hovered subsystem or null
    dragYaw: 0,
    dragPitch: 0,
    targetYaw: 0,
    targetPitch: 0,
    inView: true,
    pointerX: 0,
    pointerY: 0,
    pointerActive: false,
    pointerDirty: false,
    isDragging: false,
    dragStartX: 0,
    dragStartY: 0,
    dragMoved: false,
  };

  const camPosCurrent = new THREE.Vector3(20, 6.4, 28);
  const camTargetCurrent = new THREE.Vector3(2, 2.0, 0);
  const desiredCamPos = new THREE.Vector3();
  const desiredCamTarget = new THREE.Vector3();
  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();

  function resize() {
    if (!ui.stage) return;
    const rect = ui.stage.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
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
    if (!prefersReduced) {
      state.scrollP = computeScrollProgress();
    }
    if (ui.progressFill) {
      ui.progressFill.style.width = `${(state.scrollP * 100).toFixed(1)}%`;
    }

    const p = state.scrollP;
    let phaseKey = "arrive";
    let phaseLabel = "01 // 高速进站";
    if (state.explodeManual === 1 || (state.explodeManual === null && p >= 0.76)) {
      phaseKey = "inspect";
      phaseLabel = "03 // 悬停测控";
    } else if (state.explodeManual === null && p >= 0.38) {
      phaseKey = "explode";
      phaseLabel = "02 // 分层拆解";
    }

    if (force || phaseKey !== lastHudPhase) {
      lastHudPhase = phaseKey;
      if (ui.phaseTag) ui.phaseTag.textContent = phaseLabel;
      ui.stepDots.forEach((el) => {
        el.classList.toggle("active", el.dataset.trainStep === phaseKey);
      });
    }
  }

  // Highlight + Floating Telemetry Card management
  let activeCardPart = null;
  function applyHighlightAndCard(partId) {
    const active = partId || state.focusedPart;

    // Update material emissive accents
    for (const [sysId, mats] of materialRegistry.entries()) {
      const info = SUBSYSTEMS[sysId];
      const accentColor = new THREE.Color(info.accent);
      const isActive = active === sysId;
      for (const m of mats) {
        const base = meshBaseColors.get(m);
        if (!base || !m.emissive) continue;
        if (isActive) {
          m.emissive.copy(accentColor);
          m.emissiveIntensity = 0.38;
        } else {
          m.emissive.copy(base.emissive);
          m.emissiveIntensity = base.emissiveIntensity;
        }
      }
    }

    canvas.style.cursor = state.isDragging
      ? "grabbing"
      : state.hoveredPart
        ? "pointer"
        : "grab";

    // Render Telemetry Card if hovering or locked on a subsystem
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

    // Position card cleanly inside stage bounds without overlapping top/bottom HUDs
    if (ui.stage) {
      const rect = ui.stage.getBoundingClientRect();
      const cardW = ui.card.offsetWidth || 286;
      const cardH = ui.card.offsetHeight || 168;
      let left;
      let top;
      if (state.hoveredPart === active && state.pointerActive) {
        left = state.pointerX + 20;
        top = state.pointerY - cardH * 0.45;
        if (left + cardW > rect.width - 24) {
          left = state.pointerX - cardW - 20;
        }
      } else {
        // Locked via bottom subsystem pill: anchor cleanly on upper-right telemetry slot
        left = rect.width - cardW - 24;
        top = 88;
      }
      left = clamp(left, 24, Math.max(24, rect.width - cardW - 24));
      top = clamp(top, 84, Math.max(84, rect.height - cardH - 96));
      ui.card.style.transform = `translate3d(${Math.round(left)}px, ${Math.round(top)}px, 0)`;
    }
  }

  function updatePartButtons() {
    const active = state.focusedPart || "overview";
    ui.partBtns.forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.trainPart === active);
    });
    if (ui.toggleBtn) {
      const isExp = state.explodeManual === 1 || (state.explodeManual === null && state.explodeCurrent > 0.5);
      ui.toggleBtn.textContent = isExp ? "合拢整车" : "拆解部件";
      ui.toggleBtn.classList.toggle("active", isExp);
    }
  }

  // Event Listeners
  window.addEventListener("scroll", () => updateScrollState(false), { passive: true });

  // Pointer hover + gentle drag orbit (never intercepts scroll wheel!)
  canvas.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    state.isDragging = true;
    state.dragMoved = false;
    state.dragStartX = e.clientX;
    state.dragStartY = e.clientY;
    canvas.setPointerCapture(e.pointerId);
    canvas.style.cursor = "grabbing";
  });

  canvas.addEventListener("pointermove", (e) => {
    const rect = canvas.getBoundingClientRect();
    state.pointerX = e.clientX - rect.left;
    state.pointerY = e.clientY - rect.top;
    state.pointerActive = true;
    pointerNdc.x = (state.pointerX / rect.width) * 2 - 1;
    pointerNdc.y = -(state.pointerY / rect.height) * 2 + 1;

    if (state.isDragging) {
      const dx = e.clientX - state.dragStartX;
      const dy = e.clientY - state.dragStartY;
      if (Math.abs(dx) + Math.abs(dy) > 4) state.dragMoved = true;
      state.dragStartX = e.clientX;
      state.dragStartY = e.clientY;
      state.targetYaw = clamp(state.targetYaw - dx * 0.0042, -0.78, 0.78);
      state.targetPitch = clamp(state.targetPitch + dy * 0.0028, -0.22, 0.34);
    } else {
      state.pointerDirty = true;
    }
  });

  canvas.addEventListener("pointerup", (e) => {
    if (!state.isDragging) return;
    state.isDragging = false;
    try { canvas.releasePointerCapture(e.pointerId); } catch {}
    if (!state.dragMoved && state.hoveredPart) {
      // Clicking a hovered 3D component toggles lock-focus on it
      state.focusedPart = state.focusedPart === state.hoveredPart ? null : state.hoveredPart;
      if (state.focusedPart && state.explodeCurrent < 0.45) {
        state.explodeManual = 1;
      }
      updatePartButtons();
      applyHighlightAndCard(state.hoveredPart);
    }
  });

  canvas.addEventListener("pointerleave", () => {
    state.pointerActive = false;
    state.hoveredPart = null;
    applyHighlightAndCard(null);
  });

  // Bottom subsystem focus pills
  ui.partBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const part = btn.dataset.trainPart;
      if (part === "overview") {
        state.focusedPart = null;
        state.targetYaw = 0;
        state.targetPitch = 0;
      } else if (SUBSYSTEMS[part]) {
        state.focusedPart = state.focusedPart === part ? null : part;
        state.targetYaw = 0;
        state.targetPitch = 0;
        if (state.focusedPart) {
          state.explodeManual = 1;
        }
      }
      updatePartButtons();
      applyHighlightAndCard(state.hoveredPart);
    });
  });

  // Explode / Assemble manual presenter toggle
  if (ui.toggleBtn) {
    ui.toggleBtn.addEventListener("click", () => {
      const currentlyExploded =
        state.explodeManual === 1 || (state.explodeManual === null && state.explodeCurrent > 0.5);
      state.explodeManual = currentlyExploded ? 0 : 1;
      if (state.explodeManual === 0) {
        state.focusedPart = null;
      }
      updatePartButtons();
      applyHighlightAndCard(state.hoveredPart);
    });
  }

  // Click step indicators to scroll smoothly to exact narrative phase
  ui.stepDots.forEach((el) => {
    el.addEventListener("click", () => {
      const step = el.dataset.trainStep;
      const targetP = step === "arrive" ? 0.22 : step === "explode" ? 0.58 : 0.86;
      const stickyH = ui.stage ? ui.stage.offsetHeight : window.innerHeight;
      const scrollable = Math.max(1, section.offsetHeight - stickyH);
      const navH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--nav-h")) || 56;
      const top = section.offsetTop - navH + scrollable * targetP;
      state.explodeManual = null;
      window.scrollTo({ top, behavior: prefersReduced ? "auto" : "smooth" });
    });
  });

  // Pause rendering when scrolled offscreen to save GPU/battery
  let rafId = 0;
  let lastTime = performance.now();
  let lastToggleExpState = null;
  const io = new IntersectionObserver(
    (entries) => {
      state.inView = entries[0].isIntersecting;
      if (state.inView && !rafId) {
        lastTime = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    },
    { threshold: 0.01 },
  );
  io.observe(section);

  function tick(now) {
    if (!state.inView) {
      rafId = 0;
      return;
    }
    rafId = requestAnimationFrame(tick);
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;

    if (!modelReady) {
      renderer.render(scene, camera);
      return;
    }

    const p = state.scrollP;
    const damp = 1 - Math.exp(-dt * 6.5);

    // 1) Phase 1: Train Arrival glide along +X (nose arrives left -> center across 0..0.38)
    const arriveRaw = clamp(p / 0.38, 0, 1);
    const arrivalNorm = prefersReduced ? 1 : 1 - Math.pow(1 - arriveRaw, 3);
    const targetTrainX = -152 * (1 - arrivalNorm);
    state.trainXCurrent = lerp(state.trainXCurrent, targetTrainX, damp);
    trainRoot.position.x = state.trainXCurrent;

    // Live speed telemetry readout (350 km/h -> 0 km/h smoothly across arrival)
    const simSpeed = p < 0.38 ? Math.round(350 * Math.pow(1 - arriveRaw, 1.45)) : 0;
    if (ui.speedVal) ui.speedVal.textContent = String(simSpeed);

    // 2) Phase 2: Layered Exploded Disassembly (scroll-driven across 0.38..0.76 or presenter override)
    const scrollExplode = prefersReduced ? 1 : easeInOutCubic(clamp((p - 0.38) / 0.38, 0, 1));
    const targetExplode = state.explodeManual !== null ? state.explodeManual : scrollExplode;
    state.explodeCurrent = lerp(state.explodeCurrent, targetExplode, 1 - Math.exp(-dt * 5.2));
    const eVal = state.explodeCurrent;

    if (ui.explodeVal) {
      ui.explodeVal.textContent = `${Math.round(eVal * 100)}%`;
    }
    const isExpNow = eVal > 0.5;
    if (isExpNow !== lastToggleExpState) {
      lastToggleExpState = isExpNow;
      updatePartButtons();
    }

    // Apply staggered vertical/lateral offsets to each real CAD layer
    for (const layer of explodableLayers) {
      const cfg = SUBSYSTEMS[layer.subsystemId];
      const localE = smoothstep(cfg.delay, 1.0, eVal);
      layer.obj.position.set(
        layer.basePos.x + cfg.explode[0] * localE,
        layer.basePos.y + cfg.explode[1] * localE,
        layer.basePos.z + cfg.explode[2] * localE,
      );
    }

    // Smoothly slide trailing Cars 3-8 clear of the left frame edge during full cutaway focus
    trailingGroup.position.x = -eVal * 26.0;
    explodeGuides.material.opacity = eVal * 0.32;

    // 3) Camera choreography (Arrival tracking -> Hero 3/4 Cutaway -> Gentle Orbit Drift or Focused Subsystem)
    state.dragYaw = lerp(state.dragYaw, state.targetYaw, damp);
    state.dragPitch = lerp(state.dragPitch, state.targetPitch, damp);

    if (state.focusedPart && SUBSYSTEMS[state.focusedPart]) {
      const f = SUBSYSTEMS[state.focusedPart].focus;
      desiredCamPos.set(f.pos[0], f.pos[1], f.pos[2]);
      desiredCamTarget.set(f.target[0], f.target[1], f.target[2]);
    } else {
      // Phase blend from low arrival angle to elevated cutaway panorama framing Car 1 + Car 2 Pantograph
      const arriveCamPos = new THREE.Vector3(24.5, 4.4, 24.0);
      const arriveCamTgt = new THREE.Vector3(2.0, 2.2, 0.0);

      const explodeCamPos = new THREE.Vector3(16.5, 9.6, 36.5);
      const explodeCamTgt = new THREE.Vector3(-4.2, 1.7, 0.0);

      const cutBlend = smoothstep(0.24, 0.62, p);
      const effectiveCut = Math.max(cutBlend, eVal * 0.85);
      desiredCamPos.lerpVectors(arriveCamPos, explodeCamPos, effectiveCut);
      desiredCamTarget.lerpVectors(arriveCamTgt, explodeCamTgt, effectiveCut);

      // Subtle cinematic orbit sweep in Phase 3 (0.76 -> 1.0)
      if (!prefersReduced && p > 0.76) {
        const orbitT = (p - 0.76) / 0.24;
        const sweepAngle = Math.sin(orbitT * Math.PI) * 0.22;
        const rel = desiredCamPos.clone().sub(desiredCamTarget);
        rel.applyAxisAngle(new THREE.Vector3(0, 1, 0), sweepAngle);
        desiredCamPos.copy(desiredCamTarget).add(rel);
      }
    }

    // Apply gentle user drag offset around target
    if (Math.abs(state.dragYaw) > 0.0005 || Math.abs(state.dragPitch) > 0.0005) {
      const offset = desiredCamPos.clone().sub(desiredCamTarget);
      const spherical = new THREE.Spherical().setFromVector3(offset);
      spherical.theta += state.dragYaw;
      spherical.phi = clamp(spherical.phi - state.dragPitch, 0.35, 1.52);
      offset.setFromSpherical(spherical);
      desiredCamPos.copy(desiredCamTarget).add(offset);
    }

    camPosCurrent.lerp(desiredCamPos, damp);
    camTargetCurrent.lerp(desiredCamTarget, damp);
    camera.position.copy(camPosCurrent);
    camera.lookAt(camTargetCurrent);

    // 4) Hover Raycasting against real CAD component meshes (throttled on pointer move)
    if (state.pointerDirty && !state.isDragging) {
      state.pointerDirty = false;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(interactiveMeshes, false);
      let nextHover = null;
      for (const h of hits) {
        if (h.object.userData && h.object.userData.subsystemId) {
          nextHover = h.object.userData.subsystemId;
          break;
        }
      }
      if (nextHover !== state.hoveredPart) {
        state.hoveredPart = nextHover;
      }
      applyHighlightAndCard(state.hoveredPart);
    } else if (state.hoveredPart && state.pointerActive) {
      applyHighlightAndCard(state.hoveredPart);
    }

    renderer.render(scene, camera);
  }

  resize();
  updatePartButtons();
  updateScrollState(true);
  rafId = requestAnimationFrame(tick);

  return {
    resize,
    // Test/inspection helper hook (read-only debug)
    getState: () => ({
      modelReady,
      scrollP: state.scrollP,
      explodeCurrent: state.explodeCurrent,
      hoveredPart: state.hoveredPart,
      focusedPart: state.focusedPart,
      meshCount: interactiveMeshes.length,
    }),
  };
}
