/* Lógica pura de cuidados: sin DOM ni plugins, para poder probarla en Node.
   Ideas tomadas de Verdant (MIT): evaporación (ET0), margen de helada en macetas, riego que respeta la lluvia. */
import { CAT, MONTHS, POTF, SEASONS, LAT, NORM } from "./catalog.js";

export const pad = n => String(n).padStart(2, "0");
export const iso = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
export const parse = s => new Date(s + "T12:00:00");
export const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
export const diff = (a, b) => Math.round((parse(a) - parse(b)) / 864e5);
export const seasonOf = m => (m === 12 || m <= 2 ? 0 : m <= 5 ? 1 : m <= 8 ? 2 : 3);
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const fmt = (s, o) => parse(s).toLocaleDateString("es-ES", o || { weekday: "short", day: "numeric", month: "short" });

/* Evaporación de referencia (Hargreaves-Samani, FAO-56): solo necesita máxima, mínima, latitud y día del año */
export function eto(tmax, tmin, dateStr) {
  const d = parse(dateStr), doy = Math.round((d - new Date(d.getFullYear(), 0, 0)) / 864e5);
  const phi = LAT * Math.PI / 180, dr = 1 + 0.033 * Math.cos(2 * Math.PI * doy / 365), dec = 0.409 * Math.sin(2 * Math.PI * doy / 365 - 1.39);
  const ws = Math.acos(clamp(-Math.tan(phi) * Math.tan(dec), -1, 1));
  const ra = (24 * 60 / Math.PI) * 0.082 * dr * (ws * Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.sin(ws));
  return Math.max(0.1, 0.0023 * ((tmax + tmin) / 2 + 17.8) * Math.sqrt(Math.max(tmax - tmin, 1)) * 0.408 * ra);
}

/* Contexto de un día: fecha, mes y pronóstico visto desde ese día */
export function makeCtx(today, weather) {
  const month = parse(today).getMonth() + 1;
  const days = (weather && weather.days) || [];
  const byDate = {}; days.forEach(w => { byDate[w.date] = w; });
  return { today, month, weather, wDay: i => byDate[addDays(today, i)] || null, hasWeather: days.length > 0 };
}
export const etoNorm = c => { const n = NORM[c.month]; return eto(n[0], n[1], c.today.slice(0, 8) + "15"); };
export const dayEto = w => (w.et0 != null ? w.et0 : eto(w.high, w.low, w.date));
export function etFactor(c) {
  const ds = [0, 1, 2].map(c.wDay).filter(Boolean);
  if (!ds.length) return 1;
  const avg = ds.reduce((a, w) => a + dayEto(w), 0) / ds.length;
  return clamp(etoNorm(c) / Math.max(avg, 0.2), 0.7, 1.3);
}
export function hotSoon(c) { for (let i = 0; i < 3; i++) { const w = c.wDay(i); if (w && w.high >= 34) return w; } return null; }
export function minLow(c, n) { let m = null; for (let i = 0; i < n; i++) { const w = c.wDay(i); if (w && (m === null || w.low < m.low)) m = w; } return m; }
export function gustSoon(c) { for (let i = 0; i < 2; i++) { const w = c.wDay(i); if (w && w.gust != null && w.gust >= 50) return w; } return null; }
export const rainLikely = w => !!w && (w.mm != null ? w.mm >= 3 && w.rain >= 40 : w.rain >= 60);
export function rainHold(p, c) {
  if (p.place !== "exterior" || p.covered) return false;
  return rainLikely(c.wDay(0)) || rainLikely(c.wDay(1));
}

/* Si llovió de verdad (≥ 8 mm) en un día pasado, a una planta de exterior sin cubrir cuenta como regada ese día */
export function effectiveLast(p, c) {
  const last = p.lastWatered || "";
  if (p.place !== "exterior" || p.covered || !c.hasWeather) return last;
  let best = last;
  for (let i = 1; i <= 2; i++) {
    const w = c.wDay(-i);
    if (w && w.mm != null && w.mm >= 8 && (!best || diff(w.date, best) > 0)) best = w.date;
  }
  return best;
}

