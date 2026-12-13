/* Anrufbuch – Cloud-Version
   Speicherung: verschlüsselt (AES-256-GCM) im versteckten App-Ordner von Google Drive.
   Datenmodell: Jede Änderung ist ein Protokolleintrag ("Op"). Jedes Gerät schreibt nur
   in seine eigenen Dateien, dadurch können sich Geräte nie gegenseitig überschreiben.
   Der aktuelle Stand entsteht durch Abspielen aller Protokolleinträge in Zeitreihenfolge. */
(() => {
"use strict";

// ---------- Konstanten ----------
const CFG = Object.assign({ CLIENT_ID: "" }, window.VNR_CONFIG || {});
const TEST = window.VNR_TEST || null;               // nur für automatische Tests
const DRIVE = (TEST && TEST.driveBase) || "https://www.googleapis.com";
const SCOPE = "https://www.googleapis.com/auth/drive.appdata";
const ITER = 600000;
const LSK = { device: "vnr2.deviceId", deviceName: "vnr2.deviceName", clientId: "vnr2.clientId", email: "vnr2.email", pending: "vnr2.pending.", lastBackup: "vnr2.lastBackup", client: "vnr2.client", activity: "vnr2.activity" };
const PRODUCTS = ["TeachToProtect", "ManageForWork Arbeitssicherheit", "Datenschutzmanagement", "Informationssicherheit", "CyberXperts", "LMS / Schulungen", "ELEX", "Sonstiges"];
const SOURCES = ["Webinar", "Download", "Bestandskontakt", "Empfehlung", "Kaltkontakt", "Sonstiges"];
const DEMO = { offen: "Offen", verschoben: "Verschoben", stattgefunden: "Stattgefunden", noshow: "No-Show", abgesagt: "Abgesagt" };
const DEAL = { offen: "Offen", angebot: "Angebot", vertrag: "Vertrag unterschrieben", bezahlt: "Kunde hat bezahlt", verloren: "Verloren" };
const PAY = { offen: "Nicht abgerechnet", abgerechnet: "Abgerechnet", bezahlt: "Bezahlt erhalten" };
const LADDER = [14, 30, 60, 90, 180, 270, 365];
const DEFAULTS = { product: "TeachToProtect", goalCalls: 65, goalQk: 15, goalTf: 10, feeAmount: 200, commissionRate: 5 };
// Auftraggeber: "a" = Provisionsvertrieb (bestehend), "b" = Stundenabrechnung ohne Kundendaten.
// Namen, Betriebsstätten usw. stehen nur in den verschlüsselten Einstellungen, nicht im Code.
const TYPES = {
  a: [
    { t: "AV", label: "Anrufversuch", btn: "AV", kpi: "AV", key: "a", main: true },
    { t: "K", label: "Kontakt", btn: "Kontakt", kpi: "K", key: "k", main: true },
    { t: "QK", label: "Qualifizierter Kontakt", kpi: "QK", key: "q", main: true },
    { t: "TF", label: "Terminfrage", kpi: "TF", key: "f" },
    { t: "T", label: "Termin", kpi: "Termine", key: "t" },
    { t: "NT", label: "Neuterminierung", kpi: "Neuterminierungen", key: "n" },
    { t: "ABSAGE", label: "Absage", kpi: "Absagen", key: "x" },
    { t: "EMAIL", label: "E-Mail", kpi: "E-Mails", key: "e" }
  ],
  b: [
    { t: "A", label: "Anwahlversuch", kpi: "A · Anwahl", key: "a", main: true },
    { t: "Z", label: "Zentrale / Vorzimmer", kpi: "Z · Zentrale", key: "z", main: true },
    { t: "K", label: "Kontakt ohne Entscheider", kpi: "K · Kontakt", key: "k", main: true },
    { t: "Q", label: "Qualifiziertes Gespräch", kpi: "Q · Qualifiziert", key: "q", main: true },
    { t: "O", label: "Angebot nachgefasst", kpi: "O · Angebot", key: "o" },
    { t: "T", label: "Termin", kpi: "T · Termine", key: "t" },
    { t: "N", label: "Neuterminierung", kpi: "N · Neuterm.", key: "n" },
    { t: "X", label: "Kein Bedarf / Absage", kpi: "X · Absage", key: "x" },
    { t: "E", label: "E-Mail", kpi: "E · E-Mail", key: "e" },
    { t: "W", label: "Wiedervorlage", kpi: "W · Wiedervorl.", key: "w" }
  ]
};
const GOALS = { a: [["calls", "goalCalls", "Ziel Gesamt"], ["QK", "goalQk", "Ziel QK"], ["TF", "goalTf", "Ziel TF"]], b: [["calls", "goalCalls", "Ziel Gesamt"], ["Q", "goalQ", "Ziel Q"]] };
const ACTIVITIES = ["Telefonie", "SAP-Dokumentation", "Recherche", "E-Mails", "Jour fixe", "Onboarding", "Wochenbericht", "Einrichtung", "Technik", "Sonstiges"];
const DEFAULTS_B = { name: "Lebenshilfe", goalCalls: 80, goalQ: 3, hourlyRate: 40, bonus: 100, vat: 19, sites: [], trades: [], sources: ["Bestandskunde", "Neukunde", "Offenes Angebot"] };
const BILL = { offen: "Nicht abgerechnet", abgerechnet: "Abgerechnet, Zahlung offen", bezahlt: "Bezahlt" };
const FIELD_LABELS = { nr: "Nr.", site: "Betriebsstätte", trade: "Gewerk", sap: "SAP-Vorgang", bonus: "Prämie", crmLink: "CRM-Link", email: "E-Mail", company: "Firma", product: "Produkt", appointmentDate: "Demo am", source: "Quelle", notes: "Notiz", demoStatus: "Demo-Status", dealStatus: "Abschluss", nextCheck: "Nächste Prüfung", contractDate: "Vertrag am", contractValue: "Vertragswert", customerPaidAt: "Erste Zahlung des Kunden am", paidSum: "Auftragswert 1. Jahr", feeAmount: "Pauschale", feeStatus: "Status Pauschale", feeInvoiceNo: "Rechnung Pauschale", feeInvoicedAt: "Pauschale abgerechnet am", feePaidAt: "Pauschale erhalten am", commRate: "Provisionssatz", commStatus: "Status Provision", commInvoiceNo: "Rechnung Provision", commInvoicedAt: "Provision abgerechnet am", commPaidAt: "Provision erhalten am", _del: "Gelöscht", createdAt: "Erstellt", legacyStatus: "Alter Status" };

// ---------- Hilfsfunktionen ----------
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const enc = new TextEncoder(), dec = new TextDecoder();
const nowIso = () => new Date().toISOString();
const ymd = d => d.toLocaleDateString("sv-SE");
const today = () => ymd(new Date());
const localDate = iso => iso ? ymd(new Date(iso)) : "";
const addDays = (day, n) => { const d = new Date(day + "T12:00:00"); d.setDate(d.getDate() + n); return ymd(d); };
const num = v => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const round2 = v => Math.round(v * 100) / 100;
const euro = v => new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" }).format(num(v));
const deNum = (v, d = 2) => num(v).toFixed(d).replace(".", ",");
const fmtDate = v => v ? new Intl.DateTimeFormat("de-DE").format(new Date(/T/.test(v) ? v : v + "T12:00:00")) : "–";
const fmtDateTime = v => v ? new Intl.DateTimeFormat("de-DE", { dateStyle: "short", timeStyle: "short" }).format(new Date(v)) : "–";
const fmtTime = v => v ? new Date(v).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" }) : "–";
const esc = s => String(s ?? "").replace(/[&<>'"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" }[c]));
const dur = m => `${Math.floor(m / 60)}:${String(Math.floor(m % 60)).padStart(2, "0")}`;
const randBytes = n => crypto.getRandomValues(new Uint8Array(n));
const randHex = n => [...randBytes(n)].map(b => b.toString(16).padStart(2, "0")).join("");
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : randHex(16));
const b64 = a => { const b = new Uint8Array(a); let s = ""; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(s); };
const unb64 = s => { const r = atob(s), o = new Uint8Array(r.length); for (let i = 0; i < r.length; i++) o[i] = r.charCodeAt(i); return o; };
const toLocalInput = iso => { if (!iso) return ""; const d = new Date(iso); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
const safeUrl = u => { try { const x = new URL(u); return ["http:", "https:"].includes(x.protocol) ? x.href : ""; } catch { return ""; } };
const EMAIL_RE = /[A-Z0-9._%+'-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const URL_RE = /https?:\/\/[^\s<>"']+/i;
const ls = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); return true; } catch { return false; } },
  del(k) { try { localStorage.removeItem(k); } catch {} }
};
class AuthError extends Error { constructor() { super("Google-Anmeldung abgelaufen"); this.auth = true; } }

let toastTimer;
function toast(msg, bad = false) { const el = $("#toast"); el.textContent = msg; el.classList.toggle("bad", bad); el.classList.add("show"); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove("show"), bad ? 5000 : 2200); }

// ---------- Gerät ----------
let deviceId = ls.get(LSK.device);
if (!/^[a-f0-9]{12}$/.test(deviceId || "")) { deviceId = randHex(6); ls.set(LSK.device, deviceId); }

// ---------- IndexedDB (nur für "Gerät merken") ----------
function idbOpen() { return new Promise((res, rej) => { const r = indexedDB.open("vnr-tracker", 1); r.onupgradeneeded = () => r.result.createObjectStore("kv"); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); }
async function idbDo(mode, fn) { const db = await idbOpen(); return new Promise((res, rej) => { const tx = db.transaction("kv", mode); const req = fn(tx.objectStore("kv")); tx.oncomplete = () => res(req && req.result); tx.onerror = () => rej(tx.error); }); }
const idbGet = k => idbDo("readonly", s => s.get(k)).catch(() => null);
const idbSet = (k, v) => idbDo("readwrite", s => s.put(v, k)).catch(() => null);
const idbDel = k => idbDo("readwrite", s => s.delete(k)).catch(() => null);

// ---------- Kryptografie ----------
async function deriveKek(password, salt, iter) {
  const base = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", salt, iterations: iter, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
const importDek = raw => crypto.subtle.importKey("raw", raw, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
async function wrapRaw(raw, password) {
  const salt = randBytes(16), iv = randBytes(12);
  const kek = await deriveKek(password, salt, ITER);
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, kek, raw);
  return { kdf: { alg: "PBKDF2-SHA256", iter: ITER, salt: b64(salt) }, iv: b64(iv), key: b64(ct) };
}
async function unwrapRaw(v, password) {
  const kek = await deriveKek(password, unb64(v.kdf.salt), v.kdf.iter);
  return new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(v.iv) }, kek, unb64(v.key)));
}
async function seal(key, obj) {
  const iv = randBytes(12);
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, enc.encode(JSON.stringify(obj)));
  return JSON.stringify({ f: "vnr-enc", v: 1, iv: b64(iv), d: b64(ct) });
}
async function unseal(key, text) {
  const w = JSON.parse(text);
  if (w.f !== "vnr-enc") throw new Error("Unbekanntes Dateiformat");
  const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(w.iv) }, key, unb64(w.d));
  return JSON.parse(dec.decode(pt));
}

// ---------- Google-Anmeldung ----------
let token = null, tokenExp = 0, tokenClient = null, tokenWaiters = [], gisReady = false;
const clientId = () => (CFG.CLIENT_ID || ls.get(LSK.clientId) || "").trim();
function loadGis() {
  if (TEST) { gisReady = true; return Promise.resolve(); }
  return new Promise((res, rej) => {
    if (window.google?.accounts?.oauth2) { gisReady = true; return res(); }
    const s = document.createElement("script");
    s.src = "https://accounts.google.com/gsi/client"; s.async = true;
    s.onload = () => { gisReady = true; res(); };
    s.onerror = () => rej(new Error("Der Google-Anmeldedienst ist nicht erreichbar. Internetverbindung prüfen."));
    document.head.appendChild(s);
  });
}
function ensureTokenClient() {
  if (tokenClient || TEST) return;
  tokenClient = google.accounts.oauth2.initTokenClient({
    client_id: clientId(), scope: SCOPE,
    callback: r => {
      const w = tokenWaiters; tokenWaiters = [];
      if (r.error || !google.accounts.oauth2.hasGrantedAllScopes(r, SCOPE)) { w.forEach(x => x.rej(new Error(r.error ? "Google-Anmeldung abgebrochen (" + r.error + ")" : "Bitte den Zugriff auf den App-Ordner in Google Drive erlauben."))); return; }
      token = r.access_token; tokenExp = Date.now() + (num(r.expires_in) || 3600) * 1000 - 60000;
      w.forEach(x => x.res());
    },
    error_callback: e => { const w = tokenWaiters; tokenWaiters = []; w.forEach(x => x.rej(new Error(e?.type === "popup_closed" ? "Anmeldefenster wurde geschlossen." : e?.type === "popup_failed_to_open" ? "Anmeldefenster wurde blockiert. Bitte Pop-ups für diese Seite erlauben." : "Google-Anmeldung fehlgeschlagen."))); }
  });
}
// Muss direkt aus einem Klick/Tastendruck aufgerufen werden (Pop-up-Blocker).
function requestToken(prompt) {
  if (TEST) { token = TEST.token; tokenExp = Date.now() + 3600e3; return Promise.resolve(); }
  ensureTokenClient();
  return new Promise((res, rej) => {
    tokenWaiters.push({ res, rej });
    if (tokenWaiters.length > 1) return;
    const hint = ls.get(LSK.email) || undefined;
    tokenClient.requestAccessToken({ prompt, login_hint: hint });
  });
}
let refreshing = false;
function maybeRefreshToken() { // bei jeder Bedienung: Token vor Ablauf erneuern
  if (!dek || refreshing || TEST) return;
  if (token && Date.now() < tokenExp - 10 * 60000) return;
  refreshing = true;
  requestToken("").then(() => { refreshing = false; if (dirty.size) scheduleSave(100); }).catch(() => { refreshing = false; });
}

// ---------- Google Drive ----------
async function api(method, url, body, headers = {}) {
  if (!token || Date.now() > tokenExp) { token = null; throw new AuthError(); }
  const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 45000);
  let r;
  try { r = await fetch(url, { method, headers: { Authorization: "Bearer " + token, ...headers }, body, signal: ctrl.signal, cache: "no-store" }); }
  catch (e) { throw new Error(navigator.onLine === false ? "Keine Internetverbindung" : "Google Drive nicht erreichbar"); }
  finally { clearTimeout(t); }
  if (r.status === 401) { token = null; throw new AuthError(); }
  if (!r.ok) { let m = ""; try { m = (await r.json()).error?.message || ""; } catch {} throw new Error(`Google Drive Fehler ${r.status}${m ? ": " + m : ""}`); }
  return r;
}
async function listFiles() {
  const out = []; let pt = "";
  do {
    const u = `${DRIVE}/drive/v3/files?spaces=appDataFolder&pageSize=1000&fields=${encodeURIComponent("nextPageToken,files(id,name,modifiedTime,size)")}${pt ? "&pageToken=" + encodeURIComponent(pt) : ""}`;
    const j = await (await api("GET", u)).json(); out.push(...(j.files || [])); pt = j.nextPageToken;
  } while (pt);
  return out;
}
const downloadFile = async id => (await api("GET", `${DRIVE}/drive/v3/files/${encodeURIComponent(id)}?alt=media`)).text();
async function createFile(name, text) {
  const bd = "vnr" + randHex(12);
  const meta = { name, parents: ["appDataFolder"], mimeType: "application/json" };
  const body = `--${bd}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${bd}\r\nContent-Type: application/json\r\n\r\n${text}\r\n--${bd}--`;
  return (await api("POST", `${DRIVE}/upload/drive/v3/files?uploadType=multipart&fields=id,name,modifiedTime,size`, body, { "Content-Type": "multipart/related; boundary=" + bd })).json();
}
const updateFile = async (id, text) => (await api("PATCH", `${DRIVE}/upload/drive/v3/files/${encodeURIComponent(id)}?uploadType=media&fields=id,name,modifiedTime,size`, text, { "Content-Type": "application/json" })).json();
const getEmail = async () => { try { return (await (await api("GET", `${DRIVE}/drive/v3/about?fields=user(emailAddress)`)).json()).user?.emailAddress || ""; } catch (e) { if (e.auth) throw e; return ""; } };

// ---------- Datenhaltung ----------
let dek = null, vault = null, vaultMeta = null;
const logs = new Map();        // Schlüssel -> Op-Liste. Eigene Dateien: Dateiname, fremde: "r:"+fileId
const fileMeta = new Map();    // eigener Dateiname -> Drive-Metadaten
const remoteMeta = new Map();  // fremde fileId -> modifiedTime
const confirmed = new Map();   // eigener Dateiname -> Anzahl bestätigt gespeicherter Ops
const dirty = new Set();
const blocked = new Set();     // eigene Dateien, die nicht gelesen werden konnten -> nie überschreiben
const readErrors = [];
let client = ls.get(LSK.client) === "b" ? "b" : "a";
let dbs = { a: emptyDb(), b: emptyDb() };
let db = dbs[client];
let lastSaveOk = null, syncState = "ok", syncMsg = "", retryDelay = 0, saveTimer = null, saving = false;

function emptyDb() { return { events: new Map(), sessions: new Map(), appointments: new Map(), settings: new Map(), devices: new Map(), billing: new Map(), reports: new Map() }; }
// Dateien von Auftraggeber b beginnen mit "b-" und lassen sich so getrennt endgültig löschen.
const FILE_RE = /^(b-)?(log|imp)_([a-f0-9]{12}|legacy)_([0-9A-Za-z-]+)\.json$/;
const isB = name => /^b-/.test(name);
const altNames = new Map();
function fileForOp(t, k = "a") {
  const base = `${k === "b" ? "b-" : ""}log_${deviceId}_${t.slice(0, 7)}.json`;
  if (!blocked.has(base)) return base;
  if (!altNames.has(base)) altNames.set(base, base.replace(".json", `-b${randHex(3)}.json`));
  return altNames.get(base);
}

