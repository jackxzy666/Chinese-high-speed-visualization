/**
 * 共享列车模型：CR400AF「复兴号」。
 * 单位 = 米；放样车体 + Canvas 涂装贴图，京广运行页与拆解页共用。
 * 坐标约定：+z 为行驶方向，+x 为车身左侧，y=0 为轨面。
 */
import * as THREE from 'three';

export const DIM = Object.freeze({
  L: 25.5, // 单车长
  HW: 1.68, // 半宽（车宽 3360 mm）
  HH: 1.25, // 半高（轨面到车顶 3700 mm）
  FLOOR: 1.2, // 地板面高度
  PITCH: 25.7, // 编组车间距
  CARS: 8,
  NOSE: 0.5, // 夽头车车头占车长比例
});
const M = 40; // 周向分段

const smoothstep = (a, b, x) => {
  const t = Math.min(Math.max((x - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
};

/** 截面参数：超椭圆，n 越大越方正；头车在 u∈[1-NOSE,1] 收为流线型车头。 */
export function profileAt(kind, u, dims = DIM) {
  const { HW, HH, FLOOR, NOSE } = dims;
  const cy = FLOOR + HH;
  if (kind !== 'head') {
    const e = smoothstep(0, 0.035, u) * (1 - smoothstep(0.965, 1, u));
    return { hw: HW * (0.9 + 0.1 * e), hh: HH * (0.94 + 0.06 * e), cy, n: 4 };
  }
  const s = Math.pow(smoothstep(1 - NOSE, 1, u), 1.2);
  return {
    hw: HW * (1 - 0.9 * Math.pow(s, 2.2)),
    hh: HH * (1 - 0.78 * Math.pow(s, 3)),
    cy: cy - 0.3 * HH * Math.pow(s, 3),
    n: 4 - 1.6 * s,
  };
}

function ringPoint(pr, theta, out) {
  const phi = theta - Math.PI / 2;
  const c = Math.cos(phi), s = Math.sin(phi);
  out.x = pr.hw * Math.sign(c) * Math.pow(Math.abs(c), 2 / pr.n);
  out.y = pr.cy + pr.hh * Math.sign(s) * Math.pow(Math.abs(s), 2 / pr.n);
}

/** 沿车长放样车体。uv.x 沿车长（尾端→车头），uv.y 沿周向（0 底部，0.25 左侧，0.5 顶部，0.75 右侧）。 */
export function buildCarGeometry(kind, dims = DIM) {
  const S = kind === 'head' ? 84 : 28;
  const pos = [], uv = [], idx = [];
  const p = { x: 0, y: 0 };
  for (let i = 0; i <= S; i++) {
    const u = i / S;
    const z = -dims.L / 2 + u * dims.L;
    const pr = profileAt(kind, u, dims);
    for (let j = 0; j <= M; j++) {
      ringPoint(pr, (j / M) * Math.PI * 2, p);
      pos.push(p.x, p.y, z);
      uv.push(u, j / M);
    }
  }
  for (let i = 0; i < S; i++) {
    for (let j = 0; j < M; j++) {
      const a = i * (M + 1) + j, b = a + 1, c = a + M + 2, d = a + M + 1;
      idx.push(a, b, c, a, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  // 缝合周向接缝（j=0 与 j=M）的法线
  const n = g.attributes.normal;
  for (let i = 0; i <= S; i++) {
    const a = i * (M + 1), b = a + M;
    const nx = n.getX(a) + n.getX(b), ny = n.getY(a) + n.getY(b), nz = n.getZ(a) + n.getZ(b);
    const len = Math.hypot(nx, ny, nz) || 1;
    n.setXYZ(a, nx / len, ny / len, nz / len);
    n.setXYZ(b, nx / len, ny / len, nz / len);
  }
  return g;
}

/** 车尾平端面（扇形封口），法线朝 −z。 */
export function buildEndCap(kind, dims = DIM) {
  const pr = profileAt(kind, 0, dims);
  const pos = [0, pr.cy, -dims.L / 2], idx = [];
  const p = { x: 0, y: 0 };
  for (let j = 0; j <= M; j++) {
    ringPoint(pr, (j / M) * Math.PI * 2, p);
    pos.push(p.x, p.y, -dims.L / 2);
  }
  for (let j = 0; j < M; j++) idx.push(0, j + 1, j + 2);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** 转向架：构架、轮对、车轴、空气弹簧、牵引电机。原点在轨面。 */
export function buildBogie() {
  const g = new THREE.Group();
  g.name = 'bogie';
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x2b3137, roughness: 0.6, metalness: 0.5 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x8b949b, roughness: 0.35, metalness: 0.9 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x15181b, roughness: 0.75, metalness: 0.35 });
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    g.add(m);
    return m;
  };
  add(new THREE.BoxGeometry(2.5, 0.28, 0.5), frameMat, 0, 0.8, 0.95);
  add(new THREE.BoxGeometry(2.5, 0.28, 0.5), frameMat, 0, 0.8, -0.95);
  add(new THREE.BoxGeometry(0.14, 0.3, 2.7), frameMat, 0.98, 0.8, 0);
  add(new THREE.BoxGeometry(0.14, 0.3, 2.7), frameMat, -0.98, 0.8, 0);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      add(new THREE.CylinderGeometry(0.43, 0.43, 0.135, 24), steelMat, sx * 0.72, 0.43, sz * 1.25, 0, 0, Math.PI / 2);
      add(new THREE.CylinderGeometry(0.19, 0.19, 0.32, 14), darkMat, sx * 0.95, 1.05, sz * 0.9);
    }
    add(new THREE.CylinderGeometry(0.075, 0.075, 1.5, 10), darkMat, 0, 0.43, sx * 1.25, 0, 0, Math.PI / 2);
  }
  add(new THREE.CylinderGeometry(0.28, 0.28, 0.9, 18), darkMat, 0.3, 0.6, -0.55, 0, 0, Math.PI / 2);
  add(new THREE.BoxGeometry(0.5, 0.36, 0.5), frameMat, -0.35, 0.55, 0.6);
  return g;
}

/** 车下设备箱：牵引变流器 / 辅助电源 / 制动装置。y 以地板面为基准向下吊挂。 */
export function buildUnderfloorBoxes(dims = DIM) {
  const g = new THREE.Group();
  g.name = 'underfloor';
  const boxes = [
    { z: -6.5, w: 2.6, h: 0.95, d: 2.1, c: 0x2f373d, a: 0xe58d35 },
    { z: 0.2, w: 2.2, h: 0.8, d: 1.7, c: 0x23292e, a: 0x7ad8c5 },
    { z: 6.6, w: 2.4, h: 0.9, d: 1.9, c: 0x353d44, a: 0xe58d35 },
  ];
  for (const b of boxes) {
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(b.d, b.h, b.w),
      new THREE.MeshStandardMaterial({ color: b.c, roughness: 0.55, metalness: 0.6 }),
    );
    box.position.set(0, dims.FLOOR - 0.42 - b.h / 2, b.z);
    g.add(box);
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.02, 0.06, b.w * 0.8),
      new THREE.MeshBasicMaterial({ color: b.a }),
    );
    stripe.position.set(b.d / 2 + 0.011, dims.FLOOR - 0.42 - b.h / 2, b.z);
    g.add(stripe);
  }
  return g;
}

