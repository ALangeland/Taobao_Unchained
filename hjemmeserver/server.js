/*
  Haulberegner · hjemmeserver
  Henter dine Basetao-data automatisk og viser Haulberegneren på dit hjemmenetværk.

  - Kører en rigtig (usynlig) Chromium, som husker din Basetao-session i /data/profile.
  - Henter varer, vægte, indbetalinger og fragttakster hvert FETCH_EVERY_MIN minut
    og skriver dem ind i beregnerens hukommelse (/data/state.json).
  - Logger Basetao dig ud, sender den en besked (ntfy), og du taster captchaen på /status.
    Captchaen løses aldrig automatisk.
  - Læser kun fra Basetao. Den betaler, bestiller og ændrer intet.
*/
const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { chromium } = require("playwright");

const DATA = process.env.DATA_DIR || "/data";
const PORT = Number(process.env.PORT) || 8080;
const EVERY = Math.max(15, Number(process.env.FETCH_EVERY_MIN) || 60);
const USER = process.env.BASETAO_USER || "";
const PASS = process.env.BASETAO_PASS || "";
const NTFY = process.env.NTFY_URL || "";             // fx https://ntfy.sh/mit-hemmelige-emne
const PUBLIC_URL = process.env.PUBLIC_URL || "";      // fx http://hjemmepc:8080 (bruges i beskeden)
const ORIGIN = "https://www.basetao.com";
const BASE = ORIGIN + "/best-taobao-agent-service";
const STATE_FILE = path.join(DATA, "state.json");
const LAST_FILE = path.join(DATA, "basetao-last.json");
const PUB = path.join(__dirname, "public");

fs.mkdirSync(DATA, { recursive: true });
if (!fs.existsSync(STATE_FILE) && fs.existsSync(path.join(__dirname, "seed", "state.json"))) {
  fs.copyFileSync(path.join(__dirname, "seed", "state.json"), STATE_FILE);
}

const status = {
  phase: "starter",          // starter | henter | ok | logget-ud | 2fa | fejl
  msg: "Starter …",
  lastTry: null, lastOk: null, nextAt: null,
  lastChange: "", every: EVERY, hasLogin: !!(USER && PASS)
};
const log = (...a) => console.log(new Date().toISOString(), ...a);
function setStatus(phase, msg) { status.phase = phase; status.msg = msg; log(`[${phase}] ${msg}`) }

// ---------- Hukommelse ----------
function readState() { try { return JSON.parse(fs.readFileSync(STATE_FILE, "utf8")) } catch (e) { return null } }
function writeState(doc) {
  const tmp = STATE_FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(doc));
  fs.renameSync(tmp, STATE_FILE);
}

// ---------- Browser ----------
let ctx = null, page = null, busy = Promise.resolve();
function serial(fn) { const p = busy.then(fn, fn); busy = p.catch(() => {}); return p }

async function getPage() {
  if (page && !page.isClosed()) return page;
  ctx = await chromium.launchPersistentContext(path.join(DATA, "profile"), {
    headless: true,
    locale: "en-US",
    viewport: { width: 1280, height: 900 },
    userAgent: "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
  });
  page = ctx.pages()[0] || await ctx.newPage();
  return page;
}
async function onSite(sub = "/") {
  const p = await getPage();
  await p.goto(BASE + sub, { waitUntil: "domcontentloaded", timeout: 60000 });
  // Cloudflare kan vise en kort "checking your browser"-side
  for (let i = 0; i < 15 && /just a moment|attention required/i.test(await p.title()); i++) await p.waitForTimeout(2000);
  return p;
}

