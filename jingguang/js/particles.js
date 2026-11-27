/**
 * 粒子流：沿线路运动的光点。
 *  - 琥珀粒子只在线路「已走过」的区段流动，并向列车汇聚；
 *  - 青绿粒子沿全线缓慢流动。
 * 位置在 CPU 端按公里标采样（O(1) 查表），每帧写入 BufferAttribute。
 */
import * as THREE from 'three';

const VERT = /* glsl */ `
  attribute float aSeed;
  attribute vec3 aColor;
  uniform float uScale;
  varying vec3 vColor;
  varying float vFade;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    float dist = max(-mv.z, 0.001);
    gl_PointSize = clamp((0.5 + aSeed) * uScale / dist, 1.5, 10.0);
    vColor = aColor;
    vFade = smoothstep(0.25, 0.7, dist);
    gl_Position = projectionMatrix * mv;
  }
`;
const FRAG = /* glsl */ `
  precision highp float;
  varying vec3 vColor;
  varying float vFade;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float a = pow(max(1.0 - d, 0.0), 2.2);
    gl_FragColor = vec4(vColor * a * vFade * 1.6, 1.0);
  }
`;

export class RouteFlow {
  constructor(route, count = 2400) {
    this.route = route;
    this.count = count;
    this.phase = new Float32Array(count);
    this.speed = new Float32Array(count);
    this.lift = new Float32Array(count);
    const pos = new Float32Array(count * 3), seed = new Float32Array(count), color = new Float32Array(count * 3);
    const amber = new THREE.Color(0xf4ae60), teal = new THREE.Color(0x7ad8c5);
    for (let i = 0; i < count; i++) {
      const lit = i % 25 < 17; // 与 update() 的判定保持一致
      this.phase[i] = Math.random();
      this.speed[i] = 0.02 + Math.random() * 0.05;
      this.lift[i] = Math.random();
      seed[i] = Math.random();
      const c = lit ? amber : teal;
      color[i * 3] = c.r; color[i * 3 + 1] = c.g; color[i * 3 + 2] = c.b;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    g.setAttribute('aColor', new THREE.BufferAttribute(color, 3));
    this.positions = g.attributes.position;
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: { uScale: { value: 1 } },
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
    });
    this.mesh = new THREE.Points(g, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.name = 'flow';
    this.p = new THREE.Vector3();
  }

  update(time, progressKm, viewScale, liftFar) {
    const { route, phase, speed, lift, count, p } = this;
    const arr = this.positions.array;
    for (let i = 0; i < count; i++) {
      const lit = i % 25 < 17;
      const km = lit ? ((phase[i] + time * speed[i]) % 1) * progressKm : ((phase[i] + time * speed[i] * 0.4) % 1) * 2298;
      route.pointAtKm(km, p);
      const o = i * 3;
      arr[o] = p.x;
      arr[o + 1] = 0.012 + lift[i] * (0.08 + liftFar * 5.0);
      arr[o + 2] = p.z;
    }
    this.positions.needsUpdate = true;
    this.material.uniforms.uScale.value = viewScale;
  }
}
