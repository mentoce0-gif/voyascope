import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/lab-worker.js";
import { handleContact } from "../src/contact.js";

const ASSETS = { fetch: async (req) => new Response(`asset:${new URL(req.url).pathname}`) };
const sent = [];
const EMAIL = { send: async (m) => (sent.push(m), { messageId: "x" }) };
const READY = { ASSETS, EMAIL, CONTACT_TO: "owner@example.com", CONTACT_FROM: "contact@voyascope.org", TURNSTILE_SITEKEY: "site-key", TURNSTILE_SECRET: "secret" };
const pass = async () => new Response(JSON.stringify({ success: true }));
const failTs = async () => new Response(JSON.stringify({ success: false }));

const form = (over = {}) => {
  const f = new FormData();
  const base = { org: "〇〇高校 天文部", name: "山田", role: "teacher", pref: "新潟県", email: "t@example.jp", message: "相談です\n2行目", agree: "yes", "cf-turnstile-response": "tok" };
  for (const [k, v] of Object.entries({ ...base, ...over })) if (v !== undefined) f.append(k, v);
  return f;
};
const post = (f, env = READY, fetchImpl = pass, headers = { origin: "https://voyascope.org" }) =>
  handleContact(new Request("https://voyascope.org/api/contact", { method: "POST", body: f, headers }), env, fetchImpl);

test("設定がそろうまでは準備中（GET は ready:false、POST は 503）", async () => {
  const g = await worker.fetch(new Request("https://voyascope.org/api/contact"), { ASSETS });
  assert.deepEqual(await g.json(), { ready: false });
  assert.equal((await post(form(), { ASSETS })).status, 503);
});

test("そろえば GET でサイトキーだけを返す（届け先・秘密の鍵は返さない）", async () => {
  const g = await (await handleContact(new Request("https://voyascope.org/api/contact"), READY)).text();
  assert.deepEqual(JSON.parse(g), { ready: true, sitekey: "site-key" });
  assert.doesNotMatch(g, /owner@|secret/);
});

test("正しく送れば、作者にメールが1通届く（返信先は相談した人）", async () => {
  sent.length = 0;
  const res = await post(form());
  assert.equal(res.status, 200);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, "owner@example.com");
  assert.equal(sent[0].replyTo, "t@example.jp");
  assert.match(sent[0].subject, /〇〇高校 天文部/);
  assert.match(sent[0].text, /顧問の先生・教員/);
  assert.match(sent[0].text, /相談です\n2行目/);
});

test("件名に改行を入れても見出しは増えない", async () => {
  sent.length = 0;
  await post(form({ org: "A\r\nBcc: x@example.com" }));
  assert.doesNotMatch(sent[0].subject, /[\r\n]/);
});

test("入力のまちがいは 400 と欄の名前", async () => {
  for (const [over, field] of [
    [{ org: "" }, "org"], [{ role: "boss" }, "role"], [{ pref: "火星" }, "pref"],
    [{ email: "no-at" }, "email"], [{ message: "x".repeat(2001) }, "message"], [{ agree: undefined }, "agree"],
  ]) {
    const res = await post(form(over));
    assert.equal(res.status, 400, field);
    assert.equal((await res.json()).error, field);
  }
});

test("Turnstile が通らなければ送らない", async () => {
  sent.length = 0;
  assert.equal((await post(form(), READY, failTs)).status, 403);
  assert.equal((await post(form({ "cf-turnstile-response": undefined }))).status, 403);
  assert.equal(sent.length, 0);
});

test("見えない欄に入力があれば、成功のふりをして捨てる", async () => {
  sent.length = 0;
  assert.equal((await post(form({ website: "http://spam" }))).status, 200);
  assert.equal(sent.length, 0);
});

test("ほかのサイトからの送信は 403", async () => {
  assert.equal((await post(form(), READY, pass, { origin: "https://evil.example" })).status, 403);
});

test("送信に失敗したら 502（内容はログに出さない）", async () => {
  const env = { ...READY, EMAIL: { send: async () => { throw Object.assign(new Error("x"), { code: "E_DELIVERY_FAILED" }); } } };
  assert.equal((await post(form(), env)).status, 502);
});