// Kører inde på basetao.com (samme kode som fetcher-scriptet, uden boksen)
async function pageFetch() {
  const BASEP = "/best-taobao-agent-service";
  const H = { headers: { "X-Requested-With": "XMLHttpRequest", "Accept": "application/json" } };
  const LOGOUT = "__LOGOUT__";
  async function getJSON(url) {
    const r = await fetch(url, H); const t = await r.text(); let j;
    try { j = JSON.parse(t) } catch (e) { throw new Error(LOGOUT) }
    if (j && j.value === 0 && !j.rows) throw new Error(LOGOUT);
    return j;
  }
  async function token() { const r = await fetch(BASEP + "/home/get_sb_token", H); return (await r.json()).token }
  async function post(url, form) {
    for (let i = 0; i < 3; i++) {
      const body = new URLSearchParams();
      body.set((typeof t_name !== "undefined" && t_name) || "bt_sb_token", await token());
      body.set("data", JSON.stringify(form));
      const r = await fetch(url, { method: "POST", body, headers: { ...H.headers, "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8" } });
      if (r.status === 403) continue;
      return r.json();
    }
    throw new Error("Basetao afviste forespørgslen (403)");
  }
  async function allOrders(state) {
    const rows = [];
    for (let offset = 0; offset < 2000; offset += 100) {
      const j = await getJSON(`${BASEP}/order/order_state?limit=100&offset=${offset}&page=${offset / 100 + 1}&state=${state}&search=&tag_name=`);
      rows.push(...(j.rows || []));
      if (!j.rows || j.rows.length < 100) break;
    }
    return rows;
  }
  const clean = s => String(s || "").replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();
  try {
    const open = ["pending", "ordered", "arrived", "splitting", "changing", "transferring"];
    const items = [], seen = new Set();
    for (const s of open) {
      let rows;
      try { rows = await allOrders(s) } catch (e) { if (e.message === LOGOUT) throw e; continue }
      for (const o of rows) {
        if (String(o.state) === "5" || seen.has(o.oid)) continue;
        seen.add(o.oid);
        items.push({
          name: (clean(o.goodsname).slice(0, 70) + (o.attributes ? " · " + clean(o.attributes).replace(/;$/, "") : "")).slice(0, 110),
          price: Number(o.goodsprice) || 0, qty: Number(o.goodsnum) || 1,
          w: Number(o.orderweight) || 0, domestic: Number(o.sendprice) || 0,
          oid: o.oid, st: s
        });
      }
    }
    const rec = await getJSON(`${BASEP}/account/records?limit=200&offset=0&page=1&sortOrder=desc&search=`);
    const records = rec.rows || [];
    const recharges = records
      .map(r => ({ r, m: clean(r.remark).match(/paypal recharge\s*:?\s*\$\s*([\d.]+)\s*=\s*￥\s*([\d.]+)/i) }))
      .filter(x => x.m).slice(0, 12)
      .map(({ r, m }) => ({ date: new Date(r.addtime * 1000).toISOString().slice(0, 10), usd: Number(m[1]), cny: Number(m[2]) }));
    let tariffs = null, tariffErr = "";
    try {
      const d = await post(BASEP + "/other_action/cost_freight", { amount: "100", weight: "3000", country: "52" });
      const lines = (d && d.data || []).map(r => ({
        n: clean(r.deliveryname),
        fw: Number(r.first_weight), ff: Number(r.first_fee),
        cw: Number(r.continue_weight), cf: Number(r.continue_fee),
        cust: Number(r.customs_fee) || 0,
        max: Number(r.queryurl) || 15000,
        days: (String(r.notice).match(/(\d+-\d+)\s*(?:working )?days/) || [])[1] || "",
        vol: Number((String(r.notice).match(/cm\s*\/\s*(\d{4})/) || [])[1]) || 0
      })).filter(l => l.n && l.ff > 0 && l.cw > 0);
      if (lines.length) tariffs = { date: new Date().toISOString().slice(0, 10), lines };
    } catch (e) { tariffErr = String(e.message || e) }
    return { ok: true, items, domestic: Math.round(items.reduce((a, i) => a + i.domestic, 0) * 100) / 100, recharges, tariffs, tariffErr,
             balance: records[0] ? Number(records[0].accountmoney) : null };
  } catch (e) {
    return e.message === LOGOUT ? { logout: true } : { ok: false, err: String(e.message || e) };
  }
}

