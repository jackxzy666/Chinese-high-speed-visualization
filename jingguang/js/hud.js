/**
 * HUD：行程遥测面板、进度轨、车站卡片、全线小结、检视面板与标注引线。
 * 只负责 DOM；数值由主循环每帧推入。
 */
import { STATIONS, LINE, SYSTEMS } from './data/route.js';

const $ = (sel) => document.querySelector(sel);
const fmtTime = (h) => {
  const m = Math.round(h * 60);
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
};

export class HUD {
  constructor(stage) {
    this.el = {
      speed: $('#t-speed'), km: $('#t-km'), elapsed: $('#t-elapsed'), next: $('#t-next'), eta: $('#t-eta'),
      seg: $('#t-seg'), prov: $('#t-prov'), cardLast: $('#s-last'), cardNext: $('#s-next'), cardDwell: $('#s-dwell'),
      fill: $('#rail-fill'), marker: $('#rail-marker'), ticks: $('#rail-ticks'),
      hint: $('#hint'), summary: $('.hud-summary'), inspect: $('.hud-inspect'), systems: $('#systems'),
      callouts: $('#callouts'), leaders: $('#leaders'), phaseNote: $('#phase-note'),
    };
    this.lastTick = -1;
    // 进度轨
    const ticks = this.el.ticks;
    this.tickEls = STATIONS.map((s) => {
      const t = document.createElement('div');
      t.className = `tick t${s.tier}`;
      t.style.left = `${(s.km / LINE.lengthKm) * 100}%`;
      t.innerHTML = `<i></i><span>${s.name}</span>`;
      ticks.appendChild(t);
      return t;
    });
    // 系统列表
    this.sysEls = SYSTEMS.map((sys, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'sys';
      b.innerHTML = `<span class="sys-tag">${sys.tag}</span><span class="sys-name">${sys.name}</span>`;
      b.addEventListener('mouseenter', () => this.highlight(i));
      b.addEventListener('mouseleave', () => this.highlight(-1));
      this.el.systems.appendChild(b);
      return b;
    });
    // 标注卡片 + 引线
    this.callouts = SYSTEMS.map((sys, i) => {
      const c = document.createElement('div');
      c.className = 'callout';
      c.innerHTML = `<b>${sys.name}</b><span>${sys.text}</span>`;
      this.el.callouts.appendChild(c);
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      line.setAttribute('class', 'leader');
      this.el.leaders.appendChild(line);
      const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      dot.setAttribute('r', '3');
      dot.setAttribute('class', 'leader-dot');
      this.el.leaders.appendChild(dot);
      return { el: c, line, dot, side: i % 2 ? 1 : -1 };
    });
    this.highlighted = -1;
  }

  buildReport() {
    // 站台表格
    const tbody = $('#station-table tbody');
    tbody.innerHTML = STATIONS.map((s, i) => {
      const gap = i ? s.km - STATIONS[i - 1].km : 0;
      return `<tr class="t${s.tier}"><td class="mono">${String(i + 1).padStart(2, '0')}</td><td>${s.name}</td><td class="mono">${s.en}</td><td>${s.prov}</td><td class="mono">K${String(s.km).padStart(4, '0')}</td><td class="mono">${i ? `+${gap}` : '—'}</td></tr>`;
    }).join('');
  }

  /** 行程遥测 */
  updateJourney(state) {
    const e = this.el;
    e.speed.textContent = String(Math.round(state.speed));
    e.km.textContent = String(Math.round(state.km));
    e.elapsed.textContent = fmtTime(state.elapsed);
    const n = STATIONS[state.nextIdx];
    if (n) {
      e.next.textContent = n.name;
      e.eta.textContent = state.speed > 1 ? `${Math.max(1, Math.round(((n.km - state.km) / Math.max(state.speed, 60)) * 60))} min` : '—';
      e.seg.textContent = `${STATIONS[state.lastIdx]?.name ?? '北京西'} → ${n.name}`;
    } else {
      e.next.textContent = '已到达';
      e.eta.textContent = '—';
      e.seg.textContent = '广州南';
    }
    const cur = STATIONS[Math.max(state.lastIdx, 0)];
    e.prov.textContent = cur.prov;
    e.fill.style.transform = `scaleX(${state.km / LINE.lengthKm})`;
    e.marker.style.left = `${(state.km / LINE.lengthKm) * 100}%`;
    if (state.lastIdx !== this.lastTick) {
      this.tickEls.forEach((t, i) => t.classList.toggle('is-passed', i <= state.lastIdx));
      this.lastTick = state.lastIdx;
    }
    e.cardNext.textContent = n ? n.name : '—';
    e.cardLast.textContent = cur.name;
    e.cardDwell.textContent = n ? (n.dwell ? `停站 ${n.dwell} min` : '终点站') : '';
  }

  setPhase(phase) {
    document.body.dataset.phase = phase;
    const note = { journey: '', summary: '全线贯通', inspect: '结构检视' }[phase] || '';
    if (this.el.phaseNote.textContent !== note) this.el.phaseNote.textContent = note;
  }

  setHint(text) {
    if (this.el.hint.dataset.text !== text) {
      this.el.hint.dataset.text = text;
      this.el.hint.textContent = text;
      this.el.hint.classList.toggle('is-on', !!text);
    }
  }

  setPlaying(on) {
    document.querySelectorAll('[data-play]').forEach((b) => {
      b.classList.toggle('is-on', on);
      b.textContent = on ? '暂停' : '自动播放';
    });
  }

  /** 标注投影与引线；alpha 为拆解进度 */
  layoutCallouts(camera, shift, w, h, anchors, alpha) {
    this.el.callouts.style.opacity = alpha;
    this.el.leaders.style.opacity = alpha;
    if (alpha < 0.01) return;
    const placed = [[], []];
    this.callouts.forEach((c, i) => {
      const v = anchors[i].clone().sub(shift).project(camera);
      const x = (v.x * 0.5 + 0.5) * w, y = (-v.y * 0.5 + 0.5) * h;
      const vis = v.z < 1;
      c.el.style.display = vis ? '' : 'none';
      c.line.style.display = c.dot.style.display = vis ? '' : 'none';
      if (!vis) return;
      const side = c.side, k = side === 1 ? 0 : 1;
      let lx = x + side * (w < 900 ? 120 : 250), ly = y + ((i % 3) - 1) * 58 - 20;
      lx = Math.max(150, Math.min(w - 150, lx));
      for (const p of placed[k]) if (Math.abs(p.y - ly) < 70) ly = p.y + 70;
      placed[k].push({ x: lx, y: ly });
      c.el.style.transform = `translate3d(${(lx - (side === 1 ? 0 : 150)).toFixed(1)}px, ${(ly - 12).toFixed(1)}px, 0)`;
      c.el.classList.toggle('is-hot', this.highlighted === i);
      c.dot.setAttribute('cx', x.toFixed(1)); c.dot.setAttribute('cy', y.toFixed(1));
      const mx = (x + lx) / 2;
      c.line.setAttribute('d', `M${x.toFixed(1)},${y.toFixed(1)} C${mx.toFixed(1)},${y.toFixed(1)} ${mx.toFixed(1)},${ly.toFixed(1)} ${lx.toFixed(1)},${ly.toFixed(1)}`);
    });
  }

  highlight(i) {
    this.highlighted = i;
    this.sysEls.forEach((b, k) => b.classList.toggle('is-hot', k === i));
  }
}
