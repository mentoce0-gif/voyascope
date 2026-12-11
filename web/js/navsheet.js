// ≡ の行き先シート（試作・2026-12-11。マージ前に案を1つにしぼる）
//   ≡ を押すと、下からシートが出て、行き先をグループごとに並べる。中身（ページ）は変えず、入口だけ
//   案は URL の ?nav= で切り替える（比べるため。採る案が決まったら、ほかの案のコードは消す）
//     tiles：① グループ別タイル（1グループに見せるのは max まで。あふれたら「ほか○件」で広げる）
//     tabs ：② タブ切り替え（グループをタブに。中は行の一覧）
//     top4 ：③ よく使う4つ＋すべて（4つは固定。端末に使った記録は残さない）
//   ?navdemo=more は、行き先が増えたときの見え方を確かめる見本（「（例）」の行き先を足す）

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
  demo: '<rect x="5" y="5" width="14" height="14" rx="3" stroke-dasharray="3 2.5"/>',
};
const icon = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${ICONS[k] ?? ICONS.demo}</svg>`;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
// 名前の「|」は、タイルで折り返してよい所（<wbr>）。行・チップでは消す。aria-label も「|」なし
const label = (s) => esc(s).replaceAll("|", "<wbr>");
const plain = (s) => esc(String(s).replaceAll("|", ""));

export function createNavSheet({ dialog, groups, top = [], variant = "tiles", max = 4, onAbout }) {
  const all = groups.flatMap((g) => g.items.map((it) => ({ ...it, group: g.id })));
  const byId = new Map(all.map((it) => [it.id, it]));
  const visible = (it) => !it.hidden?.();

  function tile(it, cls = "ns-tile") {
    return `<button type="button" class="${cls}${it.accent ? " is-accent" : ""}${it.demo ? " is-demo" : ""}" data-go="${esc(it.id)}">
      <span class="ns-ic">${icon(it.icon)}</span><span class="ns-name">${label(it.label)}</span>${it.sub ? `<span class="ns-sub">${esc(it.sub)}</span>` : ""}${it.external ? '<span class="ns-out" aria-hidden="true">›</span>' : ""}</button>`;
  }
  function row(it) {
    return tile(it, "ns-row");
  }

  function renderTiles() {
    return groups
      .map((g) => {
        const items = g.items.filter(visible);
        if (!items.length) return "";
        const over = items.length > max;
        const shown = over ? items.slice(0, max - 1) : items;
        const rest = over ? items.slice(max - 1) : [];
        return `<section class="ns-group" aria-labelledby="ns-g-${g.id}">
          <h3 id="ns-g-${g.id}" class="ns-gtitle"><span class="mono">${esc(g.code)}</span>${esc(g.title)}</h3>
          <div class="ns-grid">${shown.map((it) => tile(it)).join("")}${
            over ? `<button type="button" class="ns-tile ns-more" data-expand="${g.id}" aria-expanded="false"><span class="ns-ic">${icon("more")}</span><span class="ns-name">ほか${rest.length}件</span></button>${rest.map((it) => tile(it).replace('class="ns-tile', 'hidden data-rest="' + g.id + '" class="ns-tile')).join("")}` : ""
          }</div></section>`;
      })
      .join("");
  }

  function renderTabs() {
    const gs = groups.filter((g) => g.items.some(visible));
    return `<div class="ns-tabs" role="tablist" aria-label="行き先のグループ">${gs
      .map((g, i) => `<button type="button" role="tab" id="ns-t-${g.id}" aria-controls="ns-p-${g.id}" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}">${esc(g.title)}<span class="ns-count mono">${g.items.filter(visible).length}</span></button>`)
      .join("")}</div>${gs
      .map((g, i) => `<div class="ns-panel" role="tabpanel" id="ns-p-${g.id}" aria-labelledby="ns-t-${g.id}"${i === 0 ? "" : " hidden"}>${g.items.filter(visible).map(row).join("")}</div>`)
      .join("")}`;
  }

  function renderTop4() {
    const picks = top.map((id) => byId.get(id)).filter((it) => it && visible(it)).slice(0, 4);
    return `<div class="ns-grid ns-big">${picks.map((it) => tile(it)).join("")}</div>
      <button type="button" class="ns-all" data-all aria-expanded="false"><span>すべての行き先</span><span class="ns-count mono">${all.filter(visible).length}</span><span class="ns-chev" aria-hidden="true">›</span></button>
      <div class="ns-alllist" hidden>${groups
        .map((g) => {
          const items = g.items.filter(visible);
          return items.length ? `<h3 class="ns-gtitle"><span class="mono">${esc(g.code)}</span>${esc(g.title)}</h3><div class="ns-chips">${items.map((it) => `<button type="button" class="ns-chip${it.demo ? " is-demo" : ""}" data-go="${esc(it.id)}">${plain(it.label)}</button>`).join("")}</div>` : "";
        })
        .join("")}</div>`;
  }

  function render() {
    const body = variant === "tabs" ? renderTabs() : variant === "top4" ? renderTop4() : renderTiles();
    dialog.className = `navsheet ns-${variant}`;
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
      for (const el of dialog.querySelectorAll(`[data-rest="${ex.dataset.expand}"]`)) el.hidden = false;
      ex.remove();
      return;
    }
    const allBtn = e.target.closest("[data-all]");
    if (allBtn) {
      const open = allBtn.getAttribute("aria-expanded") !== "true";
      allBtn.setAttribute("aria-expanded", String(open));
      dialog.querySelector(".ns-alllist").hidden = !open;
      return;
    }
    const tab = e.target.closest('[role="tab"]');
    if (tab) selectTab(tab);
  });
  dialog.addEventListener("keydown", (e) => {
    const tab = e.target.closest?.('[role="tab"]');
    if (!tab || !["ArrowLeft", "ArrowRight"].includes(e.key)) return;
    const tabs = [...dialog.querySelectorAll('[role="tab"]')];
    const i = (tabs.indexOf(tab) + (e.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
    selectTab(tabs[i]);
    tabs[i].focus();
  });
  function selectTab(tab) {
    for (const t of dialog.querySelectorAll('[role="tab"]')) {
      const on = t === tab;
      t.setAttribute("aria-selected", String(on));
      t.tabIndex = on ? 0 : -1;
      dialog.querySelector("#" + t.getAttribute("aria-controls")).hidden = !on;
    }
  }

  return {
    open() {
      render(); // MMX のように出たり消えたりする行き先があるので、開くたびに作る
      dialog.showModal();
    },
  };
}
