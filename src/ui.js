import { App } from "@capacitor/app";
import * as L from "./logic.js";
import { CAT, OTHER, MONTHS, SEASONS } from "./catalog.js";
import * as DB from "./db.js";
import { fetchWeather } from "./weather.js";
import { replan, permissionState, requestPermission, testNotification, isNative } from "./notify.js";
import { identify } from "./plantnet.js";
import { pickPhoto, nativeCamera } from "./camera.js";
import { shareToClaude, shareFile, shareText } from "./share.js";

const S = { plants: {}, weather: null, settings: { notifOn: true, hour: 8, minute: 0, plantnetKey: "" }, view: "hoy", filter: "todas", query: "", sort: "urgencia", sheet: null, selected: new Set(), notif: { state: "?" }, loaded: false };
const $ = s => document.querySelector(s);
const C = () => L.makeCtx(L.iso(new Date()), S.weather);
function el(tag, a) {
  const n = document.createElement(tag);
  if (a) for (const k in a) {
    const v = a[k]; if (v == null || v === false) continue;
    if (k === "class") n.className = v; else if (k.startsWith("on")) n.addEventListener(k.slice(2), v); else if (k === "value") n.value = v; else n.setAttribute(k, v === true ? "" : v);
  }
  for (let i = 2; i < arguments.length; i++) { const c = arguments[i]; (Array.isArray(c) ? c : [c]).forEach(x => { if (x == null || x === false) return; n.append(x.nodeType ? x : document.createTextNode(String(x))); }); }
  return n;
}
function toast(t) { const n = el("div", { class: "toast", role: "status" }, t); document.body.append(n); setTimeout(() => n.remove(), 3200); }
function imgEl(store, id, cls) {
  const i = el("img", { alt: "", class: cls });
  DB.blobUrl(store, id).then(u => { if (u) i.src = u; });
  return i;
}
const mainPhoto = p => p.photo || ((p.photos || []).slice(-1)[0] || {}).id;

/* ---------- Guardado ---------- */
let planT = null;
function schedulePlan() {
  clearTimeout(planT);
  planT = setTimeout(async () => { S.notif = await replan(S.plants, S.weather, S.settings); if (S.view === "ajustes" && !S.sheet) render(); }, 800);
}
async function savePlant(id, patch, full) {
  const cur = S.plants[id] || {};
  const next = full ? Object.assign({}, patch, { id }) : Object.assign({}, cur, patch, { id });
  S.plants[id] = next;
  try { await DB.put("plants", next); } catch (e) { toast("No se pudo guardar. Inténtalo de nuevo."); }
  render(); schedulePlan();
}
async function removePlant(id) {
  const p = S.plants[id]; delete S.plants[id]; S.selected.delete(id);
  try { await DB.del("plants", id); for (const x of (p && p.photos) || []) await DB.removePhoto(x.id); } catch (e) { toast("No se pudo borrar del todo."); }
  render(); schedulePlan();
}
async function refreshWeather(force) {
  const age = S.weather ? Date.now() - (S.weather.fetchedAt || 0) : Infinity;
  if (!force && age < 3 * 3600e3) return;
  try { S.weather = await fetchWeather(); await DB.setMeta("weather", S.weather); render(); schedulePlan(); if (force) toast("Tiempo actualizado"); }
  catch (e) { if (force) toast("No se pudo actualizar el tiempo: " + e.message); }
}
async function saveSettings(patch) { Object.assign(S.settings, patch); await DB.setMeta("settings", S.settings); schedulePlan(); }

/* ---------- Acciones de cuidado ---------- */
function doWater(id, quiet) {
  const p = S.plants[id]; if (!p) return;
  const log = (p.log || []).slice(-29); log.push({ d: L.iso(new Date()), k: "riego" });
  savePlant(id, { lastWatered: L.iso(new Date()), log }); if (!quiet) toast(p.name + ": riego anotado");
}
function doFert(id) { const p = S.plants[id], log = (p.log || []).slice(-29); log.push({ d: L.iso(new Date()), k: "abono" }); savePlant(id, { lastFert: L.iso(new Date()), log }); toast(p.name + ": abonado anotado"); }
function doTask(id, i) {
  const p = S.plants[id], c = C(), done = Object.assign({}, p.done || {}); done[L.taskKey(i, c)] = true;
  const log = (p.log || []).slice(-29); log.push({ d: c.today, k: "cuidado", t: p.tasks[i].t }); savePlant(id, { done, log });
}

/* ---------- Cabecera ---------- */
function renderHeader() {
  const c = C();
  $("#date").textContent = L.fmt(c.today, { weekday: "long", day: "numeric", month: "long" });
  const box = $("#wx"); box.textContent = "";
  if (!c.hasWeather) { box.append(el("p", { class: "note" }, "Sin pronóstico todavía: los riegos se calculan con el calendario y la época del año.")); return; }
  const g = el("div", { class: "wx" });
  for (let i = 0; i < 4; i++) {
    const w = c.wDay(i); if (!w) continue;
    g.append(el("div", null, el("b", null, i === 0 ? "Hoy" : L.fmt(w.date, { weekday: "short" })), el("span", null, Math.round(w.high) + "° / " + Math.round(w.low) + "°"), el("small", null, "Lluvia " + w.rain + " %")));
  }
  box.append(g);
  const mins = S.weather.fetchedAt ? Math.round((Date.now() - S.weather.fetchedAt) / 60000) : null;
  box.append(el("p", { class: "note" }, "Valencia · actualizado " + (mins == null ? "?" : mins < 60 ? "hace " + mins + " min" : mins < 1440 ? "hace " + Math.round(mins / 60) + " h" : "hace " + Math.round(mins / 1440) + " d")));
}

