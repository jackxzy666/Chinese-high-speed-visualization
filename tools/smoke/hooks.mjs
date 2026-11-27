// 冒烟测试的解析钩子：把 'three' / 'three/addons/*' 映射到仓库自托管文件，
// 并桩掉必须要有 WebGL 才能构造的部分（渲染器、PMREM、EffectComposer）。
const ROOT = new URL('../../public/vendor/three/', import.meta.url);
const STUB = new URL('./three-stub.mjs', import.meta.url).href;

export async function resolve(specifier, context, next) {
  if (specifier === 'three') return { url: STUB, shortCircuit: true };
  if (specifier === 'three/addons/postprocessing/EffectComposer.js') {
    return { url: new URL('./composer-stub.mjs', import.meta.url).href, shortCircuit: true };
  }
  if (specifier.startsWith('three/addons/')) {
    return { url: new URL('addons/' + specifier.slice('three/addons/'.length), ROOT).href, shortCircuit: true };
  }
  return next(specifier, context);
}
