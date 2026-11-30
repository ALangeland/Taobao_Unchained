/*
  QC-browser til Basetao
  ----------------------
  Åbner et vindue oven på basetao.com med QC-billederne fra dine ordrer, så du kan
  bladre igennem dem og markere det, der er nice (♥) eller ikke er (✕).

  Brug: log ind på www.basetao.com og klik på bogmærket "QC-browser"
  (se https://alangeland.github.io/Taobao_Unchained/qc.html).

  Scriptet læser kun fra din konto. Dine markeringer gemmes i browseren på basetao.com.
*/
(async () => {
  "use strict";
  if (!/basetao\.com$/.test(location.hostname)) {
    alert("Åbn www.basetao.com og log ind, før du klikker på QC-browseren.");
    return;
  }
  document.getElementById("hb-qc")?.remove();

  const BASE = "/best-taobao-agent-service";
  const H = { headers: { "X-Requested-With": "XMLHttpRequest", "Accept": "application/json" }, credentials: "same-origin" };
  const MARKS_KEY = "hb.qc.marks";
  const STATES = [
    ["arrived", "På lager"],
    ["ordered", "Bestilt"],
    ["pending", "Afventer"],
    ["splitting", "Deles"],
    ["changing", "Byttes"],
    ["returning", "Returneres"],
    ["shipped", "Sendt"]
  ];

  // ---------- Hjælpere ----------
  const clean = s => String(s || "").replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();
  const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  const safeUrl = u => /^https:\/\//.test(u) || u.startsWith(location.origin) ? u : "";
  let marks = {};
  try { marks = JSON.parse(localStorage.getItem(MARKS_KEY) || "{}") || {}; } catch (e) {}
  const saveMarks = () => { try { localStorage.setItem(MARKS_KEY, JSON.stringify(marks)); } catch (e) {} };

  async function getJSON(url) {
    const r = await fetch(url, H);
    const t = await r.text();
    let j;
    try { j = JSON.parse(t); } catch (e) { throw new Error("Basetao svarede ikke med data. Er du logget ind?"); }
    if (j && j.value === 0 && !j.rows) throw new Error("Du er ikke logget ind på Basetao. Log ind og klik på bogmærket igen.");
    return j;
  }
  async function orders(state) {
    const rows = [];
    for (let off = 0; off < 2000; off += 100) {
      const j = await getJSON(`${BASE}/order/order_state?limit=100&offset=${off}&page=${off / 100 + 1}&state=${state}&search=&tag_name=`);
      rows.push(...(j.rows || []));
      if (!j.rows || j.rows.length < 100) break;
    }
    return rows;
  }

  // QC-billederne ligger på /purchase/order_img/<ordre-id>.html. Vi læser siden og tager de billeder,
  // der ikke er sidens egne ikoner, logoer eller produktbilledet fra Taobao.
  const SKIP = /\/style\/|logo|icon|avatar|loading|placeholder|blank\.|\.svg(\?|$)|\.gif(\?|$)|alicdn\.com|qrcode|payment|flag/i;
  const IMG = /\.(jpe?g|png|webp|bmp)(\?|#|$)/i;
  async function qcAlbum(oid) {
    const key = "hb.qc.img." + oid;
    try { const c = JSON.parse(sessionStorage.getItem(key)); if (c && Array.isArray(c.imgs)) return c; } catch (e) {}
    const r = await fetch(`${BASE}/purchase/order_img/${encodeURIComponent(oid)}.html`, { credentials: "same-origin" });
    const html = await r.text();
    const doc = new DOMParser().parseFromString(html, "text/html");
    const scope = doc.querySelector("main") || doc.body;
    const found = new Set();
    const add = u => {
      if (!u) return;
      try { u = new URL(u, location.origin).href; } catch (e) { return; }
      if (!/^https:\/\//.test(u) || SKIP.test(u)) return;
      found.add(u);
    };
    scope.querySelectorAll("img").forEach(img => {
      ["data-original", "data-src", "data-lazy", "data-url", "src"].forEach(a => { const v = img.getAttribute(a); if (v && (IMG.test(v) || a !== "src")) add(v); });
      if (!found.size && img.getAttribute("src")) add(img.getAttribute("src"));
    });
    scope.querySelectorAll("a[href]").forEach(a => { const v = a.getAttribute("href"); if (IMG.test(v)) add(v); });
    let name = "";
    const nEl = scope.querySelector(".goods-name, .goodsname, .name, .goods_title, .title, h2, h3");
    if (nEl) name = clean(nEl.textContent).slice(0, 120);
    const album = { imgs: [...found], name };
    try { sessionStorage.setItem(key, JSON.stringify(album)); } catch (e) {}
    return album;
  }

  // ---------- Vindue ----------
  const host = document.createElement("div");
  host.id = "hb-qc";
  host.style.cssText = "position:fixed;inset:0;z-index:2147483647;";
  const root = host.attachShadow({ mode: "open" });
  root.innerHTML = `
<style>
  :host{all:initial}
  .app{--bg:#eef1f0;--paper:#fff;--ink:#16231f;--muted:#5b6b66;--line:#cfd8d5;--accent:#0f6b5c;--soft:#dcefe9;--stamp:#b5462c;--nope:#f6e4df;
    position:fixed;inset:0;display:flex;flex-direction:column;background:var(--bg);color:var(--ink);
    font:14px/1.45 "Instrument Sans",system-ui,-apple-system,"Segoe UI",sans-serif}
  @media (prefers-color-scheme:dark){.app{--bg:#101715;--paper:#17211e;--ink:#e4ece9;--muted:#93a59f;--line:#2b3a35;--accent:#4fc4ad;--soft:#1d3a33;--stamp:#e6896f;--nope:#3a2620}}
  button{font:inherit;cursor:pointer;border-radius:6px}
  button:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
  .top{display:flex;flex-wrap:wrap;gap:10px 16px;align-items:center;padding:12px max(16px,env(safe-area-inset-left,0px));background:var(--paper);border-bottom:1px solid var(--line)}
  h1{margin:0;font:700 20px "Familjen Grotesk",system-ui,sans-serif;letter-spacing:-.01em}
  .sp{flex:1}
  .chips{display:flex;flex-wrap:wrap;gap:6px}
  .chip{border:1px solid var(--line);background:var(--paper);color:var(--ink);padding:5px 10px;font-size:13px}
  .chip[aria-pressed="true"]{background:var(--accent);border-color:var(--accent);color:var(--paper);font-weight:600}
  .chip small{opacity:.75;margin-left:4px;font-variant-numeric:tabular-nums}
  .x{border:1px solid var(--line);background:var(--paper);color:var(--ink);width:36px;height:36px;font-size:20px;line-height:1}
  .go{background:var(--accent);color:var(--paper);border:1px solid var(--accent);padding:7px 12px;font-weight:600}
  .ghost{background:none;border:1px solid var(--line);color:var(--ink);padding:7px 12px}
  .status{font-size:13px;color:var(--muted)}
  .idbox{font:inherit;color:var(--ink);background:var(--paper);border:1px solid var(--line);border-radius:6px;padding:6px 10px;min-width:220px;max-width:260px}
  main{flex:1;overflow:auto;padding:16px max(16px,env(safe-area-inset-left,0px)) 40px}
  .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:14px;max-width:1500px;margin:0 auto}
  .card{background:var(--paper);border:1px solid var(--line);border-radius:10px;overflow:hidden;display:grid;grid-template-rows:auto auto 1fr auto;min-width:0}
  .card.nice{border-color:var(--accent);box-shadow:0 0 0 2px var(--accent) inset}
  .card.nope{background:var(--nope);opacity:.7}
  .hero{position:relative;aspect-ratio:4/3;background:var(--bg);display:block;width:100%;padding:0;border:0;border-radius:0}
  .hero img{width:100%;height:100%;object-fit:cover;display:block}
  .hero .n{position:absolute;right:8px;bottom:8px;background:rgba(0,0,0,.65);color:#fff;font-size:12px;padding:2px 7px;border-radius:999px}
  .hero .empty{position:absolute;inset:0;display:grid;place-items:center;color:var(--muted);font-size:13px;padding:12px;text-align:center}
  .strip{display:flex;gap:4px;padding:6px;overflow-x:auto;background:var(--bg)}
  .strip button{flex:none;width:52px;height:52px;padding:0;border:2px solid transparent;border-radius:6px;overflow:hidden;background:none}
  .strip button[aria-current="true"]{border-color:var(--accent)}
  .strip img{width:100%;height:100%;object-fit:cover;display:block}
  .info{padding:10px 12px;display:grid;gap:4px;min-width:0}
  .name{font-weight:600;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;word-break:break-word}
  .meta{font-size:12px;color:var(--muted);overflow-wrap:anywhere}
  .price{font:600 13px "JetBrains Mono",ui-monospace,monospace;font-variant-numeric:tabular-nums}
  .acts{display:grid;grid-template-columns:1fr 1fr;border-top:1px solid var(--line)}
  .acts button{border:0;border-radius:0;background:var(--paper);color:var(--muted);padding:10px;font-weight:600}
  .acts button+button{border-left:1px solid var(--line)}
  .acts .h[aria-pressed="true"]{background:var(--soft);color:var(--accent)}
  .acts .n[aria-pressed="true"]{background:var(--nope);color:var(--stamp)}
  .msg{max-width:640px;margin:40px auto;text-align:center;color:var(--muted)}
  .err{color:var(--stamp)}
  /* lysboks */
  .lb{position:fixed;inset:0;background:rgba(5,10,8,.92);display:grid;grid-template-rows:auto 1fr auto;color:#fff}
  .lb[hidden]{display:none}
  .lbtop,.lbbot{display:flex;gap:10px;align-items:center;padding:10px 16px;flex-wrap:wrap}
  .lbtop .t{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .lbimg{display:grid;place-items:center;min-height:0;position:relative}
  .lbimg img{max-width:100%;max-height:100%;object-fit:contain;display:block}
  .nav{position:absolute;top:50%;transform:translateY(-50%);width:48px;height:64px;border:0;background:rgba(255,255,255,.12);color:#fff;font-size:28px}
  .nav.p{left:8px}.nav.nx{right:8px}
  .lb .x,.lb .ghost{color:#fff;border-color:rgba(255,255,255,.35);background:transparent}
  .lb .h[aria-pressed="true"]{background:#0f6b5c;border-color:#0f6b5c}
  .lb .nn[aria-pressed="true"]{background:#b5462c;border-color:#b5462c}
  .lbbot .c{flex:1;text-align:center;font:13px "JetBrains Mono",ui-monospace,monospace}
  .keys{font-size:12px;opacity:.7}
  @media (max-width:520px){.grid{grid-template-columns:1fr}.keys{display:none}}
</style>
<div class="app" role="dialog" aria-label="QC-browser">
  <div class="top">
    <h1>QC-browser</h1>
    <div class="chips" id="states"></div>
    <div class="sp"></div>
    <div class="chips" id="filters"></div>
    <button class="go" id="copy" type="button">Kopiér nice</button>
    <button class="x" id="close" type="button" title="Luk (Esc)" aria-label="Luk">×</button>
  </div>
  <div class="top" style="padding-top:6px;padding-bottom:8px">
    <span class="status" id="status">Henter ordrer …</span>
    <div class="sp"></div>
    <input class="idbox" id="idbox" type="text" inputmode="numeric" placeholder="Slå ordre-ID op (fx 1865323)" aria-label="Ordre-ID">
    <button class="ghost" id="idgo" type="button">Slå op</button>
  </div>
  <main><div class="grid" id="grid"></div><div class="msg" id="msg" hidden></div></main>
  <div class="lb" id="lb" hidden>
    <div class="lbtop"><span class="t" id="lbt"></span><button class="ghost h" id="lbh" type="button">♥ Nice</button><button class="ghost nn" id="lbn" type="button">✕ Nope</button><button class="x" id="lbx" type="button" aria-label="Luk billedet">×</button></div>
    <div class="lbimg"><img id="lbimg" alt=""><button class="nav p" id="lbp" type="button" aria-label="Forrige">‹</button><button class="nav nx" id="lbnx" type="button" aria-label="Næste">›</button></div>
    <div class="lbbot"><span class="c" id="lbc"></span><span class="keys">← → billeder · ↑ ↓ varer · N nice · X nope · Esc luk</span></div>
  </div>
</div>`;
  document.body.appendChild(host);
  const $ = id => root.getElementById(id);
  const prevOverflow = document.documentElement.style.overflow;
  document.documentElement.style.overflow = "hidden";

  // ---------- Tilstand ----------
  let items = [];             // {oid, name, attrs, price, qty, thumb, state, statename, photos, imgs, loaded}
  let stateFilter = "arrived";
  let markFilter = "all";
  let lb = null;              // {i: index i visible, k: billede}

  const markOf = oid => marks[oid] || "";
  function setMark(oid, m) {
    if (markOf(oid) === m) delete marks[oid]; else marks[oid] = m;
    saveMarks(); render(); if (lb) renderLb();
  }
  const visible = () => items.filter(it =>
    (stateFilter === "all" || it.group === stateFilter) &&
    (markFilter === "all" || (markFilter === "none" ? !markOf(it.oid) : markOf(it.oid) === markFilter)));

  const GROUPS = [...STATES, ["lookup", "Slået op"]];
  function renderChips() {
    const counts = {}; items.forEach(it => counts[it.group] = (counts[it.group] || 0) + 1);
    const st = [["all", "Alle"], ...GROUPS.filter(([s]) => counts[s])];
    $("states").innerHTML = st.map(([s, l]) =>
      `<button class="chip" type="button" data-s="${s}" aria-pressed="${s === stateFilter}">${esc(l)}<small>${s === "all" ? items.length : counts[s]}</small></button>`).join("");
    const mc = { nice: 0, nope: 0, none: 0 };
    const inState = items.filter(it => stateFilter === "all" || it.group === stateFilter);
    inState.forEach(it => { const m = markOf(it.oid); mc[m || "none"]++; });
    $("filters").innerHTML = [["all", "Alle", inState.length], ["nice", "♥ Nice", mc.nice], ["none", "Ikke vurderet", mc.none], ["nope", "✕ Nope", mc.nope]]
      .map(([f, l, n]) => `<button class="chip" type="button" data-f="${f}" aria-pressed="${f === markFilter}">${l}<small>${n}</small></button>`).join("");
    $("states").querySelectorAll("[data-s]").forEach(b => b.onclick = () => { stateFilter = b.dataset.s; render(); loadVisible(); });
    $("filters").querySelectorAll("[data-f]").forEach(b => b.onclick = () => { markFilter = b.dataset.f; render(); });
  }

  function card(it) {
    const m = markOf(it.oid);
    const imgs = it.imgs || [];
    const cur = it.cur || 0;
    const heroSrc = imgs[cur] || it.thumb;
    const hero = heroSrc
      ? `<img src="${esc(heroSrc)}" alt="" loading="lazy" referrerpolicy="no-referrer-when-downgrade">${imgs.length ? `<span class="n">${cur + 1}/${imgs.length} QC</span>` : ""}`
      : "";
    const empty = !imgs.length
      ? `<span class="empty">${it.loaded ? "Ingen QC-billeder endnu" : (it.photos ? "Henter QC-billeder …" : "Ingen QC-billeder endnu")}</span>` : "";
    return `<article class="card ${m}" data-oid="${esc(it.oid)}">
      <button class="hero" type="button" data-open="${esc(it.oid)}" aria-label="Åbn billeder">${hero}${!imgs.length && it.thumb ? "" : ""}${empty && !heroSrc ? empty : ""}</button>
      ${imgs.length > 1 ? `<div class="strip">${imgs.map((u, k) => `<button type="button" data-th="${k}" aria-current="${k === cur}"><img src="${esc(u)}" alt="" loading="lazy"></button>`).join("")}</div>` : `<div></div>`}
      <div class="info">
        <div class="name" title="${esc(it.name)}">${esc(it.name || "Ordre " + it.oid)}</div>
        ${it.attrs ? `<div class="meta">${esc(it.attrs)}</div>` : ""}
        <div class="meta">${it.price ? `<span class="price">¥${esc(it.price.toFixed(2))}${it.qty > 1 ? " × " + it.qty : ""}</span> · ` : ""}${esc(it.statename || "")} · #${esc(it.oid)}${!imgs.length && it.thumb ? " · produktbillede" : ""}</div>
      </div>
      <div class="acts">
        <button class="h" type="button" data-mark="nice" aria-pressed="${m === "nice"}">♥ Nice</button>
        <button class="n" type="button" data-mark="nope" aria-pressed="${m === "nope"}">✕ Nope</button>
      </div>
    </article>`;
  }

  function render() {
    renderChips();
    const v = visible();
    $("grid").innerHTML = v.map(card).join("");
    $("msg").hidden = !!v.length;
    if (!v.length) $("msg").textContent = items.length ? "Ingen varer passer til filteret." : "Ingen ordrer fundet.";
    $("grid").querySelectorAll(".card").forEach(el => {
      const it = items.find(x => x.oid === el.dataset.oid);
      el.querySelector("[data-open]").onclick = () => openLb(it.oid, it.cur || 0);
      el.querySelectorAll("[data-th]").forEach(b => b.onclick = () => { it.cur = +b.dataset.th; render(); });
      el.querySelectorAll("[data-mark]").forEach(b => b.onclick = () => setMark(it.oid, b.dataset.mark));
    });
  }

  // ---------- Lysboks ----------
  function openLb(oid, k) {
    const v = visible(); const i = v.findIndex(x => x.oid === oid);
    if (i < 0) return;
    lb = { oid, k: k || 0 }; $("lb").hidden = false; renderLb();
  }
  function renderLb() {
    const v = visible(); let i = v.findIndex(x => x.oid === lb.oid);
    if (i < 0) { closeLb(); return; }
    const it = v[i]; const imgs = it.imgs && it.imgs.length ? it.imgs : (it.thumb ? [it.thumb] : []);
    lb.k = Math.max(0, Math.min(lb.k, imgs.length - 1));
    $("lbimg").src = imgs[lb.k] || "";
    $("lbt").textContent = it.name + (it.attrs ? " · " + it.attrs : "");
    $("lbc").textContent = `Billede ${imgs.length ? lb.k + 1 : 0}/${imgs.length}${it.imgs && it.imgs.length ? "" : " (produktbillede)"} · vare ${i + 1}/${v.length}`;
    const m = markOf(it.oid);
    $("lbh").setAttribute("aria-pressed", m === "nice"); $("lbn").setAttribute("aria-pressed", m === "nope");
    if (!it.loaded) loadOne(it).then(() => { if (lb && lb.oid === it.oid) renderLb(); });
  }
  function stepImg(d) {
    const v = visible(); const i = v.findIndex(x => x.oid === lb.oid); const it = v[i];
    const n = (it.imgs && it.imgs.length) || 1;
    if (lb.k + d >= 0 && lb.k + d < n) { lb.k += d; renderLb(); return; }
    stepItem(d, d < 0);
  }
  function stepItem(d, last) {
    const v = visible(); const i = v.findIndex(x => x.oid === lb.oid); const j = i + d;
    if (j < 0 || j >= v.length) return;
    const nx = v[j]; lb = { oid: nx.oid, k: last ? Math.max(0, ((nx.imgs && nx.imgs.length) || 1) - 1) : 0 }; renderLb();
  }
  function closeLb() { lb = null; $("lb").hidden = true; $("lbimg").removeAttribute("src"); }
  $("lbx").onclick = closeLb;
  $("lbp").onclick = () => stepImg(-1);
  $("lbnx").onclick = () => stepImg(1);
  $("lbh").onclick = () => setMark(lb.oid, "nice");
  $("lbn").onclick = () => setMark(lb.oid, "nope");

  function close() {
    document.removeEventListener("keydown", onKey, true);
    document.documentElement.style.overflow = prevOverflow;
    host.remove();
  }
  $("close").onclick = close;
  function onKey(e) {
    if (!document.getElementById("hb-qc")) return;
    const k = e.key;
    if (lb) {
      if (k === "Escape") closeLb();
      else if (k === "ArrowRight") stepImg(1);
      else if (k === "ArrowLeft") stepImg(-1);
      else if (k === "ArrowDown") stepItem(1);
      else if (k === "ArrowUp") stepItem(-1);
      else if (k === "n" || k === "N") setMark(lb.oid, "nice");
      else if (k === "x" || k === "X") setMark(lb.oid, "nope");
      else return;
    } else if (k === "Escape") close();
    else return;
    e.preventDefault(); e.stopPropagation();
  }
  document.addEventListener("keydown", onKey, true);

  // ---------- Kopiér udvalgte ----------
  $("copy").onclick = async () => {
    const nice = items.filter(it => markOf(it.oid) === "nice");
    if (!nice.length) { $("status").textContent = "Du har ikke markeret noget som nice endnu."; return; }
    const text = "Nice fra QC (" + nice.length + "):\n" + nice.map(it =>
      `- ${it.name || "Ordre " + it.oid}${it.attrs ? " · " + it.attrs : ""}${it.price ? " · ¥" + it.price.toFixed(2) + (it.qty > 1 ? " × " + it.qty : "") : ""} · ordre ${it.oid}${it.statename ? " · " + it.statename : ""}`).join("\n");
    try { await navigator.clipboard.writeText(text); $("status").textContent = `Kopieret ${nice.length} varer. Indsæt dem i chatten med Claude.`; }
    catch (e) { $("status").textContent = "Kunne ikke kopiere automatisk. Listen står i konsollen (F12)."; console.log(text); }
  };

  // ---------- Hentning ----------
  async function loadOne(it) {
    if (it.loaded || it.loading) return it.loading;
    it.loading = (async () => {
      try {
        const album = await qcAlbum(it.oid);
        it.imgs = album.imgs;
        if (!it.name && album.name) it.name = album.name;
      } catch (e) { it.imgs = []; it.err = true; }
      it.loaded = true; it.loading = null;
    })();
    return it.loading;
  }

  // Slå vilkårlige ordre-ID'er op (fx delt af andre). Henter netop de albummer, du skriver ind —
  // ingen automatisk gennemgang af ID'er.
  async function addLookup(raw) {
    const ids = String(raw).match(/\d{5,}/g) || [];
    if (!ids.length) { $("status").textContent = "Skriv et ordre-ID, fx 1865323."; return; }
    let added = 0;
    for (const id of ids) {
      if (items.some(it => it.oid === id)) continue;
      const it = { oid: id, name: "", attrs: "", price: 0, qty: 1, thumb: "", state: "", statename: "Slået op", group: "lookup", photos: 0, imgs: null, loaded: false };
      items.unshift(it); added++;
    }
    stateFilter = "lookup"; markFilter = "all";
    render();
    await Promise.all(ids.map(id => { const it = items.find(x => x.oid === id); return it ? loadOne(it) : null; }));
    render();
    const empty = ids.filter(id => { const it = items.find(x => x.oid === id); return it && it.loaded && (!it.imgs || !it.imgs.length); });
    $("status").textContent = (added ? `Slog ${added} ID${added > 1 ? "'er" : ""} op. ` : "") +
      (empty.length ? `Ingen QC-billeder på: ${empty.join(", ")} (findes ikke, eller ingen billeder endnu).` : "Klik på et billede for at bladre.");
  }
  $("idgo").onclick = () => addLookup($("idbox").value);
  $("idbox").addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); addLookup($("idbox").value); } });
  let running = 0;
  async function loadVisible() {
    const todo = visible().filter(it => !it.loaded && !it.loading);
    const next = async () => {
      const it = todo.shift(); if (!it) return;
      running++; await loadOne(it); running--;
      scheduleRender(); return next();
    };
    await Promise.all([next(), next(), next(), next()]);
    updateStatus();
  }
  let rt = null;
  function scheduleRender() { clearTimeout(rt); rt = setTimeout(() => { render(); updateStatus(); }, 150); }
  function updateStatus() {
    const v = visible(); const done = v.filter(it => it.loaded).length;
    const pics = v.reduce((a, it) => a + ((it.imgs && it.imgs.length) || 0), 0);
    $("status").textContent = done < v.length
      ? `Henter QC-billeder … ${done}/${v.length} varer`
      : `${v.length} varer · ${pics} QC-billeder · klik på et billede for at bladre, brug ♥ og ✕ for at vælge`;
  }

  try {
    const seen = new Set();
    for (const [s] of STATES) {
      let rows = [];
      try { rows = await orders(s); } catch (e) { if (/logget ind/.test(e.message)) throw e; }
      for (const o of rows) {
        if (seen.has(o.oid)) continue;
        // Status 5 = sendt i en pakke. Den kan også dukke op under andre faner via Basetaos søgning.
        const group = String(o.state) === "5" ? "shipped" : s;
        seen.add(o.oid);
        items.push({
          oid: String(o.oid),
          name: clean(o.goodsname).replace(/^[^-]*-~-\*--/, "").slice(0, 120) || "Vare",
          attrs: clean(o.attributes).replace(/;$/, ""),
          price: Number(o.goodsprice) || 0,
          qty: Number(o.goodsnum) || 1,
          thumb: safeUrl(String(o.goodsimg || "").replace(/^\/\//, "https://")),
          state: o.state, statename: clean(o.statename), group,
          photos: Number(o.photo_count) || 0,
          imgs: null, loaded: false
        });
      }
      $("status").textContent = `Henter ordrer … ${items.length}`;
    }
    if (!items.some(it => it.group === stateFilter)) stateFilter = items.length ? items[0].group : "all";
    render(); updateStatus(); loadVisible();
  } catch (e) {
    $("status").innerHTML = `<span class="err">${esc(e.message)}</span>`;
    $("msg").hidden = false; $("msg").textContent = e.message;
  }
})();