/* ---------- Hoy ---------- */
function pillFor(p, s, c) {
  if (L.needsWater(s) && L.rainHold(p, c)) return el("span", { class: "pill hold" }, "Lluvia: esperar");
  return el("span", { class: "pill " + (s.k === "check" ? "due" : s.k) }, s.label);
}
function listRow(id, p, btn, c) {
  const s = L.waterStatus(p, c);
  return el("div", { class: "card" },
    el("div", { class: "main", style: "cursor:pointer", onclick: () => openSheet(id) }, el("h3", null, p.name),
      el("div", { class: "meta" }, (p.place === "interior" ? "Interior" : "Exterior") + (p.spot ? " · " + p.spot : "")),
      L.needsWater(s) && !L.rainHold(p, c) ? el("div", { class: "meta" }, L.amountText(p) + ". " + L.bestTime(p, c) + ".") : null),
    el("div", { style: "display:flex;flex-direction:column;gap:8px;align-items:flex-end" }, pillFor(p, s, c), btn ? el("button", { class: "btn", onclick: () => doWater(id) }, "Regada") : null));
}
function viewHoy() {
  const v = el("div"), c = C(), ids = Object.keys(S.plants);
  if (S.notif.state === "sin-permiso") v.append(el("div", { class: "alert warn" }, "Los avisos están desactivados en Android. ", el("button", { class: "btn", style: "margin-left:6px", onclick: async () => { await requestPermission(); schedulePlan(); toast("Permiso solicitado"); } }, "Activar avisos")));
  if (!ids.length) { v.append(el("div", { class: "empty" }, "Todavía no hay plantas. Añade la primera en la pestaña Jardín.")); return v; }
  const r = L.dayReport(S.plants, c);
  v.append(el("p", { class: "summary" }, r.water.length + " por regar · " + r.tasks.length + (r.tasks.length === 1 ? " cuidado pendiente" : " cuidados pendientes")));
  const brief = L.dayBrief(S.plants, c);
  if (brief) v.append(el("div", { class: "today-box" }, el("h3", null, "El día de hoy"), el("ul", null, brief.map(x => el("li", null, x)))));
  r.frost.forEach(x => v.append(el("div", { class: "alert bad" }, "Frío: " + x.p.name + " pide protección. Mínima prevista " + Math.round(x.w.low) + "° el " + L.fmt(x.w.date, { weekday: "long" }) + ". En maceta se enfría antes: acércala a la pared o cúbrela.")));
  if (r.hot) v.append(el("div", { class: "alert warn" }, "Calor de " + Math.round(r.hot.high) + "° el " + L.fmt(r.hot.date, { weekday: "long" }) + ". Riega a primera hora; los intervalos de exterior ya se acortan."));
  if (r.gust) v.append(el("div", { class: "alert warn" }, "Rachas de " + Math.round(r.gust.gust) + " km/h: asegura macetas altas y trepadoras."));
  v.append(el("h2", null, "Regar hoy"));
  v.append(r.water.length ? el("div", { class: "stack" }, r.water.map(x => listRow(x.id, x.p, true, c))) : el("div", { class: "empty" }, "Nada que regar hoy."));
  if (r.hold.length) { v.append(el("h2", null, "Mejor esperar: lluvia")); v.append(el("div", { class: "stack" }, r.hold.map(x => listRow(x.id, x.p, true, c)))); }
  v.append(el("h2", null, "Cuidados de " + MONTHS[c.month]));
  if (r.tasks.length) v.append(el("div", { class: "stack" }, r.tasks.map(t => el("div", { class: "card" },
    el("div", { class: "main" }, el("h3", null, t.p.name), el("div", { class: "meta" }, t.kind === "f" ? "Abonar (" + (t.p.lastFert ? "último: " + L.fmt(t.p.lastFert, { day: "numeric", month: "short" }) : "sin registro") + ")" : t.t)),
    el("button", { class: "btn ghost", onclick: () => (t.kind === "f" ? doFert(t.id) : doTask(t.id, t.i)) }, "Hecho")))));
  else v.append(el("div", { class: "empty" }, "Sin cuidados especiales este mes."));
  if (r.soon.length) { v.append(el("h2", null, "En los próximos 2 días")); v.append(el("div", { class: "stack" }, r.soon.map(x => listRow(x.id, x.p, false, c)))); }
  return v;
}