// ---------- Flet Basetao-data ind i beregneren ----------
const num = v => { const n = Number(v); return isFinite(n) ? n : 0 };
const sig = x => crypto.createHash("sha1").update(JSON.stringify(x)).digest("hex").slice(0, 12);
const baseName = n => String(n).toLowerCase().replace(/[\(（][^)）]*[\)）]/g, "").replace(/toldfri|tax ?free|duty ?free/g, "").replace(/[^a-z0-9]/g, "");
const daName = n => String(n).replace(/\s*[\(（]\s*(?:tax|duty)[\s-]*free\s*[\)）]/i, " (toldfri)").replace(/\s*(?:tax|duty)[\s-]*free$/i, " (toldfri)").trim();

function merge(st, d) {
  const parts = [];
  st.items = Array.isArray(st.items) ? st.items : [];

  if (d.items.length) {
    const s = sig(d.items.map(i => [i.oid, i.w, i.st, i.qty, i.price]));
    if (s !== st.btSig) {
      const byOid = new Map(st.items.filter(i => i.oid).map(i => [String(i.oid), i]));
      // Varer tastet ind før hjemmeserveren (uden ordre-ID) genkendes på pris, så dine navne og skøn følger med
      const loose = st.items.filter(i => !i.oid);
      const byPrice = i => { const k = loose.findIndex(o => Math.abs(num(o.price) - i.price) < 0.01); return k < 0 ? null : loose.splice(k, 1)[0] };
      let weighed = 0;
      st.items = d.items.map(i => {
        const o = byOid.get(String(i.oid)) || byPrice(i) || {};
        const ok = i.st === "arrived" && i.w > 0;
        if (ok && !o.w_ok) weighed++;
        return { name: o.name || i.name, price: i.price, qty: i.qty, w: ok ? i.w : (num(o.w) || i.w), w_ok: ok || !!o.w_ok, oid: i.oid };
      });
      st.domestic = d.domestic; st.example = false; st.btSig = s;
      parts.push(`${d.items.length} varer` + (weighed ? `, ${weighed} nyvejet` : ""));
    }
  }

  if (d.tariffs) {
    const s = sig(d.tariffs.lines);
    if (s !== st.btTariffSig) {
      const old = (st.tariffs && st.tariffs.lines) || [];
      const fresh = d.tariffs.lines.map(l => {
        const hit = old.find(o => baseName(o.n) === baseName(l.n));
        return { ...l, n: hit ? hit.n : daName(l.n) };
      });
      // Linjer Basetao ikke returnerede (fx postlinjer) bevares
      for (const o of old) if (!fresh.some(f => baseName(f.n) === baseName(o.n))) fresh.push(o);
      st.tariffs = { date: d.tariffs.date, lines: fresh };
      st.btTariffSig = s;
      parts.push("nye fragttakster");
    }
  }

  // Uden hukommelse endnu (ny installation) lader vi beregneren starte med sin egen standardliste
  let added = 0;
  for (const r of Array.isArray(st.log) ? d.recharges || [] : []) {
    const hit = st.log.find(x => x.date && Math.abs(new Date(x.date) - new Date(r.date)) <= 2 * 864e5 && num(x.usd) === num(r.usd));
    if (hit) { if (!num(hit.cny)) hit.cny = r.cny }
    else { st.log.push({ date: r.date, dkk: null, usd: r.usd, cny: r.cny, ud: null, uc: null }); added++ }
  }
  if (added) parts.push(`${added} ny indbetaling` + (added > 1 ? "er" : "") + " (skriv kronebeløbet fra PayPal)");
  if (d.balance !== null) st.btBalance = d.balance;
  return parts;
}

