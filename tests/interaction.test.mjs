// Run from the project root with node --test tests/interaction.test.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { pickArrival } from "../src/modules/livingCircle.js";
import { makeLabelPlacer, storyMapFrame, traceProjectedPath, traceRailCurve } from "../src/modules/atlasGeometry.js";
import { evolutionTimeSlot } from "../src/modules/commandMap.js";
import { huSweepFraction } from "../src/modules/frontiersStory.js";
import {
  buildRailGraph, buildReachabilityIndex, computeTopologyMetrics,
  findShortestRailRoute, hasConsistentEndpoints,
} from "../src/algorithms/topology.js";
import { makeSchedule, normalizeTrainCode, suggestTrainRuns } from "../src/data/runningSchedule.js";
import { createCuratorResponses } from "../src/modules/aiCurator.js";
import { initExhibitionMode } from "../src/modules/exhibitionMode.js";
import { DATA_VERSION } from "../src/data/loader.js";

// The guide and the test must use the same language store, even after a cache bump.
const { displayCityName, setLang } = await import("../src/utils/i18n.js?v=" + DATA_VERSION);

const load = file => JSON.parse(readFileSync(new URL("../public/data/" + file, import.meta.url), "utf8"));
const data = load("hsr-data.json");
const index = buildReachabilityIndex(data);
const graph = buildRailGraph(data);