export const sizeF = p => { const l = Number(p.potL); return !l ? 1 : l < 2 ? 0.85 : l >= 10 ? 1.15 : 1; };
export function interval(p, c) {
  const base = (p.water && p.water[seasonOf(c.month)]) || 7;
  const pf = POTF[p.pot] || 1, ef = p.place === "exterior" ? etFactor(c) : 1, sf = sizeF(p);
  return { iv: Math.max(1, Math.round(base * pf * ef * sf)), base, pf, ef, sf };
}
export function whyText(f, c) {
  const parts = ["base " + f.base + " d (" + SEASONS[seasonOf(c.month)] + ")"];
  if (f.pf !== 1) parts.push("maceta ×" + f.pf);
  if (f.sf !== 1) parts.push("tamaño ×" + f.sf);
  if (Math.abs(f.ef - 1) > 0.04) parts.push((f.ef < 1 ? "evaporación alta" : "evaporación baja") + " ×" + f.ef.toFixed(2));
  return parts.join(" · ") + " = cada " + f.iv + " d";
}
export function waterStatus(p, c) {
  const f = interval(p, c), last = effectiveLast(p, c);
  if (!last) return { k: "check", label: "Comprobar sustrato", next: c.today, d: 0, iv: f.iv, f };
  const next = addDays(last, f.iv), d = diff(next, c.today);
  const k = d < 0 ? "over" : d === 0 ? "due" : d <= 2 ? "soon" : "ok";
  return { k, label: d < 0 ? "Atrasada " + (-d) + " d" : d === 0 ? "Regar hoy" : d === 1 ? "Mañana" : "En " + d + " días", next, d, iv: f.iv, f };
}
export const needsWater = s => s.k === "over" || s.k === "due" || s.k === "check";
export function amountText(p) {
  const dry = p.water && p.water[2] >= 10, thirsty = p.water && p.water[2] <= 3;
  const frac = dry ? 0.15 : thirsty ? 0.3 : 0.22, l = Number(p.potL);
  const ml = l ? Math.round(l * 1000 * frac / 50) * 50 : null;
  const how = dry ? "Poco y espaciado: moja solo la mitad superior del sustrato" : thirsty ? "Riego profundo: hasta que salga agua por abajo y vacía el plato" : "Riego normal: hasta que salga un poco por abajo";
  return how + (ml ? " (≈" + ml + " ml)" : "");
}
export function bestTime(p, c) {
  if (p.place === "interior") return "Por la mañana, con el sustrato seco al tacto";
  const w = c.wDay(0) || {};
  if (w.high >= 32) return "Antes de las 9 h, para evitar el calor";
  if (w.high >= 28) return "Por la mañana (9-10 h)";
  if (w.low != null && w.low <= 4) return "Hacia las 11-12 h; no por la tarde si hay riesgo de helada";
  return "Por la mañana (10-11 h)";
}
export function fertDue(p, c) {
  if (!p.fertDays || !p.fertFrom) return false;
  if (c.month < p.fertFrom || c.month > p.fertTo) return false;
  return !p.lastFert || diff(c.today, p.lastFert) >= p.fertDays;
}
export const taskKey = (i, c) => i + "|" + c.today.slice(0, 7);
export function openTasks(p, c) {
  const o = []; (p.tasks || []).forEach((t, i) => { if (t.m.indexOf(c.month) > -1 && !(p.done && p.done[taskKey(i, c)])) o.push({ i, t: t.t }); }); return o;
}
export function frostRisk(p, c) { // en maceta se enfría antes: margen de +2 °C
  if (p.place !== "exterior" || p.frost == null || p.frost === "") return null;
  const w = minLow(c, 3); return w && w.low <= Number(p.frost) + 2 ? w : null;
}
export const urgency = (p, c) => { const s = waterStatus(p, c); return s.k === "over" ? 0 : s.k === "check" ? 1 : s.k === "due" ? 2 : s.k === "soon" ? 3 : 4; };

