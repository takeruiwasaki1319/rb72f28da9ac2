const TYPES = {1:"一人芝居",2:"カメラ目線",3:"二人芝居",4:"オムニバス",5:"演じ分け"};
const ORDER = [4,1,2,3,5];
const STATUSES = ["修正前","いわさき修正済み","しむら修正済み","撮影済み"];
const stClass = st => "st" + Math.max(0, STATUSES.indexOf(st));
const API = (window.REEL_CONFIG && window.REEL_CONFIG.api) || "";
let DATA = [], filterType = 0, filterStatus = "", filterHeart = false, query = "", editing = null, pending = false, online = false;
const app = document.getElementById("app"), statusEl = document.getElementById("status");
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const hl = s => { const e = esc(s); if (!query) return e; const q = esc(query).replace(/[.*+?^${}()|[\]\\]/g,"\\$&"); return e.replace(new RegExp(q,"g"), m => `<mark>${m}</mark>`); };
const plain = t => t.lines.map(l => (l.s ? l.s + "：" : "") + l.t).join("\n");
const matches = (th, t) => !query || th.theme.includes(query) || t.title.includes(query) || plain(t).includes(query);
const setStatus = (msg, warn) => { statusEl.textContent = msg; statusEl.classList.toggle("warn", !!warn); };
const fmt = iso => { if (!iso) return ""; const d = new Date(iso); if (isNaN(d)) return ""; return `${d.getMonth()+1}/${d.getDate()} ${String(d.getHours()).padStart(2,"0")}:${String(d.getMinutes()).padStart(2,"0")}`; };
const store = {
  get(k){ try { return localStorage.getItem(k) || ""; } catch(e) { return ""; } },
  set(k, v){ try { localStorage.setItem(k, v); } catch(e) {} },
  del(k){ try { localStorage.removeItem(k); } catch(e) {} }
};

function group(rows){
  const map = new Map();
  rows.forEach(d => {
    if (!d || !d.themeId) return;
    if (!map.has(d.themeId)) map.set(d.themeId, { id: d.themeId, no: d.themeNo, theme: d.theme, types: [] });
    map.get(d.themeId).types.push({ key: d.key, n: d.n, title: d.title || "", lines: Array.isArray(d.lines) ? d.lines : [], updatedAt: d.updatedAt, updatedBy: d.updatedBy, status: STATUSES.includes(d.status) ? d.status : "修正前", statusBy: d.statusBy || "", statusAt: d.statusAt || "", heart: !!d.heart, heartBy: d.heartBy || "" });
  });
  const out = [...map.values()].sort((a, b) => a.no - b.no);
  out.forEach(th => th.types.sort((a, b) => ORDER.indexOf(a.n) - ORDER.indexOf(b.n)));
  return out;
}

function renderHome(){
  const typeChips = [0,...ORDER].map(n => `<button class="chip" type="button" data-type="${n}" aria-pressed="${filterType===n}">${n? "型"+n+" "+TYPES[n] : "すべて"}</button>`).join("");
  const all = DATA.flatMap(th => th.types);
  const heartChip = `<button class="chip hchip" type="button" aria-pressed="${filterHeart}">❤️ <span class="cnt">${all.filter(t => t.heart).length}</span></button>`;
  const stChips = heartChip + ["", ...STATUSES].map(st => `<button class="chip schip" type="button" data-st="${esc(st)}" aria-pressed="${filterStatus===st}">${st || "全ステータス"} <span class="cnt">${st ? all.filter(t => t.status===st).length : all.length}</span></button>`).join("");
  let html = `<div class="bar"><input id="q" class="search" type="search" placeholder="テーマ・セリフで探す" value="${esc(query)}" aria-label="テーマ・セリフで探す"><div class="chips" role="group" aria-label="型で絞る">${typeChips}</div><div class="chips" role="group" aria-label="ステータスで絞る">${stChips}</div></div><div class="list">`;
  let count = 0;
  DATA.forEach((th, i) => {
    const ts = th.types.filter(t => (!filterType || t.n===filterType) && (!filterStatus || t.status===filterStatus) && (!filterHeart || t.heart) && matches(th, t));
    if (!ts.length) return;
    count++;
    html += `<a class="tcard" href="#${esc(th.id)}"><h2><span class="no">${String(i+1).padStart(2,"0")}</span>${hl(th.theme)}</h2>` +
      ts.map(t => `<div class="tline"><span><span class="badge b${t.n}">型${t.n} ${TYPES[t.n]}</span></span><span><span class="stpill ${stClass(t.status)}">${esc(t.status)}</span>${t.heart ? '<span class="hmark" aria-label="ハートつき">❤️</span>' : ""}${hl(t.title)}</span></div>`).join("") + `</a>`;
  });
  html += count ? "</div>" : `</div><p class="empty">当てはまる台本はありません</p>`;
  app.innerHTML = html;
  document.getElementById("q").addEventListener("input", e => { query = e.target.value.trim(); const pos = e.target.selectionStart; renderHome(); const nq = document.getElementById("q"); nq.focus(); nq.setSelectionRange(pos,pos); });
  app.querySelectorAll(".chip:not(.schip)").forEach(b => b.addEventListener("click", () => { filterType = +b.dataset.type; renderHome(); }));
  app.querySelector(".hchip").addEventListener("click", () => { filterHeart = !filterHeart; renderHome(); });
  app.querySelectorAll(".schip").forEach(b => b.addEventListener("click", () => { filterStatus = b.dataset.st; renderHome(); }));
}