/** 车顶空调机组与受电弓。原点在车顶中心线（y 由 dims 推得）。 */
export function buildRoofEquipment(kind, dims = DIM) {
  const g = new THREE.Group();
  g.name = 'roof';
  const roofY = dims.FLOOR + dims.HH * 2;
  const metal = new THREE.MeshStandardMaterial({ color: 0xb8bec3, roughness: 0.5, metalness: 0.5 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1c2126, roughness: 0.5, metalness: 0.7 });
  const hvac = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.34, 1.9), metal);
  hvac.position.set(0, roofY + 0.12, 0);
  g.add(hvac);
  if (kind === 'panto') {
    const panto = new THREE.Group();
    panto.name = 'pantograph';
    const bar = (w, h, d, x, y, z, rx) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), dark);
      m.position.set(x, y, z);
      m.rotation.x = rx;
      panto.add(m);
    };
    bar(1.7, 0.08, 1.1, 0, roofY + 0.4, 0, 0);
    bar(0.08, 0.08, 1.5, 0, roofY + 0.95, -0.45, -0.72);
    bar(0.06, 0.06, 1.25, 0, roofY + 1.75, 0.35, 1.05);
    bar(1.7, 0.05, 0.14, 0, roofY + 2.1, 0.85, 0);
    g.add(panto);
  }
  return g;
}

