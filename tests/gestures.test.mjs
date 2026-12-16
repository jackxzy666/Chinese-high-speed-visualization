// Run from the project root with node --test tests/*.test.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  AirAim, GestureHold, OneEuroFilter, classifyHandPose, computeDualHandSpan,
  detectHorizontalSwipe, estimateBodyTelemetry, evaluateVerticalScrollRate,
  selectPrimaryPose, stepSmoothScrollVelocity,
} from "../src/modules/visionGestureMath.js";
import { CHAPTER_GUIDES, GESTURE_CATALOG } from "../src/modules/visionGuide.js";
import { activeChapterAt, adaptiveDamp, indexToWeightedScroll, remapReadingOffset, swipeDirection, weightedScrollToContinuous } from "../src/modules/scrollEngine.js";
import { yearLabels } from "../src/utils/chartControls.js";

const markup = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const chapters = [...markup.matchAll(/<section [^>]*data-sec="(\w+)"/g)].map(m => m[1]);

test("all 13 chapters use the same stop order and reference available gesture cues", () => {
  assert.equal(chapters.length, 13);
  assert.deepEqual(Object.keys(CHAPTER_GUIDES), chapters);
  assert.equal(Object.keys(GESTURE_CATALOG).length, 9);
  assert.deepEqual(chapters.slice(-4), ["reachability", "constellation", "analytics", "ledger"]);
  for (const [i, id] of chapters.entries()) {
    const { label, items } = CHAPTER_GUIDES[id];
    assert.equal(label.slice(0, 2), String(i).padStart(2, "0"));
    assert.equal(new Set(items).size, 3);
    assert.ok(items.includes("swipe"));
    for (const cue of items) assert.equal(GESTURE_CATALOG[cue]?.id, cue);
  }
  const links = id => [...markup.split('id="' + id + '"')[1].split(/<\/(?:nav|aside)>/)[0]
    .matchAll(/<a [^>]*data-sec="(\w+)"/g)].map(m => m[1]);
  assert.deepEqual(links("mainNav"), chapters.slice(1));
  assert.deepEqual(links("chapterRail"), chapters);
});

test("the same threshold keeps the visible guide and chapter rail in sync", () => {
  const active = offset => activeChapterAt(chapters.map((sec, i) => ({
    dataset: { sec }, getBoundingClientRect: () => ({ top: i * 1000 - offset }),
  })), 1000);
  assert.equal(active(0), "hero");
  assert.equal(active(9639), "reachability");
  assert.equal(active(9640), "constellation");
  assert.equal(active(12200), "ledger");
});

test("collapsing or restoring a sticky chapter keeps the reader's place and accepts manual input", () => {
  assert.equal(remapReadingOffset(534, 1027, 1), 0);
  assert.equal(remapReadingOffset(0, 1, 1027, 534 / 1027), 534);
  assert.equal(remapReadingOffset(0, 0, 1024, 0.75), 768);
  assert.equal(remapReadingOffset(0.4, 1, 1000, 0), 0);
  assert.equal(remapReadingOffset(250, 1000, 600), 150);
  assert.equal(remapReadingOffset(251, 0, 0), 251);
  assert.equal(remapReadingOffset(-100, 1000, 0), -100);
  assert.equal(remapReadingOffset(1120, 1000, 0), 120);
  assert.equal(remapReadingOffset(120, 0, 1000), 1120);
});

test("returning from a static timeline preserves the month on an uneven year scale", () => {
  const weights = [0.75, 1.25, 1.45, 0.95, 1.35];
  for (let i = 0; i < weights.length; i++) {
    for (let month = 0; month < 12; month++) {
      const fraction = (month + 0.5) / 12;
      const position = indexToWeightedScroll(i, weights, fraction);
      const value = weightedScrollToContinuous(position, weights);
      assert.ok(Math.abs(value - i - fraction) < 1e-10);
    }
  }
});

test("slow WebGL frames preserve the elapsed camera motion without overshooting on reverse", () => {
  const advance = (value, target, dt) => adaptiveDamp(value, target, 9.5, 30, dt, 0.45);
  for (const [from, to] of [[0.29, 0.68], [0.9, 0.56]]) {
    let expected = from;
    for (let i = 0; i < 3; i++) expected = advance(expected, to, 0.04);
    const actual = advance(from, to, 0.12);
    assert.ok(Math.abs(actual - expected) < 1e-10);
    assert.ok(actual > Math.min(from, to) && actual < Math.max(from, to));
    assert.equal(advance(to, to, 0.15), to);
  }
  assert.equal(advance(0, 0.95, 0.12), 0.95);
});