function applyOp(d, o) {
  const coll = d[o.k === "b" ? "b" : "a"][o.c]; if (!coll) return;
  const prev = coll.get(o.r) || { id: o.r, _created: o.t, _dev: o.d };
  coll.set(o.r, Object.assign({}, prev, o.p, { _updated: o.t }));
}
// Zeitpunkt der letzten endgültigen Löschung von Auftraggeber b (alles davor gilt als nie vorhanden)
function purgeTime() { let pt = ""; for (const ops of logs.values()) for (const o of ops) if (o.c === "settings" && o.r === "purge" && !o.k && o.p?.b > pt) pt = o.p.b; return pt; }
function allOps(until) {
  const seen = new Set(), all = [], pt = purgeTime();
  for (const ops of logs.values()) for (const o of ops) { if (seen.has(o.i)) continue; seen.add(o.i); if (o.k === "b" && pt && o.t <= pt) continue; if (!until || o.t <= until) all.push(o); }
  all.sort((a, b) => a.t < b.t ? -1 : a.t > b.t ? 1 : a.d < b.d ? -1 : a.d > b.d ? 1 : 0);
  return all;
}
function buildDb(until) { const d = { a: emptyDb(), b: emptyDb() }; for (const o of allOps(until)) applyOp(d, o); return d; }
// Gelöschte b-Daten auch aus dem Speicher entfernen, damit sie nie wieder hochgeladen werden
function applyPurge() {
  const pt = purgeTime(); if (!pt) return;
  for (const [name, ops] of [...logs]) {
    if (!ops.some(o => o.k === "b" && o.t <= pt)) continue;
    const keep = ops.filter(o => !(o.k === "b" && o.t <= pt));
    if (name.startsWith("r:")) { logs.set(name, keep); continue; }
    fileMeta.delete(name); confirmed.delete(name);
    if (keep.length) { logs.set(name, keep); dirty.add(name); } else { logs.delete(name); dirty.delete(name); }
  }
}
function rebuild() { applyPurge(); dbs = buildDb(); db = dbs[client]; }

function addOps(list) {
  const t = nowIso();
  for (const x of list) {
    const k = x.k || client;
    const o = { i: uid(), t, d: deviceId, c: x.c, r: x.r, p: x.p };
    if (k === "b") o.k = "b";
    const name = fileForOp(t, k);
    if (!logs.has(name)) logs.set(name, []);
    logs.get(name).push(o); dirty.add(name);
    applyOp(dbs, o);
  }
  persistPending(); scheduleSave(); renderAll();
}
const put = (c, r, p, k) => addOps([{ c, r, p, k }]);
const live = (c, k = client) => [...dbs[k][c].values()].filter(r => !r._del);
const SA = () => Object.assign({}, DEFAULTS, dbs.a.settings.get("main") || {}, { name: dbs.a.settings.get("main")?.name || "VNR" });
const SB = () => Object.assign({}, DEFAULTS_B, dbs.b.settings.get("main") || {});
const S = () => client === "b" ? SB() : SA();
const clientName = k => (k === "b" ? SB() : SA()).name;

function unsavedCount() { let n = 0; for (const name of dirty) n += (logs.get(name)?.length || 0) - (confirmed.get(name) || 0); return Math.max(0, n); }

// Ungespeicherte Ops verschlüsselt lokal vorhalten (falls Tab geschlossen wird, bevor Drive bestätigt)
let pendingChain = Promise.resolve();
function persistPending() {
  if (!dek) return;
  const pend = [];
  for (const name of dirty) { const ops = logs.get(name) || []; pend.push(...ops.slice(confirmed.get(name) || 0)); }
  const key = LSK.pending + deviceId, vid = vault?.id;
  pendingChain = pendingChain.then(async () => { if (!pend.length) { ls.del(key); return; } ls.set(key, JSON.stringify({ vid, data: await seal(dek, pend) })); }).catch(() => {});
}
async function restorePending() {
  const raw = ls.get(LSK.pending + deviceId); if (!raw) return 0;
  try {
    const w = JSON.parse(raw); if (w.vid !== vault.id) return 0;
    const ops = await unseal(dek, w.data); const have = new Set(allOps().map(o => o.i)); let n = 0;
    for (const o of ops) { if (have.has(o.i)) continue; const name = fileForOp(o.t, o.k); if (!logs.has(name)) logs.set(name, []); logs.get(name).push(o); dirty.add(name); n++; }
    return n;
  } catch { return 0; }
}

function scheduleSave(delay = 600) { clearTimeout(saveTimer); if (syncState !== "error" && syncState !== "auth") setSync("saving"); saveTimer = setTimeout(flush, delay); }
async function flush() {
  if (saving) { scheduleSave(400); return; }
  if (!dirty.size) { setSync("ok"); return; }
  saving = true;
  try {
    for (const name of [...dirty]) {
      const ops = logs.get(name); const len = ops.length;
      const text = await seal(dek, { format: "vnr-log", v: 1, dev: deviceId, ops: ops.slice(0, len) });
      const meta = fileMeta.get(name);
      const res = meta ? await updateFile(meta.id, text) : await createFile(name, text);
      if (String(res.size) !== String(enc.encode(text).length)) throw new Error("Übertragung nicht bestätigt (Dateigröße weicht ab)");
      fileMeta.set(name, res); confirmed.set(name, len);
      if (ops.length === len) dirty.delete(name);
    }
    lastSaveOk = new Date(); retryDelay = 0;
    persistPending();
    if (dirty.size) { saving = false; scheduleSave(200); return; }
    setSync("ok");
  } catch (e) {
    retryDelay = Math.min(60000, retryDelay ? retryDelay * 2 : 3000);
    if (e.auth) setSync("auth", "Google-Verbindung erneuern");
    else setSync(navigator.onLine === false ? "offline" : "error", e.message);
    clearTimeout(saveTimer); saveTimer = setTimeout(flush, retryDelay);
  } finally { saving = false; renderSyncBits(); }
}
function setSync(state, msg = "") { syncState = state; syncMsg = msg; renderSyncBits(); }

async function loadAll(isRefresh = false) {
  const list = await listFiles();
  const todo = [];
  for (const f of list) {
    const m = FILE_RE.exec(f.name); if (!m) continue;
    if (m[3] === deviceId) { if (isRefresh) continue; todo.push({ f, m, own: true }); }
    else if (remoteMeta.get(f.id) !== f.modifiedTime) todo.push({ f, m, own: false });
  }
  let changed = false;
  for (let i = 0; i < todo.length; i += 4) {
    await Promise.all(todo.slice(i, i + 4).map(async ({ f, m, own }) => {
      let data;
      try { data = await unseal(dek, await downloadFile(f.id)); }
      catch (e) { if (e.auth) throw e; if (own) blocked.add(f.name); readErrors.push(f.name); return; }
      const ops = Array.isArray(data.ops) ? data.ops : [];
      if (m[1]) ops.forEach(o => { o.k = "b"; }); else ops.forEach(o => { delete o.k; });
      if (own) {
        const ex = logs.get(f.name);
        if (ex) { const ids = new Set(ex.map(o => o.i)); for (const o of ops) if (!ids.has(o.i)) ex.push(o); ex.sort((a, b) => a.t < b.t ? -1 : 1); dirty.add(f.name); }
        else { logs.set(f.name, ops); confirmed.set(f.name, ops.length); }
        const pm = fileMeta.get(f.name);
        if (!pm || pm.modifiedTime < f.modifiedTime) fileMeta.set(f.name, f);
      } else { logs.set("r:" + f.id, ops); remoteMeta.set(f.id, f.modifiedTime); }
      changed = true;
    }));
  }
  return changed;
}
let pollTimer = null, lastPoll = 0;
async function poll() {
  if (!dek || !token || document.hidden) return;
  lastPoll = Date.now();
  try { if (await loadAll(true)) { rebuild(); renderAll(); } if (syncState === "error" && !dirty.size) setSync("ok"); }
  catch (e) { if (e.auth) setSync(dirty.size ? "auth" : syncState, "Google-Verbindung erneuern"); }
  renderSyncBits();
}

// ---------- Anmeldung / Tresor ----------
function gateMsg(text, kind = "danger") { const el = $("#gateMsg"); el.hidden = !text; el.className = "notice " + kind; el.textContent = text || ""; }
let vaultMode = "unlock";
async function onGoogleClick() {
  gateMsg("");
  if (!TEST && !clientId()) {
    const v = $("#clientIdInput").value.trim();
    if (!/\.apps\.googleusercontent\.com$/.test(v)) { gateMsg("Bitte eine gültige Client-ID eintragen (endet auf .apps.googleusercontent.com)."); return; }
    ls.set(LSK.clientId, v);
  }
  const btn = $("#googleBtn"); btn.disabled = true; btn.textContent = "Anmeldung läuft …";
  try {
    await requestToken(ls.get(LSK.email) ? "" : "select_account");
    const email = await getEmail(); if (email) ls.set(LSK.email, email);
    await findVault();
  } catch (e) { gateMsg(e.message); btn.disabled = false; btn.textContent = "Mit Google anmelden"; }
}
async function findVault() {
  const list = await listFiles();
  const vf = list.filter(f => f.name === "vault.json");
  if (vf.length) {
    const vs = [];
    for (const f of vf) { try { vs.push({ f, v: JSON.parse(await downloadFile(f.id)) }); } catch (e) { if (e.auth) throw e; } }
    vs.sort((a, b) => (a.v.createdAt || "").localeCompare(b.v.createdAt || ""));
    if (!vs.length) throw new Error("Schlüsseldatei in Google Drive ist beschädigt.");
    vault = vs[0].v; vaultMeta = vs[0].f;
    const rem = await idbGet("dek:" + vault.id);
    if (rem && rem.key) {
      try { dek = rem.key; await verifyKey(list); gateMsg("Gerät erkannt, Daten werden geladen …", "info"); await openApp(true); return; }
      catch { dek = null; await idbDel("dek:" + vault.id); }
    }
    showVaultForm("unlock");
  } else showVaultForm("create");
}
async function verifyKey(list) {
  const f = list.find(x => FILE_RE.test(x.name)); if (!f) return;
  await unseal(dek, await downloadFile(f.id));
}
function showVaultForm(mode) {
  vaultMode = mode;
  $("#gateGoogle").hidden = true; $("#vaultForm").hidden = false;
  $("#vaultTitle").textContent = mode === "create" ? "Neues Anrufbuch einrichten" : "Anrufbuch entsperren";
  $("#vaultText").textContent = mode === "create"
    ? "Lege ein Passwort fest (mindestens 12 Zeichen). Es verschlüsselt alle Daten. Schreib es auf Papier und bewahre es sicher auf: Ohne dieses Passwort sind die Daten verloren, auch für mich nicht wiederherstellbar."
    : `Angemeldet als ${ls.get(LSK.email) || "Google-Konto"}. Gib dein Passwort ein.`;
  $("#vaultPw2Wrap").hidden = mode !== "create";
  $("#vaultBtn").textContent = mode === "create" ? "Anrufbuch anlegen" : "Entsperren";
  $("#deviceNameInput").value = ls.get(LSK.deviceName) || "";
  $("#deviceNameWrap").hidden = !!ls.get(LSK.deviceName) && mode !== "create";
  setTimeout(() => $("#vaultPw").focus(), 30);
}
async function onVaultSubmit(e) {
  e.preventDefault(); gateMsg("");
  const pw = $("#vaultPw").value, name = $("#deviceNameInput").value.trim();
  if (!ls.get(LSK.deviceName) && !name) { gateMsg("Bitte einen Namen für dieses Gerät eintragen."); return; }
  if (name) ls.set(LSK.deviceName, name.slice(0, 30));
  const btn = $("#vaultBtn"); btn.disabled = true;
  try {
    if (vaultMode === "create") {
      if (pw.length < 12) throw new Error("Das Passwort muss mindestens 12 Zeichen haben.");
      if (pw !== $("#vaultPw2").value) throw new Error("Die Passwörter stimmen nicht überein.");
      btn.textContent = "Wird angelegt …";
      const again = (await listFiles()).some(f => f.name === "vault.json");
      if (again) { btn.disabled = false; await findVault(); throw new Error("Auf einem anderen Gerät wurde inzwischen ein Anrufbuch angelegt. Bitte mit dessen Passwort entsperren."); }
      const raw = randBytes(32);
      vault = { format: "vnr-tracker-vault", v: 1, id: randHex(8), createdAt: nowIso(), ...(await wrapRaw(raw, pw)) };
      dek = await importDek(raw); raw.fill(0);
      vaultMeta = await createFile("vault.json", JSON.stringify(vault));
    } else {
      btn.textContent = "Wird entsperrt …";
      let raw; try { raw = await unwrapRaw(vault, pw); } catch { throw new Error("Falsches Passwort."); }
      dek = await importDek(raw); raw.fill(0);
    }
    if ($("#rememberDevice").checked) await idbSet("dek:" + vault.id, { key: dek, at: nowIso() });
    $("#vaultPw").value = ""; $("#vaultPw2").value = "";
    await openApp(false);
  } catch (err) { gateMsg(err.auth ? "Google-Sitzung abgelaufen, bitte Seite neu laden." : err.message); btn.disabled = false; btn.textContent = vaultMode === "create" ? "Anrufbuch anlegen" : "Entsperren"; }
}
async function openApp() {
  gateMsg("Daten werden geladen …", "info");
  await loadAll(false);
  const restored = await restorePending();
  rebuild();
  const dev = dbs.a.devices.get(deviceId);
  const name = ls.get(LSK.deviceName) || "Gerät";
  if (!dev || dev.name !== name || localDate(dev.lastSeen) !== today()) put("devices", deviceId, { name, lastSeen: nowIso(), platform: navigator.platform || "" }, "a");
  if (dirty.size) scheduleSave(100);
  $("#gate").hidden = true; $("#app").hidden = false;
  initForms(); applyClient(); renderAll();
  if (restored) toast(`${restored} zuvor nicht übertragene Einträge werden jetzt gespeichert.`);
  if (readErrors.length) toast(`${readErrors.length} Datei(en) konnten nicht gelesen werden – siehe Daten & Sicherheit.`, true);
  pollTimer = setInterval(poll, 60000);
  setSync(dirty.size ? "saving" : "ok");
}

// ---------- Telefonie ----------
const typeLabel = (t, k = client) => TYPES[k].find(x => x.t === t)?.label || t;
const mainTypes = (k = client) => TYPES[k].filter(x => x.main).map(x => x.t);
function counts(events, k = client) { const o = {}; TYPES[k].forEach(x => o[x.t] = 0); for (const e of events) if (o[e.type] !== undefined) o[e.type]++; o.calls = mainTypes(k).reduce((t, x) => t + o[x], 0); return o; }
const countRule = (k = client) => `Gesamt = ${mainTypes(k).join(" + ")}`;
const todayEvents = () => live("events").filter(e => e.date === today());
function recordEvent(type, extra = {}) {
  if (!TYPES[client].some(x => x.t === type)) return;
  const id = uid();
  put("events", id, { type, date: today(), ts: nowIso(), dev: deviceId, ...extra });
  toast(`${typeLabel(type)} erfasst`);
}
function undoLast() {
  const ev = todayEvents().sort((a, b) => b.ts.localeCompare(a.ts))[0]; if (!ev) return;
  const ops = [{ c: "events", r: ev.id, p: { _del: true } }];
  if (ev.type === "T" && ev.appointmentId) {
    if (!confirm("Der letzte Eintrag ist ein Termin. Termin und Zählung zurücknehmen?")) return;
    ops.push({ c: "appointments", r: ev.appointmentId, p: { _del: true } });
  }
  addOps(ops); toast("Letzten Eintrag zurückgenommen");
}
function activeSession(k = client) { return live("sessions", k).filter(s => !s.endAt).sort((a, b) => (b.startAt || "").localeCompare(a.startAt || ""))[0] || null; }
function elapsedMs(a, at = Date.now()) { if (!a) return 0; const end = a.pausedAt ? new Date(a.pausedAt).getTime() : at; return Math.max(0, end - new Date(a.startAt).getTime() - num(a.pauseMs)); }
function sessionMinutes(s) { return s.endAt ? num(s.minutes) : elapsedMs(s) / 60000; }
function closePatch(a, endAt = nowIso()) {
  const endMs = new Date(endAt).getTime();
  let pauseMs = num(a.pauseMs); if (a.pausedAt) pauseMs += Math.max(0, endMs - new Date(a.pausedAt).getTime());
  return { endAt, pausedAt: null, pauseMs, minutes: Math.max(0, (endMs - new Date(a.startAt).getTime() - pauseMs) / 60000) };
}
// Tätigkeit (nur Auftraggeber b, Abrechnung nach Stunden)
function curActivity() {
  if (client !== "b") return {};
  const act = ACTIVITIES.includes($("#activity").value) ? $("#activity").value : ACTIVITIES[0];
  return { activity: act, activityNote: act === "Sonstiges" ? $("#activityNote").value.trim().slice(0, 80) : "" };
}
const actDiffers = (a, act) => client === "b" && ((a.activity || "") !== act.activity || (a.activityNote || "") !== act.activityNote);
const newSession = act => ({ c: "sessions", r: uid(), p: { date: today(), startAt: nowIso(), pauseMs: 0, pausedAt: null, endAt: null, dev: deviceId, ...act } });
function startTimer() {
  const ops = [], other = client === "a" ? "b" : "a", oa = activeSession(other);
  if (oa) { // Es läuft immer nur eine Arbeitszeit, auch über beide Auftraggeber hinweg.
    if (oa.date !== today()) { toast(`Bei „${clientName(other)}“ läuft noch eine Arbeitszeit vom ${fmtDate(oa.date)}. Bitte dort zuerst das Ende nachtragen.`, true); return; }
    ops.push({ c: "sessions", r: oa.id, p: closePatch(oa), k: other });
  }
  const a = activeSession(), act = curActivity();
  if (!a) ops.push(newSession(act));
  else if (a.pausedAt) {
    if (actDiffers(a, act)) ops.push({ c: "sessions", r: a.id, p: closePatch(a) }, newSession(act));
    else ops.push({ c: "sessions", r: a.id, p: { pauseMs: num(a.pauseMs) + (Date.now() - new Date(a.pausedAt).getTime()), pausedAt: null } });
  } else return;
  addOps(ops);
  if (oa) toast(`Arbeitszeit bei „${clientName(other)}“ beendet, hier gestartet`);
}
function changeActivity() {
  ls.set(LSK.activity, $("#activity").value);
  $("#activityNoteWrap").hidden = $("#activity").value !== "Sonstiges";
  const a = activeSession(), act = curActivity();
  if (!a || a.pausedAt || !actDiffers(a, act)) return;
  if (!a.activity || a.activity === act.activity) { put("sessions", a.id, { activity: act.activity, activityNote: act.activityNote }); return; }
  addOps([{ c: "sessions", r: a.id, p: closePatch(a) }, newSession(act)]);
  toast(`Tätigkeit gewechselt: ${act.activity}`);
}
function pauseTimer() { const a = activeSession(); if (a && !a.pausedAt) put("sessions", a.id, { pausedAt: nowIso() }); }
function endTimer(endAtIso) {
  const a = activeSession(); if (!a) return;
  put("sessions", a.id, closePatch(a, endAtIso || nowIso()));
  toast("Arbeitszeit gespeichert");
}
async function fixStaleSession() {
  const a = activeSession(); if (!a) return;
  const r = await ask("Arbeitsende nachtragen", `Die Arbeitszeit vom ${fmtDate(a.date)} (Beginn ${fmtTime(a.startAt)}) wurde nicht beendet.`, [{ name: "end", label: "Ende um", type: "time", value: a.pausedAt ? fmtTime(a.pausedAt) : "" }]);
  if (!r || !r.end) return;
  const end = new Date(`${a.date}T${r.end}:00`);
  if (end <= new Date(a.startAt)) { toast("Ende muss nach dem Beginn liegen", true); return; }
  endTimer(end.toISOString());
}

