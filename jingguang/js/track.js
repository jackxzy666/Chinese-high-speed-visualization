/**
 * 轨道与线路：
 *  - 发光线路（着色器色带：已走过=琥珀，前方=青绿虚线，附沿线脉冲与扫描带）
 *  - 道床、钢轨、轨枕、接触网立柱与导线（近景细节）
 *  - 北京西 / 广州南 站台（结构检视时淡出，避免遮挡拆解）
 */
import * as THREE from 'three';
import { Route, stationWorld } from './route.js';

const GLOW_VERT = /* glsl */ `
  attribute float aU;
  attribute float aSide;
  varying float vU;
  varying float vS;
  varying vec3 vW;
  void main() {
    vU = aU; vS = aSide;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vW = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;
const GLOW_FRAG = /* glsl */ `
  precision highp float;
  uniform float uTime;
  uniform float uProgress;
  uniform vec3 uCam;
  uniform float uNear;
  varying float vU;
  varying float vS;
  varying vec3 vW;
  void main() {
    float across = 1.0 - abs(vS);
    float soft = pow(across, 3.0);
    float ahead = 1.0 - smoothstep(uProgress - 0.0004, uProgress + 0.0004, vU); // 1 = 已走完
    float dash = step(0.5, fract(vU * 900.0 - uTime * 0.6));
    vec3 amber = vec3(1.0, 0.46, 0.12);
    vec3 teal = vec3(0.2, 0.72, 0.62);
    vec3 col = mix(teal * (0.22 + 0.55 * dash), amber * 1.5, ahead);
    float pk = exp(-pow((vU - fract(uTime * 0.07)) * 160.0, 2.0));
    float scan = exp(-abs(vU - fract(uTime * 0.04 + 0.5)) * 60.0);
    col += amber * pk * 3.0 * ahead + teal * scan * 0.7 * (1.0 - ahead);
    float core = smoothstep(0.985, 1.0, across) * 1.8;
    float dist = length(vW - uCam);
    soft *= mix(smoothstep(0.05, 0.4, dist), 1.0, uNear);
    gl_FragColor = vec4(col * (soft * 0.9 + core), 1.0);
  }
