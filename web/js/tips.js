// SpaceTips の帯（M13、2026-10-30 オーナー：A＋C 案）：地球の画面の下に、最近の出来事・近い予定を流し、
// 押すと「一言でわかる」ページ（5つの問い）を開く。流星群は出現期間のあいだだけ出し、空を見る（SKY OBSERVER）を開く（2026-12-13 オーナー）。
// 材料は data/tips.json（build-summaries.mjs が curation/ から作る）
// 文はカードの出来事の名前と日付だけから作る（新しい事実は書かない）

const DAY = 86400000;
const JST = 9 * 3600000;
export const PAST_DAYS = 30; // 済んだ出来事を出す期間
export const NEXT_DAYS = 60; // これからの予定を出す期間

// 日本時間の「その日の0時」（ミリ秒）
const jstMidnight = (t) => Math.floor((t + JST) / DAY) * DAY - JST;

// tips.json の when（at / date / from。month だけのものは日数を数えない）を、日本時間の日付の0時に
export function whenDay(w) {
  const iso = w?.at ?? (w?.date ?? w?.from ? `${w.date ?? w.from}T00:00:00+09:00` : null);
  if (!iso) return null;
  const t = Date.parse(iso);
  return Number.isNaN(t) ? null : jstMidnight(t);
}

// 済んだ出来事の文。名前が文の形（「…1光日に」「…入る」）なら「〇〇（N日前）」、名詞（「MMX の打ち上げ」）なら「〇〇から N日」
const SENTENCE_END = /[にへるただ]$/;
export const pastText = (title, days) => (SENTENCE_END.test(title) ? `${title}（${days}日前）` : `${title}から${days}日`);

// 帯に出す行。済んだ出来事は「〇〇から N日」、これからは「あと N日：〇〇」。近いものから
// 出す期間（show）があるもの（流星群）は、その期間のあいだだけ。極大の次の日は「きのう：〇〇」
export function tipLines(items, now = Date.now()) {
  const today = jstMidnight(now);
  const out = [];
  for (const it of items ?? []) {
    const day = whenDay(it.when);
    if (day === null) continue;
    const n = Math.round((day - today) / DAY);
    if (it.show) {
      if (it.status === "cancelled" || !(now >= Date.parse(it.show.start) && now < Date.parse(it.show.end))) continue;
      const text = n > 0 ? `あと${n}日：${it.title}` : n === 0 ? `きょう：${it.title}` : n === -1 ? `きのう：${it.title}` : pastText(it.title, -n);
      out.push({ ...it, n, text });
    } else if (it.status === "done" && n <= 0 && -n <= PAST_DAYS) {
      out.push({ ...it, n, text: n === 0 ? `きょう：${it.title}` : pastText(it.title, -n) });
    } else if (it.status !== "done" && it.status !== "cancelled" && n >= 0 && n <= NEXT_DAYS) {
      out.push({ ...it, n, text: n === 0 ? `きょう：${it.title}` : `あと${n}日：${it.title}${it.status === "postponed" ? "（延期）" : ""}` });
    }
  }
  return out.sort((a, b) => Math.abs(a.n) - Math.abs(b.n) || a.n - b.n);
}

// 何もないときの1行（一覧へ）
export const FALLBACK = { text: "ニュースで見た名前を、5つの問いで", name: "SpaceTips", href: "missions/" };

// 帯の2行目（行き先）と、読み上げの行き先。流星群は空を見る（SKY OBSERVER・試験版）、ほかは「一言でわかる」ページ
export function tipGo(t) {
  if (t.name === FALLBACK.name) return { sub: "SpaceTips・一言でわかる一覧", aria: "一言でわかる一覧を開く" };
  if (t.kind === "meteor") return { sub: `${t.name}・空で探す（試験版）`, aria: "空を見る（SKY OBSERVER・試験版）を開く" };
  return { sub: `${t.name}・5つの問いで見る`, aria: `${t.name}の5つの問いを開く` };
}
