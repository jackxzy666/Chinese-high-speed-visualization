// Software projection for browsers that cannot create a WebGL context.
// Keep the same GLB meshes, camera, exploded transforms, ray picking and SVG
// annotations. The only difference is how the current frame reaches the canvas.
export function createTrainCanvasRenderer(canvas, THREE, pixelRatio = window.devicePixelRatio || 1) {
  const ctx = canvas.getContext("2d", { alpha: true });
  if (!ctx) return null;

  const vp = new THREE.Matrix4();
  const mvp = new THREE.Matrix4();
  const world = new THREE.Matrix4();
  const instance = new THREE.Matrix4();
  const normals = new THREE.Matrix3();
  const frustum = new THREE.Frustum();
  const light = new THREE.Vector3(0.38, 0.86, 0.46).normalize();
  const eye = new THREE.Vector3();
  const half = new THREE.Vector3();
  const boxes = new WeakMap();
  const paletteCache = new WeakMap();
  let width = 0, height = 0, pixels, depth;
  let projected = new Float32Array(0);

  function setSize(w, h) {
    // Bound both allocation and fill cost on high-DPI phones.
    const ratio = Math.min(pixelRatio, 1.6, Math.sqrt(940000 / (w * h)));
    const x = Math.max(1, Math.round(w * ratio));
    const y = Math.max(1, Math.round(h * ratio));
    if (width === x && height === y) return;
    width = canvas.width = x;
    height = canvas.height = y;
    pixels = ctx.createImageData(width, height);
    depth = new Float32Array(width * height);
  }

  // Small per-material shading ramps avoid colour conversions per pixel.
  function palette(mat) {
    const color = mat.color.getHex();
    const glow = mat.emissive?.getHex() || 0;
    const power = mat.emissiveIntensity || 0;
    const old = paletteCache.get(mat);
    if (old && old.color === color && old.glow === glow && old.power === power) return old.ramp;
    const ramp = new Uint8ClampedArray(256 * 3);
    const gloss = (1 - (mat.roughness ?? 1)) * (mat.metalness ?? 0);
    for (let i = 0; i < 256; i++) {
      const highlight = Math.max(0, (i - 148) / 107) ** 2 * gloss * 220;
      for (let k = 0; k < 3; k++) {
        const bit = 16 - k * 8;
        const base = (color >> bit) & 255;
        const emissive = (glow >> bit) & 255;
        ramp[i * 3 + k] = base * (mat.isMeshBasicMaterial ? 1 : i / 113) + emissive * power * 0.8 + highlight;
      }
    }
    paletteCache.set(mat, { color, glow, power, ramp });
    return ramp;
  }

  // Project once per vertex. Inverse depth is linear in screen space.
  function project(geometry, transform, camera) {
    const pos = geometry.attributes.position;
    const n = geometry.attributes.normal;
    const m = mvp.multiplyMatrices(vp, transform).elements;
    const normal = normals.getNormalMatrix(transform).elements;
    if (projected.length < pos.count * 4) projected = new Float32Array(pos.count * 4);
    for (let i = 0, j = 0; i < pos.count; i++, j += 4) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const w = m[3] * x + m[7] * y + m[11] * z + m[15];
      if (w <= camera.near || w > camera.far) { projected[j + 2] = 0; continue; }
      const inv = 1 / w;
      projected[j] = (1 + (m[0] * x + m[4] * y + m[8] * z + m[12]) * inv) * width / 2;
      projected[j + 1] = (1 - (m[1] * x + m[5] * y + m[9] * z + m[13]) * inv) * height / 2;
      projected[j + 2] = inv;
      if (!n) continue;
      const nx = n.getX(i), ny = n.getY(i), nz = n.getZ(i);
      const a = normal[0] * nx + normal[3] * ny + normal[6] * nz;
      const b = normal[1] * nx + normal[4] * ny + normal[7] * nz;
      const c = normal[2] * nx + normal[5] * ny + normal[8] * nz;
      const diffuse = Math.max(0, a * light.x + b * light.y + c * light.z);
      const spec = Math.max(0, a * half.x + b * half.y + c * half.z);
      const rim = 1 - Math.abs(a * eye.x + b * eye.y + c * eye.z);
      projected[j + 3] = Math.min(255, 45 + 116 * diffuse + 124 * spec ** 24 + 60 * rim ** 3);
    }
  }

  function triangle(i, j, k, ramp) {
    const p = projected;
    if (!p[i + 2] || !p[j + 2] || !p[k + 2]) return;
    // Sort by screen y. Intersect the long edge and the two short edges
    // at pixel centres rather than filling a bounding box for thin rails.
    let swap;
    if (p[i + 1] > p[j + 1]) { swap = i; i = j; j = swap; }
    if (p[j + 1] > p[k + 1]) { swap = j; j = k; k = swap; }
    if (p[i + 1] > p[j + 1]) { swap = i; i = j; j = swap; }
    const top = Math.max(0, Math.ceil(p[i + 1] - 0.5));
    const bottom = Math.min(height, Math.ceil(p[k + 1] - 0.5));
    if (top >= bottom || Math.max(p[i], p[j], p[k]) < 0 || Math.min(p[i], p[j], p[k]) >= width) return;
    const invHeight = 1 / (p[k + 1] - p[i + 1]);
    const rgba = pixels.data;
    for (let y = top; y < bottom; y++) {
      const sy = y + 0.5;
      const a = sy < p[j + 1] ? i : j;
      const b = a === i ? j : k;
      const s = (sy - p[i + 1]) * invHeight;
      const t = (sy - p[a + 1]) / (p[b + 1] - p[a + 1]);
      const x1 = p[i] + s * (p[k] - p[i]);
      const x2 = p[a] + t * (p[b] - p[a]);
      const left = Math.max(0, Math.ceil(Math.min(x1, x2) - 0.5));
      const right = Math.min(width, Math.ceil(Math.max(x1, x2) - 0.5));
      if (left >= right) continue;
      const z1 = p[i + 2] + s * (p[k + 2] - p[i + 2]);
      const z2 = p[a + 2] + t * (p[b + 2] - p[a + 2]);
      const l1 = p[i + 3] + s * (p[k + 3] - p[i + 3]);
      const l2 = p[a + 3] + t * (p[b + 3] - p[a + 3]);
      const dz = (z2 - z1) / (x2 - x1);
      const dl = (l2 - l1) / (x2 - x1);
      let z = z1 + (left + 0.5 - x1) * dz;
      let l = l1 + (left + 0.5 - x1) * dl;
      for (let index = y * width + left, end = y * width + right; index < end; index++, z += dz, l += dl) {
        if (z <= depth[index]) continue;
        depth[index] = z;
        const offset = index * 4;
        const c = Math.max(0, Math.min(255, l | 0)) * 3;
        rgba[offset] = ramp[c];
        rgba[offset + 1] = ramp[c + 1];
        rgba[offset + 2] = ramp[c + 2];
        rgba[offset + 3] = 255;
      }
    }
  }

  function surface(obj, transform, camera) {
    let geometry = obj.geometry;
    // Long track boxes straddle the near plane. Split only those boxes
    // so the visible part of each rail survives clipping.
    if (geometry.type === "BoxGeometry") {
      const { width: w, height: h, depth: d } = geometry.parameters;
      if (w > 80) {
        if (!boxes.has(geometry)) boxes.set(geometry, new THREE.BoxGeometry(w, h, d, Math.ceil(w / 4)));
        geometry = boxes.get(geometry);
      }
    }
    project(geometry, transform, camera);
    const ramp = palette(obj.material);
    const idx = geometry.index?.array;
    if (idx) {
      for (let i = 0; i < idx.length; i += 3) triangle(idx[i] * 4, idx[i + 1] * 4, idx[i + 2] * 4, ramp);
    } else {
      for (let i = 0; i < geometry.attributes.position.count * 4; i += 12) triangle(i, i + 4, i + 8, ramp);
    }
  }

  function edges(obj, camera) {
    const alpha = obj.material.opacity;
    if (!alpha) return;
    project(obj.geometry, obj.matrixWorld, camera);
    const color = obj.material.color.getHex();
    const p = projected, rgba = pixels.data;
    for (let i = 0; i < obj.geometry.attributes.position.count * 4; i += 8) {
      if (!p[i + 2] || !p[i + 6]) continue;
      const dx = p[i + 4] - p[i], dy = p[i + 5] - p[i + 1];
      const len = Math.max(Math.abs(dx), Math.abs(dy));
      if (len < 0.75 || len > 2 * (width + height)) continue;
      const steps = Math.ceil(len);
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const x = Math.floor(p[i] + dx * t), y = Math.floor(p[i + 1] + dy * t);
        if (x < 0 || y < 0 || x >= width || y >= height) continue;
        const index = y * width + x;
        if (p[i + 2] + (p[i + 6] - p[i + 2]) * t < depth[index] * 0.997) continue;
        const off = index * 4;
        const weight = rgba[off + 3] ? alpha : 1;
        rgba[off] += ((color >> 16) - rgba[off]) * weight;
        rgba[off + 1] += (((color >> 8) & 255) - rgba[off + 1]) * weight;
        rgba[off + 2] += ((color & 255) - rgba[off + 2]) * weight;
        rgba[off + 3] = Math.max(rgba[off + 3], alpha * 255);
      }
    }
  }

  function render(scene, camera) {
    if (!pixels) return;
    pixels.data.fill(0);
    depth.fill(0);
    scene.updateMatrixWorld();
    camera.updateMatrixWorld();
    vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(vp);
    eye.setFromMatrixColumn(camera.matrixWorld, 2);
    half.copy(light).add(eye).normalize();
    const lines = [];
    scene.traverseVisible(obj => {
      if ((!obj.isMesh && !obj.isLineSegments) || !frustum.intersectsObject(obj)) return;
      if (obj.isLineSegments) lines.push(obj);
      else if (obj.isInstancedMesh) {
        for (let i = 0; i < obj.count; i++) {
          obj.getMatrixAt(i, instance);
          surface(obj, world.multiplyMatrices(obj.matrixWorld, instance), camera);
        }
      } else surface(obj, obj.matrixWorld, camera);
    });
    for (const obj of lines) edges(obj, camera);
    ctx.putImageData(pixels, 0, 0);
  }

  return { setSize, render };
}
