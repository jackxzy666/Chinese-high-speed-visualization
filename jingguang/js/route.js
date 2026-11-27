/**
 * 线路几何：把 36 座车站的经纬度转成场景坐标（1 单位 = 1 km），用 Catmull-Rom 样条穿过全部车站，
 * 再按站间营业里程建立「公里标 ↔ 弧长」映射，列车位置始终以公里标驱动。
 */
import * as THREE from 'three';
import { STATIONS } from './data/route.js';

const LON0 = 114, LAT0 = 31.5;
const KX = 111.32 * Math.cos((LAT0 * Math.PI) / 180), KZ = 110.57;
export const UP = new THREE.Vector3(0, 1, 0);
export const toWorld = (lon, lat) => new THREE.Vector3((lon - LON0) * KX, 0, -(lat - LAT0) * KZ);

const SHAPING = [{ after: '孝感北', lon: 114.3283, lat: 30.8009 }]; // 线路经由点（非车站）
const EXT = 0.3; // 始发/终到端的站内延伸长度

export class Route {
  constructor() {
    const sp = STATIONS.map((s) => toWorld(s.lon, s.lat));
    const pts = [];
    STATIONS.forEach((s, i) => {
      pts.push(sp[i]);
      for (const e of SHAPING) if (e.after === s.name) pts.push(toWorld(e.lon, e.lat));
    });
    const d0 = sp[1].clone().sub(sp[0]).setY(0).normalize();
    pts.unshift(sp[0].clone().addScaledVector(d0, -EXT));
    const dn = sp.at(-1).clone().sub(sp.at(-2)).setY(0).normalize();
    pts.push(sp.at(-1).clone().addScaledVector(dn, EXT));

    this.curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.5);
    const raw = this.curve.getPoints(30000);
    const cum = new Float64Array(raw.length);
    for (let i = 1; i < raw.length; i++) cum[i] = cum[i - 1] + raw[i].distanceTo(raw[i - 1]);
    this.length = cum[cum.length - 1];

    this.step = 0.02;
    this.count = Math.floor(this.length / this.step) + 1;
    this.pos = new Float32Array(this.count * 3);
    this.tan = new Float32Array(this.count * 3);
    let j = 0;
    for (let k = 0; k < this.count; k++) {
      const s = Math.min(k * this.step, this.length);
      while (j < raw.length - 2 && cum[j + 1] < s) j++;
      const f = (s - cum[j]) / Math.max(cum[j + 1] - cum[j], 1e-9);
      const a = raw[j], b = raw[j + 1];
      this.pos[k * 3] = a.x + (b.x - a.x) * f;
      this.pos[k * 3 + 1] = 0;
      this.pos[k * 3 + 2] = a.z + (b.z - a.z) * f;
    }
    for (let k = 0; k < this.count; k++) {
      const p = Math.max(k - 1, 0) * 3, n = Math.min(k + 1, this.count - 1) * 3, c = k * 3;
      const dx = this.pos[n] - this.pos[p], dz = this.pos[n + 2] - this.pos[p + 2];
      const len = Math.hypot(dx, dz) || 1;
      this.tan[c] = dx / len; this.tan[c + 1] = 0; this.tan[c + 2] = dz / len;
    }

    // 每座车站对应的弧长（取最近采样点）
    this.stationS = STATIONS.map((s) => {
      const w = toWorld(s.lon, s.lat);
      let best = 0, bd = Infinity;
      for (let i = 0; i < raw.length; i++) {
        const d = raw[i].distanceToSquared(w);
        if (d < bd) { bd = d; best = i; }
      }
      return cum[best];
    });
    this.stationKm = STATIONS.map((s) => s.km);
  }

  /** 公里标 → 弧长（站间线性插值，两端外推） */
  sAtKm(km) {
    const S = this.stationS, K = this.stationKm, n = K.length;
    let i = km >= K[n - 2] ? n - 2 : 0;
    while (i < n - 2 && K[i + 1] < km) i++;
    return S[i] + ((S[i + 1] - S[i]) * (km - K[i])) / (K[i + 1] - K[i]);
  }

  kmAtS(s) {
    const S = this.stationS, K = this.stationKm, n = S.length;
    let i = s >= S[n - 2] ? n - 2 : 0;
    while (i < n - 2 && S[i + 1] < s) i++;
    return K[i] + ((K[i + 1] - K[i]) * (s - S[i])) / (S[i + 1] - S[i]);
  }

  /** 弧长处的位置与单位切线（y 恒为 0） */
  sample(s, pos, tan) {
    const f = Math.min(Math.max(s / this.step, 0), this.count - 1.0001);
    const k = Math.floor(f), r = f - k, a = k * 3, b = a + 3;
    pos.set(
      this.pos[a] + (this.pos[b] - this.pos[a]) * r, 0,
      this.pos[a + 2] + (this.pos[b + 2] - this.pos[a + 2]) * r,
    );
    if (tan) {
      const tx = this.tan[a] + (this.tan[b] - this.tan[a]) * r;
      const tz = this.tan[a + 2] + (this.tan[b + 2] - this.tan[a + 2]) * r;
      const len = Math.hypot(tx, tz) || 1;
      tan.set(tx / len, 0, tz / len);
    }
    return pos;
  }

  pointAtKm(km, pos, tan) {
    return this.sample(this.sAtKm(km), pos, tan);
  }

  /** 车体朝向：+z 沿切线，+x 指向行驶方向左侧 */
  static basis(tan, m) {
    m.makeBasis(_l.set(tan.z, 0, -tan.x), UP, tan);
    return m;
  }
}
const _l = new THREE.Vector3();

export function stationWorld(i, pos = new THREE.Vector3()) {
  const s = STATIONS[i];
  return pos.set((s.lon - LON0) * KX, 0, -(s.lat - LAT0) * KZ);
}
