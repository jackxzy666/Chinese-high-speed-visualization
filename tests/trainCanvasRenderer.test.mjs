import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "../public/vendor/three/three.module.js";
import { createTrainCanvasRenderer } from "../src/modules/trainCanvasRenderer.js";

function setup() {
  let frame;
  const ctx = {
    createImageData(width, height) { return { data: new Uint8ClampedArray(width * height * 4), width, height }; },
    putImageData(image) { frame = image; },
  };
  const canvas = { getContext(type) { return type === "2d" ? ctx : null; } };
  const renderer = createTrainCanvasRenderer(canvas, THREE, 1);
  renderer.setSize(200, 200);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 200);
  camera.position.z = 6;
  function sample(x, y) {
    const i = (frame.width * y + x) * 4;
    return [...frame.data.slice(i, i + 4)];
  }
  return { canvas, renderer, scene, camera, sample, draw: () => renderer.render(scene, camera) };
}

test("the software train view respects depth order, moving parts and camera offsets", () => {
  const { scene, camera, draw, sample } = setup();
  const body = new THREE.Mesh(new THREE.BoxGeometry(3, 3, 1), new THREE.MeshBasicMaterial({ color: 0x7ad8c5 }));
  const seat = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xf4ae60 }));
  seat.position.z = 1.5;
  scene.add(seat, body);
  draw();
  const amber = [244, 174, 96, 255], mint = [122, 216, 197, 255];
  assert.deepEqual(sample(100, 100), amber);
  seat.position.x = 1;
  draw();
  assert.deepEqual(sample(100, 100), mint);
  assert.deepEqual(sample(160, 100), amber);
  camera.setViewOffset(200, 200, 60, 0, 200, 200);
  draw();
  assert.deepEqual(sample(100, 100), amber);
  seat.visible = false;
  body.visible = false;
  draw();
  assert.deepEqual(sample(100, 100), [0, 0, 0, 0]);
});

test("the fallback draws a long rail across the near plane and limits high-resolution allocations", () => {
  const { scene, canvas, renderer, draw, sample } = setup();
  const track = new THREE.Mesh(new THREE.BoxGeometry(460, 0.2, 1), new THREE.MeshBasicMaterial({ color: 0xf4ae60 }));
  track.rotation.y = Math.PI / 4;
  scene.add(track);
  draw();
  assert.deepEqual(sample(100, 100), [244, 174, 96, 255]);
  renderer.setSize(3840, 2160);
  assert.ok(canvas.width * canvas.height < 945000);
  assert.equal(createTrainCanvasRenderer({ getContext: () => null }, THREE, 1), null);
});
