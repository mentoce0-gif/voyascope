// 太陽系の地図（試作）：画面
import { PLANETS, helioAU, orbitAU, mmxTrack, placeProbe, project, VIEWS } from "./place.js";
import { probeDistance, kmJa, lightSeconds, lightTimeJa } from "../../js/far/distance.js";
import { horizonsCredit } from "../../js/far/probe-card.js";
import { upcomingEvents, whenText, countdownText } from "../../js/events.js";

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const load = (u) => fetch(u).then((r) => { if (!r.ok) throw new Error(`${u}：${r.status}`); return r.json(); });
const optional = (u) => load(u).catch(() => null); // なくても地図は出せるもの

const now = new Date();
let data;
try {
  const [probes, events, horizons, route, craft] = await Promise.all([
    load("../../data/probes.json"), load("../../data/events.json"),
    optional("../../data/horizons.json"), optional("../../mmx/now/route.json"), optional("../../data/craft-index.json"),
  ]);
  data = { probes: probes.probes, events: events.events, horizons, route, craft: craft?.craft };
} catch (e) {
  $("scale").textContent = "データを読めませんでした。通信を確かめて、開き直してください。";
  throw e;
}

const short = (card) => card.name.ja.replace(/（MMX）/, "").replace("火星衛星探査機", "MMX").replace("ジェイムズ・ウェッブ宇宙望遠鏡", "ウェッブ望遠鏡");
const icon = (id) => `craft/${id.startsWith("voyager") ? "voyager" : id}.webp`;
const mmx = mmxTrack(data.route, data.events.find((e) => e.id === "mmx-launch"), now);
const planets = PLANETS.map((p) => ({ ...p, pos: helioAU(p.id, now), orbit: orbitAU(p, now) }));
const planet = Object.fromEntries(planets.map((p) => [p.id, p]));
const items = data.probes.map((card) => {
  const dist = probeDistance(card, now, data.horizons);
  return { id: card.id, card, dist, name: short(card), place: placeProbe(card, { events: data.events, dist, mmx }) };
});
const next = upcomingEvents(data.events, now).filter((e) => e.kind !== "meteor");

// 小惑星帯（イメージ。火星と木星のあいだの 2.1〜3.3 AU に散らす。毎回同じ並び）
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const belt = Array.from({ length: 420 }, () => { const a = rnd() * 2 * Math.PI, r = 2.1 + 1.2 * (rnd() + rnd()) / 2; return { p: [r * Math.cos(a), r * Math.sin(a)], o: 0.25 + rnd() * 0.5 }; });
const stars = Array.from({ length: 130 }, () => ({ x: rnd(), y: rnd(), r: 0.4 + rnd() * 0.8, o: 0.2 + rnd() * 0.5 }));

// ---------- 地図 ----------
const stage = $("stage"), svg = $("svg"), marks = $("marks");
const labels = [
  ...planets.map((p) => ({ type: "planet", key: p.id, anchor: () => p.pos, gap: p.ring ? p.r * 1.9 : p.r, html: p.ja })),
  ...items.filter((it) => ["at", "l2", "track"].includes(it.place.kind)).map((it) => ({
    type: "craft", key: it.id, item: it, gap: 8,
    l2: it.place.kind === "l2",
    anchor: () => it.place.pos ?? planet[it.place.body].pos,
    html: `<img src="${icon(it.id)}" alt="" width="52" height="52"><span>${esc(it.name)}</span>`,
  })),
];
// 惑星の名前が先。機体は外側から（画面の端に近いほど、置ける場所が少ない）
labels.sort((a, b) => (a.type === "craft") - (b.type === "craft") || Math.hypot(...b.anchor()) - Math.hypot(...a.anchor()));
for (const l of labels) {
  l.el = document.createElement(l.type === "craft" ? "button" : "span");
  l.el.className = `mark ${l.type}`;
  l.el.innerHTML = l.html;
  if (l.item) { l.el.type = "button"; l.el.dataset.id = l.key; l.el.addEventListener("click", () => openCard(l.item)); }
  marks.append(l.el);
}

// L2：地球をはさんで太陽と反対側。本当の比では地球に重なるので、離して描く（ページに「誇張」と書く）
function l2Point([x, y], cx, cy) {
  const d = Math.hypot(x - cx, y - cy), gap = 15;
  return [x + ((x - cx) / d) * gap, y + ((y - cy) / d) * gap];
}

