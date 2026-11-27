/**
 * 主循环：渲染器、后处理、场景装配、滚动→进度、镜头、各模块联动、检视交互。
 */
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Route } from './route.js';
import { LINE, STATIONS, SYSTEMS } from './data/route.js';
import { createTerrain } from './terrain.js';
import { buildTrack } from './track.js';
import { Train, RAIL_Y } from './train.js';
import { Stations } from './stations.js';
import { RouteFlow } from './particles.js';
import { Choreography } from './camera.js';
import { HUD } from './hud.js';

const BG = 0x05090c;
const ss = (a, b, x) => {
  const t = Math.min(Math.max((x - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
};
const clamp01 = (x) => Math.min(Math.max(x, 0), 1);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const mobile = matchMedia('(max-width: 820px)').matches;

async function init() {
  const msg = (t) => { document.getElementById('loader-msg').textContent = t; };
  msg('正在铺设线路…');
  await new Promise((r) => setTimeout(r, 30));

  const stage = document.getElementById('stage');
  const canvas = document.getElementById('gl');
  const trackEl = document.getElementById('scroll-track');
  const w = () => stage.clientWidth, h = () => stage.clientHeight;

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1.5 : 1.75));
  renderer.setSize(w(), h());
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(BG);
  scene.fog = new THREE.Fog(BG, 3, 70);
  const camera = new THREE.PerspectiveCamera(40, w() / h(), 0.002, 300);
  const world = new THREE.Group();
  scene.add(world);

  // 环境光照：RoomEnvironment 提供车漆反射；主光偏冷的「月光」
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.add(new THREE.HemisphereLight(0x24404f, 0x05070a, 0.9));
  const key = new THREE.DirectionalLight(0xbfd4e6, 1.2);
  key.position.set(-0.5, 1, 0.35);
  scene.add(key);

  // 夜空：渐变穹顶 + 星点
  const sky = new THREE.Mesh(new THREE.SphereGeometry(240, 24, 12), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `precision highp float; varying vec3 vP;
      void main(){ float y = normalize(vP).y;
        vec3 c = mix(vec3(0.03,0.08,0.09), vec3(0.004,0.007,0.01), smoothstep(-0.05, 0.5, y));
        c += vec3(0.05,0.16,0.15) * exp(-pow((y - 0.01) * 14.0, 2.0)) * 0.6;
        gl_FragColor = vec4(c, 1.0); }`,
  }));
  sky.frustumCulled = false;
  scene.add(sky);
  const stars = (() => {
    const n = 1200, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const th = Math.random() * Math.PI * 2, ph = Math.acos(Math.random() * 0.9 + 0.08);
      a[i * 3] = 200 * Math.sin(ph) * Math.cos(th); a[i * 3 + 1] = 200 * Math.cos(ph); a[i * 3 + 2] = 200 * Math.sin(ph) * Math.sin(th);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(a, 3));
    const p = new THREE.Points(g, new THREE.PointsMaterial({ color: 0x9fb8c0, size: 0.9, sizeAttenuation: false, transparent: true, opacity: 0.7, depthWrite: false }));
    p.frustumCulled = false;
    return p;
  })();
  scene.add(stars);

  // 后处理：UnrealBloom（官方示例 webgl_postprocessing_unreal_bloom 的管线）
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(w(), h()), 0.7, 0.55, 0.75);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  msg('正在生成地形…');
  const route = new Route();
  const terrain = createTerrain(route);
  world.add(terrain.group);

  msg('正在铺设轨道…');
  const track = buildTrack(route);
  world.add(track.group);

  msg('正在组装列车…');
  const train = new Train(route, world);
  const stations = new Stations(route, document.getElementById('labels'));
  world.add(stations.group);
  const flow = new RouteFlow(route, mobile ? 900 : 2400);
  world.add(flow.mesh);
  const chor = new Choreography(route);
  const hud = new HUD(stage);
  hud.buildReport();

  // 行程模型：速度剖面（起停缓升缓降）→ 公里标、用时
  const N = 2000, kmAt = new Float64Array(N + 1), timeAt = new Float64Array(N + 1), speedAt = new Float64Array(N + 1);
  for (let i = 0; i <= N; i++) {
    const p = i / N;
    speedAt[i] = ss(0, 0.018, p) * (1 - ss(0.972, 1, p));
    kmAt[i] = i ? kmAt[i - 1] + speedAt[i] : 0;
    timeAt[i] = i ? timeAt[i - 1] + ((kmAt[i] - kmAt[i - 1]) / Math.max(speedAt[i] * LINE.designSpeed, 40)) : 0;
  }
  const totalKm = kmAt[N];
  const stateAt = (pj) => {
    const f = pj * N, i = Math.min(Math.floor(f), N - 1), r = f - i;
    const kmOf = (a) => ((a[i] + (a[i + 1] - a[i]) * r) / totalKm) * LINE.lengthKm;
    const lerpOf = (a) => a[i] + (a[i + 1] - a[i]) * r;
    let lastIdx = -1;
    for (let k = 0; k < STATIONS.length; k++) if (STATIONS[k].km <= kmOf(kmAt) + 0.6) lastIdx = k;
    return { km: kmOf(kmAt), speed: lerpOf(speedAt) * LINE.designSpeed, elapsed: lerpOf(timeAt), lastIdx, nextIdx: Math.min(lastIdx + 1, STATIONS.length) };
  };

  // 检视命中盒：覆盖整列车 + 拆解后的竖向展开空间（否则悬停到上层就会误判离开）
  const hitbox = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.17, 0.245), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false }));
  world.add(hitbox);

  // ---- 状态 ----
  let P = 0, time = 0, e = 0, hover = false, locked = false, playing = false, playSpeed = 1;
  let phase = 'journey';
  const pointer = new THREE.Vector2(-10, -10), parallax = new THREE.Vector2();
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const pose = { pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 40 };
  const shift = new THREE.Vector3(), v = new THREE.Vector3(), anchors = SYSTEMS.map(() => new THREE.Vector3());
  const clock = new THREE.Clock();

  const trackLen = () => trackEl.offsetHeight - innerHeight;
  const targetP = () => clamp01(-trackEl.getBoundingClientRect().top / Math.max(trackLen(), 1));
  const setScroll = (p) => window.scrollTo({ top: trackEl.offsetTop + p * trackLen(), behavior: 'instant' });

  // ---- 交互 ----
  let autoScroll = 0;
  const stopPlay = () => { playing = false; hud.setPlaying(false); };
  document.querySelectorAll('[data-play]').forEach((b) => b.addEventListener('click', () => {
    playing = !playing;
    if (playing) { autoScroll = targetP(); if (autoScroll > 0.96) autoScroll = 0; }
    hud.setPlaying(playing);
  }));
  document.querySelectorAll('[data-speed]').forEach((b) => b.addEventListener('click', () => {
    playSpeed = +b.dataset.speed;
    document.querySelectorAll('[data-speed]').forEach((x) => x.classList.toggle('is-on', x === b));
  }));
  addEventListener('wheel', stopPlay, { passive: true });
  addEventListener('touchstart', stopPlay, { passive: true });
  addEventListener('keydown', (ev) => {
    if (ev.code === 'Space') { ev.preventDefault(); document.querySelector('[data-play]').click(); }
    if (ev.code === 'ArrowRight') setScroll(targetP() + 0.01);
    if (ev.code === 'ArrowLeft') setScroll(targetP() - 0.01);
  });
  canvas.addEventListener('pointermove', (ev) => {
    const r = canvas.getBoundingClientRect();
    pointer.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
  });
  canvas.addEventListener('pointerleave', () => pointer.set(-10, -10));
  canvas.addEventListener('click', () => { if (phase === 'inspect') locked = !locked; });
  document.querySelector('[data-explode]').addEventListener('click', () => { locked = !locked; });

  addEventListener('resize', () => {
    camera.aspect = w() / h(); camera.updateProjectionMatrix();
    renderer.setSize(w(), h()); composer.setSize(w(), h());
  });

  function frame() {
    requestAnimationFrame(frame);
    const dt = Math.min(clock.getDelta(), 0.05);
    time += dt;

    // 自动播放：推进滚动位置，全程约 110 s
    if (playing) {
      autoScroll = Math.min(autoScroll + (dt * playSpeed * 0.8) / 110, 0.97);
      setScroll(autoScroll);
      if (autoScroll >= 0.97) stopPlay();
    }
    const Pt = targetP();
    P += (Pt - P) * (1 - Math.exp(-dt * 7));
    const pj = clamp01(P / 0.82), pin = ss(0.9, 0.975, P);
    const st = stateAt(pj);

    // 相位与提示
    phase = pin > 0.5 ? 'inspect' : pj > 0.999 && P > 0.83 ? 'summary' : 'journey';
    hud.setPhase(phase);
    hud.setHint(phase === 'inspect' ? (locked || hover ? '' : '悬停列车 · 分层拆解') : P < 0.01 ? '向下滚动，列车出发' : pj > 0.97 && phase !== 'inspect' ? '继续滚动，检视列车结构' : '');

    // 拆解交互
    const inspectActive = pin > 0.5;
    train.setInspectActive(inspectActive);
    if (inspectActive) {
      hitbox.position.copy(train.headPos).addScaledVector(train.tan, -0.1);
      hitbox.position.y += 0.07;
      hitbox.quaternion.copy(train.cars[0].group.quaternion);
      ndc.copy(pointer);
      ray.setFromCamera(ndc, camera);
      hover = ray.intersectObject(hitbox, false).length > 0;
      parallax.x += (pointer.x * 0.25 - parallax.x) * (1 - Math.exp(-dt * 3));
      parallax.y += (pointer.y * 0.2 - parallax.y) * (1 - Math.exp(-dt * 3));
    } else { hover = false; locked = false; parallax.set(0, 0); }
    const eT = phase === 'inspect' && (hover || locked) ? 1 : 0;
    e += (eT - e) * (1 - Math.exp(-dt * 3.2));
    if (e < 1e-3) e = 0;
    train.setExplode(e);
    document.querySelector('[data-explode]').textContent = locked ? '合拢' : '拆解';
    document.querySelector('[data-explode]').classList.toggle('is-on', locked);

    // 列车
    train.update(st.km);

    // 镜头（编排器同时给出「俯视权重」，据此切换近/远景参数）
    chor.compute(pj, pin, e, time, train.headPos, train.tan, train.left, pose, reduced);
    const overview = pose.overview;
    const fade = 1 + overview * 6;
    if (phase === 'inspect' && !reduced) {
      v.set(train.left.x, 0, train.left.z).multiplyScalar(parallax.x * 0.03);
      pose.pos.add(v);
      pose.pos.y += parallax.y * 0.02;
    }
    shift.copy(pose.look);
    world.position.copy(shift).negate();
    camera.position.copy(pose.pos).sub(shift);
    camera.lookAt(pose.look.x - shift.x, pose.look.y - shift.y, pose.look.z - shift.z);
    camera.near = overview > 0.5 ? 0.5 : 0.01;
    camera.far = overview > 0.5 ? 6000 : 300;
    camera.fov = pose.fov;
    camera.updateProjectionMatrix();
    sky.position.copy(camera.position);
    scene.fog.near = 3 + overview * 300;
    scene.fog.far = 70 + overview * 1400;
    bloom.strength = 0.7 + overview * 0.4;

    // 各模块
    const camS = camera.position;
    const detailOn = overview < 0.5;
    track.setDetailVisible(detailOn);
    if (detailOn) track.updateDetail(route.sAtKm(st.km));
    track.update(time, st.km, camS, overview, pin);
    terrain.update(camS, time, fade);
    stations.setState(st.lastIdx, time);
    stations.update(time, overview > 0.5);
    stations.group.visible = pin < 0.5;
    stations.nearRef.copy(pose.pos);
    stations.layoutLabels(camera, shift, w(), h(), overview > 0.5 && pin < 0.5);
    flow.update(time, st.km, (h() * 0.5) / Math.tan((pose.fov * Math.PI) / 360), overview);
    flow.mesh.visible = pin < 0.5;
    train.setTrailVisible(detailOn && pin < 0.5);
    train.spot.intensity = 3.0 * (1 - pin);
    train.glow.intensity = 0.5 * (1 - overview) * (1 - pin);

    // HUD
    hud.updateJourney(st);
    SYSTEMS.forEach((sys, i) => train.anchor(sys, anchors[i]));
    hud.layoutCallouts(camera, shift, w(), h(), anchors, ss(0.55, 0.95, e));
    composer.render();
  }
  frame();
  document.getElementById('loader').classList.add('is-done');
  return { route, camera, train, world, stateAt, getP: () => P };
}

init().then((ctx) => { window.__JG_DEBUG = ctx; }).catch((err) => {
  console.error(err);
  const m = document.getElementById('loader-msg');
  m.textContent = `初始化失败：${err.message}`;
  m.classList.add('is-error');
});

// 兜底：运行期异常时把加载层重新显示出来，避免只留一块黑屏
addEventListener('error', (ev) => {
  const loader = document.getElementById('loader');
  if (!loader || !loader.classList.contains('is-done')) return;
  loader.classList.remove('is-done');
  const m = document.getElementById('loader-msg');
  if (m) {
    m.textContent = `运行出错：${ev.message || '未知错误'}`;
    m.classList.add('is-error');
  }
});

// 供报告区 ECharts 使用
window.__JG = { STATIONS, LINE };
