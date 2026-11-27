/**
 * 镜头编排。全部位姿在世界坐标（km）中计算，再由主循环减去参考点以保持浮点精度。
 *
 * 行程 pj ∈ [0,1]：
 *   0.00–0.06  北京西站台，固定机位看列车发车，随后并入追尾镜头
 *   0.06–0.30  追尾跟拍（华北平原 → 郑州）
 *   0.30–0.38  升空 → 0.38–0.62 高空巡航（郑州—武汉—长沙）
 *   0.62–0.70  俯冲回到跟拍 → 0.70–0.93 低机位侧向追踪（南岭山区）
 *   0.93–0.975 广州南站台接车 → 0.975–1 全线俯视
 * 检视 pin ∈ [0,1]：从全线俯视落到车前，e 为拆解进度（镜头随之拉远抬高）。
 */
import * as THREE from 'three';

const UP = new THREE.Vector3(0, 1, 0);
const ss = (a, b, x) => {
  const t = Math.min(Math.max((x - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
};
const mixV = (out, a, b, t) => out.copy(a).lerp(b, t);

function pose(pos, look, fov) {
  return { pos, look, fov };
}

export class Choreography {
  constructor(route) {
    this.start = this.frame(route, 0);
    this.end = this.frame(route, 2298);
    this.full = pose(new THREE.Vector3(60, 1500, 1250), new THREE.Vector3(40, 0, 30), 36);
    this.bufs = Array.from({ length: 8 }, () => ({ pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 40 }));
  }

  frame(route, km) {
    const p = new THREE.Vector3(), t = new THREE.Vector3();
    route.pointAtKm(km, p, t);
    p.y = 0.0035;
    return { p, t, left: new THREE.Vector3(t.z, 0, -t.x) };
  }

  /** 返回 { pos, look, fov }（世界坐标） */
  compute(pj, pin, e, time, head, tan, left, out, reduced) {
    const B = this.bufs;
    const sway = reduced ? 0 : 1;
    // A：追尾跟拍
    const A = B[0];
    A.pos.copy(head).addScaledVector(tan, -0.45).addScaledVector(left, -0.17);
    A.pos.y += 0.13 + 0.004 * Math.sin(time * 0.9) * sway;
    A.pos.addScaledVector(left, 0.003 * Math.sin(time * 0.7) * sway);
    A.look.copy(head).addScaledVector(tan, 0.12); A.look.y += 0.01; A.fov = 42;
    // B：低机位侧向追踪
    const C = B[1];
    C.pos.copy(head).addScaledVector(left, -0.36).addScaledVector(tan, -0.05); C.pos.y += 0.025;
    C.look.copy(head); C.look.y += 0.004; C.fov = 40;
    const follow = B[2];
    const wSide = ss(0.4, 0.46, pj);
    mixV(follow.pos, A.pos, C.pos, wSide);
    mixV(follow.look, A.look, C.look, wSide);
    follow.fov = A.fov + (C.fov - A.fov) * wSide;

    // 发车机位：随列车平移的侧前方机位，站台与雨棚从镜头前滑过
    const P0 = B[3];
    P0.pos.copy(head).addScaledVector(tan, 0.14).addScaledVector(left, -0.09); P0.pos.y += 0.028;
    P0.look.copy(head).addScaledVector(tan, 0.02); P0.look.y += 0.006;
    const ang = 0.25 * Math.sin(time * 0.12) * sway;
    const rel = P0.pos.clone().sub(P0.look);
    rel.applyAxisAngle(UP, ang);
    P0.pos.copy(P0.look).add(rel);
    P0.fov = 38;
    const wStart = 1 - ss(0.015, 0.06, pj);
    const stage1 = B[4];
    mixV(stage1.pos, follow.pos, P0.pos, wStart);
    mixV(stage1.look, follow.look, P0.look, wStart);
    stage1.fov = follow.fov + (P0.fov - follow.fov) * wStart;

    // 接车机位
    const E = this.end;
    const P1 = B[5];
    P1.pos.copy(E.p).addScaledVector(E.t, -0.13).addScaledVector(E.left, -0.1); P1.pos.y += 0.03;
    P1.look.copy(E.p).addScaledVector(E.t, -0.05); P1.look.y += 0.005;
    P1.fov = 38;
    const wEnd = ss(0.925, 0.95, pj) * (1 - ss(0.972, 0.995, pj));
    const stage2 = B[6];
    mixV(stage2.pos, stage1.pos, P1.pos, wEnd);
    mixV(stage2.look, stage1.look, P1.look, wEnd);
    stage2.fov = stage1.fov + (P1.fov - stage1.fov) * wEnd;

    // 高空巡航
    const O = B[7];
    O.pos.copy(head).addScaledVector(tan, -260); O.pos.y += 300;
    O.pos.addScaledVector(left, 90);
    O.look.copy(head).addScaledVector(tan, 60); O.fov = 36;
    const wOver = ss(0.3, 0.37, pj) * (1 - ss(0.6, 0.66, pj)) + ss(0.975, 0.998, pj);
    // 全线俯视与巡航机位之间的过渡
    const fullW = ss(0.975, 1.0, pj);
    mixV(O.pos, O.pos, this.full.pos, fullW);
    mixV(O.look, O.look, this.full.look, fullW);
    out.pos.copy(stage2.pos).lerp(O.pos, wOver);
    out.look.copy(stage2.look).lerp(O.look, wOver);
    out.fov = stage2.fov + (O.fov - stage2.fov) * wOver;
    out.overview = wOver;

    // 检视机位：车前三/4 视角；随拆解进度拉远、抬高并上移视点，让整叠结构入画
    const I = this._inspect || (this._inspect = { pos: new THREE.Vector3(), look: new THREE.Vector3() });
    I.pos.copy(E.p).addScaledVector(E.t, 0.26).addScaledVector(E.left, -0.33);
    I.pos.y += 0.085;
    I.look.copy(E.p).addScaledVector(E.t, -0.1); I.look.y += 0.006;
    if (pin > 0) {
      const k = 1 + 0.42 * e;
      const rel = I.pos.clone().sub(I.look).multiplyScalar(k);
      I.pos.copy(I.look).add(rel);
      I.look.y += 0.05 * e;
      out.pos.lerp(I.pos, pin);
      out.look.lerp(I.look, pin);
      out.fov += (32 - out.fov) * pin;
      out.overview *= 1 - pin;
    }
    return out;
  }
}