let k = null; // 0=火星まで、1=海王星まで
function draw() {
  const W = stage.clientWidth, H = stage.clientHeight;
  const tilt = Math.min(1, Math.max(0.5, (H - 70) / (W - 30))); // 横長の画面では、斜めから見た形に
  const R = Math.min((W - 30) / 2, (H - 70) / 2 / tilt);
  const cx = W / 2, cy = H / 2 - 4;
  const at = (v) => { const [x, y] = project(v, k); return [cx + x * R, cy + y * R * tilt]; };
  const path = (pts, close) => `M${pts.map((p) => at(p).map((n) => n.toFixed(1)).join(",")).join("L")}${close ? "Z" : ""}`;

  let s = `<defs><radialGradient id="sun"><stop offset="0" stop-color="#fff6d0"/><stop offset=".3" stop-color="#ffcf5a"/><stop offset=".45" stop-color="#ffb547" stop-opacity=".45"/><stop offset="1" stop-color="#ffb547" stop-opacity="0"/></radialGradient><radialGradient id="shade" cx=".35" cy=".3" r=".8"><stop offset=".3" stop-color="#050e1f" stop-opacity="0"/><stop offset="1" stop-color="#050e1f" stop-opacity=".75"/></radialGradient></defs>`;
  for (const t of stars) s += `<circle cx="${(t.x * W).toFixed(1)}" cy="${(t.y * H).toFixed(1)}" r="${t.r.toFixed(1)}" fill="#cfe3ff" opacity="${t.o.toFixed(2)}"/>`;
  for (const p of planets) s += `<path class="orbit" d="${path(p.orbit, true)}"/>`;
  if (k > 0.02) for (const b of belt) { const [x, y] = at(b.p); s += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r=".9" fill="#b7c4cc" opacity="${(b.o * k).toFixed(2)}"/>`; }
  if (mmx) s += `<path class="future" d="${path(mmx.next)}"/><path class="past" d="${path(mmx.past)}"/>`;
  s += `<circle cx="${cx}" cy="${cy}" r="${26 - 6 * k}" fill="url(#sun)"/>`;

  const inside = ([x, y]) => x > 4 && x < W - 4 && y > 4 && y < H - 4;
  const taken = [{ x: cx - 12, y: cy - 12, w: 24, h: 24 }, { x: 0, y: H - 28, w: W, h: 28 }]; // 太陽と、下の説明
  for (const p of planets) {
    const [x, y] = at(p.pos), r = p.r * (W < 600 ? 0.8 : 1) * (k > 0.5 && p.pos[0] ** 2 + p.pos[1] ** 2 < 4 ? 0.7 : 1);
    if (!inside([x, y])) continue;
    if (p.ring) s += `<ellipse cx="${x}" cy="${y}" rx="${r * 1.9}" ry="${r * 0.55}" fill="none" stroke="#cdbb8d" stroke-width="2" transform="rotate(-14 ${x} ${y})"/>`;
    s += `<circle cx="${x}" cy="${y}" r="${r}" fill="${p.color}"/><circle cx="${x}" cy="${y}" r="${r}" fill="url(#shade)"/>`;
    const rx = p.ring ? r * 1.9 : r;
    taken.push({ x: x - rx - 2, y: y - r - 2, w: 2 * rx + 4, h: 2 * r + 4 });
  }
  if (mmx) { const [x, y] = at(mmx.pos); s += `<circle cx="${x}" cy="${y}" r="4.5" fill="#050e1f" stroke="#ffb547" stroke-width="2"/>`; taken.push({ x: x - 6, y: y - 6, w: 12, h: 12 }); }

  // 名前は、ほかと重ならない、いちばん近い場所に置く。離れたら引き出し線でつなぐ
  const l2 = l2Point(at(planet.Earth.pos), cx, cy);
  s += `<circle cx="${l2[0]}" cy="${l2[1]}" r="2.5" fill="#5ef2c2"/>`;
  taken.push({ x: l2[0] - 4, y: l2[1] - 4, w: 8, h: 8 });
  const hit = (a) => taken.some((b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y);
  let leads = "";
  for (const l of labels) {
    const [ax, ay] = l.l2 ? l2 : at(l.anchor());
    l.el.hidden = !inside([ax, ay]);
    if (l.el.hidden) continue;
    const w = l.el.offsetWidth, h = l.el.offsetHeight;
    const out = Math.atan2(ay - cy, ax - cx); // まず太陽と反対の側へ
    let best = null;
    search: for (let d = l.gap + 3; d < Math.max(W, H); d += 7) {
      for (let i = 0; i < 24; i++) {
        const a = out + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * (Math.PI / 12);
        const c = Math.cos(a), q = Math.sin(a);
        const box = { x: ax + c * d + (c - 1) * w / 2, y: ay + q * d + (q - 1) * h / 2, w, h };
        if (box.x < 4 || box.y < 2 || box.x + w > W - 4 || box.y + h > H - 4 || hit(box)) continue;
        best = { box, d }; break search;
      }
    }
    if (!best) { l.el.hidden = true; continue; } // 左の一覧には必ず出ている
    const { box } = best;
    taken.push(box);
    l.el.style.transform = `translate(${box.x.toFixed(1)}px, ${box.y.toFixed(1)}px)`;
    if (l.type === "craft") {
      const ex = Math.min(Math.max(ax, box.x), box.x + w), ey = Math.min(Math.max(ay, box.y), box.y + h);
      leads += `<line class="lead" x1="${ax.toFixed(1)}" y1="${ay.toFixed(1)}" x2="${ex.toFixed(1)}" y2="${ey.toFixed(1)}"/>`;
    }
  }
  svg.innerHTML = s + leads;
}

let raf = 0;
function setView(view, animate = true) {
  const to = view === "whole" ? 1 : 0;
  for (const b of document.querySelectorAll("[data-view]")) b.setAttribute("aria-pressed", String(b.dataset.view === view));
  $("scale").textContent = view === "whole" ? "斜めから見た図。遠いほど、距離を縮めています" : "斜めから見た図。距離の比は本当";
  cancelAnimationFrame(raf);
  if (!animate || k === null || matchMedia("(prefers-reduced-motion: reduce)").matches) { k = to; draw(); return; }
  const from = k, t0 = performance.now();
  const step = (t) => {
    const u = Math.min(1, Math.max(0, (t - t0) / 900));
    k = from + (to - from) * (u * u * (3 - 2 * u));
    draw();
    if (u < 1) raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);
}
for (const b of document.querySelectorAll("[data-view]")) b.addEventListener("click", () => { closeCard(); setView(b.dataset.view); });

// ---------- 一覧 ----------
const distText = (it) => (it.dist ? `${it.dist.approx ? "約 " : ""}${kmJa(it.dist.km)}` : "距離は準備中");
const row = (it, km = false) => `<button type="button" class="row" data-open="${it.id}"><img src="${icon(it.id)}" alt="" width="36" height="36"><span><b>${esc(it.name)}</b>${km ? `<span class="km mono">${distText(it)}</span>` : ""}</span></button>`;
const group = (place, list, extra = "") => (list.length || extra ? `<li><span class="place">${place}</span>${list.map((it) => row(it)).join("")}${extra}</li>` : "");
const at = (body) => items.filter((it) => it.place.kind === "at" && it.place.body === body);
$("here").innerHTML =
  group("水星", at("Mercury")) +
  group("地球のまわり", [], data.craft ? `<a class="row" href="../../">${data.craft.length}機を見る</a>` : "") +
  group("月", [], `<a class="row" href="../../tour/artemis2/#map">降りた場所の地図を見る</a>`) +
  group("地球から約150万 km（L2）", items.filter((it) => it.place.kind === "l2")) +
  group("火星へ向かう途中", items.filter((it) => it.place.kind === "track")) +
  group("火星", at("Mars")) +
  group("木星", at("Jupiter"));
const far = items.filter((it) => it.place.kind === "beyond").sort((a, b) => b.dist.km - a.dist.km);
const unknown = items.filter((it) => it.place.kind === "unknown");
$("beyond").innerHTML = far.map((it) => `<li>${row(it, true)}</li>`).join("");
$("unknown").innerHTML = unknown.map((it) => `<li>${row(it, true)}</li>`).join("");
$("unknown-box").hidden = !unknown.length;
$("events").innerHTML = next.map((e) => `<li><time class="mono">${esc(whenText(e, now))}</time><span>${esc(e.title.ja)}<small>${esc(countdownText(e, now))}</small></span></li>`).join("");
document.querySelector("main").addEventListener("click", (e) => {
  const id = e.target.closest("[data-open]")?.dataset.open;
  if (!id) return;
  openCard(items.find((it) => it.id === id));
  stage.scrollIntoView({ block: "nearest" });
});
$("date").textContent = new Intl.DateTimeFormat("ja-JP", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Tokyo" }).format(now) + " 日本時間";
const got = Object.values(data.horizons?.probes ?? {}).map((p) => p.downloaded).sort().at(-1);
if (got) $("credit").innerHTML = `探査機の距離：${horizonsCredit(got)}`;

// ---------- 1機の説明 ----------
let opener = null;
function openCard(it) {
  const c = it.card, loc = c.location, ev = next.find((e) => c.events?.includes(e.id));
  opener = document.activeElement;
  $("card").innerHTML = `<button type="button" class="close" aria-label="閉じる">×</button><h3>${esc(c.name.ja)}</h3>
    <p>${esc(loc.value)}</p>
    <p class="mono">地球から ${distText(it)}${it.dist ? `<br>光で ${lightTimeJa(lightSeconds(it.dist.km), { approx: it.dist.approx })}` : ""}</p>
    ${ev ? `<p>次：${esc(whenText(ev, now))}　${esc(ev.title.ja)}</p>` : ""}
    <p class="src"><a href="${esc(loc.source)}" target="_blank" rel="noopener">出典</a>（${esc(loc.as_of)} 確認）</p>
    <p><a href="${it.id === "mmx" ? "../../mmx/now/" : `../../missions/${it.id}/`}">${it.id === "mmx" ? "MMX のいまどこを見る" : "5つの問いで見る"}</a></p>`;
  $("card").hidden = false;
  $("card").querySelector(".close").addEventListener("click", closeCard);
  $("card").querySelector(".close").focus({ preventScroll: true });
}
function closeCard() {
  if ($("card").hidden) return;
  $("card").hidden = true;
  opener?.focus({ preventScroll: true });
}
addEventListener("keydown", (e) => { if (e.key === "Escape") closeCard(); });

setView(innerWidth >= 1000 ? "whole" : "inner", false);
new ResizeObserver(() => draw()).observe(stage);
document.fonts?.ready.then(draw);