/* ---------- Jardín (panel) ---------- */
function plantCard(id, p, c) {
  const s = L.waterStatus(p, c), ph = mainPhoto(p);
  const cb = el("input", { type: "checkbox", class: "sel", "aria-label": "Seleccionar " + p.name }); cb.checked = S.selected.has(id);
  cb.addEventListener("change", () => { cb.checked ? S.selected.add(id) : S.selected.delete(id); drawSelbar(); });
  const nAdv = L.advice(p).warn;
  return el("div", { class: "pc" }, cb, nAdv ? el("span", { class: "mark", role: "img", "aria-label": nAdv + " avisos de cuidado", title: "Revisa su ficha: " + nAdv + (nAdv === 1 ? " aviso" : " avisos") }, "⚠ " + nAdv) : null,
    el("div", { class: "ph", onclick: () => openSheet(id), role: "button", "aria-label": "Abrir " + p.name }, ph ? imgEl("thumbs", ph) : (p.name || "?").charAt(0).toUpperCase()),
    el("div", { class: "body" }, el("h3", { onclick: () => openSheet(id) }, p.name),
      el("div", { class: "meta" }, (p.place === "interior" ? "Interior" : "Exterior") + (p.spot ? " · " + p.spot : "")),
      el("div", { class: "row2" }, pillFor(p, s, c), el("button", { class: "btn ghost", onclick: () => doWater(id) }, "Regada"))));
}
function visibleIds(c) {
  const q = S.query.trim().toLowerCase();
  const ids = Object.keys(S.plants).filter(id => {
    const p = S.plants[id];
    if (q && (p.name + " " + (p.sci || "") + " " + (p.spot || "")).toLowerCase().indexOf(q) < 0) return false;
    if (S.filter === "exterior" || S.filter === "interior") return p.place === S.filter;
    if (S.filter === "riego") return L.needsWater(L.waterStatus(p, c));
    return true;
  });
  ids.sort((a, b) => S.sort === "nombre" ? S.plants[a].name.localeCompare(S.plants[b].name, "es") : (L.urgency(S.plants[a], c) - L.urgency(S.plants[b], c)) || S.plants[a].name.localeCompare(S.plants[b].name, "es"));
  return ids;
}
function drawGrid(box) {
  const c = C(); box.textContent = ""; const ids = visibleIds(c);
  box.append(ids.length ? el("div", { class: "grid-plants" }, ids.map(id => plantCard(id, S.plants[id], c))) : el("div", { class: "empty" }, Object.keys(S.plants).length ? "Ninguna planta coincide." : "Todavía no hay plantas. Pulsa Añadir planta."));
}
function drawSelbar() {
  const b = $("#selbar"); b.textContent = ""; if (!S.selected.size || S.sheet) return;
  b.append(el("div", { class: "selbar" }, el("div", null, el("span", null, S.selected.size + " seleccionadas"),
    el("button", { class: "btn", onclick: () => { const n = S.selected.size; S.selected.forEach(id => doWater(id, true)); toast(n + " riegos anotados"); S.selected.clear(); render(); } }, "Regadas"),
    el("button", { class: "btn ghost", onclick: () => { S.selected.clear(); render(); } }, "Quitar"))));
}
function viewJardin() {
  const v = el("div"), c = C(), ids = Object.keys(S.plants);
  let over = 0, today = 0, ph = 0, cold = 0;
  ids.forEach(id => { const p = S.plants[id], s = L.waterStatus(p, c); if (s.k === "over") over++; else if (s.k === "due" || s.k === "check") today++; if (mainPhoto(p)) ph++; if (L.frostRisk(p, c)) cold++; });
  v.append(el("div", { class: "kpis" },
    el("div", { class: "kpi" }, el("b", null, String(ids.length)), el("span", null, "plantas")),
    el("div", { class: "kpi" }, el("b", null, String(today)), el("span", null, "por regar hoy")),
    el("div", { class: "kpi" + (over ? " hot" : "") }, el("b", null, String(over)), el("span", null, "atrasadas")),
    el("div", { class: "kpi" + (cold ? " hot" : "") }, el("b", null, String(cold)), el("span", null, "con aviso de frío"))));
  if (ids.length && ph < ids.length) v.append(el("p", { class: "note" }, ph + " de " + ids.length + " plantas tienen foto."));
  const f = el("div", { class: "filters" }), grid = el("div");
  [["todas", "Todas"], ["riego", "Por regar"], ["exterior", "Exterior"], ["interior", "Interior"]].forEach(a => f.append(el("button", { class: "chip", "aria-pressed": String(S.filter === a[0]), onclick: () => { S.filter = a[0]; render(); } }, a[1])));
  const s = el("input", { class: "search", type: "search", placeholder: "Buscar planta…", "aria-label": "Buscar planta", value: S.query });
  s.addEventListener("input", () => { S.query = s.value; drawGrid(grid); });
  const so = el("select", { class: "chip", "aria-label": "Ordenar" }, el("option", { value: "urgencia" }, "Más urgentes primero"), el("option", { value: "nombre" }, "Por nombre")); so.value = S.sort;
  so.addEventListener("change", () => { S.sort = so.value; drawGrid(grid); });
  f.append(s, so, el("button", { class: "btn", onclick: () => openSheet(null) }, "Añadir planta"));
  v.append(f); drawGrid(grid); v.append(grid);
  return v;
}

/* ---------- Calendario ---------- */
function viewCalendario() {
  const v = el("div"), c = C(); v.append(el("h2", null, "Próximos 14 días"));
  const days = {}; for (let i = 0; i < 14; i++) days[L.addDays(c.today, i)] = [];
  Object.keys(S.plants).forEach(id => {
    const p = S.plants[id], s = L.waterStatus(p, c); let d = L.needsWater(s) ? c.today : s.next;
    while (L.diff(d, c.today) < 14) { if (days[d]) days[d].push(p); d = L.addDays(d, s.iv); }
  });
  Object.keys(days).forEach(d => {
    const w = c.wDay(L.diff(d, c.today)), items = days[d];
    v.append(el("div", { class: "day" },
      el("h3", null, el("span", null, L.diff(d, c.today) === 0 ? "Hoy" : L.fmt(d)), w ? el("span", { class: "pill " + (L.rainLikely(w) ? "hold" : "plain") }, Math.round(w.high) + "° · lluvia " + w.rain + " %") : null),
      items.length ? el("ul", null, items.map(p => el("li", null, p.name + (p.place === "exterior" && !p.covered && L.rainLikely(w) ? " (la lluvia puede regarla)" : "")))) : el("div", { class: "meta" }, "Sin riegos")));
  });
  v.append(el("p", { class: "note" }, "Las fechas se proyectan desde el último riego anotado y el intervalo de la estación."));
  return v;
}