test("app imports, preload links and style sheets resolve to a single local version", () => {
  const src = new URL("../src/", import.meta.url);
  const files = readdirSync(src, { recursive: true }).filter(f => f.endsWith(".js")).map(f => new URL(f, src));
  const entry = new URL("../index.html", src);
  files.push(entry);
  for (const file of files) {
    const text = readFileSync(file, "utf8");
    for (const [, path, version] of text.matchAll(/["'](\.\.?\/[^'"\s?]+\.(?:js|css|json))\?v=([\da-z]+)["']/g)) {
      assert.equal(version, DATA_VERSION, path + " in " + file.pathname);
      // Runtime fetches use the document as base. Import specifiers use their module.
      const base = path.startsWith("./public/") ? entry : file;
      assert.ok(existsSync(new URL(path, base)), path);
    }
  }
});

test("the evolution HUD changes month on the opening date even when moving backwards", () => {
  for (let y = 2008; y <= 2026; y++) {
    for (let m = 0; m < 12; m++) {
      const boundary = y + m / 12;
      const expected = y * 24 + m * 2;
      for (const offset of [-0.001, 0, 0.001, 0, -0.001]) {
        assert.equal(evolutionTimeSlot(boundary + offset), expected - Number(offset < 0));
      }
    }
  }
});

test("the glowing tip follows the exact curve in the bridge, evolution and living circle", () => {
  let end;
  const ctx = { beginPath() {}, moveTo() {}, quadraticCurveTo(...coords) { end = coords; } };
  for (const t of [0, 0.25, 0.5, 0.75, 1, 0.5, 0]) {
    const tip = traceRailCurve(ctx, 0, 0, 8, -12, 16, 0, t);
    assert.ok(tip[0] === 16 * t && tip[1] === -24 * t * (1 - t));
    assert.ok(end[0] === 8 * t && end[1] === -12 * t);
    assert.deepEqual(end.slice(2), tip);
  }
});

test("corridors travel by pixel length independent of waypoint density and scroll direction", () => {
  const ctx = { beginPath() {}, moveTo() {}, lineTo() {} };
  const sparse = [[0, 0], [9, 0], [9, 3]];
  const dense = [[0, 0], [1, 0], [4, 0], [4, 0], [9, 0], [9, 3]];
  for (const p of [0, 0.125, 0.5, 0.75, 0.875, 1, 0.875, 0.75, 0.5, 0]) {
    const expected = [Math.min(9, 12 * p), Math.max(0, 12 * p - 9)];
    for (const path of [sparse, dense]) assert.deepEqual(traceProjectedPath(ctx, path, p), expected);
  }
  assert.deepEqual(traceProjectedPath(ctx, [[4, 7], [4, 7]], 0.5), [4, 7]);
  assert.equal(traceProjectedPath(ctx, [], 1), null);
});

test("the Hu line lights all 284 positions between Heihe and Tengchong", () => {
  assert.ok(huSweepFraction({ x: 127.5, yy: 50.2 }) === 0);
  assert.equal(huSweepFraction({ x: 98.5, yy: 25 }), 1);
  assert.ok(Math.abs(huSweepFraction({ x: 113, yy: 37.6 }) - 0.5) < 1e-9);
  const points = data.C.map(huSweepFraction);
  assert.equal(points.length, 284);
  assert.ok(points.every(v => v >= 0 && v <= 1));
  assert.ok(new Set(points).size > 200);
});

test("map labels stay outside the story card and give dense markers priority", () => {
  const portrait = storyMapFrame({ width: 390, height: 788, left: 0 }, { width: 370, right: 380 });
  const landscape = storyMapFrame({ width: 667, height: 331, left: 0 }, { width: 310, right: 320 });
  assert.ok(portrait.x === 195 && portrait.y < 220);
  assert.ok(landscape.left > 320 && landscape.x > 480);
  const pt = [490, 130];
  const place = makeLabelPlacer(landscape, [pt, [500, 130]]);
  const [x, y] = place(pt, 50, [9, 3]);
  assert.ok(x >= landscape.left && x + 50 < pt[0]);
  const second = place(pt, 50, [9, 3]);
  assert.ok(Math.abs(x - second[0]) >= 50 || Math.abs(y - second[1]) >= 12);
  assert.equal(place(pt, 400), null);
  const crowded = Array.from({ length: 10 }, (_, i) => [450 + i * 10, 130]);
  const focus = makeLabelPlacer(landscape, crowded)(pt, 116, [14, -14], true);
  assert.ok(focus[0] >= landscape.left && focus[0] + 116 <= landscape.left + landscape.width);
});

test("a crowded hub can use a leader, without covering controls, dots or another label", () => {
  const frame = { left: 0, width: 180, height: 100 };
  const center = [86, 45];
  const place = makeLabelPlacer(frame, [center], [[40, 0, 130, 100]]);
  assert.equal(place(center, 24), null);
  const offsets = [[-74, 4], [50, 4]];
  assert.deepEqual(place(center, 24, [8, 3], false, offsets), [12, 49]);
  assert.deepEqual(place(center, 24, [8, 3], false, offsets), [136, 49]);
  assert.equal(place(center, 24, [8, 3], false, offsets), null);
  assert.deepEqual(center, [86, 45]);
});

test("a direct hit on Tianjin beats a nearby label, with touch tolerance only on empty space", () => {
  const nodes = [{ d: "天津", destPt: [50, 20] }, { d: "石家庄", destPt: [20, 24] }];
  const labels = [{ d: "石家庄", box: { x0: 26, x1: 54, y0: 14, y1: 30 } }];
  assert.equal(pickArrival(nodes, labels, 50, 20, true), "天津");
  assert.equal(pickArrival(nodes, labels, 41, 20), "石家庄");
  assert.equal(pickArrival(nodes, labels, 67, 20, true), "天津");
  assert.equal(pickArrival(nodes, labels, 67, 20), null);
  assert.equal(pickArrival(nodes, labels, 15, 10, true), "石家庄");
});

test("the 357 source rows remain in the ledger, including the five inconsistent endpoints", () => {
  const cities = new Map(data.C.map(c => [c.n, c]));
  const flagged = data.L.flatMap((row, i) => hasConsistentEndpoints(row, cities) ? [] : [i + 1]);
  assert.deepEqual(flagged, [75, 132, 144, 251, 321]);
  const m = computeTopologyMetrics(data, 2026);
  assert.equal(m.activeLines.length, 357);
  assert.equal(m.excludedSegments, flagged.length);
  assert.equal(m.totalKm.toFixed(1), "53106.9");
  assert.deepEqual([m.cityCount, m.nodeCount, m.giantSize, m.giantRatio.toFixed(1)], [284, 238, 223, "93.7"]);
  for (const row of flagged) {
    const seg = data.L[row - 1];
    const subset = { C: data.C, L: [seg], SC: [] };
    assert.equal(computeTopologyMetrics(subset, 2026).nodeCount, 0);
    assert.equal(buildRailGraph(subset).adj.get(seg.st)?.length ?? 0, 0);
  }
});

test("the rank denominator counts only hubs with intercity times", () => {
  assert.equal(index.labels.length, 32);
  assert.equal(index.rankCount, 30);
  const [first] = index.ranked;
  assert.deepEqual([first.name, first.rank, first.c4, first.c8], ["郑州市", 1, 15, 28]);
  assert.deepEqual(index.ranked.filter(h => h.rank == null).map(h => h.name), ["海口市", "拉萨市"]);
  const answer = createCuratorResponses(data);
  assert.match(answer("郑州").tag, /#1 OF 30/);
  for (const city of ["海口", "拉萨"]) {
    assert.doesNotMatch(answer(city).tag, /RANK/);
    assert.match(answer(city).body, /缺少跨城记录/);
  }
});

test("all 435 matrix pairs in both directions keep the same duration across guide, map and available arrival links", () => {
  const origins = new Set(["郑州市", "北京市", "上海市", "武汉市", "成都市", "广州市"]);
  let arrival, map;
  const answer = createCuratorResponses(data, {
    focusLivingOrigin: (...args) => { arrival = args; },
    highlightRoute: (route, options) => { map = { route, options }; },
  });
  let checked = 0;
  for (const a of index.summaries) for (const b of a.destinations) {
    arrival = map = undefined;
    const pair = displayCityName(a.name) + " → " + displayCityName(b.name);
    const reply = answer(pair);
    const mins = Math.round(b.hours * 60);
    const time = [mins >= 60 && Math.floor(mins / 60) + " 小时", mins % 60 && mins % 60 + " 分"].filter(Boolean).join(" ");
    assert.equal(reply.title, pair + " · 约 " + time);
    assert.equal(index.matrix[b.idx][a.idx], b.hours);
    for (const action of reply.actions) action.run();
    if (map) {
      assert.deepEqual([map.route.origin, map.route.dest], [a.name, b.name]);
      assert.equal(map.options.label, reply.title);
    } else {
      assert.equal(findShortestRailRoute(graph, a.name, b.name).found, false);
    }
    const expected = origins.has(a.name) && b.hours <= 4 ? [a.name, b.hours, false, b.name] : undefined;
    assert.deepEqual(arrival, expected);
    checked++;
  }
  assert.equal(checked, 870);
});

test("route estimates, unknown links, overlapping names and multilingual queries stay distinct", () => {
  let options;
  const answer = createCuratorResponses(data, { highlightRoute: (_, opts) => { options = opts; } });
  assert.equal(answer("成都到苏州").tag, "区段网络估算");
  assert.equal(answer("常州到南京").tag, "资料覆盖范围");
  assert.match(answer("大连到上海").title, /^大连 → 上海/);
  assert.match(answer("西安到南京").title, /^西安 → 南京/);
  const example = answer("成都到重庆");
  assert.equal(example.title, "成都 → 重庆 · 约 55 分");
  example.actions.forEach(action => action.run());
  try {
    setLang("en");
    assert.match(answer("Shanghai").tag, /HUB DOSSIER/);
    assert.equal(answer("Xi’an to Beijing").title, answer("Xian to Beijing").title);
    assert.match(answer("Changzhou to Nanjing").title, /^Changzhou → Nanjing/);
    assert.equal(options.refresh(), "Chengdu → Chongqing · ~0h 55m");
    setLang("fr");
    assert.match(answer("Pékin à Canton").title, /^Pékin → Canton/);
    assert.equal(options.refresh(), answer("Chengdu à Chongqing").title);
  } finally {
    setLang("zh");
  }
});

test("full-width train numbers, invalid searches and cross-midnight duplicates", () => {
  assert.equal(normalizeTrainCode(" Ｇ １ 次 "), "G1");
  const active = { code: "G1", back: 1 };
  const today = { code: "G1", back: 0 };
  const runs = [active, { code: "G110" }, { code: "D1" }, { code: "G12" }, today];
  assert.equal(suggestTrainRuns(runs, "g1")[0], today);
  assert.equal(suggestTrainRuns(runs, "Ｇ １次", [{ run: active }])[0], active);
  assert.deepEqual(suggestTrainRuns(runs, "g1").map(r => r.code), ["G1", "G12", "G110"]);
  for (const query of ["", "G 1x", "X200", "1"]) assert.deepEqual(suggestTrainRuns(runs, query), []);
});

test("the bundled offline timetable suggests five distinct services for G1", () => {
  const schedule = makeSchedule(load("running-trains.json"));
  const runs = schedule.runs(Date.parse("2026-12-16T00:00:00Z") / 86400000);
  assert.equal(schedule.todayCount, 8399);
  assert.deepEqual(suggestTrainRuns(runs, "g1").map(r => r.code), ["G1", "G10", "G11", "G12", "G13"]);
});

test("a guide query passes a train number and the requested data mode to the existing map", () => {
  const requests = [];
  const answer = createCuratorResponses(data, { openRunningMap: (...args) => requests.push(args) });
  for (const query of ["Ｇ １次", "查询D380晚点", "C6206次列车", "Train G10", "retard G12"]) {
    answer(query).actions[0].run();
  }
  assert.deepEqual(requests, [
    ["plan", "G1"], ["live", "D380"], ["plan", "C6206"], ["plan", "G10"], ["live", "G12"],
  ]);
  assert.match(answer("CR400AF").title, /CR400AF/);
});

// Drive the actual tour controller with a deterministic clock and no browser or media devices.
function tourHarness(t, { reduced = false, autostart = false } = {}) {
  class Control extends EventTarget {
    children = [];
    dataset = {};
    classList = { add() {}, remove() {}, toggle() {} };
    setAttribute(key, value) { this[key] = value; }
    contains(target) { return target === this || this.children.some(el => el.contains(target)); }
    click() { this.dispatchEvent(new Event("click")); }
    append(el) { this.children.push(el); }
  }
  const elements = new Map();
  const get = id => {
    if (!elements.has(id)) elements.set(id, new Control());
    return elements.get(id);
  };
  const motion = Object.assign(new EventTarget(), { matches: reduced });
  const setReduced = matches => {
    motion.matches = matches;
    motion.dispatchEvent(Object.assign(new Event("change"), { matches }));
  };
  globalThis.window = Object.assign(new EventTarget(), {
    location: { search: autostart ? "?mode=exhibition" : "" },
    matchMedia: () => motion,
    scrollTo() {},
  });
  globalThis.document = Object.assign(new EventTarget(), {
    body: new Control(), hidden: false, getElementById: get,
    createElement: () => new Control(), querySelector: () => null,
  });
  t.after(() => { delete globalThis.window; delete globalThis.document; });
  let now = 0;
  t.mock.method(performance, "now", () => now);
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const advance = ms => { now += ms; t.mock.timers.tick(ms); };
  const actions = [];
  const tour = initExhibitionMode({
    scrollToSection: id => actions.push(id),
    startEvolutionTimelapse: resume => actions.push(resume ? "resume" : "play"),
    stopEvolutionTimelapse: () => actions.push("stop"),
    focusLivingOrigin: city => actions.push(city),
  });
  const go = i => get("exhMoveDots").children[i].click();
  const pause = () => get("btnExhPause").click();
  const wheel = () => window.dispatchEvent(new Event("wheel"));
  return { tour, advance, actions, go, pause, wheel, setReduced };
}

test("enabling reduced motion during an exhibition keeps the current cue until explicit play", t => {
  const { tour, advance, actions, pause, setReduced } = tourHarness(t);
  tour.start();
  advance(2500);
  setReduced(true);
  advance(30000);
  setReduced(false);
  advance(30000);
  assert.deepEqual(actions, ["hero"]);
  pause();
  advance(6499);
  assert.deepEqual(actions, ["hero"]);
  advance(1);
  assert.deepEqual(actions, ["hero", "train"]);
  tour.stop();
});

test("manual pause holds the remaining time to the next cue and exit cancels outstanding work", t => {
  const { tour, advance, actions, go, pause } = tourHarness(t);
  tour.start();
  go(2);
  advance(300);
  pause();
  advance(30000);
  assert.deepEqual(actions, ["hero", "evolution"]);
  pause();
  advance(349);
  assert.equal(actions.at(-1), "evolution");
  advance(1);
  assert.equal(actions.at(-1), "play");
  pause();
  assert.equal(actions.at(-1), "stop");
  pause();
  assert.equal(actions.at(-1), "resume");
  go(4);
  advance(499);
  tour.stop();
  advance(30000);
  assert.equal(actions.at(-1), "livingCircle");
  assert.equal(tour.isActive(), false);
});

test("a visitor resets the idle delay, with no restart during presence or a hidden document", t => {
  const { tour, advance, actions, wheel } = tourHarness(t);
  tour.start();
  wheel();
  advance(15000);
  wheel();
  advance(19999);
  assert.deepEqual(actions, ["hero"]);
  advance(1);
  assert.deepEqual(actions, ["hero", "hero"]);
  tour.notifyVisitorPresence(true);
  advance(40000);
  assert.equal(actions.length, 2);
  document.hidden = true;
  document.dispatchEvent(new Event("visibilitychange"));
  tour.notifyVisitorPresence(false);
  advance(30000);
  assert.equal(actions.length, 2);
  document.hidden = false;
  document.dispatchEvent(new Event("visibilitychange"));
  advance(20000);
  assert.deepEqual(actions, ["hero", "hero", "hero"]);
  tour.stop();
});

test("an early interaction cancels queued autostart and reduced motion waits for an explicit play", t => {
  const { tour, advance, actions, wheel, pause } = tourHarness(t, { reduced: true, autostart: true });
  wheel();
  advance(600);
  assert.equal(tour.isActive(), false);
  tour.start();
  advance(60000);
  assert.deepEqual(actions, ["hero"]);
  pause();
  advance(9000);
  assert.deepEqual(actions, ["hero", "train"]);
  tour.stop();
});