// ---------- Hent ----------
let notifiedLogout = false;
async function notify(title, text) {
  if (!NTFY) return;
  try {
    await fetch(NTFY, { method: "POST", body: text, headers: { Title: title, Tags: "package", ...(PUBLIC_URL ? { Click: PUBLIC_URL + "/status" } : {}) } });
  } catch (e) { log("ntfy fejlede: " + e.message) }
}

function fetchNow(why = "planlagt") {
  return serial(async () => {
    status.lastTry = Date.now();
    setStatus("henter", `Henter fra Basetao (${why}) …`);
    let res;
    try { const p = await onSite("/"); res = await p.evaluate(pageFetch) }
    catch (e) { res = { ok: false, err: e.message } }

    if (res.logout) {
      setStatus("logget-ud", "Basetao har logget dig ud. Tast captchaen for at logge ind igen.");
      if (!notifiedLogout) { notifiedLogout = true; await notify("Basetao: log ind igen", "Haulberegneren er logget ud af Basetao. Åbn statussiden og tast captchaen.") }
      return status;
    }
    if (!res.ok) { setStatus("fejl", "Hentning fejlede: " + res.err); return status }

    notifiedLogout = false;
    fs.writeFileSync(LAST_FILE, JSON.stringify({ at: new Date().toISOString(), ...res }, null, 1));
    const doc = readState() || { v: 3, savedAt: 0, state: {} };
    const parts = merge(doc.state, res);
    if (parts.length) {
      doc.savedAt = doc.state.savedAt = Date.now();
      writeState(doc);
      status.lastChange = new Date().toISOString() + " · " + parts.join(", ");
      const arrived = res.items.filter(i => i.st === "arrived").length;
      await notify("Basetao opdateret", parts.join(", ") + `. ${arrived} af ${res.items.length} varer er på lageret.`);
    }
    status.lastOk = Date.now();
    setStatus("ok", parts.length ? "Opdateret: " + parts.join(", ") + "." : "Hentet. Intet nyt.");
    if (res.tariffErr) status.msg += " (Fragttakster kunne ikke hentes: " + res.tariffErr + ")";
    return status;
  });
}

function schedule() {
  status.nextAt = Date.now() + EVERY * 60000;
  setTimeout(async () => { await fetchNow().catch(e => setStatus("fejl", e.message)); schedule() }, EVERY * 60000);
}

// ---------- Login (du taster captchaen) ----------
async function captcha() {
  return serial(async () => {
    const p = await onSite("/login.html");
    const b64 = await p.evaluate(async () => {
      const r = await fetch("/best-taobao-agent-service/show_code.html?" + Date.now(), { cache: "no-store" });
      const buf = new Uint8Array(await r.arrayBuffer());
      let s = ""; for (const b of buf) s += String.fromCharCode(b);
      return { type: r.headers.get("content-type") || "image/png", data: btoa(s) };
    });
    return "data:" + b64.type + ";base64," + b64.data;
  });
}
async function sitePost(sub, form) {
  return page.evaluate(async ([sub, form]) => {
    const H = { "X-Requested-With": "XMLHttpRequest", "Accept": "application/json" };
    const tok = (await (await fetch("/best-taobao-agent-service/home/get_sb_token", { headers: H })).json()).token;
    const body = new URLSearchParams();
    body.set((typeof t_name !== "undefined" && t_name) || "bt_sb_token", tok);
    body.set("data", JSON.stringify(form));
    const r = await fetch("/best-taobao-agent-service" + sub, { method: "POST", body, headers: { ...H, "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8" } });
    return r.json();
  }, [sub, form]);
}
async function login(code) {
  if (!USER || !PASS) return { ok: false, msg: "BASETAO_USER og BASETAO_PASS mangler i .env." };
  return serial(async () => {
    if (!page) return { ok: false, msg: "Hent captchaen først." };
    const r = await sitePost("/login/log_in", { "user-login": USER, "login-pass": PASS, "login-code": String(code).trim() });
    if (r.value == 1) { setStatus("ok", "Logget ind."); return { ok: true } }
    if (r.value == 2) { setStatus("2fa", "Basetao beder om din 2FA-kode."); return { ok: false, need2fa: true, msg: "Indtast koden fra din 2FA-app." } }
    return { ok: false, msg: r.msg || "Login mislykkedes." };
  }).then(async r => { if (r.ok) await fetchNow("efter login"); return r });
}
async function verify2fa(code) {
  return serial(async () => {
    const r = await sitePost("/login/verify_2fa", { "2fa-code": String(code).trim() });
    if (r.value == 1) { setStatus("ok", "Logget ind."); return { ok: true } }
    return { ok: false, need2fa: true, msg: r.msg || "Koden blev ikke godkendt." };
  }).then(async r => { if (r.ok) await fetchNow("efter login"); return r });
}