/* ---------- Ajustes ---------- */
function download(name, text) { const a = el("a", { href: URL.createObjectURL(new Blob([text], { type: "application/json" })), download: name }); document.body.append(a); a.click(); a.remove(); }
function viewAjustes() {
  const v = el("div");
  const st = S.notif.state, hh = String(S.settings.hour).padStart(2, "0") + ":" + String(S.settings.minute).padStart(2, "0");
  const stTxt = { ok: "Programados " + S.notif.scheduled + " avisos" + (S.notif.first ? "; el próximo, " + L.fmt(L.iso(S.notif.first), { weekday: "long", day: "numeric", month: "short" }) + "." : "."), off: "Avisos desactivados.", "sin-permiso": "Falta el permiso de notificaciones de Android.", vacio: "No hay nada que avisar en los próximos 21 días.", web: "Los avisos solo funcionan en la app instalada.", error: "Error al programar: " + (S.notif.error || ""), "?": "Calculando…" }[st] || st;
  const onoff = el("input", { type: "checkbox", id: "s-on" }); onoff.checked = !!S.settings.notifOn;
  onoff.addEventListener("change", async () => { await saveSettings({ notifOn: onoff.checked }); if (onoff.checked && (await permissionState()) !== "granted") await requestPermission(); schedulePlan(); });
  const time = el("input", { type: "time", id: "s-time", value: hh });
  time.addEventListener("change", async () => { const m = /^(\d\d):(\d\d)$/.exec(time.value); if (m) { await saveSettings({ hour: +m[1], minute: +m[2] }); toast("Hora de aviso: " + time.value); } });
  v.append(el("div", { class: "setrow" }, el("h3", null, "Aviso diario"),
    el("label", { class: "field check" }, onoff, "Avisarme cada día de lo que hay que regar"),
    el("label", { class: "field" }, "Hora del aviso", time),
    el("p", { class: "hint" }, stTxt),
    el("p", { class: "hint" }, "Los avisos se calculan en el móvil con el estado de tus plantas y el último pronóstico. Abre la app de vez en cuando para que los reprograme con el tiempo al día."),
    el("div", { class: "actions" },
      el("button", { class: "btn ghost", onclick: async () => { try { await testNotification(); toast("Te llegará un aviso de prueba en 5 segundos"); } catch (e) { toast(e.message); } } }, "Probar aviso"),
      el("button", { class: "btn ghost", onclick: () => { schedulePlan(); toast("Reprogramando…"); } }, "Reprogramar ahora"))));
  const age = S.weather && S.weather.fetchedAt ? new Date(S.weather.fetchedAt).toLocaleString("es-ES") : "nunca";
  v.append(el("div", { class: "setrow" }, el("h3", null, "Tiempo de Valencia"), el("p", { class: "hint" }, "Fuente: Open-Meteo, gratuita. Última actualización: " + age + "."),
    el("button", { class: "btn ghost", onclick: () => refreshWeather(true) }, "Actualizar ahora")));
  const key = el("input", { type: "password", id: "s-key", value: S.settings.plantnetKey || "", placeholder: "Clave de PlantNet", autocomplete: "off" });
  key.addEventListener("change", async () => { await saveSettings({ plantnetKey: key.value.trim() }); toast("Clave guardada"); });
  v.append(el("div", { class: "setrow" }, el("h3", null, "Identificar plantas (PlantNet)"), el("p", { class: "hint" }, "Se usa una sola vez, al dar de alta la planta con su foto. Pide una clave gratuita en my.plantnet.org."), el("label", { class: "field" }, "Clave de API", key)));
  const imp = el("input", { type: "file", accept: "application/json,.json", style: "display:none" });
  imp.addEventListener("change", async () => {
    const f = imp.files && imp.files[0]; if (!f) return;
    try { const j = JSON.parse(await f.text()); const list = Object.values(j.plants || {}); for (const p of list) { if (p && p.id && p.name) { S.plants[p.id] = p; await DB.put("plants", p); } } toast(list.length + " plantas importadas"); render(); schedulePlan(); } catch (e) { toast("Archivo no válido"); }
    imp.value = "";
  });
  v.append(el("div", { class: "setrow" }, el("h3", null, "Copia de seguridad"), el("p", { class: "hint" }, "Guarda tus plantas, riegos y notas en un archivo. Las fotos no se incluyen: se quedan en el móvil."),
    el("div", { class: "actions" },
      el("button", { class: "btn ghost", onclick: async () => { const text = JSON.stringify({ v: 1, plants: S.plants }, null, 1), name = "jardin-copia-" + L.iso(new Date()) + ".json"; try { if (!(await shareFile(name, text, "Copia del jardín"))) download(name, text); } catch (e) { toast("No se pudo exportar"); } } }, "Exportar"),
      el("button", { class: "btn ghost", onclick: () => imp.click() }, "Importar"), imp)));
  return v;
}