// ---------- Termine ----------
function ladderNext(demoIso, from = today()) {
  const d0 = localDate(demoIso) || today();
  for (const n of LADDER) { const c = addDays(d0, n); if (c > from) return c; }
  let c = addDays(d0, LADDER[LADDER.length - 1]);
  while (c <= from) c = addDays(c, 180);
  return c;
}
const custLabel = a => a.company && a.email ? `${a.company} · ${a.email}` : (a.email || a.company || (a.crmLink ? "CRM-Link" : "ohne Kennung"));
function commAmount(a) { return round2(num(a.paidSum) * num(a.commRate ?? SA().commissionRate) / 100); }
function demoClass(s) { return s === "stattgefunden" ? "done" : ["noshow", "abgesagt"].includes(s) ? "bad" : s === "verschoben" ? "warn" : ""; }
function dealClass(s) { return s === "bezahlt" ? "done" : s === "verloren" ? "bad" : ["angebot", "vertrag"].includes(s) ? "warn" : ""; }

function fillSelect(el, entries, withAll) {
  el.innerHTML = (withAll ? `<option value="">${withAll}</option>` : "") + entries.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join("");
}
let formsReady = false;
function initForms() {
  if (formsReady) return; formsReady = true;
  const P = PRODUCTS.map(p => [p, p]);
  fillSelect($("#fProduct"), P); fillSelect($("#apProduct"), P, "Alle"); fillSelect($("#arProduct"), P, "Alle");
  fillSelect($("#fSource"), SOURCES.map(s => [s, s]));
  fillSelect($("#fDemo"), Object.entries(DEMO)); fillSelect($("#apDemo"), Object.entries(DEMO), "Alle");
  fillSelect($("#fDeal"), Object.entries(DEAL)); fillSelect($("#apDeal"), Object.entries(DEAL), "Alle");
  fillSelect($("#fFeeStatus"), Object.entries(PAY)); fillSelect($("#fCommStatus"), Object.entries(PAY));
  fillSelect($("#bStatus"), Object.entries(DEMO)); fillSelect($("#bfStatus"), Object.entries(DEMO), "Alle");
  const A = ACTIVITIES.map(a => [a, a]);
  fillSelect($("#activity"), A); fillSelect($("#manualActivity"), A);
  $("#activity").value = ACTIVITIES.includes(ls.get(LSK.activity)) ? ls.get(LSK.activity) : ACTIVITIES[0];
  $("#activityNoteWrap").hidden = $("#activity").value !== "Sonstiges";
  $("#manualDate").value = today();
  $("#billMonth").value = today().slice(0, 7); $("#weekDay").value = today();
  setRange("an", "month"); setRange("ar", "all"); setRange("anb", "month");
}

// ---------- Auftraggeber ----------
function applyClient() {
  db = dbs[client];
  document.body.classList.toggle("client-a", client === "a"); document.body.classList.toggle("client-b", client === "b");
  fillSelect($("#arType"), TYPES[client].map(x => [x.t, x.label]), "Alle");
  buildTracker();
  const cur = $(".view.active")?.id, swap = { appointments: "appointmentsB", appointmentsB: "appointments", commission: "billingB", billingB: "commission", analysis: "analysisB", analysisB: "analysis" };
  const btn = $(`nav button[data-view="${cur}"]`);
  if (btn && btn.dataset.only && btn.dataset.only !== client) showView(swap[cur] || "tracker");
}
function switchClient(k) {
  if (k === client || dialogOpen()) return;
  client = k; ls.set(LSK.client, k); applyClient(); renderAll();
  toast(`Auftraggeber: ${clientName(k)}`);
}
function showView(id) { $$("nav button").forEach(x => x.classList.toggle("active", x.dataset.view === id)); $$(".view").forEach(v => v.classList.toggle("active", v.id === id)); }
function buildTracker() {
  const T = TYPES[client];
  $("#goalBar").innerHTML = GOALS[client].map(([, key, label]) => `<div class="field small"><label for="g_${key}">${esc(label)}</label><input id="g_${key}" data-goal="${key}" type="number" min="0" step="1"></div>`).join("");
  const tile = (id, name) => `<div class="kpi"><div class="name">${esc(name)}</div><div id="kpi_${id}" class="value">0</div><div id="goal_${id}" class="goal"></div></div>`;
  $("#kpiMain").innerHTML = tile("calls", "Gesamt") + T.filter(x => x.main).map(x => tile(x.t, x.kpi)).join("");
  $("#kpiExtra").innerHTML = T.filter(x => !x.main).map(x => tile(x.t, x.kpi)).join("");
  const btn = x => `<button type="button" class="action${x.main ? "" : " secondary"}" ${x.t === "T" ? 'data-appt="1"' : `data-event="${x.t}"`}>${esc(x.btn || x.label)}<span class="shortcut">${x.key.toUpperCase()}</span></button>`;
  $("#actMain").innerHTML = T.filter(x => x.main).map(btn).join("");
  $("#actExtra").innerHTML = T.filter(x => !x.main).map(btn).join("");
  $("#actMain").style.setProperty("--cols", T.filter(x => x.main).length);
  $("#kpiMain").style.setProperty("--cols", T.filter(x => x.main).length + 1);
  $("#kpiExtra").style.setProperty("--cols", client === "b" ? 3 : T.filter(x => !x.main).length);
  $("#actExtra").style.setProperty("--cols", client === "b" ? 3 : T.filter(x => !x.main).length);
  $("#countRuleText").textContent = `${countRule()}. ${T.filter(x => !x.main).map(x => x.label).join(", ")} werden getrennt erfasst.`;
  $("#keyHelpText").textContent = `Solange kein Eingabefeld und kein Fenster aktiv ist: ${T.map(x => x.key.toUpperCase()).join(", ")}. Gedrückt gehaltene Tasten zählen nur einmal.`;
}
function renderHeader() {
  $("#swA").textContent = clientName("a"); $("#swB").textContent = clientName("b");
  $$(".switch button").forEach(b => b.classList.toggle("on", b.dataset.client === client));
  const other = client === "a" ? "b" : "a", n = checkCount(other);
  const sw = other === "a" ? $("#swA") : $("#swB");
  if (n) sw.insertAdjacentHTML("beforeend", ` <span class="badge" title="Termine zu prüfen">${n}</span>`);
  $("#clientTag").textContent = clientName(client);
  document.title = `Anrufbuch · ${clientName(client)}`;
}
const openAppt = id => client === "b" ? openB(id) : openAppointment(id);

function openAppointment(id = "") {
  const a = id ? db.appointments.get(id) : null; const s = S();
  $("#apId").value = a?.id || "";
  $("#apTitle").textContent = a ? "Termin bearbeiten" : "Termin erfassen";
  $("#fCrm").value = a?.crmLink || ""; $("#fEmail").value = a?.email || ""; $("#fCompany").value = a?.company || "";
  $("#fProduct").value = a?.product || s.product;
  $("#fDate").value = toLocalInput(a?.appointmentDate || new Date(Date.now() + 86400000).toISOString());
  $("#fSource").value = a?.source || SOURCES[0]; $("#fDemo").value = a?.demoStatus || "offen"; $("#fNotes").value = a?.notes || "";
  $("#fDeal").value = a?.dealStatus || "offen"; $("#fNext").value = a?.nextCheck || "";
  $("#fContractDate").value = a?.contractDate || ""; $("#fContractValue").value = a?.contractValue ?? "";
  $("#fPaidAt").value = a?.customerPaidAt || ""; $("#fPaidSum").value = a?.paidSum ?? "";
  $("#fFee").value = a?.feeAmount ?? s.feeAmount; $("#fFeeStatus").value = a?.feeStatus || "offen"; $("#fFeeInv").value = a?.feeInvoiceNo || ""; $("#fFeeInvAt").value = a?.feeInvoicedAt || ""; $("#fFeePaidAt").value = a?.feePaidAt || "";
  $("#fRate").value = a?.commRate ?? s.commissionRate; $("#fCommStatus").value = a?.commStatus || "offen"; $("#fCommInv").value = a?.commInvoiceNo || ""; $("#fCommInvAt").value = a?.commInvoicedAt || ""; $("#fCommPaidAt").value = a?.commPaidAt || "";
  $("#dealDetails").open = !!a && a.demoStatus === "stattgefunden"; $("#payDetails").open = false;
  $("#historyDetails").hidden = !a; $("#historyDetails").open = false;
  $("#apDelete").hidden = !a; $("#apError").hidden = true;
  if (a) renderHistory(a.id);
  updateCommCalc();
  $("#apDialog").showModal();
  setTimeout(() => (a ? $("#fDemo") : $("#fCrm")).focus(), 30);
}
function updateCommCalc() { const v = num($("#fPaidSum").value) * num($("#fRate").value) / 100; $("#commCalc").textContent = num($("#fPaidSum").value) ? `Provision: ${euro(round2(v))} (${deNum($("#fRate").value, 1)} % vom Auftragswert 1. Jahr ${euro($("#fPaidSum").value)})` : "Provision wird berechnet, sobald der Auftragswert für das erste Jahr eingetragen ist."; }
function smartPaste(e) {
  const text = (e.clipboardData || window.clipboardData)?.getData("text") || "";
  const url = (text.match(URL_RE) || [])[0], mail = (text.match(EMAIL_RE) || [])[0];
  if (url && mail && text.trim() !== url && text.trim() !== mail) {
    e.preventDefault(); $("#fCrm").value = url; $("#fEmail").value = mail; toast("Link und E-Mail übernommen");
  }
}
function saveAppointment(e) {
  e.preventDefault();
  const id = $("#apId").value, old = id ? db.appointments.get(id) : null;
  const err = m => { const el = $("#apError"); el.textContent = m; el.hidden = false; };
  const link = $("#fCrm").value.trim(), email = $("#fEmail").value.trim();
  if (link && !safeUrl(link)) return err("Der CRM-Link muss mit http:// oder https:// beginnen.");
  if (email && !EMAIL_RE.test(email)) return err("Die E-Mail-Adresse sieht nicht gültig aus.");
  if (!$("#fDate").value) return err("Bitte Datum und Uhrzeit der Demo eintragen.");
  if (!link && !email && !$("#fCompany").value.trim() && !confirm("Ohne E-Mail, CRM-Link oder Firma kannst du diesen Termin später nicht im CRM wiederfinden. Trotzdem speichern?")) return;
  const optNum = v => v === "" ? null : num(v);
  const p = {
    crmLink: link, email, company: $("#fCompany").value.trim(), product: $("#fProduct").value,
    appointmentDate: new Date($("#fDate").value).toISOString(), source: $("#fSource").value, notes: $("#fNotes").value.trim(),
    demoStatus: $("#fDemo").value, dealStatus: $("#fDeal").value, nextCheck: $("#fNext").value || null,
    contractDate: $("#fContractDate").value || null, contractValue: optNum($("#fContractValue").value),
    customerPaidAt: $("#fPaidAt").value || null, paidSum: optNum($("#fPaidSum").value),
    feeAmount: num($("#fFee").value), feeStatus: $("#fFeeStatus").value, feeInvoiceNo: $("#fFeeInv").value.trim(), feeInvoicedAt: $("#fFeeInvAt").value || null, feePaidAt: $("#fFeePaidAt").value || null,
    commRate: num($("#fRate").value), commStatus: $("#fCommStatus").value, commInvoiceNo: $("#fCommInv").value.trim(), commInvoicedAt: $("#fCommInvAt").value || null, commPaidAt: $("#fCommPaidAt").value || null
  };
  if (p.dealStatus === "bezahlt" && !num(p.paidSum)) return err("Bei „Kunde hat bezahlt“ bitte den Auftragswert für das erste Jahr eintragen.");
  if (p.dealStatus === "bezahlt" && !p.customerPaidAt) p.customerPaidAt = today();
  if (p.demoStatus === "stattgefunden" && !p.nextCheck && !["bezahlt", "verloren"].includes(p.dealStatus)) p.nextCheck = ladderNext(p.appointmentDate);
  if (old) {
    const diff = {}; for (const k of Object.keys(p)) if (JSON.stringify(old[k] ?? null) !== JSON.stringify(p[k] ?? null) && !(old[k] === undefined && (p[k] === "" || p[k] === null))) diff[k] = p[k];
    if (Object.keys(diff).length) put("appointments", id, diff);
    toast(Object.keys(diff).length ? "Termin aktualisiert" : "Keine Änderung");
  } else {
    const nid = uid();
    addOps([
      { c: "appointments", r: nid, p: { ...p, createdAt: nowIso() } },
      { c: "events", r: uid(), p: { type: "T", date: today(), ts: nowIso(), product: p.product, appointmentId: nid, dev: deviceId } },
      ...(p.product !== S().product ? [{ c: "settings", r: "main", p: { product: p.product } }] : [])
    ]);
    toast("Termin gespeichert");
  }
  $("#apDialog").close();
}
function deleteAppointment() {
  const id = $("#apId").value; if (!id) return;
  if (!confirm("Diesen Termin löschen? (Er bleibt im Protokoll und kann wiederhergestellt werden.)")) return;
  const ops = [{ c: "appointments", r: id, p: { _del: true } }];
  const evs = live("events").filter(e => e.appointmentId === id);
  if (evs.length && confirm("Soll auch die Zählung „Termin“ vom Buchungstag entfernt werden? (Nur wählen, wenn der Termin versehentlich erfasst wurde.)")) evs.forEach(e => ops.push({ c: "events", r: e.id, p: { _del: true } }));
  addOps(ops); $("#apDialog").close(); toast("Termin gelöscht");
}
function renderHistory(id, target = "#historyList") {
  const ops = allOps().filter(o => o.c === "appointments" && o.r === id);
  const devName = d => dbs.a.devices.get(d)?.name || (d === "legacy" ? "Alter Tracker" : "Gerät");
  $(target).innerHTML = ops.slice().reverse().map(o => {
    const parts = Object.entries(o.p).map(([k, v]) => {
      let val = v; if (k === "demoStatus") val = DEMO[v] || v; else if (k === "dealStatus") val = DEAL[v] || v; else if (/Status$/.test(k)) val = PAY[v] || v; else if (k === "appointmentDate") val = fmtDateTime(v); else if (k === "_del") val = v ? "ja" : "wiederhergestellt";
      return `${esc(FIELD_LABELS[k] || k)}: <b>${esc(val === null || val === "" ? "–" : val)}</b>`;
    }).join(", ");
    return `<div><span class="muted">${fmtDateTime(o.t)} · ${esc(devName(o.d))}</span><br>${parts}</div>`;
  }).join("") || "<div>Keine Einträge</div>";
}

