/**
 * 无浏览器冒烟测试：桩掉 DOM 与 WebGL，把 jingguang 页的主循环整体跑一遍。
 * 用途：在没有浏览器自动化能力的环境里，验证运行时异常、NaN、镜头/里程/相位的数值正确性。
 * 运行：node --import ./tools/smoke/reg.mjs ./tools/smoke/smoke.mjs
 */
const anything = () => {
  const fn = function () {};
  return new Proxy(fn, {
    get(t, k) {
      if (k === Symbol.toPrimitive) return () => 0;
      if (k === 'then') return undefined;
      if (k in t) return t[k];
      return anything();
    },
    set() { return true; },
    apply() { return anything(); },
  });
};
const gradient = { addColorStop() {} };
const ctx2d = new Proxy(function () {}, {
  get(t, k) {
    if (k === 'measureText') return () => ({ width: 100 });
    if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => gradient;
    if (k in t) return t[k];
    return anything();
  },
  set() { return true; },
});

const els = new Map();
let scrollP = 0;
const SCROLL_TOTAL = 9000;
const VIEW_H = 700;
function makeEl(tag) {
  const el = {
    tagName: tag.toUpperCase(), children: [], dataset: {}, _text: '', width: 300, height: 150,
    offsetHeight: SCROLL_TOTAL, offsetWidth: 1100, offsetTop: 0, clientWidth: 1100, clientHeight: VIEW_H,
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    style: new Proxy({}, { get: () => '', set: () => true }),
    appendChild(c) { this.children.push(c); }, setAttribute() {}, addEventListener() {}, click() {},
    getBoundingClientRect() {
      return { top: tag === 'scroll-track' ? -scrollP * SCROLL_TOTAL : 0, left: 0, width: 1100, height: VIEW_H };
    },
    getContext() { return ctx2d; }, querySelectorAll() { return []; }, querySelector() { return makeEl('div'); },
  };
  Object.defineProperty(el, 'textContent', { get: () => el._text, set: (v) => { el._text = String(v); } });
  Object.defineProperty(el, 'innerHTML', { get: () => '', set: () => {} });
  return el;
}

globalThis.document = {
  readyState: 'loading', body: makeEl('body'), createElement: makeEl,
  createElementNS: (_ns, tag) => makeEl(tag),
  getElementById(id) { if (!els.has(id)) els.set(id, makeEl(id === 'scroll-track' ? 'scroll-track' : 'div')); return els.get(id); },
  querySelector() { return makeEl('div'); }, querySelectorAll() { return []; },
};
globalThis.window = { scrollTo() {}, innerHeight: VIEW_H };
globalThis.innerHeight = VIEW_H;
globalThis.devicePixelRatio = 1;
globalThis.matchMedia = () => ({ matches: false });
globalThis.addEventListener = () => {};
let rafCb = null;
globalThis.requestAnimationFrame = (cb) => { rafCb = cb; };

const t0 = performance.now();
await import(new URL('../../jingguang/js/main.js', import.meta.url).href);
await new Promise((r) => setTimeout(r, 400));
const dbg = globalThis.window.__JG_DEBUG;
const msg = document.getElementById('loader-msg').textContent;
console.log('loader:', msg, '| 初始化耗时 ms:', Math.round(performance.now() - t0));
if (!dbg) { console.log('!! 初始化失败'); process.exit(1); }
console.log('线路几何长度(场景单位):', dbg.route.length.toFixed(1), '| 采样点:', dbg.route.count);
console.log('车站弧长单调递增:', dbg.route.stationS.every((s, i, a) => i === 0 || s > a[i - 1]));

let errors = 0;
const P_LIST = [0, 0.02, 0.04, 0.08, 0.12, 0.2, 0.3, 0.34, 0.38, 0.45, 0.55, 0.63, 0.66, 0.72, 0.8, 0.84, 0.88, 0.92, 0.95, 0.975, 0.99, 1.0];
for (const p of P_LIST) {
  scrollP = p;
  for (let i = 0; i < 260; i++) {
    try { rafCb(); } catch (e) { errors++; console.log(`!! P=${p} 帧异常:`, e.stack.split('\n').slice(0, 4).join('\n')); break; }
  }
  const cam = dbg.camera, c = cam.position;
  const worldOff = dbg.world.position, head = dbg.train.headPos;
  const far = Math.hypot(c.x - worldOff.x - head.x, c.y - worldOff.y - head.y, c.z - worldOff.z - head.z);
  const st = dbg.stateAt(Math.min(Math.max(dbg.getP() / 0.82, 0), 1));
  const ok = [c.x, c.y, c.z, cam.fov].every(Number.isFinite);
  console.log(`P=${p.toFixed(3)} ${document.body.dataset.phase.padEnd(8)} cam=(${c.x.toFixed(2)},${c.y.toFixed(3)},${c.z.toFixed(2)}) fov=${cam.fov.toFixed(0)} near=${cam.near} 车头距=${far.toFixed(2)} | km=${st.km.toFixed(0)} v=${st.speed.toFixed(0)} t=${st.elapsed.toFixed(2)}h 站=${st.lastIdx}${ok ? '' : '  !! NaN'}`);
}
dbg.train.setExplode(1);
const offs = Object.fromEntries(Object.entries(dbg.train.cars[0].layers).map(([k, v]) => [k, +v.position.y.toFixed(1)]));
console.log('拆解后各图层竖向偏移(米):', JSON.stringify(offs));
console.log(errors ? `共 ${errors} 处异常` : '全部进度点无运行时异常');
process.exit(errors ? 1 : 0);
