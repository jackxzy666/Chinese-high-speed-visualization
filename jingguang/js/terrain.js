/**
 * 地形：粗网格地形 + 沿线路的高密度「走廊带」，共用一个着色器。
 * 着色器负责：高程明暗、动态网格、自北向南的扫描带、远景雾化。
 */
import * as THREE from 'three';

const smooth = (a, b, x) => {
  const t = Math.min(Math.max((x - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
};
const hash = (x, y) => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
};
function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, y, oct) {
  let s = 0, amp = 0.5, f = 1;
  for (let i = 0; i < oct; i++) { s += amp * vnoise(x * f, y * f); amp *= 0.5; f *= 2.03; }
  return s;
}
function ridged(x, y, oct) {
  let s = 0, amp = 0.5, f = 1;
  for (let i = 0; i < oct; i++) {
    const n = 1 - Math.abs(2 * vnoise(x * f, y * f) - 1);
    s += amp * n * n; amp *= 0.5; f *= 2.07;
  }
  return s;
}

/** 高程：华北平原平坦，越往南山地越高（单位 km）。 */
function height(x, z) {
  const amp = 0.1 + 0.55 * smooth(-650, -250, z) + 2.0 * smooth(120, 430, z);
  const r = ridged(x * 0.021 + 3.1, z * 0.021 + 7.7, 5);
  const v = fbm(x * 0.006 + 1.3, z * 0.006 + 2.9, 3);
  return amp * Math.pow(r / 0.8, 1.5) * (0.45 + 1.1 * v);
}

const VERT = /* glsl */ `
  attribute float aD;
  varying vec3 vW;
  varying vec3 vN;
  varying float vD;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vW = wp.xyz; vN = normal; vD = aD;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;
const FRAG = /* glsl */ `
  precision highp float;
  uniform vec3 uCam;
  uniform float uTime;
  uniform float uFade;
  uniform float uScan;
  varying vec3 vW;
  varying vec3 vN;
  varying float vD;

  float grid(vec2 p, float spacing, float w) {
    vec2 g = abs(fract(p / spacing - 0.5) - 0.5) * spacing;
    vec2 aa = fwidth(p) * w;
    vec2 l = 1.0 - smoothstep(vec2(0.0), aa * 1.5, g);
    return max(l.x, l.y);
  }

  void main() {
    vec3 N = normalize(vN);
    vec3 L = normalize(vec3(-0.45, 0.75, 0.4));
    float diff = dot(N, L) * 0.5 + 0.5;
    float h = clamp(vW.y / 2.2, 0.0, 1.0);
    vec3 col = mix(vec3(0.016, 0.027, 0.035), vec3(0.075, 0.135, 0.15), h) * (0.55 + 0.75 * diff);
    col += vec3(0.05, 0.11, 0.11) * smoothstep(0.15, 0.6, 1.0 - N.y) * 0.6;

    float dist = length(vW - uCam);
    float nearRoute = smoothstep(0.045, 0.14, vD);
    float g = (grid(vW.xz, 5.0, 1.0) * 0.1 + grid(vW.xz, 50.0, 1.2) * 0.3) * exp(-dist / (70.0 * uFade)) * nearRoute;
    col += vec3(0.25, 0.78, 0.7) * g;

    float dz = vW.z - uScan;
    float scan = exp(-dz * dz / 0.9) * 0.9 + exp(-abs(dz) / 30.0) * 0.12;
    col += vec3(0.35, 0.85, 0.78) * scan * nearRoute * exp(-dist / (420.0 * uFade));

    float haze = 1.0 - exp(-dist / (160.0 * uFade));
    col = mix(col, vec3(0.012, 0.02, 0.026), haze);
    gl_FragColor = vec4(col, 1.0);
  }
`;

export function createTerrainMaterial() {
  return new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: {
      uCam: { value: new THREE.Vector3() },
      uTime: { value: 0 },
      uFade: { value: 1 },
      uScan: { value: 0 },
    },
  });
}

export function createTerrain(route) {
  const P = route.pos;
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let k = 0; k < route.count; k += 10) {
    const x = P[k * 3], z = P[k * 3 + 2];
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
  }
  const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
  const w = maxX - minX + 520, d = maxZ - minZ + 640;
  // 线路粗采样，用于求任一点到线路的距离
  const cx0 = [], cz0 = [];
  for (let k = 0; k < route.count; k += 50) { cx0.push(P[k * 3]); cz0.push(P[k * 3 + 2]); }
  const distToRoute = (x, z) => {
    let best = Infinity;
    for (let i = 0; i < cx0.length; i++) {
      if (Math.abs(cz0[i] - z) > 12) continue;
      const ddx = cx0[i] - x, ddz = cz0[i] - z;
      const dd = ddx * ddx + ddz * ddz;
      if (dd < best) best = dd;
    }
    return Math.sqrt(best);
  };

  const material = createTerrainMaterial();
  const group = new THREE.Group();
  group.name = 'terrain';

  // ① 粗网格地形
  const cell = 5;
  const geo = new THREE.PlaneGeometry(w, d, Math.round(w / cell), Math.round(d / cell));
  geo.rotateX(-Math.PI / 2);
  geo.translate(cx, 0, cz);
  const p = geo.attributes.position;
  const aD = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    const dr = distToRoute(x, z);
    const mask = 1 - smooth(0.9, 5.5, dr);
    // 线路附近整体压低，避免粗网格顶面刺穿走廊带
    p.setY(i, dr < 9 ? height(x, z) * (1 - mask) * 0.9 - 0.03 : height(x, z));
    aD[i] = Math.min(dr, 10) / 10;
  }
  geo.setAttribute('aD', new THREE.BufferAttribute(aD, 1));
  geo.computeVertexNormals();
  group.add(new THREE.Mesh(geo, material));

  // ② 走廊带：路堤 + 向两侧地形过渡
  const LAT = [-9, -4.5, -1.8, -0.8, -0.35, -0.16, -0.08, -0.04, -0.02, -0.013, -0.008, -0.004, 0,
    0.004, 0.008, 0.013, 0.02, 0.04, 0.08, 0.16, 0.35, 0.8, 1.8, 4.5, 9];
  const NL = LAT.length, stride = 12, secs = Math.floor((route.count - 1) / stride) + 1;
  const pos = new Float32Array(secs * NL * 3), ad = new Float32Array(secs * NL);
  const idx = [];
  const p0 = new THREE.Vector3(), t0 = new THREE.Vector3();
  for (let i = 0; i < secs; i++) {
    route.sample(Math.min(i * stride, route.count - 1) * route.step, p0, t0);
    const lx = t0.z, lz = -t0.x;
    for (let j = 0; j < NL; j++) {
      const l = LAT[j];
      const x = p0.x + lx * l, z = p0.z + lz * l, a = Math.abs(l);
      let y;
      if (a <= 0.008) y = -0.0002;
      else if (a <= 0.02) y = -0.0002 - (a - 0.008) * 0.1;
      else y = -0.0012 + (height(x, z) - 0.0012) * smooth(0.05, 4.5, a) - 0.02 * smooth(4.5, 9, a);
      const o = (i * NL + j) * 3;
      pos[o] = x; pos[o + 1] = y; pos[o + 2] = z;
      ad[i * NL + j] = Math.min(a, 10) / 10;
    }
  }
  for (let i = 0; i < secs - 1; i++) {
    for (let j = 0; j < NL - 1; j++) {
      const a = i * NL + j, b = a + 1, c = a + NL + 1, d = a + NL;
      idx.push(b, a, d, b, d, c);
    }
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  sg.setAttribute('aD', new THREE.BufferAttribute(ad, 1));
  sg.setIndex(idx);
  sg.computeVertexNormals();
  group.add(new THREE.Mesh(sg, material));

  return {
    group,
    scanZ: -1300,
    update(cameraShifted, time, fade) {
      material.uniforms.uCam.value.copy(cameraShifted);
      material.uniforms.uTime.value = time;
      material.uniforms.uFade.value = fade;
      material.uniforms.uScan.value = -1300 + ((time * 2600) / 18) % 2600;
    },
  };
}