`;

function buildStrip(route, { width, y, offset = 0, stride = 3, glow = false }) {
  const n = Math.floor((route.count - 1) / stride) + 1;
  const pos = new Float32Array(n * 2 * 3), idx = [];
  const aU = glow ? new Float32Array(n * 2) : null, aSide = glow ? new Float32Array(n * 2) : null;
  const p = new THREE.Vector3(), t = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const k = Math.min(i * stride, route.count - 1);
    route.sample(k * route.step, p, t);
    const lx = t.z, lz = -t.x;
    const c = offset, h = width / 2;
    const o = i * 6;
    pos[o] = p.x + lx * (c + h); pos[o + 1] = y; pos[o + 2] = p.z + lz * (c + h);
    pos[o + 3] = p.x + lx * (c - h); pos[o + 4] = y; pos[o + 5] = p.z + lz * (c - h);
    if (glow) { aU[i * 2] = aU[i * 2 + 1] = k / (route.count - 1); aSide[i * 2] = 1; aSide[i * 2 + 1] = -1; }
    if (i < n - 1) { const a = i * 2; idx.push(a, a + 1, a + 3, a, a + 3, a + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  if (glow) { g.setAttribute('aU', new THREE.BufferAttribute(aU, 1)); g.setAttribute('aSide', new THREE.BufferAttribute(aSide, 1)); }
  g.setIndex(idx);
  return g;
}

export function buildTrack(route) {
  const group = new THREE.Group();
  group.name = 'track';
  const detail = new THREE.Group(); // 仅近景可见
  const env = new THREE.Group(); // 检视时淡出
  group.add(detail, env);

  const bedMat = new THREE.MeshStandardMaterial({ color: 0x171b1f, roughness: 0.95 });
  const railMat = new THREE.MeshStandardMaterial({ color: 0xd2d8dc, roughness: 0.28, metalness: 0.95 });
  const RAIL_Y = 0.0035, GAUGE = 0.0022;
  group.add(new THREE.Mesh(buildStrip(route, { width: 0.016, y: 0, stride: 6 }), bedMat));
  for (const s of [-1, 1]) {
    group.add(new THREE.Mesh(buildStrip(route, { width: 0.0007, y: RAIL_Y, offset: s * GAUGE, stride: 3 }), railMat));
  }

  // 发光线路
  const glowMat = new THREE.ShaderMaterial({
    vertexShader: GLOW_VERT,
    fragmentShader: GLOW_FRAG,
    uniforms: { uTime: { value: 0 }, uProgress: { value: 0 }, uCam: { value: new THREE.Vector3() }, uNear: { value: 0 } },
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
  });
  const glow = new THREE.Mesh(buildStrip(route, { width: 0.5, y: 0.0012, stride: 3, glow: true }), glowMat);
  glow.renderOrder = 2;
  group.add(glow);

  // 接触网导线
  const wireGeo = (dy) => {
    const n = Math.floor((route.count - 1) / 3) + 1;
    const a = new Float32Array(n * 3), p = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      route.sample(Math.min(i * 3, route.count - 1) * route.step, p);
      a[i * 3] = p.x; a[i * 3 + 1] = RAIL_Y + dy; a[i * 3 + 2] = p.z;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(a, 3));
    return new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0x6f7f88, transparent: true, opacity: 0.55 }));
  };
  const wires = [wireGeo(0.0105), wireGeo(0.0135)];
  for (const w of wires) detail.add(w);

  // 轨枕
  const sleeperCount = 1600, sleeperPitch = 0.002;
  const sleepers = new THREE.InstancedMesh(new THREE.BoxGeometry(0.0115, 0.0005, 0.0018),
    new THREE.MeshStandardMaterial({ color: 0x2a2f34, roughness: 0.9 }), sleeperCount);
  sleepers.frustumCulled = false;
  detail.add(sleepers);

  // 接触网立柱与腕臂
  const mastMat = new THREE.MeshStandardMaterial({ color: 0x4b5560, roughness: 0.5, metalness: 0.6, transparent: true });
  const mastCount = 128, mastPitch = 0.05;
  const masts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.00035, 0.016, 0.00035), mastMat, mastCount);
  const arms = new THREE.InstancedMesh(new THREE.BoxGeometry(0.0052, 0.00022, 0.00022), mastMat, mastCount);
  masts.frustumCulled = arms.frustumCulled = false;
  env.add(masts, arms);

  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), rot = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1);
  const p = new THREE.Vector3(), t = new THREE.Vector3(), v = new THREE.Vector3();
  let lastS = -1;
  function place(inst, idx, s, lateral, y, flip = 1) {
    route.sample(Math.min(Math.max(s, 0), route.length), p, t);
    Route.basis(t, rot);
    q.setFromRotationMatrix(rot);
    v.set(p.x + t.z * lateral, RAIL_Y + y, p.z - t.x * lateral);
    m.compose(v, q, one);
    inst.setMatrixAt(idx, m);
  }
  function updateDetail(centerS) {
    const s0 = Math.round((centerS - 1.6) / sleeperPitch) * sleeperPitch;
    if (s0 === lastS) return;
    lastS = s0;
    for (let i = 0; i < sleeperCount; i++) place(sleepers, i, s0 + i * sleeperPitch, 0, 0.00025);
    sleepers.instanceMatrix.needsUpdate = true;
    const m0 = Math.round((centerS - 1.6) / mastPitch) * mastPitch;
    for (let i = 0; i < mastCount; i += 2) {
      const s = m0 + (i / 2) * mastPitch, side = i % 4 === 0 ? 1 : -1;
      place(masts, i, s, side * 0.0062, 0.008);
      place(arms, i, s, side * 0.0038, 0.0145);
    }
    masts.instanceMatrix.needsUpdate = arms.instanceMatrix.needsUpdate = true;
  }

  // 站台：站台体 + 边缘灯带 + 雨棚 + 立柱 + 站名牌
  const platforms = [];
  const envMats = [];
  function buildPlatform(name, en, frame) {
    const g = new THREE.Group();
    const concrete = new THREE.MeshStandardMaterial({ color: 0x2a3137, roughness: 0.9, transparent: true });
    const canopy = new THREE.MeshStandardMaterial({ color: 0x1d2328, roughness: 0.6, metalness: 0.4, transparent: true });
    const glow = new THREE.MeshBasicMaterial({ color: 0xffb060, transparent: true });
    envMats.push(concrete, canopy, glow, mastMat, wires[0].material, wires[1].material);
    const { p, t } = frame;
    const lx = t.z, lz = -t.x;
    const rotM = new THREE.Matrix4();
    Route.basis(t, rotM);
    g.quaternion.setFromRotationMatrix(rotM);
    g.position.copy(p);
    const slab = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.0012, 0.5), concrete);
    slab.position.set(0.0104, RAIL_Y + 0.0006, -0.08);
    const edge = new THREE.Mesh(new THREE.BoxGeometry(0.0007, 0.00012, 0.5), glow);
    edge.position.set(0.0037, RAIL_Y + 0.00124, -0.08);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.0003, 0.52), canopy);
    roof.position.set(0.0104, RAIL_Y + 0.019, -0.08);
    g.add(slab, edge, roof);
    for (let i = 0; i < 10; i++) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.0004, 0.019, 0.0004), canopy);
      col.position.set(0.012, RAIL_Y + 0.0095, -0.3 + i * 0.05);
      g.add(col);
    }
    const cv = document.createElement('canvas');
    cv.width = 512; cv.height = 128;
    const c = cv.getContext('2d');
    c.fillStyle = '#0b1012'; c.fillRect(0, 0, 512, 128);
    c.fillStyle = '#eef4f2'; c.font = 'bold 64px "Microsoft YaHei", "PingFang SC", sans-serif'; c.textBaseline = 'middle';
    c.fillText(name, 28, 52);
    c.fillStyle = '#7ad8c5'; c.font = '500 24px Orbitron, Arial, sans-serif';
    c.fillText(en, 30, 104);
    c.fillStyle = '#e58d35'; c.fillRect(0, 0, 10, 128);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.03, 0.0075), new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide }));
    sign.position.set(0.0095, RAIL_Y + 0.0065, 0.05);
    sign.rotation.y = -Math.PI / 2;
    envMats.push(sign.material);
    g.add(sign);
    env.add(g);
    platforms.push(g);
    return g;
  }
  const pA = new THREE.Vector3(), tA = new THREE.Vector3();
  route.pointAtKm(0, pA, tA);
  buildPlatform('北京西', 'BEIJING WEST', { p: pA, t: tA });
  route.pointAtKm(2298, pA, tA);
  buildPlatform('广州南', 'GUANGZHOU SOUTH', { p: pA, t: tA });

  return {
    group,
    RAIL_Y,
    setDetailVisible(v) { detail.visible = v; },
    updateDetail,
    update(time, progressKm, camShifted, near, envFade) {
      glowMat.uniforms.uTime.value = time;
      glowMat.uniforms.uProgress.value = progressKm / 2298;
      glowMat.uniforms.uCam.value.copy(camShifted);
      glowMat.uniforms.uNear.value = near;
      if (envFade !== envFadePrev) {
        envFadePrev = envFade;
        for (const mt of envMats) mt.opacity = 1 - envFade;
        env.visible = envFade < 0.995;
      }
    },
  };
}
let envFadePrev = -1;