function scriptHTML(th, t){
  const key = t.key;
  const head = `<div class="shead"><div class="row1"><span class="badge b${t.n}">型${t.n} ${TYPES[t.n]}</span><span class="btns">` +
    (online && editing !== key ? `<button class="edit-btn" type="button" data-edit="${esc(key)}">編集</button>` : "") +
    `<button class="heart" type="button" data-heart="${esc(key)}" aria-pressed="${t.heart}" aria-label="ハート" ${online ? "" : "disabled"}>${t.heart ? "❤️" : "🤍"}</button>` +
    `<button class="copy" type="button" data-n="${t.n}">コピー</button></span></div>` +
    (editing === key ? "" : `<h3>${esc(t.title)}</h3>`) +
    `<div class="strow"><label class="stsel ${stClass(t.status)}"><span class="vh">ステータス</span><select data-st="${esc(key)}" ${online ? "" : "disabled"} aria-label="ステータス">` +
      STATUSES.map(st => `<option${st===t.status ? " selected" : ""}>${st}</option>`).join("") + `</select></label>` +
      (t.statusAt ? `<span class="upd">${fmt(t.statusAt)}${t.statusBy ? "・" + esc(t.statusBy) : ""} に変更</span>` : "") + `</div>` +
    (t.updatedAt ? `<p class="upd">最終更新 ${fmt(t.updatedAt)}${t.updatedBy ? "・" + esc(t.updatedBy) : ""}</p>` : "") + `</div>`;
  if (editing === key){
    return `<section class="script b${t.n}">${head}<form class="editor" data-key="${esc(key)}">
      <label>タイトル<input id="title-${esc(key)}" name="title" value="${esc(t.title)}"></label>
      <label>台本<textarea id="body-${esc(key)}" name="body" spellcheck="false">${esc(plain(t))}</textarea></label>
      <p class="hint">1行に1つ、「話者：セリフ」の形で書きます。最後の行がオチです。</p>
      <p class="err" hidden></p>
      <div class="row"><button class="cancel" type="button">やめる</button><button class="save" type="submit">保存</button></div>
    </form></section>`;
  }
  return `<section class="script b${t.n}">${head}<div class="lines">` +
    t.lines.map(l => `<p class="ln"><span class="who">${esc(l.s)}</span><span class="say">${hl(l.t)}</span></p>`).join("") + `</div></section>`;
}

function parseBody(text){
  return text.split(/\r?\n/).map(x => x.trim()).filter(Boolean).map(x => {
    const m = x.match(/^([^：:]{1,20})[：:]\s*(.*)$/);
    return m ? { s: m[1].trim(), t: m[2].trim() } : { s: "", t: x };
  });
}

async function post(body){
  const r = await fetch(API, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(body) });
  return r.json();
}

