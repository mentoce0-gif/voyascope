// GMN 局の立ち上げの相談の受付口（/api/contact。2026-12-18 オーナー：大枠 OK）。
// - 個人のメールアドレスはページにもリポジトリにも書かない。届け先は Worker のシークレット CONTACT_TO
// - 送られた内容は保存しない。メールで作者に届けるだけ（Cloudflare の Email Service の send_email。無料プランでは認証した宛先にだけ届く）
// - スパム対策は Cloudflare Turnstile（サイトキー TURNSTILE_SITEKEY・秘密の鍵 TURNSTILE_SECRET）＋見えない入力欄（ハニーポット）
// - 設定がそろうまでは「準備中」（GET で ready: false を返し、POST は 503）
// 設定のしかたは docs/tasks/021-gmn-guide.md

export const ROLES = { teacher: "顧問の先生・教員", staff: "施設・学校の職員", individual: "個人", other: "その他" };
export const PREFS = [
  "北海道", "青森県", "岩手県", "宮城県", "秋田県", "山形県", "福島県", "茨城県", "栃木県", "群馬県", "埼玉県", "千葉県", "東京都", "神奈川県",
  "新潟県", "富山県", "石川県", "福井県", "山梨県", "長野県", "岐阜県", "静岡県", "愛知県", "三重県", "滋賀県", "京都府", "大阪府", "兵庫県",
  "奈良県", "和歌山県", "鳥取県", "島根県", "岡山県", "広島県", "山口県", "徳島県", "香川県", "愛媛県", "高知県", "福岡県", "佐賀県", "長崎県",
  "熊本県", "大分県", "宮崎県", "鹿児島県", "沖縄県", "日本国外",
];
const MAX = { org: 100, name: 60, email: 254, message: 2000 };
const VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

const json = (status, body) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex" },
  });

export const isReady = (env) => Boolean(env.EMAIL && env.CONTACT_TO && env.CONTACT_FROM && env.TURNSTILE_SITEKEY && env.TURNSTILE_SECRET);

// 1行の欄：改行・制御文字を空白に（メールの件名に入れても見出しが増えないように）
const oneLine = (s) => String(s ?? "").replace(/[\u0000-\u001f\u007f]+/g, " ").trim();
const multiLine = (s) => String(s ?? "").replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "").trim();
const EMAIL_RE = /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[^\s@<>()",;:]+$/;

// 入力を確かめる。よければ { value }、だめなら { error: 欄の名前 }
export function checkForm(form) {
  const v = {
    org: oneLine(form.get("org")),
    name: oneLine(form.get("name")),
    role: oneLine(form.get("role")),
    pref: oneLine(form.get("pref")),
    email: oneLine(form.get("email")),
    message: multiLine(form.get("message")),
  };
  if (!v.org || v.org.length > MAX.org) return { error: "org" };
  if (!v.name || v.name.length > MAX.name) return { error: "name" };
  if (!Object.hasOwn(ROLES, v.role)) return { error: "role" };
  if (!PREFS.includes(v.pref)) return { error: "pref" };
  if (v.email.length > MAX.email || !EMAIL_RE.test(v.email)) return { error: "email" };
  if (!v.message || v.message.length > MAX.message) return { error: "message" };
  if (form.get("agree") !== "yes") return { error: "agree" };
  return { value: v };
}

export function mailOf(v) {
  return {
    subject: `[VOYASCOPE] GMN 局の相談：${v.org}`.slice(0, 150),
    text: [
      "VOYASCOPE の「流星カメラで、世界の観測網に入ろう」のフォームから届きました。",
      "",
      `学校名・団体名：${v.org}`,
      `担当者名：${v.name}`,
      `立場：${ROLES[v.role]}`,
      `都道府県：${v.pref}`,
      `メール：${v.email}`,
      "",
      "相談内容：",
      v.message,
      "",
      "（このメールに返信すると、上のメールアドレスに届きます。フォームの内容はサイトには保存していません）",
    ].join("\n"),
  };
}

export async function handleContact(request, env, fetchImpl = fetch) {
  const url = new URL(request.url);
  if (request.method === "GET") {
    return json(200, isReady(env) ? { ready: true, sitekey: env.TURNSTILE_SITEKEY } : { ready: false });
  }
  if (request.method !== "POST") return json(405, { ok: false, error: "method" });
  if (!isReady(env)) return json(503, { ok: false, error: "not_ready" });
  // ほかのサイトから送らせない
  const origin = request.headers.get("origin");
  if (origin && origin !== url.origin) return json(403, { ok: false, error: "origin" });
  if (Number(request.headers.get("content-length") ?? 0) > 20000) return json(413, { ok: false, error: "too_large" });

  let form;
  try {
    form = await request.formData();
  } catch {
    return json(400, { ok: false, error: "form" });
  }
  // 見えない欄に何か入っていたら機械とみなす（成功のふりをして捨てる）
  if (oneLine(form.get("website"))) return json(200, { ok: true });

  const { value, error } = checkForm(form);
  if (error) return json(400, { ok: false, error });

  const token = String(form.get("cf-turnstile-response") ?? "");
  if (!token) return json(403, { ok: false, error: "turnstile" });
  const body = new FormData();
  body.append("secret", env.TURNSTILE_SECRET);
  body.append("response", token);
  const ip = request.headers.get("cf-connecting-ip");
  if (ip) body.append("remoteip", ip);
  let verdict;
  try {
    verdict = await (await fetchImpl(VERIFY_URL, { method: "POST", body })).json();
  } catch {
    return json(502, { ok: false, error: "turnstile_unreachable" });
  }
  if (!verdict?.success) return json(403, { ok: false, error: "turnstile" });

  const mail = mailOf(value);
  try {
    await env.EMAIL.send({ to: env.CONTACT_TO, from: env.CONTACT_FROM, replyTo: value.email, subject: mail.subject, text: mail.text });
  } catch (e) {
    console.log("contact: send failed", e?.code ?? e?.name); // 中身（個人情報）はログに出さない
    return json(502, { ok: false, error: "send" });
  }
  return json(200, { ok: true });
}
