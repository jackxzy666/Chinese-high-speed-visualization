/**
 * 车站：光柱、光环、经过时的扩散波纹，以及屏幕空间标签（自动避让）。
 */
import * as THREE from 'three';
import { STATIONS } from './data/route.js';
import { stationWorld } from './route.js';

function gradientTexture(stops) {
  const cv = document.createElement('canvas');
  cv.width = 4; cv.height = 128;
  const c = cv.getContext('2d');
  const g = c.createLinearGradient(0, 0, 0, 128);
  for (const [o, col] of stops) g.addColorStop(o, col);
  c.fillStyle = g; c.fillRect(0, 0, 4, 128);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class Stations {
  constructor(route, labelsEl) {
    this.route = route;
    this.items = [];
    this.passed = -1;
    const pillarTex = gradientTexture([[0, 'rgba(255,255,255,0.95)'], [0.35, 'rgba(255,255,255,0.35)'], [1, 'rgba(255,255,255,0)']]);
    const halo = document.createElement('canvas');
    halo.width = halo.height = 128;
    const hc = halo.getContext('2d');
    const hg = hc.createRadialGradient(64, 64, 0, 64, 64, 64);
    hg.addColorStop(0, 'rgba(255,255,255,1)');
    hg.addColorStop(0.25, 'rgba(255,255,255,0.5)');
    hg.addColorStop(1, 'rgba(255,255,255,0)');
    hc.fillStyle = hg; hc.fillRect(0, 0, 128, 128);
    const haloTex = new THREE.CanvasTexture(halo);
    this.group = new THREE.Group();
    this.group.name = 'stations';
    STATIONS.forEach((s, i) => {
      const p = stationWorld(i);
      const g = new THREE.Group();
      g.position.copy(p);
      const h = s.tier === 1 ? 9 : s.tier === 2 ? 6 : 3.8;
      const w = s.tier === 1 ? 1.1 : s.tier === 2 ? 0.8 : 0.55;
      const pillarMat = new THREE.MeshBasicMaterial({ map: pillarTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, color: 0x7ad8c5, opacity: 0.22 });
      const pa = new THREE.Mesh(new THREE.PlaneGeometry(w, h), pillarMat);
      pa.position.y = h / 2;
      const pb = pa.clone(); pb.rotation.y = Math.PI / 2;
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, color: 0x7ad8c5, opacity: 0.5 }));
      sp.scale.setScalar(w * 1.6);
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.7, 48), new THREE.MeshBasicMaterial({ color: 0x7ad8c5, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.002;
      const pulse = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.62, 64), new THREE.MeshBasicMaterial({ color: 0xffc070, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      pulse.rotation.x = -Math.PI / 2;
      pulse.position.y = 0.003;
      g.add(pa, pb, sp, ring, pulse);
      this.group.add(g);
      const el = document.createElement('div');
      el.className = `st-label t${s.tier}`;
      el.innerHTML = `<b>${s.name}</b><span class="mono">K${String(s.km).padStart(4, '0')}</span>`;
      labelsEl.appendChild(el);
      this.items.push({ s, g, pillarMat, sp, ring, pulse, el, pulseT: -1, world: p });
    });
    this.v = new THREE.Vector3();
    this.nearRef = new THREE.Vector3();
  }

  /** passedIdx：已驶过的最后一座车站序号 */
  setState(passedIdx, time) {
    if (passedIdx === this.passed) return;
    for (let i = this.passed + 1; i <= passedIdx; i++) {
      const it = this.items[i];
      const amber = new THREE.Color(0xf4ae60);
      it.pillarMat.color.copy(amber); it.pillarMat.opacity = 0.6;
      it.sp.material.color.copy(amber); it.sp.material.opacity = 0.9;
      it.ring.material.color.copy(amber);
      it.pulseT = time;
      it.el.classList.add('is-passed');
    }
    this.passed = passedIdx;
  }

  update(time, overview) {
    const v = this.v;
    for (const it of this.items) {
      it.g.visible = overview || it.pulseT >= 0;
      if (it.pulseT >= 0) {
        const t = (time - it.pulseT) / 1.6;
        if (t >= 1) { it.pulse.visible = false; it.pulseT = -1; }
        else { it.pulse.visible = true; const k = 1 + t * 7; it.pulse.scale.setScalar(k); it.pulse.material.opacity = 0.9 * (1 - t); }
      }
    }
  }

  /** 标签投影：overview 时全部参与避让，近景只显示附近车站 */
  layoutLabels(camera, shift, w, h, overview) {
    const v = this.v;
    const placed = [];
    const order = this.items.map((it, i) => i).sort((a, b) => this.items[a].s.tier - this.items[b].s.tier);
    for (const i of order) {
      const it = this.items[i];
      let show = false;
      v.copy(it.world).sub(shift).project(camera);
      const sx = (v.x * 0.5 + 0.5) * w, sy = (-v.y * 0.5 + 0.5) * h;
      if (v.z < 1 && sx > 0 && sx < w && sy > 0 && sy < h) {
        if (overview) show = true;
        else {
          const d = it.world.distanceToSquared(this.nearRef);
          show = d < 9;
        }
      }
      if (show && it.s.tier > 1) {
        for (const r of placed) {
          if (Math.abs(r.x - sx) < 130 && Math.abs(r.y - sy) < 26) { show = false; break; }
        }
      }
      it.el.classList.toggle('is-on', show);
      if (show) {
        it.el.style.transform = `translate3d(${sx.toFixed(1)}px, ${(sy - 10).toFixed(1)}px, 0)`;
        placed.push({ x: sx, y: sy });
      }
    }
  }
}