// ---------- Termine Auftraggeber b (ohne Kundendaten) ----------
const SAP_RE = /^(?=.*\d)[A-Za-z0-9./ -]{1,30}$/;
const bLabel = a => `Termin #${a.nr || "?"}${a.site ? " · " + a.site : ""}`;
const apLabel = a => client === "b" ? bLabel(a) : custLabel(a);
function optList(el, list, cur, empty = "– keine Angabe –") {
  const items = [...list]; if (cur && !items.includes(cur)) items.push(cur);
  el.innerHTML = `<option value="">${esc(empty)}</option>` + items.map(x => `<option value="${esc(x)}">${esc(x)}</option>`).join("");
  el.value = cur || "";
}
function openB(id = "") {
  const a = id ? dbs.b.appointments.get(id) : null, s = SB();
  $("#bId").value = a?.id || "";
  $("#bTitle").textContent = a ? `${bLabel(a)} bearbeiten` : "Termin erfassen";
  $("#bDate").value = toLocalInput(a?.appointmentDate || new Date(Date.now() + 86400000).toISOString());
  $("#bStatus").value = a?.demoStatus || "offen";
  optList($("#bSite"), s.sites, a?.site); optList($("#bTrade"), s.trades, a?.trade); optList($("#bSource"), s.sources, a ? a.source : (s.lastSource || ""));
  $("#bSap").value = a?.sap || ""; $("#bBonus").value = a?.bonus ?? s.bonus;
  $("#bListHint").hidden = !!(s.sites.length && s.trades.length);
  $("#bHistoryDetails").hidden = !a; $("#bHistoryDetails").open = false;
  $("#bDelete").hidden = !a; $("#bError").hidden = true;
  if (a) renderHistory(a.id, "#bHistoryList");
  $("#bDialog").showModal();
  setTimeout(() => (a ? $("#bStatus") : $("#bDate")).focus(), 30);
}
function saveB(e) {
  e.preventDefault();
  const id = $("#bId").value, old = id ? dbs.b.appointments.get(id) : null;
  const err = m => { const el = $("#bError"); el.textContent = m; el.hidden = false; };
  if (!$("#bDate").value) return err("Bitte Datum und Uhrzeit des Termins eintragen.");
  const sap = $("#bSap").value.trim();
  if (sap && !SAP_RE.test(sap)) return err("Die SAP-Vorgangsnummer darf nur Ziffern, Buchstaben, Punkt, Bindestrich und Schrägstrich enthalten und muss mindestens eine Ziffer haben. Keine Namen eintragen.");
  const p = { appointmentDate: new Date($("#bDate").value).toISOString(), demoStatus: $("#bStatus").value, site: $("#bSite").value, trade: $("#bTrade").value, source: $("#bSource").value, sap, bonus: Math.max(0, num($("#bBonus").value)) };
  if (old) {
    const diff = {}; for (const k of Object.keys(p)) if (JSON.stringify(old[k] ?? null) !== JSON.stringify(p[k] ?? null) && !(old[k] === undefined && p[k] === "")) diff[k] = p[k];
    if (Object.keys(diff).length) put("appointments", id, diff, "b");
    toast(Object.keys(diff).length ? "Termin aktualisiert" : "Keine Änderung");
  } else {
    const nid = uid(), nr = Math.max(0, ...[...dbs.b.appointments.values()].map(x => num(x.nr))) + 1;
    addOps([
      { c: "appointments", r: nid, p: { ...p, nr, createdAt: nowIso() }, k: "b" },
      { c: "events", r: uid(), p: { type: "T", date: today(), ts: nowIso(), appointmentId: nid, dev: deviceId }, k: "b" },
      ...(p.source && p.source !== SB().lastSource ? [{ c: "settings", r: "main", p: { lastSource: p.source }, k: "b" }] : [])
    ]);
    toast(`Termin #${nr} gespeichert`);
  }
  $("#bDialog").close();
}
function deleteB() {
  const id = $("#bId").value; if (!id) return;
  if (!confirm("Diesen Termin löschen? (Er bleibt im Protokoll und kann wiederhergestellt werden.)")) return;
  const ops = [{ c: "appointments", r: id, p: { _del: true }, k: "b" }];
  const evs = live("events", "b").filter(e => e.appointmentId === id);
  if (evs.length && confirm("Soll auch die Zählung „Termin“ vom Buchungstag entfernt werden? (Nur wählen, wenn der Termin versehentlich erfasst wurde.)")) evs.forEach(e => ops.push({ c: "events", r: e.id, p: { _del: true }, k: "b" }));
  addOps(ops); $("#bDialog").close(); toast("Termin gelöscht");
}
function renderAppointmentsB() {
  const s = SB(), fs = $("#bfStatus").value, fsite = $("#bfSite").value, from = $("#bfFrom").value || "0000", to = $("#bfTo").value || "9999";
  const sites = [...new Set([...s.sites, ...live("appointments", "b").map(a => a.site).filter(Boolean)])];
  if ($("#bfSite").dataset.k !== sites.join("|")) { const v = $("#bfSite").value; fillSelect($("#bfSite"), sites.map(x => [x, x]), "Alle"); $("#bfSite").value = sites.includes(v) ? v : ""; $("#bfSite").dataset.k = sites.join("|"); }
  const rows = live("appointments", "b").filter(a => (!fs || (a.demoStatus || "offen") === fs) && (!fsite || a.site === fsite) && localDate(a.appointmentDate) >= from && localDate(a.appointmentDate) <= to)
    .sort((a, b) => (b.appointmentDate || "").localeCompare(a.appointmentDate || ""));
  $("#bCount").textContent = `${rows.length} Termin${rows.length === 1 ? "" : "e"} · davon stattgefunden: ${rows.filter(a => a.demoStatus === "stattgefunden").length}`;
  $("#bRows").innerHTML = rows.length ? rows.slice(0, 1000).map(a => {
    const m = localDate(a.appointmentDate).slice(0, 7), bill = dbs.b.billing.get(m);
    return `<tr><td>${esc(a.nr || "")}</td><td class="nowrap">${fmtDateTime(a.appointmentDate)}</td><td>${esc(a.site || "–")}</td><td>${esc(a.trade || "–")}</td><td>${esc(a.source || "–")}</td><td>${esc(a.sap || "–")}</td><td><span class="status ${demoClass(a.demoStatus)}">${esc(DEMO[a.demoStatus || "offen"])}</span></td><td class="right nowrap">${a.demoStatus === "stattgefunden" ? euro(a.bonus) : "–"}</td><td class="nowrap">${a.demoStatus === "stattgefunden" ? esc(monthName(m)) + (bill && bill.status !== "offen" ? " ✓" : "") : ""}</td><td><button class="mini" data-act="edit" data-id="${a.id}">Bearbeiten</button></td></tr>`;
  }).join("") : `<tr><td colspan="10" class="empty">Keine Termine gefunden.</td></tr>`;
}

// ---------- Prüfliste ----------
function checkLists(k = client) {
  const now = new Date().toISOString(), t = today();
  const aps = live("appointments", k);
  const demo = aps.filter(a => ["offen", "verschoben"].includes(a.demoStatus || "offen") && a.appointmentDate && a.appointmentDate < now).sort((a, b) => a.appointmentDate.localeCompare(b.appointmentDate));
  const deal = k === "b" ? [] : aps.filter(a => a.demoStatus === "stattgefunden" && ["offen", "angebot", "vertrag"].includes(a.dealStatus || "offen") && (!a.nextCheck || a.nextCheck <= t)).sort((a, b) => (a.nextCheck || "").localeCompare(b.nextCheck || ""));
  return { demo, deal };
}
const checkCount = k => { const l = checkLists(k); return l.demo.length + l.deal.length; };
function itemHead(a, extra) {
  if (client === "b") return `<div><div class="who">${esc(bLabel(a))}</div><div class="meta">Termin ${fmtDateTime(a.appointmentDate)}${a.trade ? " · " + esc(a.trade) : ""}${a.sap ? " · SAP " + esc(a.sap) : ""}${extra ? " · " + extra : ""}</div></div>`;
  return `<div><div class="who">${esc(custLabel(a))}</div><div class="meta">${esc(a.product)} · Demo ${fmtDateTime(a.appointmentDate)}${extra ? " · " + extra : ""}</div>${a.notes ? `<div class="meta">${esc(a.notes.slice(0, 160))}</div>` : ""}</div>`;
}
const crmBtns = a => client === "b" ? `<button class="mini" data-act="edit" data-id="${a.id}">Bearbeiten</button>` : `${safeUrl(a.crmLink || "") ? `<button class="mini" data-act="crm" data-id="${a.id}">CRM öffnen</button>` : ""}${a.email ? `<button class="mini" data-act="mail" data-id="${a.id}">E-Mail kopieren</button>` : ""}<button class="mini" data-act="edit" data-id="${a.id}">Bearbeiten</button>`;
function renderCheck() {
  const { demo, deal } = checkLists();
  $("#checkDemo").innerHTML = demo.length ? demo.map(a => `<div class="check-item">${itemHead(a, a.demoStatus === "verschoben" ? "verschoben" : "")}<div class="row-actions">${crmBtns(a)}<button class="mini green" data-act="demoYes" data-id="${a.id}">Stattgefunden</button><button class="mini" data-act="demoNoshow" data-id="${a.id}">No-Show</button><button class="mini" data-act="demoMove" data-id="${a.id}">Neuer Termin …</button><button class="mini danger" data-act="demoCancel" data-id="${a.id}">Abgesagt</button></div></div>`).join("") : `<div class="empty">Nichts offen.</div>`;
  $("#checkDeal").innerHTML = deal.length ? deal.map(a => `<div class="check-item">${itemHead(a, `${DEAL[a.dealStatus || "offen"]}${a.nextCheck ? " · fällig seit " + fmtDate(a.nextCheck) : ""}`)}<div class="row-actions">${crmBtns(a)}<button class="mini" data-act="dealOpen" data-id="${a.id}">Noch offen</button>${a.dealStatus !== "angebot" && a.dealStatus !== "vertrag" ? `<button class="mini" data-act="dealOffer" data-id="${a.id}">Angebot</button>` : ""}${a.dealStatus !== "vertrag" ? `<button class="mini" data-act="dealContract" data-id="${a.id}">Vertrag unterschrieben</button>` : ""}<button class="mini green" data-act="dealPaid" data-id="${a.id}">Kunde hat bezahlt …</button><button class="mini danger" data-act="dealLost" data-id="${a.id}">Verloren</button><button class="mini" data-act="dealDate" data-id="${a.id}">Wiedervorlage am …</button></div></div>`).join("") : `<div class="empty">Nichts fällig.</div>`;
  if (client === "b") $("#checkDemo").innerHTML = $("#checkDemo").innerHTML.replace(/>No-Show</g, ">Nicht erschienen<");
  const n = demo.length + deal.length;
  $("#checkBadge").hidden = !n; $("#checkBadge").textContent = n;
  const h = $("#checkHint"); h.hidden = !n; h.textContent = `${n} Termin${n === 1 ? "" : "e"} zu prüfen (Reiter „Zu prüfen“).`;
}
async function checkAction(act, id) {
  const a = db.appointments.get(id); if (!a) return;
  const t = today();
  switch (act) {
    case "crm": { const u = safeUrl(a.crmLink || ""); if (u) window.open(u, "_blank", "noopener,noreferrer"); return; }
    case "mail": try { await navigator.clipboard.writeText(a.email); toast("E-Mail kopiert"); } catch { prompt("E-Mail zum Kopieren:", a.email); } return;
    case "edit": openAppt(id); return;
    case "demoYes":
      if (client === "b") { put("appointments", id, { demoStatus: "stattgefunden" }); toast(`Termin bestätigt – ${euro(a.bonus ?? SB().bonus)} Prämie in der Monatsabrechnung`); return; }
      put("appointments", id, { demoStatus: "stattgefunden", feeStatus: a.feeStatus || "offen", nextCheck: ladderNext(a.appointmentDate) }); toast(`Demo bestätigt – ${euro(a.feeAmount ?? S().feeAmount)} Pauschale fällig`); return;
    case "demoNoshow": put("appointments", id, { demoStatus: "noshow" }); toast("Als No-Show markiert"); return;
    case "demoCancel": put("appointments", id, { demoStatus: "abgesagt" }); toast("Als abgesagt markiert"); return;
    case "demoMove": {
      const r = await ask(client === "b" ? "Neuer Termin" : "Neuer Demo-Termin", esc(apLabel(a)), [{ name: "d", label: client === "b" ? "Termin am" : "Demo am", type: "datetime-local", value: "", required: true }]);
      if (r) { put("appointments", id, { demoStatus: "verschoben", appointmentDate: new Date(r.d).toISOString() }); toast("Termin verschoben"); }
      return;
    }
    case "dealOpen": put("appointments", id, { nextCheck: ladderNext(a.appointmentDate, t) }); toast("Nächste Prüfung: " + fmtDate(ladderNext(a.appointmentDate, t))); return;
    case "dealOffer": put("appointments", id, { dealStatus: "angebot", nextCheck: ladderNext(a.appointmentDate, t) }); toast("Angebot vermerkt"); return;
    case "dealContract": {
      const r = await ask("Vertrag unterschrieben", esc(custLabel(a)), [{ name: "d", label: "Unterschrieben am", type: "date", value: t, required: true }, { name: "v", label: "Vertragswert € (optional)", type: "number", value: a.contractValue ?? "" }]);
      if (r) { put("appointments", id, { dealStatus: "vertrag", contractDate: r.d, contractValue: r.v === "" ? (a.contractValue ?? null) : num(r.v), nextCheck: addDays(t, 14) }); toast("Vertrag vermerkt – Zahlungseingang wird in 14 Tagen geprüft"); }
      return;
    }
    case "dealPaid": {
      const r = await ask("Kunde hat bezahlt", `${esc(custLabel(a))}<br>Provision: ${deNum(a.commRate ?? S().commissionRate, 1)} % vom Auftragswert des ersten Jahres, unabhängig davon, wie der Kunde zahlt.`, [{ name: "d", label: "Erste Zahlung des Kunden eingegangen am", type: "date", value: t, required: true }, { name: "s", label: "Auftragswert 1. Jahr €", type: "number", value: a.paidSum ?? "", required: true }]);
      if (r) { if (!num(r.s)) { toast("Summe fehlt", true); return; } put("appointments", id, { dealStatus: "bezahlt", customerPaidAt: r.d, paidSum: num(r.s), commRate: a.commRate ?? S().commissionRate, commStatus: a.commStatus || "offen", nextCheck: null, contractDate: a.contractDate || r.d }); toast(`Provision ${euro(round2(num(r.s) * num(a.commRate ?? S().commissionRate) / 100))} fällig`); }
      return;
    }
    case "dealLost": if (confirm("Als verloren markieren? Er erscheint dann nicht mehr zur Prüfung.")) { put("appointments", id, { dealStatus: "verloren", nextCheck: null }); toast("Als verloren markiert"); } return;
    case "dealDate": {
      const r = await ask("Wiedervorlage", esc(custLabel(a)), [{ name: "d", label: "Nächste Prüfung am", type: "date", value: ladderNext(a.appointmentDate, t), required: true }]);
      if (r) { put("appointments", id, { nextCheck: r.d }); toast("Wiedervorlage " + fmtDate(r.d)); }
      return;
    }
  }
}

// ---------- Termine-Liste ----------
let apLimit = 200;
function renderAppointments() {
  const q = $("#apSearch").value.trim().toLowerCase(), fd = $("#apDemo").value, fl = $("#apDeal").value, fp = $("#apProduct").value;
  const rows = live("appointments").filter(a => (!fd || (a.demoStatus || "offen") === fd) && (!fl || (a.dealStatus || "offen") === fl) && (!fp || a.product === fp) && (!q || [a.email, a.company, a.notes, a.crmLink].some(v => (v || "").toLowerCase().includes(q))))
    .sort((a, b) => (b.appointmentDate || "").localeCompare(a.appointmentDate || ""));
  $("#apCount").textContent = `${rows.length} Termin${rows.length === 1 ? "" : "e"}`;
  $("#appointmentRows").innerHTML = rows.length ? rows.slice(0, apLimit).map(a => {
    const prov = (a.demoStatus === "stattgefunden" ? num(a.feeAmount) : 0) + (a.dealStatus === "bezahlt" ? commAmount(a) : 0);
    return `<tr><td class="nowrap">${fmtDateTime(a.appointmentDate)}<div class="muted small-text">gebucht ${fmtDate(localDate(a.createdAt))}</div></td><td style="word-break:break-all">${esc(custLabel(a))}</td><td>${esc(a.product)}</td><td><span class="status ${demoClass(a.demoStatus)}">${esc(DEMO[a.demoStatus || "offen"])}</span></td><td><span class="status ${dealClass(a.dealStatus)}">${esc(DEAL[a.dealStatus || "offen"])}</span></td><td class="nowrap">${a.nextCheck && !["bezahlt", "verloren"].includes(a.dealStatus) ? fmtDate(a.nextCheck) : "–"}</td><td class="right nowrap">${prov ? euro(prov) : "–"}</td><td><div class="row-actions">${crmBtns(a)}</div></td></tr>`;
  }).join("") : `<tr><td colspan="8" class="empty">Keine Termine gefunden.</td></tr>`;
  $("#apMore").innerHTML = rows.length > apLimit ? `<button class="btn" id="apMoreBtn" style="margin-top:10px">Weitere ${Math.min(200, rows.length - apLimit)} anzeigen</button>` : "";
}

// ---------- Provisionen ----------
function provItems() {
  const out = [];
  for (const a of live("appointments", "a")) {
    if (a.demoStatus === "stattgefunden") out.push({ key: a.id + ":fee", a, kind: "fee", label: "Terminpauschale", date: localDate(a.appointmentDate), amount: num(a.feeAmount), status: a.feeStatus || "offen", inv: a.feeInvoiceNo, invAt: a.feeInvoicedAt, paidAt: a.feePaidAt });
    if (a.dealStatus === "bezahlt" && num(a.paidSum) > 0) out.push({ key: a.id + ":comm", a, kind: "comm", label: `Provision ${deNum(a.commRate ?? SA().commissionRate, 1)} % von ${euro(a.paidSum)}`, date: a.customerPaidAt || "", amount: commAmount(a), status: a.commStatus || "offen", inv: a.commInvoiceNo, invAt: a.commInvoicedAt, paidAt: a.commPaidAt });
  }
  return out;
}
const selected = { due: new Set(), inv: new Set() };
function renderCommission() {
  const items = provItems(), y = String(new Date().getFullYear());
  const due = items.filter(i => i.status === "offen").sort((a, b) => a.date.localeCompare(b.date));
  const inv = items.filter(i => i.status === "abgerechnet").sort((a, b) => (a.invAt || "").localeCompare(b.invAt || ""));
  const paid = items.filter(i => i.status === "bezahlt").sort((a, b) => (b.paidAt || "").localeCompare(a.paidAt || ""));
  const sum = l => l.reduce((t, i) => t + i.amount, 0);
  $("#cDue").textContent = euro(sum(due)); $("#cInvoiced").textContent = euro(sum(inv));
  $("#cPaidYear").textContent = euro(sum(paid.filter(i => (i.paidAt || "").startsWith(y)))); $("#cTotal").textContent = euro(sum(items));
  for (const k of ["due", "inv"]) { const keys = new Set((k === "due" ? due : inv).map(i => i.key)); for (const s of [...selected[k]]) if (!keys.has(s)) selected[k].delete(s); }
  const cb = (k, i) => `<input type="checkbox" data-sel="${k}" value="${i.key}" ${selected[k].has(i.key) ? "checked" : ""} aria-label="Auswählen">`;
  const ed = i => `<button class="mini" data-act="edit" data-id="${i.a.id}">Termin</button>`;
  $("#dueRows").innerHTML = due.length ? due.map(i => `<tr><td>${cb("due", i)}</td><td>${esc(i.label)}</td><td class="nowrap">${fmtDate(i.date)}</td><td style="word-break:break-all">${esc(custLabel(i.a))}</td><td>${esc(i.a.product)}</td><td class="right nowrap">${euro(i.amount)}</td><td>${ed(i)}</td></tr>`).join("") : `<tr><td colspan="7" class="empty">Nichts offen.</td></tr>`;
  $("#invRows").innerHTML = inv.length ? inv.map(i => `<tr><td>${cb("inv", i)}</td><td>${esc(i.label)}</td><td>${esc(i.inv || "–")}</td><td class="nowrap">${fmtDate(i.invAt)}</td><td style="word-break:break-all">${esc(custLabel(i.a))}</td><td class="right nowrap">${euro(i.amount)}</td><td>${ed(i)}</td></tr>`).join("") : `<tr><td colspan="7" class="empty">Keine offenen Rechnungen.</td></tr>`;
  $("#paidRows").innerHTML = paid.length ? paid.slice(0, 300).map(i => `<tr><td>${esc(i.label)}</td><td>${esc(i.inv || "–")}</td><td class="nowrap">${fmtDate(i.paidAt)}</td><td style="word-break:break-all">${esc(custLabel(i.a))}</td><td class="right nowrap">${euro(i.amount)}</td><td>${ed(i)}</td></tr>`).join("") : `<tr><td colspan="6" class="empty">Noch nichts.</td></tr>`;
  $("#paidCount").textContent = `(${paid.length})`;
  const selSum = sum(due.filter(i => selected.due.has(i.key)));
  $("#dueSelSum").textContent = selected.due.size ? `${selected.due.size} ausgewählt · ${euro(selSum)}` : "";
  $("#commBadge").hidden = !due.length; $("#commBadge").textContent = due.length;
}
async function markInvoiced() {
  const items = provItems().filter(i => selected.due.has(i.key)); if (!items.length) { toast("Bitte Einträge auswählen", true); return; }
  const r = await ask("Als abgerechnet markieren", `${items.length} Position(en), zusammen ${euro(items.reduce((t, i) => t + i.amount, 0))}.`, [{ name: "no", label: "Rechnungsnummer", type: "text", value: "", required: true }, { name: "d", label: "Rechnungsdatum", type: "date", value: today(), required: true }]);
  if (!r) return;
  addOps(items.map(i => ({ c: "appointments", r: i.a.id, p: i.kind === "fee" ? { feeStatus: "abgerechnet", feeInvoiceNo: r.no, feeInvoicedAt: r.d } : { commStatus: "abgerechnet", commInvoiceNo: r.no, commInvoicedAt: r.d } })));
  selected.due.clear(); toast("Als abgerechnet markiert");
}
async function markPaid() {
  const items = provItems().filter(i => selected.inv.has(i.key)); if (!items.length) { toast("Bitte Einträge auswählen", true); return; }
  const r = await ask("Zahlung erhalten", `${items.length} Position(en), zusammen ${euro(items.reduce((t, i) => t + i.amount, 0))}.`, [{ name: "d", label: "Geld erhalten am", type: "date", value: today(), required: true }]);
  if (!r) return;
  addOps(items.map(i => ({ c: "appointments", r: i.a.id, p: i.kind === "fee" ? { feeStatus: "bezahlt", feePaidAt: r.d } : { commStatus: "bezahlt", commPaidAt: r.d } })));
  selected.inv.clear(); toast("Als bezahlt markiert");
}