/* ---------- Ficha de planta ---------- */
function fld(label, input, cls) { return el("label", { class: "field " + (cls || "") }, label, input); }
function openSheet(id) { S.sheet = { id, orphans: [] }; $("#selbar").textContent = ""; drawSheet(); }
function closeSheet() { if (S.sheet && S.sheet.orphans) S.sheet.orphans.forEach(pid => DB.removePhoto(pid)); S.sheet = null; $("#layer").textContent = ""; render(); }
async function shrink(file) {
  try {
    const bmp = await createImageBitmap(file);
    const mk = (max, q) => { const s = Math.min(1, max / Math.max(bmp.width, bmp.height)), cv = document.createElement("canvas"); cv.width = Math.round(bmp.width * s); cv.height = Math.round(bmp.height * s); cv.getContext("2d").drawImage(bmp, 0, 0, cv.width, cv.height); return new Promise(r => cv.toBlob(b => r(b || file), "image/jpeg", q)); };
    const [full, thumb] = await Promise.all([mk(1280, 0.85), mk(320, 0.75)]); return { full, thumb };
  } catch (e) { return { full: file, thumb: file }; }
}
async function storePhoto(file) {
  const sh = await shrink(file), pid = "ph" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  await DB.put("photos", { id: pid, blob: sh.full }); await DB.put("thumbs", { id: pid, blob: sh.thumb });
  return { id: pid, blob: sh.full };
}
function weatherLine() {
  const c = C(), w = c.wDay(0); if (!w) return "";
  const n = c.wDay(1);
  return "Hoy en Valencia: máx " + Math.round(w.high) + "°, mín " + Math.round(w.low) + "°, lluvia " + w.rain + " %." + (n ? " Mañana: máx " + Math.round(n.high) + "°, mín " + Math.round(n.low) + "°, lluvia " + n.rain + " %." : "");
}
function formPlant(f, base, catChoice) {
  const num = (k, d) => { const n = parseInt(f[k].value, 10); return isFinite(n) ? n : d; };
  const light = f.light.value, lab = (L.LIGHTS.find(x => x[0] === light) || [])[1] || "";
  return Object.assign({}, base, { cat: catChoice ? catChoice.id : base.cat || "", sci: base.sci || (catChoice ? catChoice.s : ""), place: f.place.value, spot: f.spot.value.trim(), light, sun: lab, pot: f.pot.value,
    potL: parseFloat(f.potL.value) || 0, drain: f.drain.checked, covered: f.covered.checked, lastWatered: f.lastWatered.value || "", water: [0, 1, 2, 3].map(i => Math.max(1, num("w" + i, 7))),
    fertDays: num("fertDays", 0), fertFrom: num("fertFrom", 0), fertTo: num("fertTo", 0), frost: f.frost.value === "" ? null : Number(f.frost.value), notes: f.notes.value.trim() });
}
const ADV_FIELDS = { place: ["place"], light: ["light"], pot: ["pot"], size: ["potL"], drain: ["drain"], cold: ["covered"], water: ["w0", "w1", "w2", "w3"] };
function drawSheet() {
  const id = S.sheet.id, isNew = !id, c = C();
  const base = isNew ? Object.assign({}, OTHER, { name: "", place: "exterior", pot: "barro", drain: true, water: OTHER.w.slice(), fertDays: 0, tasks: [], log: [], photos: [] }) : S.plants[id];
  if (!base) { closeSheet(); return; }
  const cur = () => (isNew ? base : S.plants[id] || base);
  const f = {}; let newPhoto = null, catChoice = null, identified = false, identResult = null;
  const inp = (k, type, val, extra) => { f[k] = el("input", Object.assign({ type, id: "f-" + k, value: val == null ? "" : val }, extra || {})); return f[k]; };
  const sel = (k, opts, val) => { f[k] = el("select", { id: "f-" + k }, opts.map(o => el("option", { value: o[0] }, o[1]))); f[k].value = val; return f[k]; };
  const hero = el("div"), strip = el("div"), statusBox = el("div"), identBox = el("div"), diagBox = el("div"), advBox = el("div", { class: "advice", "aria-live": "polite" });
  const careTa = el("textarea", { id: "f-care", rows: "3", placeholder: 'Pega aquí la respuesta de Claude: {"riego":[…]}' });
  const careBox = el("div", { class: "advice care", hidden: true },
    el("h3", null, "Esta especie no está en el catálogo"),
    el("p", { class: "hint" }, "Los riegos son genéricos hasta que tenga ficha. Pídesela a Claude: se abre con la pregunta ya escrita; copia su respuesta y pégala aquí."),
    el("div", { class: "actions", style: "margin:0 0 6px" }, el("button", { class: "btn", type: "button", onclick: async () => {
      const name = f.name.value.trim(); if (!name) { toast("Pon primero el nombre de la planta"); f.name.focus(); return; }
      try { await shareText("Ficha de cuidados: " + name, L.carePrompt(name, identBox.dataset.sci || base.sci || "", f.place.value)); toast("Elige Claude. La pregunta también está copiada."); } catch (e) { toast("No se pudo compartir: " + (e.message || e)); }
    } }, "Pedir ficha a Claude")),
    fld("Respuesta de Claude", careTa),
    el("button", { class: "btn ghost", type: "button", onclick: () => {
      try {
        const c = L.parseCare(careTa.value); base.care = c;
        c.w.forEach((n, i) => (f["w" + i].value = n)); f.fertDays.value = c.fd; f.fertFrom.value = c.fm[0] || ""; f.fertTo.value = c.fm[1] || ""; f.frost.value = c.fr == null ? "" : c.fr;
        if (c.nt) f.notes.value = (f.notes.value ? f.notes.value + "\n" : "") + "Ficha de Claude: " + c.nt;
        careTa.value = ""; refreshAdvice(); toast("Ficha aplicada: riegos y recomendaciones al día.");
      } catch (e) { toast(e.message); }
    } }, "Aplicar ficha"));
  const catSel = isNew ? el("select", { id: "f-cat" }, el("option", { value: "" }, "Otra (personalizada)"), CAT.map(x => el("option", { value: x.id }, x.n))) : null;
  /* El catálogo rellena cuidados (riego, abono, frío, notas); nunca lo que depende de dónde la tengas (ubicación, luz, maceta). */
  const applyCat = (cid, keepWhere) => {
    const x = CAT.find(y => y.id === cid) || OTHER; catChoice = cid && CAT.find(y => y.id === cid) ? x : null; if (catSel) catSel.value = catChoice ? x.id : "";
    if (catChoice) f.name.value = x.n; if (!keepWhere) f.place.value = x.pl;
    x.w.forEach((n, i) => (f["w" + i].value = n)); f.fertDays.value = x.fd; f.fertFrom.value = x.fm[0] || ""; f.fertTo.value = x.fm[1] || "";
    f.frost.value = x.fr == null ? "" : x.fr; f.notes.value = x.nt; refreshAdvice();
  };
  const refreshAdvice = () => {
    const a = L.advice(formPlant(f, base, catChoice)); advBox.textContent = "";
    Object.keys(ADV_FIELDS).forEach(k => ADV_FIELDS[k].forEach(n => { const lab = f[n] && f[n].closest("label"); if (lab) lab.classList.remove("adv-ok", "adv-warn"); }));
    a.items.forEach(i => { const cls = i.k === "ok" ? "ok" : i.k === "info" ? "info" : "warn"; (ADV_FIELDS[i.f] || []).forEach(n => { const lab = f[n] && f[n].closest("label"); if (lab && cls !== "info") lab.classList.add("adv-" + cls); }); });
    careBox.hidden = !!a.x; const n = a.warn;
    advBox.append(el("h3", null, "Recomendado para esta planta", n ? el("span", { class: "pill due" }, "⚠ " + n + (n === 1 ? " aviso" : " avisos")) : (a.x ? el("span", { class: "pill ok" }, "✓ Todo correcto") : null)),
      el("ul", null, a.items.map(i => el("li", { class: "adv-" + (i.k === "ok" ? "ok" : i.k === "info" ? "info" : "warn") }, el("span", { class: "ic", "aria-hidden": "true" }, i.k === "ok" ? "✓" : i.k === "info" ? "ℹ" : "⚠"), el("span", null, i.t)))));
  };
  const more = el("details", { class: "more" }, el("summary", null, "Riego, abonado, frío y notas"),
    fld("Último riego", inp("lastWatered", "date", base.lastWatered || "")),
    el("div", { class: "meta" }, "Días entre riegos por estación"),
    el("div", { class: "grid4" }, SEASONS.map((s, i) => fld(s.charAt(0).toUpperCase() + s.slice(1), inp("w" + i, "number", (base.water || [])[i], { min: "1", inputmode: "numeric" })))),
    el("div", { class: "grid" }, fld("Abonar cada (días, 0 = no)", inp("fertDays", "number", base.fertDays || 0, { min: "0", inputmode: "numeric" })), fld("Proteger si la mínima baja de (°C)", inp("frost", "number", base.frost == null ? "" : base.frost, { step: "1", inputmode: "numeric" }))),
    el("div", { class: "grid" }, fld("Abonar desde el mes", inp("fertFrom", "number", base.fertFrom || "", { min: "1", max: "12", inputmode: "numeric" })), fld("hasta el mes", inp("fertTo", "number", base.fertTo || "", { min: "1", max: "12", inputmode: "numeric" }))),
    fld("Notas", (f.notes = el("textarea", { id: "f-notes", rows: "3" }))));
  const body = el("div", null,
    isNew ? fld("Especie del catálogo (rellena riego, abono y cuidados)", catSel) : null,
    fld("Nombre", inp("name", "text", base.name, { autocomplete: "off" })),
    el("h3", { class: "sect" }, "Dónde está"),
    el("div", { class: "grid" }, fld("Ubicación", sel("place", [["exterior", "Exterior"], ["interior", "Interior"]], base.place)), fld("Sitio concreto", inp("spot", "text", base.spot, { placeholder: "Terraza, salón…", autocomplete: "off" }))),
    fld("Luz que recibe", sel("light", [["", "Sin indicar"]].concat(L.LIGHTS), base.light || L.lightClasses(base.sun)[0] || "")),
    el("div", { class: "grid" }, fld("Maceta", sel("pot", [["barro", "Barro"], ["plastico", "Plástico"], ["suelo", "En el suelo"]], base.pot || "barro")), fld("Tamaño (litros)", inp("potL", "number", base.potL || "", { min: "0", step: "0.5", inputmode: "decimal" }))),
    el("label", { class: "field check" }, (f.drain = el("input", { type: "checkbox", id: "f-drain" })), "La maceta tiene agujeros de drenaje"),
    el("label", { class: "field check" }, (f.covered = el("input", { type: "checkbox", id: "f-covered" })), "Está a cubierto: no le llega la lluvia"),
    advBox, careBox, more,
    base.sunTip ? el("p", { class: "note" }, base.sunTip) : null);
  f.covered.checked = !!base.covered; f.drain.checked = base.drain !== false; f.notes.value = base.notes || "";
  if (catSel) catSel.addEventListener("change", () => applyCat(catSel.value));
  ["place", "light", "pot", "potL", "drain", "covered", "w0", "w1", "w2", "w3"].forEach(n => f[n].addEventListener(f[n].type === "checkbox" || f[n].tagName === "SELECT" ? "change" : "input", refreshAdvice));
  f.place.addEventListener("change", () => { /* sin ficha, los riegos genéricos siguen a la ubicación */
    if (catChoice || base.care) return; const v = [0, 1, 2, 3].map(i => Number(f["w" + i].value));
    if (Object.keys(L.GENERIC_W).some(k => L.GENERIC_W[k].every((n, i) => n === v[i]))) { L.GENERIC_W[f.place.value].forEach((n, i) => (f["w" + i].value = n)); refreshAdvice(); }
  });
  refreshAdvice();

  /* Fotos: cámara y galería nativas; en el navegador se usan dos <input>. */
  const fileG = el("input", { type: "file", accept: "image/*", style: "display:none", id: "f-file" }), fileC = el("input", { type: "file", accept: "image/*", capture: "environment", style: "display:none", id: "f-cam" });
  const drawPhotos = () => {
    hero.textContent = ""; strip.textContent = "";
    const m = isNew ? (newPhoto && newPhoto.id) : mainPhoto(cur());
    if (m) hero.append(imgEl("photos", m, "hero"));
    const list = isNew ? [] : cur().photos || [];
    if (list.length) strip.append(el("div", { class: "strip" }, list.slice().reverse().map(x => {
      const im = imgEl("thumbs", x.id, x.id === m ? "main" : ""); im.alt = "Foto del " + L.fmt(x.d, { day: "numeric", month: "short" });
      im.addEventListener("click", () => { savePlant(id, { photo: x.id }); drawPhotos(); toast("Foto principal cambiada"); });
      return el("figure", null, im, el("div", null, L.fmt(x.d, { day: "numeric", month: "short" })));
    })));
  };
  const addPhoto = async file => {
    try {
      toast("Guardando foto…"); const up = await storePhoto(file);
      if (isNew) { newPhoto = up; S.sheet.orphans.push(up.id); drawPhotos(); if (idBtn && !identified) idBtn.disabled = false; }
      else { const photos = (cur().photos || []).slice(-29); photos.push({ id: up.id, d: L.iso(new Date()) }); await savePlant(id, { photos, photo: up.id }); drawPhotos(); if (shareBtn) shareBtn.disabled = false; toast("Foto guardada en el historial"); }
    } catch (e) { toast("No se pudo guardar la foto"); }
  };
  [fileG, fileC].forEach(inpt => inpt.addEventListener("change", async () => { const file = inpt.files && inpt.files[0]; if (file) await addPhoto(file); inpt.value = ""; }));
  const getPhoto = async src => {
    try { const b = await pickPhoto(src); if (b) await addPhoto(b); else if (!nativeCamera()) (src === "camera" ? fileC : fileG).click(); }
    catch (e) { toast(e.message); }
  };
  const camBtn = el("button", { class: "btn", type: "button", onclick: () => getPhoto("camera") }, "📷 Hacer foto");
  const galBtn = el("button", { class: "btn ghost", type: "button", onclick: () => getPhoto("gallery") }, "Galería");
  let idBtn = null, shareBtn = null;
  if (isNew) {
    idBtn = el("button", { class: "btn ghost", type: "button", disabled: true, onclick: async () => {
      idBtn.disabled = true; idBtn.textContent = "Identificando…";
      try {
        identResult = await identify(newPhoto.blob, S.settings.plantnetKey); identified = true;
        identBox.textContent = ""; identBox.append(el("p", { class: "hint" }, "PlantNet propone (elige una; solo se identifica una vez):"),
          el("div", { class: "res" }, identResult.results.map(r => el("button", { class: "chip", type: "button", onclick: () => {
            const m = CAT.find(x => x.s.toLowerCase() === r.sci.toLowerCase()) || (r === identResult.results[0] ? identResult.match : null);
            const tag = "Identificada con PlantNet: " + r.sci + " (" + Math.round(r.score * 100) + " %)";
            if (m) { applyCat(m.id, true); f.name.value = r.common[0] || m.n; f.notes.value = (f.notes.value ? f.notes.value + "\n" : "") + tag; }
            else { catChoice = null; if (catSel) catSel.value = ""; f.name.value = r.common[0] || r.sci; f.notes.value = tag + ". No está en el catálogo: pide su ficha a Claude."; }
            identBox.dataset.sci = r.sci; base.sci = r.sci; refreshAdvice(); toast(m ? "Cuidados rellenados. Ubicación, luz y maceta las pones tú." : "Especie fuera del catálogo: pide su ficha a Claude más abajo.");
          } }, (r.common[0] || r.sci) + " · " + Math.round(r.score * 100) + " %"))));
        idBtn.textContent = "Identificada";
      } catch (e) { toast(e.message || "No se pudo identificar"); idBtn.disabled = false; idBtn.textContent = "Identificar con PlantNet"; }
    } }, "Identificar con PlantNet");
  } else {
    shareBtn = el("button", { class: "btn", type: "button", onclick: async () => {
      const ph = (cur().photos || []).slice(-1)[0]; if (!ph) { toast("Añade primero una foto"); return; }
      try { const rec = await DB.get("photos", ph.id); await shareToClaude(Object.assign({}, cur(), { id }), rec.blob, weatherLine()); toast("Elige Claude en la hoja de compartir. Los datos también están en el portapapeles."); } catch (e) { toast("No se pudo compartir: " + (e.message || e)); }
    } }, "Enviar a Claude (diagnóstico)");
    if (!(cur().photos || []).length) shareBtn.disabled = true;
  }
  drawPhotos();

  /* Estado de riego y diagnósticos anotados */
  if (!isNew) {
    const s = L.waterStatus(cur(), c);
    statusBox.append(el("p", null, el("span", { class: "pill " + (s.k === "check" ? "due" : s.k) }, L.rainHold(cur(), c) && L.needsWater(s) ? "Lluvia: esperar" : s.label), " Próximo riego: " + L.fmt(s.next)),
      el("p", { class: "why" }, L.whyText(s.f, c)), el("p", { class: "why" }, L.amountText(cur()) + ". " + L.bestTime(cur(), c) + "."));
    const drawDiag = () => {
      diagBox.textContent = "";
      (cur().diags || []).slice().reverse().slice(0, 2).forEach(d => diagBox.append(el("div", { class: "diag" }, el("b", null, "Diagnóstico del " + L.fmt(d.d, { day: "numeric", month: "short" })), "\n" + d.text)));
      const ta = el("textarea", { id: "f-diag", rows: "3", placeholder: "Pega aquí la respuesta de Claude para guardarla en la ficha" });
      diagBox.append(fld("Anotar diagnóstico", ta), el("button", { class: "btn ghost", type: "button", onclick: async () => { const t = ta.value.trim(); if (!t) return; const diags = (cur().diags || []).slice(-5); diags.push({ d: L.iso(new Date()), text: t.slice(0, 3000) }); await savePlant(id, { diags }); drawDiag(); toast("Diagnóstico guardado"); } }, "Guardar diagnóstico"));
    };
    drawDiag();
  }
  const logs = !isNew && (cur().log || []).length ? el("div", null, el("h3", { style: "margin-top:14px" }, "Historial"), el("ul", { class: "log" }, (cur().log || []).slice().reverse().slice(0, 10).map(l => el("li", null, L.fmt(l.d, { day: "numeric", month: "short" }) + " · " + (l.k === "cuidado" ? l.t : l.k))))) : null;
  let delBtn = null;
  if (!isNew) delBtn = el("button", { class: "btn danger", onclick: () => { if (delBtn.dataset.sure) { S.sheet.orphans = []; removePlant(id); closeSheet(); } else { delBtn.dataset.sure = "1"; delBtn.textContent = "Confirmar borrado"; } } }, "Borrar");

  const doSave = async again => {
    const name = f.name.value.trim(); if (!name) { toast("Pon un nombre a la planta"); f.name.focus(); return; }
    const init = isNew ? { tasks: catChoice ? catChoice.tk : [], sunTip: catChoice ? catChoice.st : "", log: [], done: {}, photos: newPhoto ? [{ id: newPhoto.id, d: L.iso(new Date()) }] : [], photo: newPhoto ? newPhoto.id : "", identified } : {};
    const data = Object.assign(formPlant(f, Object.assign({}, isNew ? base : cur(), init, { sci: identBox.dataset.sci || (isNew ? "" : cur().sci) }), catChoice), { name });
    S.sheet.orphans = [];
    await savePlant(isNew ? "p" + Date.now().toString(36) : id, data, true); toast("Guardado");
    if (again) { S.sheet = { id: null, orphans: [] }; drawSheet(); } else closeSheet();
  };
  const layer = $("#layer"); layer.textContent = "";
  layer.append(el("div", { class: "sheet-bg", onclick: e => { if (e.target.classList.contains("sheet-bg")) closeSheet(); } },
    el("div", { class: "sheet", role: "dialog", "aria-label": isNew ? "Nueva planta" : base.name },
      el("div", { class: "sheet-body" },
        el("h2", null, isNew ? "Nueva planta" : base.name), hero, fileG, fileC,
        el("div", { class: "actions photo-actions" }, camBtn, galBtn, idBtn, shareBtn), identBox, strip, statusBox, diagBox, body, logs,
        delBtn ? el("div", { class: "actions" }, delBtn) : null),
      el("div", { class: "sheet-foot" }, el("button", { class: "btn", onclick: () => doSave(false) }, "Guardar"),
        isNew ? el("button", { class: "btn ghost", onclick: () => doSave(true) }, "Guardar y otra") : el("button", { class: "btn ghost", onclick: () => { doWater(id); closeSheet(); } }, "Regada hoy"),
        el("button", { class: "btn ghost", onclick: closeSheet }, "Cerrar")))));
}

