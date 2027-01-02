import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { PLANETS, helioAU, orbitAU, mmxTrack, placeProbe, project, NEPTUNE_KM } from "../web/lab/solar-map/place.js";

const read = (p) => JSON.parse(readFileSync(new URL(`../web/${p}`, import.meta.url)));
const { probes } = read("data/probes.json");
const { events } = read("data/events.json");
const route = read("mmx/now/route.json");
const launch = events.find((e) => e.id === "mmx-launch");
const day = (n) => new Date(Date.parse(route.launch) + n * 86400000);
const len = (v) => Math.hypot(...v);
const card = (id) => probes.find((p) => p.id === id);

test("太陽系の地図：惑星の位置（春分の日の地球は、太陽から見て黄経180度）", () => {
  const [x, y] = helioAU("Earth", new Date("2027-03-20T20:25:00Z"));
  const lon = (Math.atan2(y, x) * 180) / Math.PI;
  assert.ok(Math.abs(Math.abs(lon) - 180) < 0.6, String(lon)); // 歳差のぶん（J2000）だけずれる
});

test("太陽系の地図：軌道の線は、1周してもとの場所に戻る", () => {
  for (const p of PLANETS) {
    const o = orbitAU(p, day(0), 120);
    const gap = len(o[0].map((v, i) => v - o.at(-1)[i])), step = len(o[1].map((v, i) => v - o[0][i]));
    assert.ok(gap < step * 2, `${p.ja}：${gap}`);
  }
});

test("太陽系の地図：MMX は打ち上げ済みで、着く日（仮）の前だけ、計画の軌道の上に描く", () => {
  const t = mmxTrack(route, launch, day(75));
  assert.ok(len(t.pos) > 0.95 && len(t.pos) < 1.7);
  assert.deepEqual(t.past.at(-1), t.next[0]);
  assert.equal(mmxTrack(route, launch, day(route.tof + 1)), null);
  assert.equal(mmxTrack(route, { ...launch, status: { value: "scheduled" } }, day(75)), null);
});

test("太陽系の地図：方角のデータがない探査機は、地図に置かない（推測しない）", () => {
  const ctx = { events, dist: { km: 1e8 }, mmx: null };
  assert.equal(placeProbe(card("hayabusa2"), ctx).kind, "unknown");
  assert.equal(placeProbe(card("parker-solar-probe"), ctx).kind, "unknown");
  assert.equal(placeProbe(card("mmx"), ctx).kind, "unknown");
  assert.equal(placeProbe(card("voyager-1"), { ...ctx, dist: { km: NEPTUNE_KM * 5 } }).kind, "beyond");
  assert.equal(placeProbe(card("voyager-1"), { ...ctx, dist: null }).kind, "unknown"); // 表が古くて距離が出せないとき
  assert.deepEqual(placeProbe(card("juno"), ctx), { kind: "at", body: "Jupiter" });
  assert.deepEqual(placeProbe(card("bepicolombo"), ctx), { kind: "at", body: "Mercury" });
});

test("太陽系の地図：どちらの縮め方でも、向きは変わらない", () => {
  for (const k of [0, 0.5, 1]) {
    const [x, y] = project([3, 4], k);
    assert.ok(Math.abs(Math.atan2(-y, x) - Math.atan2(4, 3)) < 1e-9);
  }
});

test("太陽系の地図：探査機の絵が全部ある", () => {
  for (const p of probes) {
    const f = p.id.startsWith("voyager") ? "voyager" : p.id;
    assert.ok(existsSync(new URL(`../web/lab/solar-map/craft/${f}.webp`, import.meta.url)), p.id);
  }
});
