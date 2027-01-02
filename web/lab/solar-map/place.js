// 太陽系の地図：どこに何を描くか（計算だけ。画面は map.js）
// 惑星の位置は計算（Astronomy Engine）。探査機は、根拠のある場所にだけ描く。方角の分からないものは、推測で地図に置かず欄外に出す（RULES.md 3）
import { GeoVector, Body, MakeTime, KM_PER_AU } from "../../vendor/astronomy.min.js";
import { statusOf } from "../../js/events.js";
import { mmxPhase, transferProgress } from "../../mmx/now/state.js";

const DAY = 86400000;
const EPS = (23.4392911 * Math.PI) / 180; // 黄道の傾き（J2000）

// period：公転周期（日）。軌道の線を1周ぶん描くためだけに使う
export const PLANETS = [
  { id: "Mercury", ja: "水星", period: 87.969, color: "#b9aea0", r: 5 },
  { id: "Venus", ja: "金星", period: 224.701, color: "#e8cf9a", r: 7 },
  { id: "Earth", ja: "地球", period: 365.256, color: "#5aa9ff", r: 8 },
  { id: "Mars", ja: "火星", period: 686.98, color: "#e0764a", r: 6.5 },
  { id: "Jupiter", ja: "木星", period: 4332.59, color: "#d9b38c", r: 13 },
  { id: "Saturn", ja: "土星", period: 10759.22, color: "#e6d3a3", r: 11, ring: true },
  { id: "Uranus", ja: "天王星", period: 30688.5, color: "#9fe3e6", r: 9 },
  { id: "Neptune", ja: "海王星", period: 60182, color: "#6f8dff", r: 9 },
];
export const NEPTUNE_KM = 30.3 * KM_PER_AU; // これより遠ければ「海王星より遠く」の欄へ

// 太陽から見た位置（黄道の座標、AU）
export function helioAU(id, date) {
  const t = MakeTime(date);
  const s = GeoVector(Body.Sun, t, false);
  const b = id === "Earth" ? { x: 0, y: 0, z: 0 } : GeoVector(Body[id], t, false);
  const x = b.x - s.x, y = b.y - s.y, z = b.z - s.z;
  return [x, y * Math.cos(EPS) + z * Math.sin(EPS), -y * Math.sin(EPS) + z * Math.cos(EPS)];
}

export function orbitAU(planet, date, n = 120) {
  return Array.from({ length: n }, (_, i) => helioAU(planet.id, new Date(date.getTime() + (i / n) * planet.period * DAY)));
}

// MMX：計画の軌道（route.json。到着日は仮）の上の、いまの点と、これまで・これからの道。火星に着く日を過ぎたら null（公式で確かめてから描く）
export function mmxTrack(route, ev, now) {
  const ph = ev ? mmxPhase(ev, now) : null;
  if (!route || ph?.phase !== "flying") return null;
  const f = transferProgress(ph.days, route.tof);
  if (f >= 1) return null;
  const x = f * (route.transfer.length - 1), i = Math.floor(x);
  const a = route.transfer[i], b = route.transfer[i + 1];
  const pos = a.map((v, k) => v + (b[k] - v) * (x - i));
  return { pos, past: [...route.transfer.slice(0, i + 1), pos], next: [pos, ...route.transfer.slice(i + 1)] };
}

// 探査機1機の置き場所：
//   at=惑星のところ／l2=地球の、太陽と反対側（距離は誇張）／track=計画の軌道の上／beyond=海王星より遠く（方角なし）／unknown=方角がまだない
export function placeProbe(card, { events, dist, mmx }) {
  if (card.distance?.method === "planet") return { kind: "at", body: card.distance.body };
  if (card.id === "bepicolombo" && statusOf(events.find((e) => e.id === "bepicolombo-mercury-orbit")) === "done") return { kind: "at", body: "Mercury" };
  if (card.id === "jwst") return { kind: "l2", body: "Earth" };
  if (card.id === "mmx" && mmx) return { kind: "track", pos: mmx.pos };
  if (dist?.km > NEPTUNE_KM) return { kind: "beyond" };
  return { kind: "unknown" };
}

// 表示の縮め方。whole：太陽からの距離の平方根（向きは本当、遠くほど縮む）／inner：本当の比（火星まで）
export const VIEWS = {
  whole: { max: 31, f: (r) => Math.sqrt(r / 31) },
  inner: { max: 1.75, f: (r) => r / 1.75 },
};
// AU → 画面（中心 0,0・半径 1）。k は inner(0)〜whole(1)。上から見て反時計回り
export function project([x, y], k) {
  const r = Math.hypot(x, y);
  if (!r) return [0, 0];
  const s = (VIEWS.inner.f(r) * (1 - k) + VIEWS.whole.f(r) * k) / r;
  return [x * s, -y * s];
}