/* ---------- Render y arranque ---------- */
function render() {
  renderHeader();
  document.querySelectorAll("nav button").forEach(b => b.setAttribute("aria-current", b.dataset.v === S.view ? "page" : "false"));
  if (S.sheet) return;
  const m = $("#view"); m.textContent = "";
  if (!S.loaded) { m.append(el("div", { class: "empty" }, "Cargando tu jardín…")); return; }
  m.append(S.view === "jardin" ? viewJardin() : S.view === "calendario" ? viewCalendario() : S.view === "ajustes" ? viewAjustes() : viewHoy());
  drawSelbar();
}
function seedPlants() {
  const x = CAT.find(c => c.id === "jazmin-chino");
  return { jazmin1: { id: "jazmin1", name: "Jazmín chino", sci: x.s, place: "exterior", spot: "Jardín, maceta de barro", sun: x.sun, pot: "barro", covered: false, water: x.w.slice(), lastWatered: "", fertDays: x.fd, fertFrom: x.fm[0], fertTo: x.fm[1], frost: x.fr, notes: "En rescate (dic 2026). Tallos verdes y firmes: está vivo. Florece sobre madera del año anterior: poda tras la floración.", sunTip: x.st, photos: [], photo: "", log: [], done: {},
    tasks: [{ m: [12], t: "Rescate 1: quitar la hojarasca seca de la maceta y las hojas muertas del ramaje" }, { m: [12], t: "Rescate 2: prueba del rasguño y cortar solo lo seco hasta madera verde" }, { m: [12], t: "Rescate 3: jabón potásico 1-2 % por la tarde, repetir cada 5-7 días (3 veces)" }].concat(x.tk.filter(t => t.m.indexOf(12) < 0 || t.m.length > 1)) } };
}
export async function start() {
  document.querySelectorAll("nav button").forEach(b => b.addEventListener("click", () => { S.view = b.dataset.v; S.selected.clear(); render(); window.scrollTo(0, 0); }));
  render();
  try {
    const [pl, w, st, seeded] = await Promise.all([DB.getAll("plants"), DB.getMeta("weather"), DB.getMeta("settings"), DB.getMeta("seeded")]);
    pl.forEach(p => { S.plants[p.id] = p; }); S.weather = w || null; if (st) Object.assign(S.settings, st);
    if (!seeded && !pl.length) { const sd = seedPlants(); for (const id in sd) { S.plants[id] = sd[id]; await DB.put("plants", sd[id]); } }
    await DB.setMeta("seeded", true);
  } catch (e) { toast("No se pudieron cargar los datos guardados."); }
  S.loaded = true; render();
  const perm = await permissionState();
  if (S.settings.notifOn && (perm === "prompt" || perm === "prompt-with-rationale")) await requestPermission();
  refreshWeather(false); schedulePlan();
  if (isNative()) {
    App.addListener("resume", () => { refreshWeather(false); render(); schedulePlan(); });
    App.addListener("backButton", () => { if (S.sheet) closeSheet(); else App.minimizeApp(); });
  }
}