function askPass(){
  return new Promise(resolve => {
    const bg = document.createElement("div");
    bg.className = "modal-bg";
    bg.innerHTML = `<form class="modal" role="dialog" aria-modal="true" aria-labelledby="mh">
      <h3 id="mh">編集の合言葉</h3>
      <p>岩崎さんから聞いた合言葉を入れてください。この端末では次から聞かれません。</p>
      <label>合言葉<input id="pass-in" name="pass" autocomplete="off" autocapitalize="off" required></label>
      <label>名前（どこを誰が直したか分かるように）<input id="name-in" name="name" maxlength="30" value="${esc(store.get("reel_name"))}"></label>
      <p class="err" hidden></p>
      <div class="editor row" style="padding:0"><button class="cancel" type="button">やめる</button><button class="save" type="submit">OK</button></div>
    </form>`;
    document.body.appendChild(bg);
    const f = bg.querySelector("form"), err = f.querySelector(".err"), btn = f.querySelector(".save");
    f.querySelector("#pass-in").focus();
    const close = v => { bg.remove(); resolve(v); };
    f.querySelector(".cancel").addEventListener("click", () => close(false));
    f.addEventListener("submit", async e => {
      e.preventDefault();
      const pass = f.querySelector("#pass-in").value.trim(), name = f.querySelector("#name-in").value.trim();
      btn.disabled = true; btn.textContent = "確認中…"; err.hidden = true;
      try {
        const res = await post({ action: "check", pass });
        if (res.ok) { store.set("reel_pass", pass); store.set("reel_name", name); close(true); return; }
        err.textContent = "合言葉が違います。";
      } catch(ex) { err.textContent = "確認できませんでした。通信を確かめてもう一度押してください。"; }
      err.hidden = false; btn.disabled = false; btn.textContent = "OK";
    });
  });
}

