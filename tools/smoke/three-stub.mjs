// 真 three 的转发层：只替换需要 WebGL 的构造器与 Clock（便于在 Node 中定步长）。
export * from '../../public/vendor/three/three.module.js';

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

export class WebGLRenderer {
  constructor() {
    const r = anything();
    r.domElement = globalThis.document.createElement('canvas');
    return r;
  }
}
export class PMREMGenerator { fromScene() { return { texture: null }; } }
export class Clock { getDelta() { return 0.05; } }