test("a short touch needs both speed and horizontal intent, independent of air gestures", () => {
  assert.equal(swipeDirection(-34, 10, 390, 75), 1);
  assert.equal(swipeDirection(-34, 10, 390, 290), 0);
  assert.equal(swipeDirection(72, 8, 390, 550), -1);
  assert.equal(swipeDirection(72, 8, 1024, 550), 0);
  assert.equal(swipeDirection(80, 8, 1024, 550), -1);
  for (const [dx, dy] of [[0, 0], [8, -70], [60, 54], [-63, 62], [-22, 2]]) {
    assert.equal(swipeDirection(dx, dy, 320, 45), 0);
  }
});

test("hold progress breaks on loss, and a held pose stays latched across a pause", () => {
  const fist = new GestureHold(1300);
  assert.equal(fist.update(true, 0), false);
  fist.update(true, 650);
  assert.equal(fist.progress, 0.5);
  fist.update(false, 720);
  fist.update(true, 780);
  assert.equal(fist.update(true, 2079), false);
  assert.equal(fist.update(true, 2080), true);
  fist.interrupt();
  assert.equal(fist.update(true, 2550), false);
  assert.equal(fist.update(true, 4500), false);
  fist.update(false, 4900);
  assert.equal(fist.update(true, 5000), false);
  assert.equal(fist.latched, true);
  fist.update(false, 5200);
  fist.update(false, 5400);
  assert.equal(fist.latched, false);
  fist.update(true, 5500);
  assert.equal(fist.update(true, 6800), true);
});

test("a short V switch cannot repeat during a held gesture or a single dropout", () => {
  const v = new GestureHold(220, 220);
  const fires = Array.from({ length: 100 }, (_, i) => v.update(i !== 26, i * 40));
  assert.deepEqual(fires.flatMap((f, i) => f ? [i] : []), [6]);
  v.reset();
  v.update(true, 0);
  v.interrupt();
  assert.equal(v.update(true, 500), false);
  assert.equal(v.progress, 0);
});

test("pinch requires prior dwell on the same element, then a fresh aim", () => {
  const aim = new AirAim(), a = {}, b = {};
  assert.equal(aim.update(a, true, 0), false);
  aim.update(a, false, 20);
  aim.update(a, false, 199);
  assert.equal(aim.armed, false);
  aim.update(a, false, 200);
  assert.equal(aim.armed, true);
  assert.equal(aim.update(b, true, 240), false);
  aim.update(b, false, 250);
  aim.update(b, false, 485);
  assert.equal(aim.update(b, true, 525), true);
  assert.equal(aim.update(b, true, 1025), false);
  aim.update(a, false, 1250);
  aim.update(a, false, 1450);
  aim.update(null, false, 1460);
  assert.equal(aim.update(a, true, 1500), false);
});

test("vertical scroll begins smoothly, stays symmetric and stops without changing direction", () => {
  for (const y of [0.34, 0.5, 0.66]) assert.equal(evaluateVerticalScrollRate(y).speedPxPerSec, 0);
  assert.ok(evaluateVerticalScrollRate(0.661).speedPxPerSec < 1);
  let prev = 0;
  for (let i = 0; i <= 34; i++) {
    const down = evaluateVerticalScrollRate(0.66 + i / 100);
    const up = evaluateVerticalScrollRate(0.34 - i / 100);
    assert.ok(down.speedPxPerSec >= prev && down.speedPxPerSec <= 540);
    assert.ok(Math.abs(down.speedPxPerSec + up.speedPxPerSec) < 1e-6);
    prev = down.speedPxPerSec;
  }
  assert.equal(prev, 540);
  const speedAt = fps => Array.from({ length: fps / 2 })
    .reduce(v => stepSmoothScrollVelocity(v, 500, 1 / fps), 0);
  assert.ok(Math.abs(speedAt(60) - speedAt(120)) < 1e-6);
  let v = prev;
  for (let i = 0; i < 20; i++) v = stepSmoothScrollVelocity(v, 0, 1 / 60);
  assert.equal(v, 0);
  assert.ok(stepSmoothScrollVelocity(400, -360, 1 / 60) < 0);
  const f = new OneEuroFilter();
  f.filter(0.9, 0);
  f.reset();
  assert.equal(f.filter(0.1, 1), 0.1);
});

test("air swipes reject jitter, diagonal motion and the quick rebound of a return stroke", () => {
  const move = (dx, dy, duration, since = 0, prev = 0) => detectHorizontalSwipe([
    { x: 0.5, y: 0.5, t: 0 }, { x: 0.5 + dx / 2, y: 0.5 + dy / 2, t: duration / 2 },
    { x: 0.5 + dx, y: 0.5 + dy, t: duration },
  ], 3000, 3000 - since, prev).dir;
  assert.equal(move(-0.24, 0.01, 190), 1);
  assert.equal(move(0.23, -0.06, 205), -1);
  assert.equal(move(0.16, 0, 266), 0);
  assert.equal(move(-0.24, 0, 39), 0);
  assert.equal(move(-0.24, 0.23, 115), 0);
  assert.equal(move(-0.24, 0, 190, 510, 1), 0);
  assert.equal(move(-0.24, 0, 190, 520, 1), 1);
  assert.equal(move(0.24, 0, 190, 1050, 1), 0);
  assert.equal(move(0.24, 0, 190, 1160, 1), -1);
});