// ---------- Archiv ----------
let arLimit = 500;
function rangeOf(kind) {
  const t = today(), d = new Date();
  if (kind === "today") return [t, t];
  if (kind === "week") { const wd = (d.getDay() + 6) % 7; return [addDays(t, -wd), t]; }
  if (kind === "month") return [ymd(new Date(d.getFullYear(), d.getMonth(), 1)), t];
  if (kind === "year") return [`${d.getFullYear()}-01-01`, t];
  return ["", ""];
}
function setRange(prefix, kind) {
  const [f, t] = rangeOf(kind);
  if (prefix === "an") { $("#fromDate").value = f; $("#toDate").value = t; } else if (prefix === "anb") { $("#fromDateB").value = f; $("#toDateB").value = t; } else { $("#arFrom").value = f; $("#arTo").value = t; arLimit = 500; }
}
function renderArchive() {
  const f = $("#arFrom").value || "0000-01-01", t = $("#arTo").value || "9999-12-31", p = client === "a" ? $("#arProduct").value : "", ty = $("#arType").value;
  const rows = live("events").filter(e => e.date >= f && e.date <= t && (!p || e.product === p) && (!ty || e.type === ty)).sort((a, b) => (b.ts || "").localeCompare(a.ts || ""));
  const c = counts(rows);
  $("#arCount").textContent = `${rows.length} Einträge · ${countRule()}: ${c.calls} · ${TYPES[client].filter(x => !x.main).map(x => `${x.t} ${c[x.t]}`).join(" · ")}`;
  const devName = d => dbs.a.devices.get(d)?.name || (d ? "–" : "Alter Tracker");
  $("#arRows").innerHTML = rows.length ? rows.slice(0, arLimit).map(e => {
    const a = e.appointmentId ? db.appointments.get(e.appointmentId) : null;
    return `<tr><td class="nowrap">${fmtDate(e.date)}</td><td>${fmtTime(e.ts)}</td><td>${esc(typeLabel(e.type))}</td>${client === "a" ? `<td>${esc(e.product)}</td>` : ""}<td>${a ? `<button class="mini" data-act="edit" data-id="${a.id}">${esc(apLabel(a).slice(0, 40))}</button>` : ""}</td><td class="muted">${esc(devName(e.dev))}</td><td><button class="mini danger" data-del-event="${e.id}">Löschen</button></td></tr>`;
  }).join("") : `<tr><td colspan="${client === "a" ? 7 : 6}" class="empty">Keine Einträge im gewählten Zeitraum.</td></tr>`;
  $("#arMore").innerHTML = rows.length > arLimit ? `<button class="btn" id="arMoreBtn" style="margin-top:10px">Weitere ${Math.min(500, rows.length - arLimit)} anzeigen</button>` : "";
  const ses = live("sessions").filter(s => s.date >= f && s.date <= t).sort((a, b) => (b.startAt || "").localeCompare(a.startAt || ""));
  $("#sesRows").innerHTML = ses.length ? ses.slice(0, 500).map(s => `<tr><td class="nowrap">${fmtDate(s.date)}</td><td>${fmtTime(s.startAt)}</td><td>${s.endAt ? fmtTime(s.endAt) : "<b>läuft</b>"}</td><td class="right">${Math.round(num(s.pauseMs) / 60000)} min</td><td class="right">${dur(sessionMinutes(s))}</td><td>${esc(actText(s))}</td><td>${s.manual ? "manuell" : "Timer"}</td><td>${s.endAt ? `<button class="mini danger" data-del-session="${s.id}">Löschen</button>` : ""}</td></tr>`).join("") : `<tr><td colspan="8" class="empty">Keine Arbeitszeiten im Zeitraum.</td></tr>`;
}

// ---------- Auswertung ----------
function renderAnalysis() {
  const f = $("#fromDate").value || "0000-01-01", t = $("#toDate").value || "9999-12-31";
  const inR = d => d && d >= f && d <= t;
  const events = live("events").filter(e => inR(e.date)); const c = counts(events);
  const ses = live("sessions").filter(s => inR(s.date)); const mins = ses.reduce((x, s) => x + sessionMinutes(s), 0);
  const aps = live("appointments");
  const demosDue = aps.filter(a => inR(localDate(a.appointmentDate)) && a.appointmentDate < nowIso());
  const demosDone = demosDue.filter(a => a.demoStatus === "stattgefunden");
  const demosNo = demosDue.filter(a => ["noshow", "abgesagt"].includes(a.demoStatus));
  const fee = demosDone.reduce((x, a) => x + num(a.feeAmount), 0);
  const comm = aps.filter(a => a.dealStatus === "bezahlt" && inR(a.customerPaidAt)).reduce((x, a) => x + commAmount(a), 0);
  const received = provItems().filter(i => i.status === "bezahlt" && inR(i.paidAt)).reduce((x, i) => x + i.amount, 0);
  $("#sumHours").textContent = dur(mins); $("#sumCalls").textContent = c.calls; $("#sumMeetings").textContent = c.T; $("#sumDemos").textContent = demosDone.length;
  $("#sumFee").textContent = euro(fee); $("#sumComm").textContent = euro(comm); $("#sumReceived").textContent = euro(received);
  $("#sumNtAbsEm").textContent = `${c.NT} / ${c.ABSAGE} / ${c.EMAIL}`;
  const max = Math.max(c.calls, 1);
  $("#funnelBars").innerHTML = [["Gesamtanrufe", c.calls], ["Kontakte (K+QK)", c.K + c.QK], ["QK", c.QK], ["Terminfragen", c.TF], ["Termine gebucht", c.T], ["Demos stattgef.", demosDone.length]].map(r => `<div class="bar-row"><span>${r[0]}</span><span class="bar"><i style="width:${Math.min(100, r[1] / max * 100)}%"></i></span><span class="bar-value">${r[1]}</span></div>`).join("");
  const rate = (a, b) => b ? `${deNum(a / b * 100, 1)} %` : "–";
  const decided = demosDone.length + demosNo.length;
  const won = aps.filter(a => a.dealStatus === "bezahlt" && inR(localDate(a.appointmentDate))).length;
  const doneInR = aps.filter(a => a.demoStatus === "stattgefunden" && inR(localDate(a.appointmentDate))).length;
  $("#rates").innerHTML = [["Kontaktquote", rate(c.K + c.QK, c.calls)], ["QK-Quote", rate(c.QK, c.calls)], ["TF je QK", rate(c.TF, c.QK)], ["Termin je QK", rate(c.T, c.QK)], ["Show-Quote", rate(demosDone.length, decided)], ["Abschlussquote", rate(won, doneInR)], ["Anrufe/Std.", mins ? deNum(c.calls / (mins / 60), 1) : "–"]].map(r => `<div class="bar-row"><span>${r[0]}</span><span></span><b class="bar-value">${r[1]}</b></div>`).join("");
  $("#rateNote").textContent = "Termine gebucht = Buchungsdatum. Demos, Show-Quote und Pauschalen = Demo-Datum. Abschlussprovision = Datum der ersten Zahlung des Kunden. Abschlussquote = bezahlte Kunden je stattgefundener Demo (nach Demo-Datum).";
  // Monatswerte
  const months = new Map(); const M = k => { if (!months.has(k)) months.set(k, { ev: [], mins: 0, demos: 0, fee: 0, comm: 0 }); return months.get(k); };
  events.forEach(e => M(e.date.slice(0, 7)).ev.push(e)); ses.forEach(s => M(s.date.slice(0, 7)).mins += sessionMinutes(s));
  demosDone.forEach(a => { const m = M(localDate(a.appointmentDate).slice(0, 7)); m.demos++; m.fee += num(a.feeAmount); });
  aps.filter(a => a.dealStatus === "bezahlt" && inR(a.customerPaidAt)).forEach(a => M(a.customerPaidAt.slice(0, 7)).comm += commAmount(a));
  $("#monthRows").innerHTML = [...months.keys()].sort().reverse().map(k => { const m = months.get(k), mc = counts(m.ev); return `<tr><td>${k.slice(5)}/${k.slice(0, 4)}</td><td class="right">${dur(m.mins)}</td><td class="right"><b>${mc.calls}</b></td><td class="right">${mc.QK}</td><td class="right">${mc.TF}</td><td class="right">${mc.T}</td><td class="right">${m.demos}</td><td class="right">${euro(m.fee)}</td><td class="right">${euro(m.comm)}</td><td class="right">${m.mins ? deNum(mc.calls / (m.mins / 60), 1) : "–"}</td></tr>`; }).join("") || `<tr><td colspan="10" class="empty">Keine Werte.</td></tr>`;
  // Tageswerte
  const days = new Map(); events.forEach(e => { if (!days.has(e.date)) days.set(e.date, { ev: [], mins: 0 }); days.get(e.date).ev.push(e); });
  ses.forEach(s => { if (!days.has(s.date)) days.set(s.date, { ev: [], mins: 0 }); days.get(s.date).mins += sessionMinutes(s); });
  $("#dailyRows").innerHTML = [...days.keys()].sort().reverse().slice(0, 400).map(d => { const x = days.get(d), dc = counts(x.ev); return `<tr><td>${fmtDate(d)}</td><td class="right">${dur(x.mins)}</td><td class="right">${dc.AV}</td><td class="right">${dc.K}</td><td class="right">${dc.QK}</td><td class="right"><b>${dc.calls}</b></td><td class="right">${dc.TF}</td><td class="right">${dc.T}</td><td class="right">${dc.NT}</td><td class="right">${dc.ABSAGE}</td><td class="right">${dc.EMAIL}</td><td class="right">${x.mins ? deNum(dc.calls / (x.mins / 60), 1) : "–"}</td></tr>`; }).join("") || `<tr><td colspan="12" class="empty">Keine Werte im gewählten Zeitraum.</td></tr>`;
}

