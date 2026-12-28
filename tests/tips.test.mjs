import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { tipLines, tipGo, FALLBACK } from "../web/js/tips.js";

// 機体のこれからの予定は、カードが済み・変更になっても確かめられるように、2026-12-13 のときの形で固定する
const PLAN = { id: "bepicolombo-mosif-separation", card: "bepicolombo", name: "ベピコロンボ（みお）", title: "「みお」の日よけ（MOSIF）の切り離し", when: { date: "2026-12-16" }, status: "scheduled", href: "missions/bepicolombo/" };
const live = JSON.parse(readFileSync("web/data/tips.json", "utf8")).items;
const tips = [...live.filter((t) => t.id !== PLAN.id), PLAN];
const at = (s) => tipLines(tips, Date.parse(s));
const gem = (s) => at(s).find((t) => t.id === "geminids-2026");

test("流星群：出現期間のはじめ（日本時間 12/4）から、極大の次の日（12/15）の終わりまでだけ帯に出る", () => {
  assert.equal(gem("2026-12-03T23:59:00+09:00"), undefined);
  assert.equal(gem("2026-12-04T00:00:00+09:00")?.text, "あと10日：ふたご座流星群の極大");
  assert.equal(gem("2026-12-13T10:00:00+09:00")?.text, "あと1日：ふたご座流星群の極大");
  assert.equal(gem("2026-12-14T22:30:00+09:00")?.text, "きょう：ふたご座流星群の極大");
  assert.equal(gem("2026-12-15T01:00:00+09:00")?.text, "きのう：ふたご座流星群の極大");
  assert.equal(gem("2026-12-15T23:59:00+09:00")?.text, "きのう：ふたご座流星群の極大");
  assert.equal(gem("2026-12-16T00:00:00+09:00"), undefined);
});

test("流星群：押すと空を見る（SKY OBSERVER）をその流星群で開く。2行目は行き先", () => {
  const t = gem("2026-12-13T10:00:00+09:00");
  assert.equal(t.href, "sky/?s=meteor&m=geminids-2026");
  assert.deepEqual(tipGo(t), { sub: "流星群・空で探す（試験版）", aria: "空を見る（SKY OBSERVER・試験版）を開く" });
});

test("流星群：極大が近い日は、近い順で先頭に来る。帯は4行まで（main.js）", () => {
  const lines = at("2026-12-13T10:00:00+09:00");
  assert.equal(lines[0].id, "geminids-2026");
  assert.ok(lines.slice(0, 4).some((t) => t.id === "bepicolombo-mosif-separation"));
});

test("機体の出来事はこれまでどおり：「一言でわかる」ページへ。中止の流星群は出さない", () => {
  const mio = at("2026-12-13T10:00:00+09:00").find((t) => t.id === "bepicolombo-mosif-separation");
  assert.equal(mio.text, "あと3日：「みお」の日よけ（MOSIF）の切り離し");
  assert.deepEqual(tipGo(mio), { sub: "ベピコロンボ（みお）・5つの問いで見る", aria: "ベピコロンボ（みお）の5つの問いを開く" });
  assert.equal(tipGo(FALLBACK).sub, "SpaceTips・一言でわかる一覧");
  const cancelled = tips.map((t) => (t.id === "geminids-2026" ? { ...t, status: "cancelled" } : t));
  assert.equal(tipLines(cancelled, Date.parse("2026-12-13T10:00:00+09:00")).find((t) => t.id === "geminids-2026"), undefined);
});

test("日よけ（MOSIF）：切り離せていないので、これからの予定としては出さない（2026-12-28）", () => {
  const t = tipLines(live, Date.parse("2026-12-28T10:00:00+09:00")).find((t) => t.id === "bepicolombo-mosif-separation");
  assert.equal(t.text, "日よけ（MOSIF）が切り離せていないとわかる（10日前）");
});
