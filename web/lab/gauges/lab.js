// 試作の部屋 04：計器（高度・速さ）
// - 大きな数字：いまの高度と速さ（慣性系の速さ。カードの「速さ」と同じ計算）
// - 1分あたりの変化：1分前の計算値との差
// - 折れ線：いまを真ん中にした1周ぶん（半周前〜半周後）。楕円の軌道ほど大きく上下する
// すべて公開の軌道データ（CelesTrak）からの SGP4 の計算。実測（テレメトリ）は使わない
import { satrecFromOrbit, positionAt, periodMinutes } from "../../js/orbit.js";
import { familyOf } from "../../js/families.js";
import { esc, dateTimeJa } from "../../js/format.js";

const $ = (s) => document.querySelector(s);
const getJson = (p) => fetch(p).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`${p}: ${r.status}`))));
const SAMPLES = 120;
const W = 200, H = 40, PAD = 3;

const index = await getJson("data/craft-index.json");
const craft = (
  await Promise.all(
    index.craft.filter((c) => c.orbit).map(async (c) => {
      const [card, orbit] = await Promise.all([getJson(c.card), getJson(c.orbit).catch(() => null)]);
      return { id: c.id, card, orbit };
    }),
  )
).filter((c) => c.orbit);

for (const c of craft) {
  try {
    c.satrec = satrecFromOrbit(c.orbit);
    c.period = periodMinutes(c.satrec);
  } catch {
    c.satrec = null;
  }
}
const live = craft.filter((c) => c.satrec);

$("#list").innerHTML = live
  .map((c) => {
    const color = familyOf(c.card.class).color;
    const name = esc(c.card.name.ja);
    const cell = (k, label) => `
      <div class="gz-cell">
        <div class="gz-top"><span class="gz-label">${label}</span><span class="gz-delta mono" data-d="${k}">--</span></div>
        <div class="gz-value mono" data-v="${k}">--</div>
        <svg class="gz-spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true" data-s="${k}"></svg>
        <div class="gz-range mono" data-r="${k}"></div>
      </div>`;
    return `
    <section class="gz-card" data-id="${esc(c.id)}" style="--c:${color}" aria-label="${name}の高度と速さ（計算値）">
      <div class="gz-head"><span class="gz-name">${name}</span><span class="gz-sub mono">NORAD ${esc(String(c.orbit.norad_id ?? "--"))} · 1周 ${c.period.toFixed(c.period < 1000 ? 1 : 0)} 分</span></div>
      <div class="gz-row">${cell("alt", "高度")}${cell("spd", "速さ")}</div>
      <p class="gz-foot" data-age></p>
    </section>`;
  })
  .join("");

const fmtSigned = (v, digits) => {
  const s = Math.abs(v).toFixed(digits);
  if (Number(s) === 0) return `±${s}`;
  return `${v > 0 ? "+" : "−"}${s}`;
};

// 1周ぶんの値（いまを真ん中に）。半周ごとに作り直すと重いので、10秒ごとに作り直す
function series(c, now) {
  const half = (c.period * 60000) / 2;
  const alt = [], spd = [];
  for (let i = 0; i <= SAMPLES; i++) {
    const p = positionAt(c.satrec, new Date(now - half + (2 * half * i) / SAMPLES));
    alt.push(p ? p.altKm : NaN);
    spd.push(p ? p.speedKmS : NaN);
  }
  return { alt, spd };
}

function spark(svg, values, nowValue) {
  const ok = values.filter(Number.isFinite);
  if (!ok.length) return { min: NaN, max: NaN };
  let min = Math.min(...ok), max = Math.max(...ok);
  // ほとんど動かない軌道（静止軌道など）でも、線が上下いっぱいに暴れないように幅を少し取る
  const span = Math.max(max - min, Math.abs(max) * 1e-4);
  const mid = (min + max) / 2;
  const lo = mid - span / 2, hi = mid + span / 2;
  const x = (i) => (W * i) / SAMPLES;
  const y = (v) => H - PAD - ((v - lo) / (hi - lo)) * (H - 2 * PAD);
  const pts = values.map((v, i) => (Number.isFinite(v) ? `${x(i).toFixed(1)},${y(v).toFixed(1)}` : null));
  const half = SAMPLES / 2;
  const path = (from, to) => pts.slice(from, to + 1).filter(Boolean).join(" ");
  svg.innerHTML = `
    <line class="mid" x1="${W / 2}" x2="${W / 2}" y1="0" y2="${H}"/>
    <polyline class="line past" points="${path(0, half)}"/>
    <polyline class="line" points="${path(half, SAMPLES)}"/>
    <circle class="dot" cx="${W / 2}" cy="${y(nowValue).toFixed(1)}" r="2.6"/>`;
  return { min, max };
}

let lastSeries = 0;
function tick() {
  const now = Date.now();
  $("#clock").textContent = `観測時刻 ${dateTimeJa(new Date(now))}（計算値）`;
  const rebuild = now - lastSeries > 10000;
  if (rebuild) lastSeries = now;
  for (const c of live) {
    const el = document.querySelector(`.gz-card[data-id="${CSS.escape(c.id)}"]`);
    const p = positionAt(c.satrec, new Date(now));
    const p1 = positionAt(c.satrec, new Date(now - 60000));
    const set = (sel, html) => { const n = el.querySelector(sel); if (n) n.innerHTML = html; };
    if (!p) {
      set('[data-v="alt"]', "計算できません");
      set('[data-v="spd"]', "--");
      continue;
    }
    set('[data-v="alt"]', `${p.altKm.toLocaleString("ja-JP", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}<span class="u">km</span>`);
    set('[data-v="spd"]', `${p.speedKmS.toFixed(3)}<span class="u">km/s</span>`);
    if (p1) {
      const dAlt = p.altKm - p1.altKm;
      const dSpd = (p.speedKmS - p1.speedKmS) * 1000; // m/s
      const da = el.querySelector('[data-d="alt"]');
      const ds = el.querySelector('[data-d="spd"]');
      da.textContent = `${fmtSigned(dAlt, 1)} km / 1分`;
      ds.textContent = `${fmtSigned(dSpd, 1)} m/s / 1分`;
      da.classList.toggle("up", dAlt > 0.05);
      ds.classList.toggle("up", dSpd > 0.05);
    }
    if (rebuild || !c.s) c.s = series(c, now);
    const ra = spark(el.querySelector('[data-s="alt"]'), c.s.alt, p.altKm);
    const rs = spark(el.querySelector('[data-s="spd"]'), c.s.spd, p.speedKmS);
    if (rebuild) {
      const n0 = (v) => v.toLocaleString("ja-JP", { maximumFractionDigits: 0 });
      set('[data-r="alt"]', `<span>低 ${n0(ra.min)}</span><span>高 ${n0(ra.max)}</span>`);
      set('[data-r="spd"]', `<span>遅 ${rs.min.toFixed(2)}</span><span>速 ${rs.max.toFixed(2)}</span>`);
      const ageH = (now - new Date(c.orbit.epoch)) / 3600000;
      set("[data-age]", `軌道データの基準時刻から ${ageH < 48 ? `${ageH.toFixed(0)} 時間` : `${(ageH / 24).toFixed(0)} 日`}（CelesTrak）`);
    }
  }
}
tick();
setInterval(tick, 1000);