test("a brief lost frame during a flick is distinct from an isolated jump", () => {
  const read = rows => detectHorizontalSwipe(rows.map(([t, x]) => ({ t, x, y: 0.58 })), rows.at(-1)[0]).dir;
  assert.equal(read([[0, 0.75], [75, 0.74], [115, 0.70], [310, 0.33]]), 1);
  assert.equal(read([[0, 0.74], [75, 0.74], [115, 0.74], [310, 0.33]]), 0);
  assert.equal(read([[0, 0.75], [125, 0.74], [190, 0.66], [255, 0.54]]), 1);
  assert.equal(read([[0, 0.75], [90, 0.70], [450, 0.34], [500, 0.31]]), 0);
});

// Deterministic landmark geometry for input arbitration, independent of camera and model.
function hand(x, y, fingers = 4) {
  const pts = Array.from({ length: 21 }, () => ({ x, y }));
  pts[0].y += 0.075;
  for (let i = 0; i < 4; i++) {
    const k = 5 + i * 4;
    const px = x + [-0.035, 0, 0.02, 0.035][i];
    pts[k] = { x: px, y: y - 0.025 };
    pts[k + 1] = { x: px, y: y - 0.065 };
    pts[k + 3] = { x: px, y: y + (i < fingers ? -0.14 : 0.01) };
  }
  pts[3] = { x: x - 0.04, y: y - 0.01 };
  pts[4] = { x: x - 0.04, y: y - 0.036 };
  return pts;
}

test("spread needs two open palms at comparable height with clamped endpoints", () => {
  const a = hand(0.18, 0.45);
  for (const [n, expected] of [[0, "FIST"], [1, "POINT"], [2, "VICTORY"], [4, "OPEN_PALM"]]) {
    assert.equal(classifyHandPose(hand(0.42, 0.36, n)).pose, expected);
  }
  const pinch = hand(0.5, 0.45, 1);
  pinch[4] = { ...pinch[8] };
  assert.equal(classifyHandPose(pinch).pose, "PINCH");
  assert.equal(computeDualHandSpan([a]), null);
  assert.equal(computeDualHandSpan([a, hand(0.8, 0.8)]), null);
  assert.equal(computeDualHandSpan([a, hand(0.8, 0.4, 0)]), null);
  assert.equal(computeDualHandSpan([a, pinch]), null);
  assert.equal(computeDualHandSpan([a, hand(0.28, 0.45)]), 0);
  assert.equal(computeDualHandSpan([a, hand(0.87, 0.45)]), 1);
  assert.ok(Math.abs(computeDualHandSpan([a, hand(0.57, 0.45)]) - 0.5) < 1e-6);
});

test("resting, hidden or uneven arms cannot change a clock or the train", () => {
  const body = (scale, mid = 0.5) => {
    const p = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.45, visibility: 1 }));
    p[11].x = mid - scale / 2;
    p[12].x = mid + scale / 2;
    p[15].x = 0.16;
    p[16].x = 0.84;
    return p;
  };
  const front = body(0.2);
  assert.equal(selectPrimaryPose([body(0.1), body(0.3, 0.15), front]), front);
  assert.equal(estimateBodyTelemetry(front).armSpan, 1);
  front[15].visibility = 0.4;
  assert.equal(estimateBodyTelemetry(front).armSpan, null);
  front[15].visibility = 1;
  front[15].y = 0.63;
  assert.equal(estimateBodyTelemetry(front).armSpan, null);
  front[15].y = front[16].y = 0.79;
  assert.equal(estimateBodyTelemetry(front).armSpan, null);
});

test("year tick spacing keeps both ends visible after responsive resizes", () => {
  for (const count of [17, 19]) for (const gap of [false, true]) {
    let width = 320;
    const labels = yearLabels({ getWidth: () => width }, count, 82, gap);
    for (width of [320, 390, 1024, 1440, 360]) {
      const ticks = Array.from({ length: count }, (_, i) => i).filter(labels.interval);
      assert.equal(ticks[0], 0);
      assert.equal(ticks.at(-1), count - 1);
      const pitch = (width - 82) / (count - (gap ? 0 : 1));
      assert.ok(ticks.slice(1).every((t, i) => (t - ticks[i]) * pitch >= 38));
    }
  }
});