// ---------- Webserver ----------
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png" };
function send(res, code, body, type = "application/json") {
  res.writeHead(code, { "Content-Type": type, "Cache-Control": "no-store" });
  res.end(typeof body === "string" || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}
function readBody(req, max = 2e6) {
  return new Promise((ok, bad) => {
    let s = ""; req.on("data", c => { s += c; if (s.length > max) { bad(new Error("for stor")); req.destroy() } });
    req.on("end", () => { try { ok(s ? JSON.parse(s) : {}) } catch (e) { bad(e) } });
  });
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  const p = url.pathname;
  try {
    if (p === "/api/state" && req.method === "GET") { const d = readState(); return d ? send(res, 200, d) : send(res, 404, { exists: false }) }
    if (p === "/api/state" && req.method === "PUT") {
      const b = await readBody(req);
      if (!b || typeof b.state !== "object") return send(res, 400, { error: "state mangler" });
      const cur = readState();
      // Behold serverens Basetao-fingeraftryk, så næste hentning ikke tror alt er nyt
      if (cur && cur.state) for (const k of ["btSig", "btTariffSig", "btBalance"]) if (cur.state[k] !== undefined && b.state[k] === undefined) b.state[k] = cur.state[k];
      writeState({ v: 3, savedAt: Number(b.savedAt) || Date.now(), state: b.state });
      return send(res, 200, { ok: true });
    }
    if (p === "/api/status") return send(res, 200, status);
    if (p === "/api/fetch" && req.method === "POST") return send(res, 200, await fetchNow("manuelt"));
    if (p === "/api/captcha") return send(res, 200, { img: await captcha() });
    if (p === "/api/login" && req.method === "POST") { const b = await readBody(req); return send(res, 200, await login(b.code || "")) }
    if (p === "/api/2fa" && req.method === "POST") { const b = await readBody(req); return send(res, 200, await verify2fa(b.code || "")) }
    if (p === "/api/last") { try { return send(res, 200, fs.readFileSync(LAST_FILE, "utf8")) } catch (e) { return send(res, 404, { error: "intet hentet endnu" }) } }

    let f = p === "/" ? "/index.html" : p === "/status" ? "/status.html" : p;
    f = path.normalize(path.join(PUB, f));
    if (!f.startsWith(PUB) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return send(res, 404, "Ikke fundet", "text/plain; charset=utf-8");
    send(res, 200, fs.readFileSync(f), TYPES[path.extname(f)] || "application/octet-stream");
  } catch (e) {
    log("Fejl i " + p + ": " + e.message);
    send(res, 500, { error: e.message });
  }
}).listen(PORT, () => {
  log(`Haulberegner kører på port ${PORT}. Henter hvert ${EVERY}. minut.`);
  if (!USER || !PASS) log("ADVARSEL: BASETAO_USER/BASETAO_PASS er ikke sat i .env");
  fetchNow("opstart").catch(e => setStatus("fejl", e.message)).finally(schedule);
});

for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, async () => { try { await ctx?.close() } catch (e) {} process.exit(0) });