/* Resumen del día para la pantalla Hoy y el aviso de las 8:00 */
export function dayReport(plants, c) {
  const water = [], hold = [], soon = [], tasks = [], frost = [];
  Object.keys(plants).forEach(id => {
    const p = plants[id], s = waterStatus(p, c);
    if (needsWater(s)) (rainHold(p, c) ? hold : water).push({ id, p, s }); else if (s.k === "soon") soon.push({ id, p, s });
    openTasks(p, c).forEach(t => tasks.push({ id, p, i: t.i, t: t.t, kind: "t" }));
    if (fertDue(p, c)) tasks.push({ id, p, kind: "f" });
    const f = frostRisk(p, c); if (f) frost.push({ p, w: f });
  });
  water.sort((a, b) => a.s.d - b.s.d);
  return { water, hold, soon, tasks, frost, hot: hotSoon(c), gust: gustSoon(c) };
}
export function dayBrief(plants, c) {
  const w = c.wDay(0); if (!w) return null;
  const e = dayEto(w), r = e / etoNorm(c);
  const evap = r > 1.15 ? "evaporación alta: la tierra se seca antes de lo normal" : r < 0.85 ? "evaporación baja: la tierra tarda más en secarse" : "evaporación normal para la época";
  const items = [Math.round(w.high) + "° de máxima y " + Math.round(w.low) + "° de mínima; " + evap + "."];
  items.push(rainLikely(c.wDay(0)) ? "Lluvia probable hoy (" + w.rain + " %): las plantas de exterior sin cubrir no necesitan riego." : rainLikely(c.wDay(1)) ? "Lluvia probable mañana: espera a regar las de exterior sin cubrir." : "Sin lluvia relevante en las próximas 48 h.");
  const sh = Object.keys(plants).filter(id => plants[id].place === "exterior" && /sombra/i.test(plants[id].sun || "")).map(id => plants[id].name);
  if (w.high >= 34 && sh.length) items.push("Mucho calor: protege del sol de 12 a 17 h a " + sh.join(", ") + ".");
  return items;
}

/* Plan de avisos: un aviso a la hora fijada para cada uno de los próximos `days` días.
   Mientras no se abra la app no se anota ningún riego, así que lo pendiente se arrastra al día siguiente. */
export function planNotifications(plants, weather, now, opts) {
  const o = Object.assign({ days: 21, hour: 8, minute: 0 }, opts || {});
  const out = [], today = iso(now);
  for (let i = 0; i < o.days; i++) {
    const date = addDays(today, i), c = makeCtx(date, weather), d = parse(date);
    const at = new Date(d.getFullYear(), d.getMonth(), d.getDate(), o.hour, o.minute, 0, 0);
    if (at.getTime() <= now.getTime() + 30000) continue;
    const water = [], hold = [], frostNames = [];
    Object.keys(plants).forEach(id => {
      const p = plants[id], s = waterStatus(p, c);
      const due = s.k === "check" ? (i === 0 || d.getDay() === 1) : needsWater(s);
      if (due) (rainHold(p, c) ? hold : water).push({ p, s });
      const f = frostRisk(p, c); if (f) frostNames.push(p.name + " (mín. " + Math.round(f.low) + "°)");
    });
    water.sort((a, b) => a.s.d - b.s.d);
    const tasks = [];
    if (i === 0 || d.getDay() === 1) Object.keys(plants).forEach(id => {
      const p = plants[id]; openTasks(p, c).forEach(t => tasks.push(p.name + ": " + t.t)); if (fertDue(p, c)) tasks.push(p.name + ": abonar");
    });
    if (!water.length && !hold.length && !frostNames.length && !tasks.length) continue;
    const label = x => x.p.name + (x.s.k === "check" ? " (comprobar tierra)" : x.s.d < 0 ? " (atrasada)" : "");
    const lines = [];
    const w0 = c.wDay(0);
    if (w0) lines.push("Hoy " + Math.round(w0.high) + "°/" + Math.round(w0.low) + "°, lluvia " + w0.rain + " %.");
    lines.push(water.length ? "Regar: " + water.map(label).join(", ") + "." : "Hoy no toca regar.");
    if (hold.length) lines.push("Esperar por lluvia: " + hold.map(x => x.p.name).join(", ") + ".");
    if (frostNames.length) lines.push("Frío: protege " + frostNames.join(", ") + ".");
    if (tasks.length) lines.push("Cuidados: " + tasks.slice(0, 4).join("; ") + (tasks.length > 4 ? " (+" + (tasks.length - 4) + ")" : "") + ".");
    if (!w0 && water.some(x => x.p.place === "exterior")) lines.push("Mira el tiempo antes de regar las de exterior.");
    const shown = water.slice(0, 3).map(x => x.p.name).join(", ") + (water.length > 3 ? " +" + (water.length - 3) : "");
    out.push({ id: 2000 + i, at, title: water.length ? "Hoy toca regar: " + water.length + (water.length === 1 ? " planta" : " plantas") : "Jardín: cuidados de hoy",
      body: water.length ? shown : lines[lines.length - 1], largeBody: lines.join("\n") });
  }
  return out;
}
export { CAT, MONTHS, SEASONS };

