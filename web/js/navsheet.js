// ≡ の行き先シート（2026-12-11 オーナー：① グループ別タイル。右下の SCOPE のランチャーの代わり）
//   ≡ を押すと、下からシートが出て、行き先をグループごとのタイルで並べる。中身（ページ）は変えず、入口だけ
//   1グループに見せるのは max まで。あふれたら最後のタイルを「ほか○件」にして、押すとそのグループだけ広げる
//   （行き先が増えても、はじめに開いたときのシートの高さは変わらない）

const ICONS = {
  earth: '<circle cx="12" cy="12" r="8"/><path d="M4 12h16M12 4c3 3 3 13 0 16M12 4c-3 3-3 13 0 16"/>',
  tonight: '<path d="M15 4a8 8 0 1 0 5 13A7 7 0 0 1 15 4z"/><path d="M6 6l.5 1.5L8 8l-1.5.5L6 10l-.5-1.5L4 8l1.5-.5z"/>',
  launch: '<path d="M12 3c3 3 4 7 3 11h-6C8 10 9 6 12 3z"/><path d="M9 14l-2 4 3-1M15 14l2 4-3-1M12 17v4"/>',
  far: '<circle cx="5" cy="17" r="2"/><circle cx="19" cy="6" r="1.5"/><path d="M7 15.5c3-4 7-7.5 10.5-8.8" stroke-dasharray="2 2.5"/>',
  mmx: '<rect x="9" y="6" width="6" height="6" rx="1"/><path d="M3 9h6M15 9h6M10 12l-3 7M14 12l3 7"/>',
  moon: '<circle cx="12" cy="12" r="8"/><circle cx="9" cy="10" r="1.6"/><circle cx="14.5" cy="14.5" r="1.2"/><circle cx="15" cy="8.5" r=".8"/>',
  tips: '<rect x="5" y="4" width="14" height="16" rx="2"/><path d="M8.5 9h7M8.5 12.5h7M8.5 16h4"/>',
  meteor: '<path d="M4 4l9 9M8 3l7 7M3 8l7 7"/><circle cx="17" cy="17" r="3"/>',
  more: '<circle cx="6" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="18" cy="12" r="1.4"/>',
};
const icon = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${ICONS[k] ?? ICONS.more}</svg>`;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
// 名前の「|」は、タイルで折り返してよい所（<wbr>）
const label = (s) => esc(s).replaceAll("|", "<wbr>");

// 1つのグループのタイルの並び：見せるもの（shown）と、「ほか○件」に畳むもの（rest）
export function splitGroup(items, max = 4) {
  if (items.length <= max) return { shown: items, rest: [] };
  return { shown: items.slice(0, max - 1), rest: items.slice(max - 1) };
}

export function createNavSheet({ dialog, groups, max = 4, onAbout }) {
  const byId = new Map(groups.flatMap((g) => g.items).map((it) => [it.id, it]));
  const visible = (it) => !it.hidden?.();

  function tile(it, rest = "") {
    return `<button type="button" class="ns-tile${it.accent ? " is-accent" : ""}" data-go="${esc(it.id)}"${rest ? ` data-rest="${rest}" hidden` : ""}>
      <span class="ns-ic">${icon(it.icon)}</span><span class="ns-name">${label(it.label)}</span>${it.sub ? `<span class="ns-sub">${esc(it.sub)}</span>` : ""}${it.external ? '<span class="ns-out" aria-hidden="true">›</span>' : ""}</button>`;
  }

  function render() {
    const body = groups
      .map((g) => {
        const items = g.items.filter(visible);
        if (!items.length) return "";
        const { shown, rest } = splitGroup(items, max);
        const more = rest.length
          ? `<button type="button" class="ns-tile ns-more" data-expand="${g.id}"><span class="ns-ic">${icon("more")}</span><span class="ns-name">ほか${rest.length}件</span></button>${rest.map((it) => tile(it, g.id)).join("")}`
          : "";
        return `<section class="ns-group" aria-labelledby="ns-g-${g.id}">
          <h3 id="ns-g-${g.id}" class="ns-gtitle"><span class="mono">${esc(g.code)}</span>${esc(g.title)}</h3>
          <div class="ns-grid">${shown.map((it) => tile(it)).join("")}${more}</div></section>`;
      })
      .join("");
    dialog.innerHTML = `<div class="ns-inner">
      <div class="ns-head"><span class="ns-grab" aria-hidden="true"></span><h2 class="ns-title mono">GO TO</h2><span class="ns-title-ja">行き先</span>
        <button type="button" class="close mono" data-close aria-label="閉じる">×</button></div>
      <div class="ns-body">${body}</div>
      <div class="ns-foot"><button type="button" class="linklike" data-about>このアプリについて</button><span class="k">※非公式ファンメイド作品です</span></div>
    </div>`;
  }

  dialog.addEventListener("click", (e) => {
    if (e.target === dialog || e.target.closest("[data-close]")) return dialog.close();
    const go = e.target.closest("[data-go]");
    if (go) {
      const it = byId.get(go.dataset.go);
      dialog.close();
      return it?.action?.();
    }
    if (e.target.closest("[data-about]")) {
      dialog.close();
      return onAbout?.();
    }
    const ex = e.target.closest("[data-expand]");
    if (ex) {
      const rest = [...dialog.querySelectorAll(`[data-rest="${ex.dataset.expand}"]`)];
      for (const el of rest) el.hidden = false;
      ex.remove();
      rest[0]?.focus(); // 広げたあと、指とフォーカスを最初の1つへ
    }
  });

  return {
    open() {
      render(); // MMX のように出たり消えたりする行き先があるので、開くたびに作る
      dialog.showModal();
    },
  };
}
