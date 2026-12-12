import { test } from "node:test";
import assert from "node:assert/strict";
import { splitGroup } from "../web/js/navsheet.js";

test("行き先シート：4つまではそのまま並べる", () => {
  assert.deepEqual(splitGroup([1, 2, 3], 4), { shown: [1, 2, 3], rest: [] });
  assert.deepEqual(splitGroup([1, 2, 3, 4], 4), { shown: [1, 2, 3, 4], rest: [] });
});

test("行き先シート：あふれたら3つ＋「ほか○件」（1行の高さのまま）", () => {
  const { shown, rest } = splitGroup([1, 2, 3, 4, 5, 6], 4);
  assert.deepEqual(shown, [1, 2, 3]);
  assert.deepEqual(rest, [4, 5, 6]);
});