/* ---------- Recomendaciones según la especie ----------
   Se comparan los datos de la planta (ubicación, luz, maceta, drenaje, frío, riegos) con lo que pide su especie. */
export const LIGHTS = [["sol", "Sol directo"], ["semi", "Semisombra o sol suave"], ["brillante", "Luz brillante sin sol directo"], ["sombra", "Sombra o luz indirecta"]];
export function lightClasses(text) {
  const t = (text || "").toLowerCase(), s = t.replace(/sin sol( directo| fuerte)?/g, ""), c = [];
  const add = k => { if (c.indexOf(k) < 0) c.push(k); };
  if (/\bsol\b/.test(s)) add(/sol suave/.test(s) ? "semi" : "sol");
  if (/semisombra|sol de mañana/.test(s)) add("semi");
  if (/sol de mañana/.test(s)) add("sol");
  if (/brillante/.test(t)) add("brillante");
  if (/(^|[^a-z])sombra|indirecta|tenue|cualquier/.test(s)) add("sombra");
  if (/sombra luminosa|cualquier/.test(t)) add("brillante");
  if (/cualquier/.test(t)) add("semi");
  return c;
}
/* Ficha de cuidados pedida a Claude para especies que no están en el catálogo: se guarda en p.care y se usa como si fuera del catálogo. */
const careEntry = p => { const c = p.care, lab = (LIGHTS.find(x => x[0] === c.light) || [])[1] || ""; return { id: "custom", n: p.name || "", s: p.sci || "", pl: c.pl || p.place || "exterior", sun: lab, w: c.w, fd: c.fd, fm: c.fm, fr: c.fr == null ? null : c.fr, nt: c.nt || "", tk: [], st: "" }; };
export const findCat = p => (p && p.cat && CAT.find(x => x.id === p.cat)) || (p && p.sci && CAT.find(x => x.s.toLowerCase() === String(p.sci).toLowerCase())) || (p && p.care && p.care.w ? careEntry(p) : null);
export const GENERIC_W = { exterior: [8, 5, 3, 5], interior: [10, 7, 5, 8] };
export function parseCare(text) {
  const m = /\{[\s\S]*\}/.exec(String(text || ""));
  if (!m) throw new Error("No encuentro el bloque { … } en la respuesta pegada.");
  let j; try { j = JSON.parse(m[0].replace(/[“”]/g, '"')); } catch (e) { throw new Error("La respuesta no es un JSON válido. Pídele a Claude que conteste solo con el bloque."); }
  const int = (v, lo, hi) => { const n = Math.round(Number(v)); return isFinite(n) && v !== null && v !== "" && n >= lo && n <= hi ? n : null; };
  const w = Array.isArray(j.riego) && j.riego.length === 4 ? j.riego.map(v => int(v, 1, 90)) : null;
  if (!w || w.some(x => x == null)) throw new Error("Falta el riego por estación (4 números de días).");
  const fd = int(j.abono_dias, 0, 180) || 0, fm = Array.isArray(j.abono_meses) ? j.abono_meses.map(v => int(v, 1, 12)) : [];
  return { w, fd, fm: fd && fm.length === 2 && fm[0] && fm[1] ? fm : [0, 0], fr: int(j.frio_min, -30, 30), light: LIGHTS.some(x => x[0] === j.luz) ? j.luz : "",
    pl: j.ubicacion === "interior" || j.ubicacion === "exterior" ? j.ubicacion : "", pot: j.maceta === "barro" || j.maceta === "plastico" ? j.maceta : "", nt: String(j.notas || "").slice(0, 300) };
}
export function carePrompt(name, sci, place) {
  return "Necesito la ficha de cuidados de esta planta para mi app de jardín.\nPlanta: " + name + (sci ? " (" + sci + ")" : "") + ". La tengo en " + (place === "interior" ? "interior" : "exterior") + " en Valencia (España): clima mediterráneo y agua del grifo dura, con mucha cal.\n" +
    "Responde SOLO con un bloque JSON en una línea, sin texto antes ni después, con estas claves:\n" +
    '{"riego":[invierno,primavera,verano,otoño],"abono_dias":N,"abono_meses":[desde,hasta],"frio_min":N,"luz":"sol|semi|brillante|sombra","ubicacion":"interior|exterior","maceta":"barro|plastico","notas":"lo más importante en menos de 200 caracteres"}\n' +
    "- riego: días entre riegos en maceta de plástico con sustrato universal.\n- abono_dias: 0 si no necesita abono; abono_meses: números del 1 al 12.\n- frio_min: temperatura mínima en °C bajo la que hay que protegerla.\n- luz: sol = sol directo, semi = semisombra o sol suave, brillante = luz brillante sin sol directo, sombra = sombra o luz indirecta.";
}
export function advice(p) {
  const x = findCat(p), items = [], add = (f, k, t, rec) => items.push({ f, k, t, rec: rec || "" });
  const place = p.place === "interior" ? "interior" : "exterior", pot = p.pot || "barro", light = p.light || lightClasses(p.sun)[0] || "";
  if (!x) add("especie", "info", "Elige la especie del catálogo, o identifícala con la foto, para ver qué ubicación, luz y maceta le convienen.");
  if (x) {
    add("place", place === x.pl ? "ok" : "warn", place === x.pl ? "Ubicación adecuada: " + place + "." : "Esta planta va mejor en " + x.pl + ".", x.pl);
    const ok = lightClasses(x.sun), lt = x.sun.toLowerCase();
    if (ok.length && light) add("light", ok.indexOf(light) >= 0 ? "ok" : "warn", ok.indexOf(light) >= 0 ? "Luz adecuada." : "Pide " + lt + ".", lt);
    else if (ok.length) add("light", "info", "Pide " + lt + ". Indica la luz que recibe para comprobarlo.", lt);
  }
  if (pot === "suelo") { if (place === "interior") add("pot", "warn", "En interior lo normal es maceta con plato.", "maceta"); }
  else if (x) {
    const summer = x.w[2];
    if (summer >= 7) add("pot", pot === "barro" ? "ok" : "warn", pot === "barro" ? "Barro: drena y se seca rápido, lo que esta planta pide." : "Tolera mal el exceso de humedad: mejor barro y sustrato muy drenante.", "barro");
    else if (summer <= 3 && place === "exterior") add("pot", pot === "plastico" ? "ok" : "warn", pot === "plastico" ? "Plástico: retiene la humedad que esta planta pide en verano." : "Pide mucha agua y el barro se seca enseguida con el calor de Valencia: mejor plástico o esmaltada, o riega más a menudo.", "plástico o esmaltada");
    else add("pot", "ok", "Barro o plástico valen para esta planta.");
  }
  const L = Number(p.potL) || 0;
  if (!L && pot !== "suelo") add("size", "info", "Indica los litros de la maceta para calcular cuánta agua dar.");
  else if (L && place === "exterior" && L < 2 && pot !== "suelo") add("size", "warn", "Una maceta de menos de 2 L se seca y se calienta en horas en verano.", "3 L o más");
  else if (L) add("size", "ok", "Tamaño de maceta razonable.");
  if (p.drain === false) add("drain", "bad", "Sin agujeros de drenaje el agua se encharca y pudre las raíces. Haz agujeros o usa una maceta con drenaje dentro de la decorativa.", "con drenaje");
  if (x && x.fr != null && x.fr >= 2 && place === "exterior") add("cold", p.covered ? "ok" : "warn", p.covered ? "A cubierto del frío." : "Sensible al frío (protégela si baja de " + x.fr + " °C): en enero y febrero Valencia puede acercarse a eso.", "a cubierto o con protección");
  if (x && p.water && p.water.length === 4) {
    const off = p.water.some((d, i) => d > 0 && Math.max(d, x.w[i]) / Math.min(d, x.w[i]) >= 1.8);
    if (off) add("water", "warn", "Tus intervalos de riego se alejan de lo recomendado (" + x.w.join(" / ") + " días por estación).", x.w.join(" / ") + " días");
  }
  return { items, warn: items.filter(i => i.k === "warn" || i.k === "bad").length, x };
}