// ---------- Abrechnung Auftraggeber b ----------
const monthName = m => m ? new Intl.DateTimeFormat("de-DE", { month: "long", year: "numeric" }).format(new Date(m + "-15T12:00:00")) : "";
const actText = s => s.activity ? s.activity + (s.activityNote ? `: ${s.activityNote}` : "") : (client === "b" ? "–" : "");
const hrs = mins => deNum(mins / 60, 2);
function byActivity(ses) { const m = new Map(); for (const x of ses) { const k = x.activity || "ohne Angabe"; m.set(k, (m.get(k) || 0) + sessionMinutes(x)); } return [...m].sort((a, b) => b[1] - a[1]); }
function billData(m) {
  const s = SB(), now = nowIso();
  const ses = live("sessions", "b").filter(x => (x.date || "").startsWith(m)).sort((a, b) => (a.startAt || "").localeCompare(b.startAt || ""));
  const mins = ses.reduce((t, x) => t + sessionMinutes(x), 0), hours = round2(mins / 60);
  const inM = a => localDate(a.appointmentDate).startsWith(m);
  const aps = live("appointments", "b").filter(a => a.demoStatus === "stattgefunden" && inM(a)).sort((a, b) => a.appointmentDate.localeCompare(b.appointmentDate));
  const unconfirmed = live("appointments", "b").filter(a => inM(a) && ["offen", "verschoben"].includes(a.demoStatus || "offen") && a.appointmentDate < now).length;
  const bonusSum = round2(aps.reduce((t, a) => t + num(a.bonus), 0)), hourAmt = round2(hours * num(s.hourlyRate));
  const net = round2(hourAmt + bonusSum), vat = round2(net * num(s.vat) / 100), gross = round2(net + vat);
  return { m, s, ses, mins, hours, aps, unconfirmed, running: ses.some(x => !x.endAt), bonusSum, hourAmt, net, vat, gross, acts: byActivity(ses), rec: dbs.b.billing.get(m) || null };
}
function billPositions(d) {
  const bonuses = [...new Set(d.aps.map(a => num(a.bonus)))];
  return [
    ["Arbeitszeit", `${deNum(d.hours)} Std.`, euro(d.s.hourlyRate), euro(d.hourAmt)],
    ["Terminprämien (stattgefundene Termine)", String(d.aps.length), d.aps.length ? (bonuses.length === 1 ? euro(bonuses[0]) : "verschieden") : euro(d.s.bonus), euro(d.bonusSum)],
    ["Summe netto", "", "", euro(d.net), true],
    [`Umsatzsteuer ${deNum(d.s.vat, num(d.s.vat) % 1 ? 1 : 0)} %`, "", "", euro(d.vat)],
    ["Gesamt brutto", "", "", euro(d.gross), true]
  ];
}
function billMonths() {
  const ms = new Set([today().slice(0, 7)]);
  live("sessions", "b").forEach(x => x.date && ms.add(x.date.slice(0, 7)));
  live("appointments", "b").filter(a => a.demoStatus === "stattgefunden").forEach(a => ms.add(localDate(a.appointmentDate).slice(0, 7)));
  dbs.b.billing.forEach((v, k) => ms.add(k));
  return [...ms].filter(Boolean).sort().reverse();
}
function renderBilling() {
  const m = $("#billMonth").value || today().slice(0, 7), d = billData(m), rec = d.rec;
  $("#billPos").innerHTML = billPositions(d).map(r => `<tr${r[4] ? ' class="sum"' : ""}><td>${esc(r[0])}</td><td class="right">${esc(r[1])}</td><td class="right">${esc(r[2])}</td><td class="right nowrap">${esc(r[3])}</td></tr>`).join("");
  const w = [];
  if (d.running) w.push("In diesem Monat läuft noch eine Arbeitszeit. Die Stunden sind vorläufig.");
  if (d.unconfirmed) w.push(`${d.unconfirmed} Termin(e) in diesem Monat sind noch nicht bestätigt (Reiter „Zu prüfen“). Sie fehlen in der Abrechnung, bis sie als stattgefunden markiert sind.`);
  if (rec && rec.status !== "offen" && (round2(rec.net) !== d.net || round2(rec.gross) !== d.gross)) w.push(`Achtung: Seit der Abrechnung haben sich die Werte geändert. Abgerechnet: ${euro(rec.net)} netto / ${euro(rec.gross)} brutto, jetzt: ${euro(d.net)} / ${euro(d.gross)}.`);
  $("#billWarn").innerHTML = w.map(x => `<div class="notice danger">${esc(x)}</div>`).join("");
  const st = rec?.status || "offen";
  $("#billStatus").className = "notice " + (st === "bezahlt" ? "good" : st === "abgerechnet" ? "info" : "");
  $("#billStatus").textContent = `${monthName(m)}: ${BILL[st]}${rec?.invoiceNo ? ` · Rechnung ${rec.invoiceNo} vom ${fmtDate(rec.invoicedAt)}` : ""}${rec?.paidAt ? ` · bezahlt am ${fmtDate(rec.paidAt)}` : ""}`;
  $("#billInvoiced").textContent = st === "offen" ? "Als abgerechnet markieren" : "Rechnungsangaben ändern";
  $("#billPaid").disabled = st !== "abgerechnet";
  $("#billAct").innerHTML = d.acts.length ? d.acts.map(([a, mins]) => `<tr><td>${esc(a)}</td><td class="right">${hrs(mins)}</td><td class="right">${d.mins ? deNum(mins / d.mins * 100, 0) : 0} %</td></tr>`).join("") : `<tr><td colspan="3" class="empty">Keine Arbeitszeit.</td></tr>`;
  $("#billAps").innerHTML = d.aps.length ? d.aps.map(a => `<tr><td>${esc(a.nr || "")}</td><td class="nowrap">${fmtDateTime(a.appointmentDate)}</td><td>${esc(a.site || "–")}</td><td>${esc(a.sap || "–")}</td><td class="right nowrap">${euro(a.bonus)}</td></tr>`).join("") : `<tr><td colspan="5" class="empty">Keine stattgefundenen Termine.</td></tr>`;
  $("#billSes").innerHTML = d.ses.length ? d.ses.map(x => `<tr><td class="nowrap">${fmtDate(x.date)}</td><td>${fmtTime(x.startAt)}</td><td>${x.endAt ? fmtTime(x.endAt) : "<b>läuft</b>"}</td><td class="right">${Math.round(num(x.pauseMs) / 60000)} min</td><td class="right">${dur(sessionMinutes(x))}</td><td>${esc(actText(x))}</td></tr>`).join("") : `<tr><td colspan="6" class="empty">Keine Arbeitszeit.</td></tr>`;
  $("#billMonths").innerHTML = billMonths().map(k => { const x = billData(k), r = x.rec; return `<tr${k === m ? ' class="sel"' : ""}><td>${esc(monthName(k))}</td><td class="right">${deNum(x.hours)}</td><td class="right">${x.aps.length}</td><td class="right nowrap">${euro(x.net)}</td><td class="right nowrap">${euro(x.gross)}</td><td><span class="status ${r?.status === "bezahlt" ? "done" : r?.status === "abgerechnet" ? "warn" : ""}">${esc(BILL[r?.status || "offen"])}</span></td><td>${esc(r?.invoiceNo || "–")}</td><td><button class="mini" data-bill-month="${k}">Anzeigen</button></td></tr>`; }).join("");
}
async function billInvoiced() {
  const m = $("#billMonth").value, d = billData(m), rec = d.rec;
  if (d.running) { toast("Bitte zuerst die laufende Arbeitszeit beenden", true); return; }
  const r = await ask("Als abgerechnet markieren", `${esc(monthName(m))}: ${euro(d.net)} netto, ${euro(d.gross)} brutto. Die Werte werden zum Vergleich gespeichert.`, [{ name: "no", label: "Rechnungsnummer", value: rec?.invoiceNo || "", required: true }, { name: "d", label: "Rechnungsdatum", type: "date", value: rec?.invoicedAt || today(), required: true }]);
  if (!r) return;
  put("billing", m, { status: rec?.status === "bezahlt" ? "bezahlt" : "abgerechnet", invoiceNo: r.no.trim(), invoicedAt: r.d, hours: d.hours, count: d.aps.length, rate: num(d.s.hourlyRate), vatRate: num(d.s.vat), net: d.net, vat: d.vat, gross: d.gross }, "b");
  toast("Monat als abgerechnet markiert");
}
async function billPaid() {
  const m = $("#billMonth").value, rec = dbs.b.billing.get(m); if (!rec || rec.status !== "abgerechnet") return;
  const r = await ask("Zahlung erhalten", `${esc(monthName(m))} · Rechnung ${esc(rec.invoiceNo)} · ${euro(rec.gross)} brutto`, [{ name: "d", label: "Geld erhalten am", type: "date", value: today(), required: true }]);
  if (r) { put("billing", m, { status: "bezahlt", paidAt: r.d }, "b"); toast("Als bezahlt markiert"); }
}
function printHtml(title, body) {
  $("#printArea").innerHTML = `<div class="print-doc"><h1>${esc(title)}</h1>${body}<p class="print-foot">Erstellt am ${fmtDateTime(nowIso())} mit dem Anrufbuch</p></div>`;
  document.body.classList.add("printing");
  const done = () => { document.body.classList.remove("printing"); window.removeEventListener("afterprint", done); };
  window.addEventListener("afterprint", done);
  window.print(); setTimeout(done, 1000);
}
const tbl = (head, rows) => `<table><thead><tr>${head.map(h => `<th${/^[>]/.test(h) ? ' class="right"' : ""}>${esc(h.replace(/^>/, ""))}</th>`).join("")}</tr></thead><tbody>${rows.map(r => `<tr${r.sum ? ' class="sum"' : ""}>${r.map((c, i) => `<td${/^[>]/.test(head[i]) ? ' class="right"' : ""}>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
function billPrint() {
  const m = $("#billMonth").value, d = billData(m);
  const pos = billPositions(d).map(r => { const x = r.slice(0, 4); if (r[4]) x.sum = true; return x; });
  printHtml(`Stundennachweis ${monthName(m)}`, `<p>Auftraggeber: <b>${esc(SB().name)}</b> · Zeitraum: ${esc(monthName(m))}${d.rec?.invoiceNo ? ` · Rechnung ${esc(d.rec.invoiceNo)}` : ""}</p>
    <h2>Abrechnungsgrundlage</h2>${tbl(["Position", ">Menge", ">Einzelpreis", ">Betrag"], pos)}
    <h2>Arbeitszeit nach Tätigkeit</h2>${tbl(["Tätigkeit", ">Stunden"], d.acts.map(([a, mins]) => [a, hrs(mins)]))}
    <h2>Stattgefundene Termine</h2>${d.aps.length ? tbl(["Nr.", "Termin am", "Betriebsstätte", "Gewerk", "SAP-Vorgang", ">Prämie"], d.aps.map(a => [String(a.nr || ""), fmtDateTime(a.appointmentDate), a.site || "–", a.trade || "–", a.sap || "–", euro(a.bonus)])) : "<p>Keine.</p>"}
    <h2>Arbeitszeitnachweis</h2>${tbl(["Datum", "Beginn", "Ende", ">Pause", ">Dauer", "Tätigkeit"], d.ses.map(x => [fmtDate(x.date), fmtTime(x.startAt), x.endAt ? fmtTime(x.endAt) : "läuft", `${Math.round(num(x.pauseMs) / 60000)} min`, dur(sessionMinutes(x)), actText(x)]))}`);
}
function billCsv() {
  const m = $("#billMonth").value, d = billData(m), name = SB().name;
  const lines = [["Stundennachweis", name, monthName(m)], [], ["Position", "Menge", "Einzelpreis", "Betrag"],
    ["Arbeitszeit (Std.)", deNum(d.hours), deNum(d.s.hourlyRate), deNum(d.hourAmt)], ["Terminprämien", d.aps.length, "", deNum(d.bonusSum)],
    ["Summe netto", "", "", deNum(d.net)], [`Umsatzsteuer ${deNum(d.s.vat, 1)} %`, "", "", deNum(d.vat)], ["Gesamt brutto", "", "", deNum(d.gross)], [],
    ["Datum", "Beginn", "Ende", "Pause_Minuten", "Dauer_Stunden", "Dauer_hh:mm", "Tätigkeit", "Beschreibung"],
    ...d.ses.map(x => [x.date, fmtTime(x.startAt), x.endAt ? fmtTime(x.endAt) : "läuft", Math.round(num(x.pauseMs) / 60000), deNum(sessionMinutes(x) / 60), dur(sessionMinutes(x)), x.activity || "", x.activityNote || ""]), [],
    ["Termin-Nr.", "Termin am", "Betriebsstätte", "Gewerk", "Quelle", "SAP-Vorgang", "Prämie"],
    ...d.aps.map(a => [a.nr || "", fmtDateTime(a.appointmentDate), a.site, a.trade, a.source, a.sap, deNum(a.bonus)])];
  csv(lines, `Anrufbuch_${slug(name)}_Stundennachweis_${m}.csv`); toast("Stundennachweis exportiert");
}

// ---------- Auswertung und Wochenbericht Auftraggeber b ----------
function bars(rows, max, fmt = v => v) { max = Math.max(max, 1); return rows.length ? rows.map(([l, v]) => `<div class="bar-row"><span>${esc(l)}</span><span class="bar"><i style="width:${Math.min(100, v / max * 100)}%"></i></span><span class="bar-value">${esc(fmt(v))}</span></div>`).join("") : `<div class="empty">Keine Werte.</div>`; }
const groupCount = (list, f) => { const m = new Map(); list.forEach(x => { const k = f(x) || "ohne Angabe"; m.set(k, (m.get(k) || 0) + 1); }); return [...m].sort((a, b) => b[1] - a[1]); };
function statsB(f, t) {
  const inR = d => d && d >= f && d <= t;
  const events = live("events", "b").filter(e => inR(e.date)), c = counts(events, "b");
  const ses = live("sessions", "b").filter(x => inR(x.date)), mins = ses.reduce((a, x) => a + sessionMinutes(x), 0);
  const telMins = ses.filter(x => !x.activity || x.activity === "Telefonie").reduce((a, x) => a + sessionMinutes(x), 0);
  const aps = live("appointments", "b"), now = nowIso();
  const booked = aps.filter(a => inR(localDate(a.createdAt)));
  const due = aps.filter(a => inR(localDate(a.appointmentDate)) && a.appointmentDate < now);
  const done = due.filter(a => a.demoStatus === "stattgefunden"), failed = due.filter(a => ["noshow", "abgesagt"].includes(a.demoStatus));
  return { events, c, ses, mins, telMins, booked, done, failed };
}
const rate = (a, b) => b ? `${deNum(a / b * 100, 1)} %` : "–";
function ratesB(x) {
  const c = x.c;
  return [["Erreicht (Z+K+Q je Gesamt)", rate(c.Z + c.K + c.Q, c.calls)], ["Entscheider (Q je Gesamt)", rate(c.Q, c.calls)], ["Termin je Q-Gespräch", rate(c.T, c.Q)], ["Show-Quote", rate(x.done.length, x.done.length + x.failed.length)], ["Anwahlen je Std. (Telefonie)", x.telMins ? deNum(c.calls / (x.telMins / 60), 1) : "–"]];
}
function renderAnalysisB() {
  const f = $("#fromDateB").value || "0000-01-01", t = $("#toDateB").value || "9999-12-31", x = statsB(f, t), c = x.c;
  $("#bsHours").textContent = dur(x.mins); $("#bsCalls").textContent = c.calls; $("#bsCallsLabel").textContent = countRule("b");
  $("#bsQ").textContent = c.Q; $("#bsT").textContent = `${c.T} / ${x.done.length}`;
  $("#bRates").innerHTML = ratesB(x).map(r => `<div class="bar-row"><span>${r[0]}</span><span></span><b class="bar-value">${r[1]}</b></div>`).join("");
  $("#bActBars").innerHTML = bars(byActivity(x.ses), x.mins, v => dur(v));
  $("#bSiteBars").innerHTML = bars(groupCount(x.booked, a => a.site), x.booked.length);
  $("#bSourceBars").innerHTML = bars(groupCount(x.booked, a => a.source), x.booked.length);
  const T = TYPES.b;
  $("#bDailyHead").innerHTML = `<tr><th>Datum</th><th class="right">Arbeitszeit</th>${T.map(y => `<th class="right" title="${esc(y.label)}">${y.t}</th>`).join("")}<th class="right">Gesamt</th></tr>`;
  const days = new Map(), D = d => { if (!days.has(d)) days.set(d, { ev: [], mins: 0 }); return days.get(d); };
  x.events.forEach(e => D(e.date).ev.push(e)); x.ses.forEach(s => D(s.date).mins += sessionMinutes(s));
  $("#bDailyRows").innerHTML = [...days.keys()].sort().reverse().slice(0, 400).map(d => { const y = days.get(d), dc = counts(y.ev, "b"); return `<tr><td>${fmtDate(d)}</td><td class="right">${dur(y.mins)}</td>${T.map(z => `<td class="right">${dc[z.t]}</td>`).join("")}<td class="right"><b>${dc.calls}</b></td></tr>`; }).join("") || `<tr><td colspan="${T.length + 3}" class="empty">Keine Werte im gewählten Zeitraum.</td></tr>`;
  renderWeek();
}
function weekRange(day) { const d = new Date(day + "T12:00:00"), mon = addDays(day, -((d.getDay() + 6) % 7)); return [mon, addDays(mon, 6)]; }
function isoWeek(day) { const d = new Date(day + "T12:00:00"); d.setDate(d.getDate() + 3 - (d.getDay() + 6) % 7); const y = d.getFullYear(), j = new Date(y, 0, 4, 12); return [Math.round(1 + ((d - j) / 86400000 - 3 + (j.getDay() + 6) % 7) / 7), y]; }
function weekText() {
  const [mon, sun] = weekRange($("#weekDay").value || today()), x = statsB(mon, sun), c = x.c, [kw, y] = isoWeek(mon);
  const note = dbs.b.reports.get(mon)?.note || "";
  const next = live("appointments", "b").filter(a => ["offen", "verschoben"].includes(a.demoStatus || "offen") && localDate(a.appointmentDate) > sun && localDate(a.appointmentDate) <= addDays(sun, 14)).sort((a, b) => a.appointmentDate.localeCompare(b.appointmentDate));
  const L = [`Wochenbericht KW ${kw}/${y} (${fmtDate(mon)} – ${fmtDate(sun)})`, `Auftraggeber: ${SB().name}`, "",
    `Arbeitszeit: ${dur(x.mins)} Std.`, ...byActivity(x.ses).filter(([, m]) => m >= 1).map(([a, m]) => `  ${a}: ${dur(m)}`), "",
    "Telefonie", `  ${countRule("b")}: ${c.calls}`, ...TYPES.b.map(z => `  ${z.label} (${z.t}): ${c[z.t]}`), "",
    "Quoten", ...ratesB(x).map(r => `  ${r[0]}: ${r[1]}`), "",
    "Termine", `  Gebucht: ${x.booked.length}${x.booked.length ? " (" + groupCount(x.booked, a => a.site).map(([s2, n]) => `${s2}: ${n}`).join(", ") + ")" : ""}`,
    `  Stattgefunden: ${x.done.length}`, `  Nicht stattgefunden: ${x.failed.length}`,
    `  Anstehend bis ${fmtDate(addDays(sun, 14))}: ${next.length ? next.map(a => `#${a.nr} ${fmtDateTime(a.appointmentDate)}${a.site ? " " + a.site : ""}`).join("; ") : "keine"}`];
  if (note.trim()) L.push("", "Bemerkungen", ...note.trim().split("\n").map(l => "  " + l));
  return { text: L.join("\n"), mon, kw, y };
}
function renderWeek() {
  const w = weekText(); $("#weekText").textContent = w.text;
  if (document.activeElement?.id !== "weekNote") $("#weekNote").value = dbs.b.reports.get(w.mon)?.note || "";
}
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; }
  catch { const ta = document.createElement("textarea"); ta.value = text; document.body.appendChild(ta); ta.select(); let ok = false; try { ok = document.execCommand("copy"); } catch {} ta.remove(); return ok; }
}

// ---------- Rendering ----------
function renderTracker() {
  const s = S();
  $$("[data-goal]").forEach(i => { if (document.activeElement !== i) i.value = s[i.dataset.goal]; });
  const c = counts(todayEvents());
  const set = (id, v) => { const el = $("#" + id); if (el) el.textContent = v; };
  set("kpi_calls", c.calls); TYPES[client].forEach(x => set("kpi_" + x.t, c[x.t]));
  GOALS[client].forEach(([t, key]) => set("goal_" + t, `Ziel ${s[key]}`));
  const ev = todayEvents().sort((a, b) => b.ts.localeCompare(a.ts))[0];
  set("lastEvent", ev ? `Zuletzt: ${typeLabel(ev.type)} um ${fmtTime(ev.ts)}` : "Noch keine Erfassung heute."); $("#undoBtn").disabled = !ev;
  const a = activeSession();
  const stale = a && a.date !== today();
  $("#staleSession").hidden = !stale;
  if (stale) $("#staleSession").innerHTML = `Arbeitszeit vom ${fmtDate(a.date)} läuft noch. <button class="mini" id="fixStale">Ende nachtragen</button>`;
  $("#startBtn").textContent = a?.pausedAt ? "Weiter" : a ? "Läuft" : "Start"; $("#startBtn").disabled = (!!a && !a.pausedAt) || stale;
  $("#pauseBtn").disabled = !a || !!a.pausedAt || stale; $("#endBtn").disabled = !a || stale;
  const devN = a ? (dbs.a.devices.get(a.dev)?.name || "") : "";
  const other = client === "a" ? "b" : "a", oa = activeSession(other);
  set("timerStatus", !a ? (oa ? `Arbeitszeit läuft bei „${clientName(other)}“. Start beendet sie dort.` : "Noch nicht gestartet") : a.pausedAt ? `Pausiert seit ${fmtTime(a.pausedAt)}` : `Gestartet um ${fmtTime(a.startAt)}${a.activity ? " · " + a.activity : ""}${a.dev && a.dev !== deviceId && devN ? " auf " + devN : ""}`);
  const goalOf = t => { const g = GOALS[client].find(x => x[0] === t); return g ? num(s[g[1]]) : 0; };
  const rows = [["Gesamt", c.calls, Math.max(goalOf("calls"), c.calls, 1)], ...TYPES[client].filter(x => !x.main || goalOf(x.t)).map(x => [x.label, c[x.t], Math.max(goalOf(x.t) || 3, c[x.t], 1)])];
  $("#todayBars").innerHTML = rows.map(r => `<div class="bar-row"><span>${r[0]}</span><span class="bar"><i style="width:${Math.min(100, r[1] / r[2] * 100)}%"></i></span><span class="bar-value">${r[1]}</span></div>`).join("");
}
function tick() {
  if (!dek) return;
  const done = live("sessions").filter(s => s.date === today() && s.endAt).reduce((t, s) => t + num(s.minutes), 0);
  const a = activeSession(); const sec = Math.floor((done + (a && a.date === today() ? elapsedMs(a) / 60000 : 0)) * 60);
  $("#clock").textContent = `${String(Math.floor(sec / 3600)).padStart(2, "0")}:${String(Math.floor(sec % 3600 / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`;
}
function renderSyncBits() {
  const pill = $("#syncPill"); if (!pill) return;
  const n = unsavedCount();
  const map = { ok: lastSaveOk ? `✓ Gespeichert ${fmtTime(lastSaveOk)}` : "✓ Synchronisiert", saving: "Speichert …", error: "⚠ Nicht gespeichert", offline: "⚠ Keine Verbindung", auth: "⚠ Google neu verbinden" };
  pill.className = "pill " + syncState; pill.textContent = map[syncState] || syncState;
  pill.title = syncMsg || "";
  const b = $("#unsavedBanner");
  const bad = ["error", "offline", "auth"].includes(syncState) && n > 0;
  b.hidden = !bad;
  if (bad) b.innerHTML = `${n} Änderung${n === 1 ? "" : "en"} noch NICHT in Google Drive gespeichert. ${esc(syncMsg)} ${syncState === "auth" ? '<button class="mini" id="reauthBtn">Jetzt neu verbinden</button>' : '<button class="mini" id="retryBtn">Erneut versuchen</button>'}`;
  const info = $("#syncInfo");
  if (info) {
    info.className = "notice " + (bad ? "danger" : syncState === "ok" ? "good" : "");
    info.innerHTML = `Status: <b>${esc(map[syncState])}</b>${syncMsg ? " – " + esc(syncMsg) : ""}<br>Letzte bestätigte Speicherung: ${lastSaveOk ? lastSaveOk.toLocaleString("de-DE") : "in dieser Sitzung noch keine"}<br>Letzter Abgleich mit anderen Geräten: ${lastPoll ? new Date(lastPoll).toLocaleTimeString("de-DE") : "beim Start"}${readErrors.length ? `<br><b>Nicht lesbare Dateien:</b> ${esc(readErrors.join(", "))} (werden nicht überschrieben)` : ""}`;
  }
}
function renderData() {
  const devs = [...dbs.a.devices.values()].sort((a, b) => (b.lastSeen || "").localeCompare(a.lastSeen || ""));
  $("#deviceList").innerHTML = devs.map(d => `<div class="small-text">${esc(d.name || "Gerät")}${d.id === deviceId ? " <b>(dieses Gerät)</b>" : ""} · zuletzt ${fmtDateTime(d.lastSeen)}</div>`).join("") || "–";
  const lb = ls.get(LSK.lastBackup), days = lb ? Math.floor((Date.now() - new Date(lb)) / 86400000) : null;
  const bi = $("#backupInfo"); bi.className = "notice " + (days === null || days > 31 ? "" : "good");
  bi.textContent = days === null ? "Auf diesem Gerät wurde noch keine Sicherung heruntergeladen." : `Letzte heruntergeladene Sicherung: ${new Date(lb).toLocaleString("de-DE")}${days > 31 ? " – bitte neue Sicherung erstellen." : ""}`;
  const a = SA(), b = SB(), setv = (id, v) => { if (document.activeElement?.id !== id) $("#" + id).value = v; };
  setv("feeSetting", a.feeAmount); setv("rateSetting", a.commissionRate); setv("nameA", a.name); setv("nameB", b.name);
  setv("bRate", b.hourlyRate); setv("bBonusSet", b.bonus); setv("bVat", b.vat);
  setv("bSites", b.sites.join("\n")); setv("bTrades", b.trades.join("\n")); setv("bSources", b.sources.join("\n"));
  idbGet("dek:" + vault.id).then(r => { $("#rememberInfo").textContent = r ? "Dieses Gerät ist gemerkt: kein Passwort nötig. „Gerät vergessen“ entfernt den Schlüssel von diesem Gerät." : "Dieses Gerät ist nicht gemerkt: Passwort bei jedem Neuladen der Seite."; $("#forgetDevice").disabled = !r; });
  $("#deviceLabel").textContent = `${ls.get(LSK.deviceName) || "Gerät"} · ${ls.get(LSK.email) || ""}`;
}
let renderQueued = false;
function renderAll() {
  if (renderQueued) return; renderQueued = true;
  requestAnimationFrame(() => {
    renderQueued = false; if (!dek) return;
    renderHeader(); renderTracker(); renderCheck();
    if (client === "a") renderCommission();
    const v = $(".view.active")?.id;
    if (v === "appointments") renderAppointments();
    if (v === "appointmentsB") renderAppointmentsB();
    if (v === "billingB") renderBilling();
    if (v === "archive") renderArchive();
    if (v === "analysis") renderAnalysis();
    if (v === "analysisB") renderAnalysisB();
    if (v === "data") renderData();
    renderSyncBits(); tick();
  });
}

// ---------- Abfrage-Dialog ----------
let askResolve = null;
function ask(title, html, fields, okLabel = "Speichern") {
  return new Promise(res => {
    askResolve = res;
    $("#askTitle").textContent = title; $("#askText").innerHTML = html || ""; $("#askOk").textContent = okLabel; $("#askError").hidden = true;
    $("#askFields").innerHTML = fields.map((f, i) => `<div class="${fields.length === 1 ? "span2" : ""}"><label for="ask_${i}">${esc(f.label)}</label><input id="ask_${i}" name="${esc(f.name)}" type="${f.type || "text"}" ${f.type === "number" ? 'step="0.01" min="0"' : ""} value="${esc(f.value ?? "")}" ${f.required ? "required" : ""} autocomplete="off"></div>`).join("");
    $("#askDialog").showModal();
    setTimeout(() => $("#ask_0")?.focus(), 30);
  });
}

// ---------- Export ----------
function csvCell(v) { let s = String(v ?? ""); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; }
function downloadText(content, name, type) { const blob = new Blob([content], { type }); const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); }
const csv = (lines, name) => downloadText("﻿" + lines.map(r => r.map(csvCell).join(";")).join("\r\n"), name, "text/csv;charset=utf-8");
const devNameOf = d => dbs.a.devices.get(d)?.name || (d ? "" : "Alter Tracker");
const slug = n => String(n || "").normalize("NFKD").replace(/[^A-Za-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 30) || "Auftraggeber";
const filePrefix = () => client === "a" ? "Anrufbuch" : `Anrufbuch_${slug(SB().name)}`;
function exportEvents() {
  const rows = live("events").sort((a, b) => (a.ts || "").localeCompare(b.ts || "")), main = mainTypes();
  const head = ["ID", "Datum", "Uhrzeit", "Kürzel", "Ereignis", "Zählt als Anruf", ...(client === "a" ? ["Produkt"] : []), "Termin-ID", client === "a" ? "Termin-E-Mail" : "Termin-Nr.", "Gerät", "Zuletzt geändert"];
  csv([head, ...rows.map(e => { const ap = db.appointments.get(e.appointmentId); return [e.id, e.date, fmtTime(e.ts), e.type, typeLabel(e.type), main.includes(e.type) ? "ja" : "nein", ...(client === "a" ? [e.product] : []), e.appointmentId || "", client === "a" ? ap?.email || "" : ap?.nr || "", devNameOf(e.dev), e._updated]; })], `${filePrefix()}_Eintraege_alle_${today()}.csv`);
  toast(`${rows.length} Einträge exportiert`);
}
function exportSessions() {
  const rows = live("sessions").sort((a, b) => (a.startAt || "").localeCompare(b.startAt || ""));
  csv([["ID", "Datum", "Beginn", "Ende", "Pause_Minuten", "Arbeitszeit_Minuten", "Arbeitszeit_hh:mm", "Tätigkeit", "Beschreibung", "Art", "Zuletzt geändert"], ...rows.map(s => [s.id, s.date, fmtTime(s.startAt), s.endAt ? fmtTime(s.endAt) : "läuft", Math.round(num(s.pauseMs) / 60000), Math.round(sessionMinutes(s)), dur(sessionMinutes(s)), s.activity || "", s.activityNote || "", s.manual ? "manuell" : "Timer", s._updated])], `${filePrefix()}_Arbeitszeiten_alle_${today()}.csv`);
  toast(`${rows.length} Arbeitszeiten exportiert`);
}
function exportAppointmentsB() {
  const rows = live("appointments", "b").sort((a, b) => (a.appointmentDate || "").localeCompare(b.appointmentDate || ""));
  csv([["Nr.", "Gebucht am", "Termin am", "Betriebsstätte", "Gewerk", "Quelle", "SAP-Vorgang", "Status", "Prämie", "Abrechnungsmonat", "Status Abrechnung", "Zuletzt geändert"], ...rows.map(a => { const m = localDate(a.appointmentDate).slice(0, 7), ok = a.demoStatus === "stattgefunden"; return [a.nr || "", localDate(a.createdAt), fmtDateTime(a.appointmentDate), a.site, a.trade, a.source, a.sap, DEMO[a.demoStatus || "offen"], ok ? deNum(a.bonus) : "", ok ? m : "", ok ? BILL[dbs.b.billing.get(m)?.status || "offen"] : "", a._updated]; })], `${filePrefix()}_Termine_${today()}.csv`);
  toast(`${rows.length} Termine exportiert`);
}
function exportAppointments() {
  if (client === "b") return exportAppointmentsB();
  const rows = live("appointments").sort((a, b) => (a.appointmentDate || "").localeCompare(b.appointmentDate || ""));
  csv([["ID", "Gebucht am", "Demo am", "E-Mail", "Firma", "CRM-Link", "Produkt", "Quelle", "Demo-Status", "Abschluss-Status", "Nächste Prüfung", "Vertrag am", "Vertragswert", "Erste Zahlung des Kunden am", "Auftragswert 1. Jahr", "Pauschale", "Status Pauschale", "Rechnung Pauschale", "Pauschale abgerechnet", "Pauschale erhalten", "Provisionssatz", "Provision", "Status Provision", "Rechnung Provision", "Provision abgerechnet", "Provision erhalten", "Notiz", "Zuletzt geändert"],
    ...rows.map(a => [a.id, localDate(a.createdAt), fmtDateTime(a.appointmentDate), a.email, a.company, a.crmLink, a.product, a.source, DEMO[a.demoStatus || "offen"], DEAL[a.dealStatus || "offen"], a.nextCheck || "", a.contractDate || "", a.contractValue == null ? "" : deNum(a.contractValue), a.customerPaidAt || "", a.paidSum == null ? "" : deNum(a.paidSum), a.demoStatus === "stattgefunden" ? deNum(a.feeAmount) : "", a.demoStatus === "stattgefunden" ? PAY[a.feeStatus || "offen"] : "", a.feeInvoiceNo || "", a.feeInvoicedAt || "", a.feePaidAt || "", deNum(a.commRate ?? S().commissionRate, 1), a.dealStatus === "bezahlt" ? deNum(commAmount(a)) : "", a.dealStatus === "bezahlt" ? PAY[a.commStatus || "offen"] : "", a.commInvoiceNo || "", a.commInvoicedAt || "", a.commPaidAt || "", a.notes, a._updated])], `Anrufbuch_Termine_Provisionen_${today()}.csv`);
  toast(`${rows.length} Termine exportiert`);
}
function exportSelected() {
  const items = provItems().filter(i => selected.due.has(i.key)); if (!items.length) { toast("Bitte Einträge auswählen", true); return; }
  const total = items.reduce((t, i) => t + i.amount, 0);
  csv([["Art", "Fällig seit", "Demo am", "E-Mail", "Firma", "Produkt", "Bemessungsgrundlage", "Betrag"], ...items.map(i => [i.kind === "fee" ? "Terminpauschale (Demo stattgefunden)" : `Provision ${deNum(i.a.commRate, 1)} %`, i.date, fmtDateTime(i.a.appointmentDate), i.a.email, i.a.company, i.a.product, i.kind === "comm" ? deNum(i.a.paidSum) : "", deNum(i.amount)]), [], ["Summe", "", "", "", "", "", "", deNum(total)]], `Anrufbuch_Abrechnung_${today()}.csv`);
}

// ---------- Sicherung ----------
async function downloadBackup() {
  try {
    const list = await listFiles(); const files = [];
    for (const f of list) { if (f.name === "vault.json" || !FILE_RE.test(f.name)) continue; files.push({ name: f.name, text: await downloadFile(f.id) }); }
    for (const name of dirty) { const ops = logs.get(name); files.push({ name: name.replace(".json", "-ungespeichert.json"), text: await seal(dek, { format: "vnr-log", v: 1, dev: deviceId, ops }) }); }
    downloadText(JSON.stringify({ format: "vnr-tracker-backup", v: 1, createdAt: nowIso(), vault, files }), `Anrufbuch_Sicherung_${today()}.anrufbuch`, "application/json");
    ls.set(LSK.lastBackup, nowIso()); renderData(); toast("Sicherung heruntergeladen");
  } catch (e) { toast("Sicherung fehlgeschlagen: " + e.message, true); }
}
function writeImport(ops, label) {
  if (!ops.length) { toast("Keine neuen Daten gefunden"); return; }
  const stamp = new Date().toISOString().replace(/[^0-9]/g, "").slice(0, 14);
  for (const k of ["a", "b"]) {
    const part = ops.filter(o => (o.k === "b" ? "b" : "a") === k); if (!part.length) continue;
    const name = `${k === "b" ? "b-" : ""}imp_${deviceId}_${stamp}.json`;
    logs.set(name, part); dirty.add(name);
  }
  rebuild(); persistPending(); scheduleSave(100); renderAll();
  toast(`${label}: ${ops.length} Änderungen übernommen`);
}
async function importNewBackup(file) {
  try {
    const w = JSON.parse(await file.text()); if (w.format !== "vnr-tracker-backup") throw new Error("Keine Sicherung dieses Anrufbuchs");
    let key = dek;
    if (w.vault.id !== vault.id) {
      const r = await ask("Passwort der Sicherung", "Diese Sicherung stammt aus einem anderen Anrufbuch. Bitte dessen Passwort eingeben.", [{ name: "pw", label: "Passwort", type: "password", required: true }], "Entsperren");
      if (!r) return; const raw = await unwrapRaw(w.vault, r.pw).catch(() => { throw new Error("Falsches Passwort"); }); key = await importDek(raw); raw.fill(0);
    }
    const have = new Set(allOps().map(o => o.i)); const ops = [];
    for (const f of w.files) { const d = await unseal(key, f.text); for (const o of d.ops || []) if (!have.has(o.i)) { have.add(o.i); ops.push(o); } }
    if (!ops.length) { toast("Die Sicherung enthält nichts Neues – alles bereits vorhanden"); return; }
    if (!confirm(`${ops.length} fehlende Änderungen aus der Sicherung übernehmen? Vorhandene Daten bleiben erhalten.`)) return;
    writeImport(ops, "Sicherung");
  } catch (e) { toast("Einspielen fehlgeschlagen: " + e.message, true); }
}

// ---------- Übernahme alter Tracker ----------
let pendingLegacy = null;
const LEGACY_DEMO = { "Gebucht": ["offen", "offen"], "Bestätigt": ["offen", "offen"], "Neu terminiert": ["verschoben", "offen"], "Stattgefunden": ["stattgefunden", "offen"], "No-Show": ["noshow", "offen"], "Abgesagt": ["abgesagt", "offen"], "Angebot": ["stattgefunden", "angebot"], "Vertrag": ["stattgefunden", "vertrag"] };
async function decryptLegacy(wrapper, pw) {
  if (wrapper.format !== "vnr-telefonie-backup") throw new Error("Keine Sicherung des alten Trackers");
  const base = await crypto.subtle.importKey("raw", enc.encode(pw), "PBKDF2", false, ["deriveKey"]);
  const key = await crypto.subtle.deriveKey({ name: "PBKDF2", salt: unb64(wrapper.salt), iterations: 250000, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
  return JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(wrapper.iv) }, key, unb64(wrapper.data))));
}
function legacyOps(st) {
  const ops = []; const L = (c, r, t, p) => ops.push({ i: `legacy:${c}:${r}:${t}`, t, d: "legacy", c, r, p });
  const fallback = st.updatedAt || nowIso();
  for (const e of st.events || []) if (e.id && e.type) L("events", e.id, e.ts || fallback, { type: e.type, date: e.date || localDate(e.ts), ts: e.ts || fallback, product: e.product || "", ...(e.appointmentId ? { appointmentId: e.appointmentId } : {}), dev: "" });
  for (const s of st.sessions || []) if (s.id) L("sessions", s.id, s.endAt || s.startAt || fallback, { date: s.date, startAt: s.startAt, endAt: s.endAt || s.startAt, pauseMs: num(s.pauseMs), pausedAt: null, minutes: num(s.minutes), manual: !!s.manual });
  for (const a of st.appointments || []) {
    if (!a.id) continue; const [demo, deal] = LEGACY_DEMO[a.status] || ["offen", "offen"];
    L("appointments", a.id, a.updatedAt || a.createdAt || fallback, { createdAt: a.createdAt || fallback, crmLink: a.crmLink || "", email: "", company: "", product: a.product || "", appointmentDate: a.appointmentDate || fallback, source: a.source || "", notes: a.notes || "", demoStatus: demo, dealStatus: deal, nextCheck: a.nextContact || null, contractValue: a.contractValue ? num(a.contractValue) : null, paidSum: null, customerPaidAt: null, contractDate: null, feeAmount: 200, feeStatus: "offen", commRate: num(st.settings?.commissionRate) || 5, commStatus: "offen", legacyStatus: a.status || "" });
  }
  if (st.settings) L("settings", "main", fallback, { product: st.settings.product || DEFAULTS.product, goalCalls: num(st.settings.goals?.calls) || DEFAULTS.goalCalls, goalQk: num(st.settings.goals?.qk) || DEFAULTS.goalQk, goalTf: num(st.settings.goals?.tf) || DEFAULTS.goalTf });
  return ops;
}
async function previewLegacy(fileList) {
  const box = $("#importPreview"); box.innerHTML = "";
  const files = [...fileList]; if (!files.length) return;
  let pw = null; const results = [];
  for (const f of files) {
    let w; try { w = JSON.parse(await f.text()); } catch { results.push({ name: f.name, err: "keine gültige Sicherungsdatei" }); continue; }
    let st = null;
    for (let attempt = 0; attempt < 3 && !st; attempt++) {
      if (!pw || attempt > 0) { const r = await ask("Passwort der alten Sicherung", `Datei: ${esc(f.name)}`, [{ name: "pw", label: "Passwort", type: "password", required: true }], "Entsperren"); if (!r) break; pw = r.pw; }
      try { st = await decryptLegacy(w, pw); } catch { if (attempt === 2) break; }
    }
    if (!st) { results.push({ name: f.name, err: "nicht entschlüsselt" }); continue; }
    results.push({ name: f.name, st, ops: legacyOps(st) });
  }
  const have = new Set(allOps().map(o => o.i)); const merged = new Map();
  for (const r of results) for (const o of r.ops || []) if (!have.has(o.i) && !merged.has(o.i)) merged.set(o.i, o);
  const ops = [...merged.values()];
  const cnt = c => ops.filter(o => o.c === c).length;
  const recIds = c => new Set(ops.filter(o => o.c === c).map(o => o.r));
  const totalIn = (c, k) => results.reduce((t, r) => t + (r.st?.[k]?.length || 0), 0);
  const apVersions = new Map(); ops.filter(o => o.c === "appointments").forEach(o => apVersions.set(o.r, (apVersions.get(o.r) || 0) + 1));
  const conflicts = [...apVersions.values()].filter(n => n > 1).length;
  const actives = results.filter(r => r.st?.activeSession);
  pendingLegacy = ops;
  box.innerHTML = `<div class="notice info" style="margin-top:12px"><b>Vorschau</b><br>${results.map(r => `${esc(r.name)}: ${r.err ? `<b>Fehler – ${esc(r.err)}</b>` : `${r.st.events?.length || 0} Einträge, ${r.st.sessions?.length || 0} Arbeitszeiten, ${r.st.appointments?.length || 0} Termine, Stand ${fmtDateTime(r.st.updatedAt)}`}`).join("<br>")}
    <br><br>Nach Abgleich der IDs neu zu übernehmen: <b>${recIds("events").size}</b> Einträge (von ${totalIn("events", "events")} in den Dateien), <b>${recIds("sessions").size}</b> Arbeitszeiten (von ${totalIn("sessions", "sessions")}), <b>${recIds("appointments").size}</b> Termine (von ${totalIn("appointments", "appointments")}).
    ${conflicts ? `<br>${conflicts} Termin(e) unterscheiden sich zwischen den Dateien: Der neuere Stand gilt, der ältere bleibt im Änderungsverlauf sichtbar.` : ""}
    ${actives.length ? `<br><b>Hinweis:</b> In ${actives.length} Datei(en) lief noch eine Arbeitszeit. Diese wird nicht übernommen – bitte bei Bedarf manuell ergänzen.` : ""}
    <br>Alte Termine erscheinen danach einmal in „Zu prüfen“ und ihre Pauschalen als „nicht abgerechnet“. Bereits abgerechnete kannst du in „Provisionen“ gesammelt markieren. E-Mail-Adressen fehlen im alten Tracker und können im Termin ergänzt werden.
    <div class="toolbar" style="margin-top:10px">${ops.length ? `<button class="btn primary" id="legacyApply">${ops.length} Datensätze übernehmen</button>` : "<b>Nichts Neues zu übernehmen.</b>"}<button class="btn" id="legacyCancel">Abbrechen</button></div></div>`;
}

// ---------- Wiederherstellung ----------
let pendingRestore = null;
function previewRestore() {
  const v = $("#restoreAt").value; const box = $("#restoreResult");
  if (!v) { box.innerHTML = `<div class="notice danger">Bitte Datum und Uhrzeit wählen.</div>`; return; }
  const at = new Date(v).toISOString(); const past = buildDb(at)[client]; const ops = [];
  let chg = 0, add = 0, rem = 0;
  for (const c of ["events", "sessions", "appointments", "settings", "billing", "reports"]) {
    const keys = new Set([...db[c].keys(), ...past[c].keys()]);
    for (const k of keys) {
      if (c === "settings" && k === "purge") continue;
      const cur = db[c].get(k), old = past[c].get(k);
      const curLive = cur && !cur._del, oldLive = old && !old._del;
      if (curLive && !oldLive) { ops.push({ c, r: k, p: { _del: true } }); rem++; continue; }
      if (!oldLive) continue;
      const p = {}; const fields = new Set([...Object.keys(cur || {}), ...Object.keys(old)]);
      for (const f of fields) { if (["id", "_created", "_updated", "_dev"].includes(f)) continue; const ov = f === "_del" ? false : (old[f] ?? null); if (JSON.stringify(cur?.[f] ?? (f === "_del" ? false : null)) !== JSON.stringify(ov)) p[f] = ov; }
      if (Object.keys(p).length) { ops.push({ c, r: k, p }); curLive ? chg++ : add++; }
    }
  }
  pendingRestore = ops;
  box.innerHTML = ops.length ? `<div class="notice info">${esc(clientName(client))}, Stand vom ${fmtDateTime(at)}: ${rem} Datensätze würden entfernt (später angelegt), ${add} wiederhergestellt, ${chg} auf den alten Wert zurückgesetzt.<br>Vorher wird automatisch eine Sicherung heruntergeladen. Die Wiederherstellung ist selbst wieder umkehrbar.<div class="toolbar" style="margin-top:10px"><button class="btn primary" id="restoreApply">Wiederherstellen</button></div></div>` : `<div class="notice good">Der aktuelle Stand entspricht bereits diesem Zeitpunkt.</div>`;
}

// ---------- Endgültiges Löschen Auftraggeber b ----------
async function saveNow() {
  clearTimeout(saveTimer);
  for (let i = 0; i < 40 && (saving || dirty.size); i++) {
    if (!saving) { await flush(); if (["error", "auth", "offline"].includes(syncState)) break; }
    else await new Promise(r => setTimeout(r, 250));
  }
  if (dirty.size) throw new Error("Änderungen konnten nicht in Google Drive gespeichert werden");
}
async function purgeB() {
  const name = SB().name;
  if (!confirm(`Alle Daten von „${name}“ endgültig löschen?\n\nEinträge, Arbeitszeiten, Termine, Abrechnungen und Einstellungen dieses Auftraggebers werden aus Google Drive und von allen Geräten entfernt. Das lässt sich NICHT rückgängig machen.`)) return;
  const r = await ask("Endgültig löschen – zweite Bestätigung", `Zur Bestätigung den Namen <b>${esc(name)}</b> genau so eintragen.`, [{ name: "n", label: "Name des Auftraggebers", required: true }], "Endgültig löschen");
  if (!r) return;
  if (r.n.trim() !== name) { toast("Abgebrochen: Der Name stimmt nicht überein.", true); return; }
  try {
    addOps([{ c: "settings", r: "purge", p: { b: nowIso() }, k: "a" }]);
    rebuild(); persistPending();
    await saveNow();
    const files = (await listFiles()).filter(f2 => isB(f2.name));
    for (const f2 of files) { await api("DELETE", `${DRIVE}/drive/v3/files/${encodeURIComponent(f2.id)}`); logs.delete("r:" + f2.id); remoteMeta.delete(f2.id); }
    rebuild(); renderAll();
    toast(`Alle Daten von „${name}“ wurden gelöscht (${files.length} Datei${files.length === 1 ? "" : "en"} in Google Drive).`);
  } catch (e) { toast("Löschen nicht vollständig: " + e.message + " – bitte erneut ausführen.", true); }
}

// ---------- Passwort / Gerät ----------
async function changePassword() {
  const r = await ask("Passwort ändern", "Das neue Passwort gilt danach auf allen Geräten. Gemerkte Geräte bleiben entsperrt.", [{ name: "old", label: "Bisheriges Passwort", type: "password", required: true }, { name: "n1", label: "Neues Passwort (mind. 12 Zeichen)", type: "password", required: true }, { name: "n2", label: "Neues Passwort wiederholen", type: "password", required: true }], "Ändern");
  if (!r) return;
  if (r.n1.length < 12) return toast("Mindestens 12 Zeichen", true);
  if (r.n1 !== r.n2) return toast("Passwörter stimmen nicht überein", true);
  try {
    const raw = await unwrapRaw(vault, r.old).catch(() => { throw new Error("Bisheriges Passwort falsch"); });
    const nv = { ...vault, ...(await wrapRaw(raw, r.n1)), changedAt: nowIso() }; raw.fill(0);
    await createFile(`vault-alt-${new Date().toISOString().replace(/[^0-9]/g, "").slice(0, 14)}.json`, JSON.stringify(vault)); // altes Schlüsselpaket aufbewahren
    await updateFile(vaultMeta.id, JSON.stringify(nv)); vault = nv; toast("Passwort geändert");
  } catch (e) { toast(e.message, true); }
}
async function forgetDevice() { if (!confirm("Gespeicherten Schlüssel von diesem Gerät entfernen? Danach ist beim nächsten Öffnen das Passwort nötig.")) return; await idbDel("dek:" + vault.id); renderData(); toast("Gerät vergessen"); }
function lockApp() {
  if (unsavedCount() && !confirm("Es gibt noch nicht gespeicherte Änderungen. Trotzdem sperren?")) return;
  dek = null; token = null; location.reload();
}

// ---------- Ereignisse ----------
function dialogOpen() { return $$("dialog").some(d => d.open); }
function bindApp() {
  $$("nav button").forEach(b => b.addEventListener("click", () => { showView(b.dataset.view); renderAll(); window.scrollTo(0, 0); }));
  $$(".switch button").forEach(b => b.addEventListener("click", () => switchClient(b.dataset.client)));
  $("#feeSetting").addEventListener("change", e => put("settings", "main", { feeAmount: Math.max(0, num(e.target.value)) }, "a"));
  $("#rateSetting").addEventListener("change", e => put("settings", "main", { commissionRate: Math.max(0, num(e.target.value)) }, "a"));
  $("#nameA").addEventListener("change", e => { const v = e.target.value.trim().slice(0, 40); if (v) put("settings", "main", { name: v }, "a"); });
  $("#nameB").addEventListener("change", e => { const v = e.target.value.trim().slice(0, 40); if (v) put("settings", "main", { name: v }, "b"); });
  [["bRate", "hourlyRate"], ["bBonusSet", "bonus"], ["bVat", "vat"]].forEach(([id, k]) => $("#" + id).addEventListener("change", e => put("settings", "main", { [k]: Math.max(0, num(e.target.value)) }, "b")));
  [["bSites", "sites"], ["bTrades", "trades"], ["bSources", "sources"]].forEach(([id, k]) => $("#" + id).addEventListener("change", e => put("settings", "main", { [k]: [...new Set(e.target.value.split("\n").map(x => x.trim().slice(0, 60)).filter(Boolean))].slice(0, 100) }, "b")));
  $("#purgeB").addEventListener("click", purgeB);
  $("#startBtn").addEventListener("click", startTimer); $("#pauseBtn").addEventListener("click", pauseTimer); $("#endBtn").addEventListener("click", () => endTimer());
  $("#activity").addEventListener("change", changeActivity); $("#activityNote").addEventListener("change", changeActivity);
  $("#undoBtn").addEventListener("click", undoLast);
  $("#newAppointment").addEventListener("click", () => openAppointment()); $("#newAppointmentB").addEventListener("click", () => openB());
  $("#apForm").addEventListener("submit", saveAppointment); $("#apDelete").addEventListener("click", deleteAppointment);
  $("#bForm").addEventListener("submit", saveB); $("#bDelete").addEventListener("click", deleteB);
  ["#bfStatus", "#bfSite", "#bfFrom", "#bfTo"].forEach(x => $(x).addEventListener("input", renderAppointmentsB));
  $("#billMonth").addEventListener("input", renderBilling);
  $("#billInvoiced").addEventListener("click", billInvoiced); $("#billPaid").addEventListener("click", billPaid);
  $("#billPrint").addEventListener("click", billPrint); $("#billCsv").addEventListener("click", billCsv);
  ["#fromDateB", "#toDateB"].forEach(x => $(x).addEventListener("input", renderAnalysisB));
  $("#weekDay").addEventListener("input", renderWeek);
  $("#weekNote").addEventListener("change", e => { const w = weekText(); put("reports", w.mon, { note: e.target.value.slice(0, 2000) }, "b"); });
  $("#weekCopy").addEventListener("click", async () => { const ok = await copyText(weekText().text); toast(ok ? "Wochenbericht kopiert – in die E-Mail einfügen" : "Kopieren nicht möglich, bitte Text markieren", !ok); });
  $("#weekPrint").addEventListener("click", () => { const w = weekText(); printHtml(`Wochenbericht KW ${w.kw}/${w.y}`, `<pre class="report-text">${esc(w.text)}</pre>`); });
  ["#fCrm", "#fEmail", "#fCompany"].forEach(s => $(s).addEventListener("paste", smartPaste));
  ["#fPaidSum", "#fRate"].forEach(s => $(s).addEventListener("input", updateCommCalc));
  $$("[data-close]").forEach(b => b.addEventListener("click", () => b.closest("dialog").close()));
  $("#askForm").addEventListener("submit", e => { e.preventDefault(); const o = {}; $$("#askFields input").forEach(i => o[i.name] = i.value); const r = askResolve; askResolve = null; $("#askDialog").close(); r && r(o); });
  $("#askDialog").addEventListener("close", () => { if (askResolve) { const r = askResolve; askResolve = null; r(null); } });
  document.addEventListener("click", e => {
    const evb = e.target.closest("[data-event]"); if (evb) { recordEvent(evb.dataset.event); return; }
    if (e.target.closest("[data-appt]")) { openAppt(); return; }
    const bm = e.target.closest("[data-bill-month]"); if (bm) { $("#billMonth").value = bm.dataset.billMonth; renderBilling(); window.scrollTo(0, 0); return; }
    const t = e.target.closest("[data-act]"); if (t) { checkAction(t.dataset.act, t.dataset.id); return; }
    const de = e.target.closest("[data-del-event]"); if (de) { if (confirm("Diesen Eintrag löschen?")) { put("events", de.dataset.delEvent, { _del: true }); toast("Eintrag gelöscht"); } return; }
    const ds = e.target.closest("[data-del-session]"); if (ds) { if (confirm("Diese Arbeitszeit löschen?")) { put("sessions", ds.dataset.delSession, { _del: true }); toast("Arbeitszeit gelöscht"); } return; }
    const rg = e.target.closest("[data-range]"); if (rg) { setRange(rg.parentElement.dataset.rangeFor, rg.dataset.range); renderAll(); return; }
    const id = e.target.id;
    if (id === "apMoreBtn") { apLimit += 200; renderAppointments(); }
    if (id === "arMoreBtn") { arLimit += 500; renderArchive(); }
    if (id === "fixStale") fixStaleSession();
    if (id === "retryBtn") { retryDelay = 0; flush(); }
    if (id === "reauthBtn" || (id === "syncPill" && syncState === "auth")) requestToken("").then(() => { setSync("saving"); flush(); poll(); }).catch(err => toast(err.message, true));
    if (id === "syncPill" && syncState !== "auth") { showView("data"); renderAll(); }
    if (id === "legacyApply" && pendingLegacy) { writeImport(pendingLegacy, "Alte Daten"); pendingLegacy = null; $("#importPreview").innerHTML = `<div class="notice good">Übernommen. Bitte stichprobenartig in „Alle Einträge“ und „Termine“ prüfen.</div>`; }
    if (id === "legacyCancel") { pendingLegacy = null; $("#importPreview").innerHTML = ""; }
    if (id === "restoreApply" && pendingRestore) { const ops = pendingRestore; pendingRestore = null; downloadBackup().finally(() => { addOps(ops); $("#restoreResult").innerHTML = `<div class="notice good">Wiederhergestellt (${ops.length} Änderungen).</div>`; }); }
  });
  document.addEventListener("change", e => {
    const g = e.target.closest("[data-goal]"); if (g) { put("settings", "main", { [g.dataset.goal]: Math.max(0, num(g.value)) }); return; }
    const s = e.target.closest("[data-sel]"); if (s) { selected[s.dataset.sel][s.checked ? "add" : "delete"](s.value); renderCommission(); return; }
    const sa = e.target.closest("[data-selall]"); if (sa) { const k = sa.dataset.selall; $$(`[data-sel="${k}"]`).forEach(c => selected[k][sa.checked ? "add" : "delete"](c.value)); renderCommission(); }
  });
  ["#apSearch", "#apDemo", "#apDeal", "#apProduct"].forEach(s => $(s).addEventListener("input", () => { apLimit = 200; renderAppointments(); }));
  ["#arFrom", "#arTo", "#arProduct", "#arType"].forEach(s => $(s).addEventListener("input", () => { arLimit = 500; renderArchive(); }));
  ["#fromDate", "#toDate"].forEach(s => $(s).addEventListener("input", renderAnalysis));
  $("#markInvoiced").addEventListener("click", markInvoiced); $("#markPaid").addEventListener("click", markPaid); $("#exportSelected").addEventListener("click", exportSelected);
  $("#csvEvents").addEventListener("click", exportEvents); $("#csvSessions").addEventListener("click", exportSessions); $("#csvAppointments").addEventListener("click", exportAppointments);
  $("#downloadBackup").addEventListener("click", downloadBackup);
  $("#importNewBackup").addEventListener("click", () => $("#newBackupFile").click());
  $("#newBackupFile").addEventListener("change", e => { if (e.target.files[0]) importNewBackup(e.target.files[0]); e.target.value = ""; });
  $("#importOld").addEventListener("click", () => $("#oldBackupFiles").click());
  $("#oldBackupFiles").addEventListener("change", e => { previewLegacy(e.target.files); e.target.value = ""; });
  $("#restorePreview").addEventListener("click", previewRestore);
  $("#refreshBtn").addEventListener("click", () => { poll().then(() => toast("Aktualisiert")); });
  $("#changePw").addEventListener("click", changePassword); $("#forgetDevice").addEventListener("click", forgetDevice); $("#lockBtn").addEventListener("click", lockApp);
  $("#addManualTime").addEventListener("click", () => {
    const d = $("#manualDate").value, s = $("#manualStart").value, en = $("#manualEnd").value, b = num($("#manualBreak").value);
    if (!d || !s || !en) return toast("Bitte Datum, Anfang und Ende eintragen", true);
    const start = new Date(`${d}T${s}:00`), end = new Date(`${d}T${en}:00`); const minutes = (end - start) / 60000 - b;
    if (minutes <= 0) return toast("Die Arbeitszeit muss größer als null sein", true);
    const act = client === "b" ? { activity: $("#manualActivity").value, activityNote: $("#manualActivity").value === "Sonstiges" ? $("#manualNote").value.trim().slice(0, 80) : "" } : {};
    put("sessions", uid(), { date: d, startAt: start.toISOString(), endAt: end.toISOString(), pauseMs: b * 60000, pausedAt: null, minutes, manual: true, dev: deviceId, ...act });
    toast("Arbeitszeit hinzugefügt");
  });
  document.addEventListener("keydown", e => {
    if (!dek || e.ctrlKey || e.metaKey || e.altKey || e.repeat || dialogOpen()) return;
    if (["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName) || !$("#tracker").classList.contains("active")) return;
    const key = e.key.toLowerCase(), ty = TYPES[client].find(x => x.key === key);
    if (!ty) return;
    e.preventDefault();
    if (ty.t === "T") openAppt(); else recordEvent(ty.t);
  });
  ["pointerdown", "keydown"].forEach(t => document.addEventListener(t, maybeRefreshToken, true));
  window.addEventListener("online", () => { if (dirty.size) { retryDelay = 0; flush(); } });
  window.addEventListener("offline", () => setSync("offline", "Keine Internetverbindung"));
  document.addEventListener("visibilitychange", () => { if (!document.hidden && Date.now() - lastPoll > 15000) poll(); });
  window.addEventListener("beforeunload", e => { if (dek && unsavedCount()) { e.preventDefault(); e.returnValue = ""; } });
  setInterval(tick, 1000);
  setInterval(() => { if (dek) renderAll(); }, 60000);
}

// ---------- Start ----------
function boot() {
  $("#googleBtn").addEventListener("click", onGoogleClick);
  $("#vaultForm").addEventListener("submit", onVaultSubmit);
  $("#clientIdWrap").hidden = !!clientId() || !!TEST;
  bindApp();
  loadGis().then(() => { $("#googleBtn").disabled = false; $("#googleBtn").textContent = "Mit Google anmelden"; })
    .catch(e => { gateMsg(e.message); $("#googleBtn").textContent = "Google nicht erreichbar"; });
}
function start() {
  if (navigator.locks?.request) {
    navigator.locks.request("vnr-tracker-tab", { ifAvailable: true }, lock => {
      if (!lock) { $("#gateOtherTab").hidden = false; $("#gateGoogle").hidden = true; return; }
      boot(); return new Promise(() => {}); // Sperre halten, solange der Tab offen ist
    });
  } else boot();
}
start();
})();
