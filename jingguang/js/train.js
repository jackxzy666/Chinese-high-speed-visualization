/**
 * 列车：8 编组 CR400AF。每节车厢是一个独立的 Group（缩放 0.001 → 场景单位 km），
 * 各自沿样条取位，所以整列车能顺着曲线弯曲。车厢内按「图层」组织：
 *  shell 车体 / roof 车顶设备 / skeleton 骨架 / interior 内装 / frame 底架 / equip 车下设备 / bogie 转向架。
 * 行驶时只有外壳相关图层可见；到站后的结构检视阶段打开内装与骨架，并按悬停进度把各图层沿竖向拉开。
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { DIM, buildCarGeometry, buildEndCap, buildBogie, buildUnderfloorBoxes, buildRoofEquipment, createTrainMaterials } from '../../src/train/model.js';

export const RAIL_Y = 0.0035;
const PITCH_KM = DIM.PITCH / 1000;
const LAYER_OFFSET = { shell: 88, roof: 110, skeleton: 68, interior: 52, frame: 38, equip: 22, bogie: 4 };
const LAYER_DELAY = { roof: 0, shell: 0.08, skeleton: 0.2, interior: 0.3, frame: 0.02, equip: 0.18, bogie: 0.1 };
const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

function mergeByMaterial(group) {
  const buckets = new Map();
  for (const m of group.children) {
    m.updateMatrix();
    const g = m.geometry.clone().applyMatrix4(m.matrix);
    if (!buckets.has(m.material)) buckets.set(m.material, []);
    buckets.get(m.material).push(g);
  }
  const out = new THREE.Group();
  for (const [mat, list] of buckets) out.add(new THREE.Mesh(mergeGeometries(list, false), mat));
  return out;
}

function buildInterior(isHead) {
  const g = new THREE.Group();
  const std = (c, r = 0.7, m = 0.2) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
  const F = DIM.FLOOR;
  const floor = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.12, 24.6), std(0x3a4048));
  floor.position.y = F - 0.06;
  const aisle = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.01, 24.6), std(0x6a737b));
  aisle.position.set(0.22, F + 0.005, 0);
  g.add(floor, aisle);
  for (const sx of [-1, 1]) {
    const rack = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.06, 23.5), std(0xc9d1d6, 0.5));
    rack.position.set(sx * 1.3, F + 1.85, 0);
    g.add(rack);
  }
  for (const sz of [-1, 1]) {
    const part = new THREE.Mesh(new THREE.BoxGeometry(3.1, 2.4, 0.08), std(0xdfe4e8, 0.6));
    part.position.set(0, F + 1.2, sz * 12.2);
    g.add(part);
  }
  // 座椅：二等座 3+2
  const zEnd = isHead ? 1.5 : 11;
  const rows = Math.floor((zEnd + 11) / 1.02);
  const seats = [];
  for (let r = 0; r < rows; r++) {
    const z = -11 + r * 1.02;
    for (const x of [0.62, 1.14, -0.21, -0.73, -1.25]) seats.push([x, z]);
  }
  const cushion = new THREE.InstancedMesh(new THREE.BoxGeometry(0.46, 0.12, 0.5), std(0x274a6d, 0.8), seats.length);
  const back = new THREE.InstancedMesh(new THREE.BoxGeometry(0.46, 0.66, 0.1), std(0x1f2a36, 0.8), seats.length);
  const m = new THREE.Matrix4();
  seats.forEach(([x, z], i) => {
    m.makeTranslation(x, F + 0.45, z);
    cushion.setMatrixAt(i, m);
    m.makeTranslation(x, F + 0.8, z - 0.22);
    back.setMatrixAt(i, m);
  });
  g.add(cushion, back);
  if (isHead) {
    const desk = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.9, 0.8), std(0x14181c, 0.5, 0.4));
    desk.position.set(0, F + 0.45, 10.4);
    const screen = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.4, 0.04), new THREE.MeshBasicMaterial({ color: 0x7ad8c5 }));
    screen.position.set(0, F + 1.1, 10.2);
    g.add(desk, screen);
  }
  return g;
}

function buildSkeleton() {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0x8f979c, roughness: 0.4, metalness: 0.8 });
  const n = 39;
  const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.08, 2.4, 0.08), mat, n * 2);
  const beams = new THREE.InstancedMesh(new THREE.BoxGeometry(3.0, 0.08, 0.08), mat, n);
  const m = new THREE.Matrix4();
  for (let i = 0; i < n; i++) {
    const z = -12 + i * 0.62;
    m.makeTranslation(1.5, DIM.FLOOR + 1.25, z); posts.setMatrixAt(i, m);
    m.makeTranslation(-1.5, DIM.FLOOR + 1.25, z); posts.setMatrixAt(n + i, m);
    m.makeTranslation(0, DIM.FLOOR + 2.45, z); beams.setMatrixAt(i, m);
  }
  g.add(posts, beams);
  return g;
}

function buildFrame() {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0x2a2f34, roughness: 0.7, metalness: 0.4 });
  const slab = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.3, 24.6), mat);
  slab.position.y = DIM.FLOOR - 0.42;
  g.add(slab);
  for (const sz of [-1, 1]) {
    const c = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.45, 0.9), new THREE.MeshStandardMaterial({ color: 0x15181b, roughness: 0.6, metalness: 0.5 }));
    c.position.set(0, 0.95, sz * 12.75);
    g.add(c);
  }
  return g;
}

export class Train {
  constructor(route, world) {
    this.route = route;
    this.cars = [];
    this.explode = 0;
    this.materials = createTrainMaterials();
    const capMat = new THREE.MeshBasicMaterial({ color: 0x0c0f12 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x0c0f12, roughness: 0.5, metalness: 0.3 });
    const geoHead = buildCarGeometry('head'), geoMid = buildCarGeometry('mid');
    const capHead = buildEndCap('head'), capMid = buildEndCap('mid');

    for (let i = 0; i < DIM.CARS; i++) {
      const isHead = i === 0, isTail = i === DIM.CARS - 1;
      const car = new THREE.Group();
      car.scale.setScalar(0.001);
      const layers = {};
      const mk = (name, obj, visible = true) => {
        obj.name = name; obj.visible = visible; obj.userData.layer = name;
        car.add(obj); layers[name] = obj; return obj;
      };
      const shell = new THREE.Group();
      const body = new THREE.Mesh(isHead || isTail ? geoHead : geoMid, this.materials[isHead || isTail ? 'head' : 'mid']);
      if (isTail) body.rotation.y = Math.PI;
      const cap = new THREE.Mesh(isHead || isTail ? capHead : capMid, capMat);
      if (isTail) cap.rotation.y = Math.PI;
      shell.add(body, cap);
      if (isHead || isTail) {
        const tip = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), darkMat);
        tip.scale.set(0.17, 0.28, 0.06);
        tip.position.set(0, 2.075, DIM.L / 2);
        shell.add(tip);
        const lampMat = new THREE.MeshBasicMaterial({ color: isHead ? 0xfff4dc : 0xff2a2a });
        for (const sx of [-1, 1]) {
          const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), lampMat);
          lamp.position.set(sx * 0.13, 1.95, DIM.L / 2 - 0.02);
          shell.add(lamp);
        }
        if (isHead) {
          const cv = document.createElement('canvas');
          cv.width = 8; cv.height = 128;
          const c = cv.getContext('2d');
          const gr = c.createLinearGradient(0, 0, 0, 128);
          gr.addColorStop(0, 'rgba(255,240,210,0)'); gr.addColorStop(1, 'rgba(255,240,210,0.5)');
          c.fillStyle = gr; c.fillRect(0, 0, 8, 128);
          const tex = new THREE.CanvasTexture(cv); tex.flipY = false;
          const cone = new THREE.Mesh(new THREE.ConeGeometry(0.9, 14, 24, 1, true),
            new THREE.MeshBasicMaterial({ map: tex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, opacity: 0.35 }));
          cone.rotation.x = -Math.PI / 2;
          cone.position.set(0, 1.95, DIM.L / 2 + 7);
          shell.add(cone);
          this.cone = cone;
        }
      }
      mk('shell', shell);
      mk('roof', buildRoofEquipment(i === 1 || i === 6 ? 'panto' : 'hvac'));
      mk('skeleton', buildSkeleton(), false);
      mk('interior', buildInterior(isHead), false);
      mk('frame', buildFrame());
      mk('equip', buildUnderfloorBoxes());
      const bogies = new THREE.Group();
      const proto = mergeByMaterial(buildBogie());
      for (const sz of [-1, 1]) {
        const b = proto.clone();
        b.position.z = sz * 8;
        bogies.add(b);
      }
      mk('bogie', bogies);
      world.add(car);
      this.cars.push({ group: car, layers });
    }
    // 尾迹
    this.trailN = 56;
    const tp = new Float32Array(this.trailN * 2 * 3), ta = new Float32Array(this.trailN * 2);
    const ti = [];
    for (let i = 0; i < this.trailN - 1; i++) { const a = i * 2; ti.push(a, a + 1, a + 3, a, a + 3, a + 2); }
    const tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.BufferAttribute(tp, 3).setUsage(THREE.DynamicDrawUsage));
    tg.setAttribute('aA', new THREE.BufferAttribute(ta, 1));
    tg.setIndex(ti);
    this.trail = new THREE.Mesh(tg, new THREE.ShaderMaterial({
      vertexShader: 'attribute float aA; varying float vA; void main(){ vA = aA; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'precision highp float; varying float vA; void main(){ gl_FragColor = vec4(vec3(1.0,0.5,0.15) * vA * 1.2, 1.0); }',
      blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    }));
    this.trail.frustumCulled = false;
    this.trail.visible = false;
    world.add(this.trail);
    this.trailPts = [];

    this.spot = new THREE.SpotLight(0xfff2dc, 3.0, 0.9, 0.32, 0.6, 1.2);
    this.spotTarget = new THREE.Object3D();
    world.add(this.spot, this.spotTarget);
    this.spot.target = this.spotTarget;
    this.glow = new THREE.PointLight(0xff9a3c, 0.5, 0.4, 2);
    world.add(this.glow);

    this.p = new THREE.Vector3(); this.t = new THREE.Vector3(); this.m = new THREE.Matrix4();
    this.headPos = new THREE.Vector3(); this.tan = new THREE.Vector3();
    this.left = new THREE.Vector3(); this.tail = new THREE.Vector3();
  }

  /** 头车公里标 */
  update(d) {
    const { route, p, t, m } = this;
    this.cars.forEach((c, i) => {
      route.pointAtKm(d - i * PITCH_KM, p, t);
      c.group.position.set(p.x, RAIL_Y, p.z);
      c.group.quaternion.setFromRotationMatrix(basisOf(t, m));
    });
    route.pointAtKm(d, this.headPos, this.tan);
    this.headPos.y = RAIL_Y;
    this.left.set(this.tan.z, 0, -this.tan.x);
    route.pointAtKm(d - 7 * PITCH_KM - DIM.L / 2000, this.tail, t);
    this.tail.y = RAIL_Y;
    // 尾迹
    this.trailPts.push([this.tail.x, this.tail.y, this.tail.z, t.x, t.z]);
    if (this.trailPts.length > this.trailN) this.trailPts.shift();
    if (this.trail.visible) this.writeTrail();
    // 头灯与车底辉光
    const nose = this.headPos.clone().addScaledVector(this.tan, DIM.L / 2000);
    this.spot.position.copy(nose);
    this.spotTarget.position.copy(nose).addScaledVector(this.tan, 0.3);
    this.glow.position.copy(this.headPos).addScaledVector(this.tan, -0.1);
  }

  writeTrail() {
    const pts = this.trailPts, n = pts.length, pos = this.trail.geometry.attributes.position.array, aa = this.trail.geometry.attributes.aA.array;
    for (let i = 0; i < this.trailN; i++) {
      const k = Math.min(i, n - 1), q = pts[k], f = i / (this.trailN - 1);
      const lx = q[4], lz = -q[3], w = 0.004 * (0.3 + f);
      const o = i * 6;
      pos[o] = q[0] + lx * w; pos[o + 1] = q[1]; pos[o + 2] = q[2] + lz * w;
      pos[o + 3] = q[0] - lx * w; pos[o + 4] = q[1]; pos[o + 5] = q[2] - lz * w;
      aa[i * 2] = aa[i * 2 + 1] = Math.pow(f, 1.6);
    }
    this.trail.geometry.attributes.position.needsUpdate = true;
    this.trail.geometry.attributes.aA.needsUpdate = true;
  }

  setTrailVisible(v) { this.trail.visible = v; }
  setInspectActive(v) {
    for (const c of this.cars) { c.layers.skeleton.visible = v; c.layers.interior.visible = v; }
    this.spot.visible = !v;
    if (this.cone) this.cone.visible = !v;
  }

  /** e ∈ [0,1]：分层拆解进度，各图层错峰展开 */
  setExplode(e) {
    if (Math.abs(e - this.explode) < 1e-4) return;
    this.explode = e;
    for (const c of this.cars) {
      for (const [name, obj] of Object.entries(c.layers)) {
        const d = LAYER_DELAY[name] ?? 0;
        obj.position.y = (LAYER_OFFSET[name] ?? 0) * ease((e - d) / (1 - d));
      }
    }
  }

  /** 标注锚点：车内局部坐标(米) → 场景坐标 */
  anchor(sys, target) {
    const car = this.cars[sys.car];
    const d = LAYER_DELAY[sys.layer] ?? 0;
    const k = ease((this.explode - d) / (1 - d));
    target.set(sys.at[0], sys.at[1] + (LAYER_OFFSET[sys.layer] ?? 0) * k, sys.at[2]);
    return car.group.localToWorld(target);
  }
}
const _l = new THREE.Vector3(), _u = new THREE.Vector3(0, 1, 0);
function basisOf(t, m) { return m.makeBasis(_l.set(t.z, 0, -t.x), _u, t); }