function renderTheme(id){
  const idx = DATA.findIndex(d => d.id === id);
  if (idx < 0) { location.hash = ""; return renderHome(); }
  const th = DATA[idx], prev = DATA[idx-1], next = DATA[idx+1];
  let html = `<a class="back" href="#">← テーマ一覧へ</a><div class="dhead"><div class="eyebrow">テーマ ${String(idx+1).padStart(2,"0")} / ${DATA.length}</div><h2>${esc(th.theme)}</h2></div><div class="scripts">`;
  th.types.forEach(t => { html += scriptHTML(th, t); });
  html += `</div><nav class="pager">` +
    (prev ? `<a href="#${esc(prev.id)}"><small>← 前のテーマ</small>${esc(prev.theme)}</a>` : `<span></span>`) +
    (next ? `<a class="next" href="#${esc(next.id)}"><small>次のテーマ →</small>${esc(next.theme)}</a>` : `<span></span>`) + `</nav>`;
  app.innerHTML = html;
  app.querySelectorAll(".copy").forEach(b => b.addEventListener("click", () => {
    const t = th.types.find(x => x.n === +b.dataset.n);
    const text = `【${th.theme}】型${t.n} ${TYPES[t.n]} ${t.title}\n` + plain(t);
    const ok = () => { b.textContent = "コピーしました"; b.classList.add("done"); setTimeout(() => { b.textContent = "コピー"; b.classList.remove("done"); }, 1800); };
    const fallback = () => { const box = b.closest(".script").querySelector(".lines"); if (!box) return; const r = document.createRange(); r.selectNodeContents(box); const s = getSelection(); s.removeAllRanges(); s.addRange(r); b.textContent = "選択しました"; };
    try { navigator.clipboard.writeText(text).then(ok, fallback); } catch(e) { fallback(); }
  }));
  app.querySelectorAll(".edit-btn").forEach(b => b.addEventListener("click", async () => {
    if (!store.get("reel_pass") && !(await askPass())) return;
    editing = b.dataset.edit; renderTheme(id);
    const ta = document.getElementById("body-" + editing); if (ta) ta.focus();
  }));
  app.querySelectorAll("button[data-heart]").forEach(b => b.addEventListener("click", async () => {
    const t = th.types.find(x => x.key === b.dataset.heart), next = !t.heart;
    if (!store.get("reel_pass") && !(await askPass())) return;
    b.disabled = true; b.textContent = next ? "❤️" : "🤍";
    const send = () => post({ action: "heart", pass: store.get("reel_pass"), editor: store.get("reel_name"), key: t.key, heart: next });
    try {
      let res = await send();
      if (!res.ok && res.error === "bad_pass") { store.del("reel_pass"); if (await askPass()) res = await send(); }
      if (res.ok) { t.heart = next; t.heartBy = next ? store.get("reel_name") : ""; setStatus(next ? "❤️を付けました。" : "❤️を外しました。"); }
      else setStatus("❤️を保存できませんでした。もう一度押してください。", true);
    } catch(ex) { setStatus("❤️を保存できませんでした。通信を確かめてもう一度押してください。", true); }
    if (!editing) route(false); else { b.disabled = false; b.textContent = t.heart ? "❤️" : "🤍"; b.setAttribute("aria-pressed", t.heart); }
  }));
  app.querySelectorAll("select[data-st]").forEach(sel => sel.addEventListener("change", async () => {
    const t = th.types.find(x => x.key === sel.dataset.st), prev = t.status, next = sel.value;
    if (!store.get("reel_pass") && !(await askPass())) { sel.value = prev; return; }
    sel.disabled = true; setStatus("ステータスを保存中…");
    const send = () => post({ action: "status", pass: store.get("reel_pass"), editor: store.get("reel_name"), key: t.key, status: next });
    try {
      let res = await send();
      if (!res.ok && res.error === "bad_pass") { store.del("reel_pass"); if (await askPass()) res = await send(); }
      if (res.ok) {
        Object.assign(t, { status: next, statusAt: res.statusAt, statusBy: store.get("reel_name") });
        setStatus(`「${next}」にしました。ほかの人の画面にも反映されます。`);
      } else { t.status = prev; setStatus("ステータスを保存できませんでした。もう一度選んでください。", true); }
    } catch(ex) { t.status = prev; setStatus("ステータスを保存できませんでした。通信を確かめてもう一度選んでください。", true); }
    if (!editing) route(false); else { sel.disabled = false; sel.value = t.status; }
  }));
  const form = app.querySelector("form.editor");
  if (form){
    form.querySelector(".cancel").addEventListener("click", () => { editing = null; flush(); });
    form.addEventListener("submit", async e => {
      e.preventDefault();
      const key = form.dataset.key;
      const t = th.types.find(x => x.key === key);
      const title = form.querySelector('[name="title"]').value.trim(), lines = parseBody(form.querySelector('[name="body"]').value);
      const err = form.querySelector(".err"), btn = form.querySelector(".save");
      if (!lines.length) { err.textContent = "台本が空です。1行以上書いてください。"; err.hidden = false; return; }
      btn.disabled = true; btn.textContent = "保存中…"; err.hidden = true;
      try {
        const res = await post({ pass: store.get("reel_pass"), editor: store.get("reel_name"), key, title, lines });
        if (res.ok) {
          Object.assign(t, { title, lines, updatedAt: res.updatedAt, updatedBy: store.get("reel_name") });
          editing = null; flush(); setStatus("保存しました。ほかの人の画面にも反映されます。");
          return;
        }
        if (res.error === "bad_pass") { store.del("reel_pass"); err.textContent = "合言葉が変わったようです。「保存」をもう一度押して合言葉を入れ直してください。"; if (await askPass()) { btn.disabled = false; btn.textContent = "保存"; form.requestSubmit(); return; } }
        else err.textContent = "保存できませんでした。もう一度押してください。";
      } catch(ex) {
        err.textContent = "保存できませんでした。通信を確かめてもう一度押してください。書いた内容はそのまま残っています。";
      }
      err.hidden = false; btn.disabled = false; btn.textContent = "保存";
    });
  }
}

function route(scroll){ const h = location.hash.slice(1); if (/^t\d\d$/.test(h)) { renderTheme(h); if (scroll) window.scrollTo(0,0); } else renderHome(); }
function flush(){ pending = false; route(false); }
window.addEventListener("hashchange", () => { editing = null; route(true); });

async function load(first){
  try {
    const r = await fetch(API, { cache: "no-store" });
    const res = await r.json();
    if (!res.ok || !Array.isArray(res.rows) || !res.rows.length) throw new Error("empty");
    DATA = group(res.rows);
    if (!online) { online = true; setStatus("各台本の「編集」から書き換えられます。"); }
    if (editing) { pending = true; return; }
    route(false);
  } catch(e) {
    if (first) setStatus("保存データにつながりません。表示は元の台本で、今は編集できません。", true);
  }
}

async function start(){
  try { DATA = group(await (await fetch("seed.json")).json()); } catch(e) {}
  route(false);
  if (!API) { setStatus("今は閲覧のみです。", true); return; }
  await load(true);
  setInterval(() => { if (document.visibilityState === "visible" && !editing) load(false); }, 30000);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && !editing) load(false); });
}
start();