/** 复兴号涂装：白车身、红色色带、金色饰线、连续窗带。 */
export function makeLivery(kind) {
  const W = 2048, H = 512;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  const em = document.createElement('canvas');
  em.width = W; em.height = H;
  const ectx = em.getContext('2d');
  ectx.fillStyle = '#000';
  ectx.fillRect(0, 0, W, H);

  // 竖向分区（h: 0 地板 → 1 车顶）
  const bands = [
    [0.0, 0.115, '#22262b'],
    [0.115, 0.215, '#cfd4d8'],
    [0.335, 0.5, '#f4f6f7'],
    [0.65, 0.87, '#f4f6f7'],
    [0.87, 1.0, '#98a0a5'],
  ];
  const fillRect = (c, x0, x1, ya, yb, col) => {
    c.fillStyle = col;
    c.fillRect(Math.min(x0, x1), Math.min(ya, yb), Math.abs(x1 - x0), Math.abs(yb - ya));
  };

  for (const side of [0, 1]) {
    // side 0 = 左侧（y = 256h）；side 1 = 右侧（y = 512 − 256h）
    const y = (h) => (side === 0 ? 256 * h : 512 - 256 * h);
    const box = (x0, x1, ha, hb, col, c = ctx) => fillRect(c, x0, x1, y(ha), y(hb), col);
    for (const [a, b, col] of bands) box(0, W, a, b, col);

    // 红色色带 + 金色饰线：头车向车头方向上扬并加粗
    const cols = 256;
    for (let c = 0; c < cols; c++) {
      const u = (c + 0.5) / cols;
      let hc = 0.275, th = 0.085;
      if (kind === 'head' && u > 0.5) {
        const t = smoothstep(0.5, 0.97, u);
        hc = 0.275 + 0.35 * t;
        th = 0.085 + 0.09 * t;
      }
      const x0 = (c * W) / cols, x1 = ((c + 1.05) * W) / cols;
      box(x0, x1, hc - th / 2, hc + th / 2, '#c8102e');
      box(x0, x1, hc + th / 2, hc + th / 2 + 0.016, '#d9a441');
    }

    // 车窗带（头车车头段不设窗）
    const winU = kind === 'head' ? [0.06, 0.46] : [0.07, 0.93];
    for (let x = winU[0] * W; x + 110 <= winU[1] * W; x += 156) {
      box(x, x + 110, 0.53, 0.65, '#11171c');
      box(x + 6, x + 104, 0.545, 0.635, '#ffdca8', ectx);
    }

    // 车门
    const doors = kind === 'head' ? [0.12, 0.43] : [0.1, 0.9];
    for (const d of doors) {
      const x = d * W;
      box(x, x + 130, 0.1, 0.9, '#d9dde0');
      box(x + 4, x + 126, 0.1, 0.9, '#b9bfc4');
      box(x + 62, x + 68, 0.1, 0.9, '#3a4147');
    }

    // 文字：左侧需水平翻转才能正向阅读
    const text = (str, x, h, font, col) => {
      ctx.save();
      ctx.font = font;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillStyle = col;
      const ty = y(h);
      if (side === 0) {
        const w = ctx.measureText(str).width;
        ctx.translate(x + w, ty);
        ctx.scale(-1, 1);
      } else {
        ctx.translate(x, ty);
      }
      ctx.fillText(str, 0, 0);
      ctx.restore();
    };
    const tx = kind === 'head' ? 1250 : 760;
    text('复兴号', tx, 0.44, 'bold 30px "Microsoft YaHei", "PingFang SC", sans-serif', '#c8102e');
    text('CR400AF', tx, 0.375, '600 17px "Segoe UI", Arial, sans-serif', '#4b535a');
    text('中国标准动车组', tx + 260, 0.44, '500 15px "Microsoft YaHei", "PingFang SC", sans-serif', '#6b737a');

    // 车顶设备暗纹
    box(330, 700, 0.86, 0.92, '#7d858a');
    box(1340, 1710, 0.86, 0.92, '#7d858a');

    if (kind === 'head') {
      // 司机室风挡、侧窗、头灯
      box(0.905 * W, W, 0.6, 0.92, '#0e151b');
      box(0.8 * W, 0.875 * W, 0.56, 0.66, '#11171c');
      box(0.975 * W, W, 0.3, 0.38, '#dfe7ee');
      box(0.977 * W, W, 0.31, 0.37, '#fff6e0', ectx);
    }
  }
  return pack(cv, em);
}

function pack(cv, em) {
  const map = new THREE.CanvasTexture(cv);
  const emissiveMap = new THREE.CanvasTexture(em);
  for (const t of [map, emissiveMap]) {
    t.flipY = false;
    t.anisotropy = 8;
    t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
  }
  return { map, emissiveMap };
}

export function createTrainMaterials() {
  const out = {};
  for (const kind of ['head', 'mid']) {
    const { map, emissiveMap } = makeLivery(kind);
    out[kind] = new THREE.MeshPhysicalMaterial({
      map,
      emissiveMap,
      emissive: new THREE.Color(0xffc27a),
      emissiveIntensity: 1.25,
      roughness: 0.28,
      metalness: 0.12,
      clearcoat: 1,
      clearcoatRoughness: 0.1,
      envMapIntensity: 0.9,
    });
  }
  return out;
}
