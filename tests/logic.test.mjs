import test from "node:test";
import assert from "node:assert/strict";
import { eto, etoNorm, makeCtx, waterStatus, interval, effectiveLast, rainHold, planNotifications, dayReport, frostRisk, addDays, iso } from "../src/logic.js";
import { CAT } from "../src/catalog.js";

const today = "2026-12-01";
const mk = (o = {}) => Object.assign({ name: "X", place: "exterior", pot: "barro", water: [6, 4, 3, 4], lastWatered: "", covered: false, tasks: [], fertDays: 0 }, o);
const wx = (over = {}) => ({ updated: today, days: [-2, -1, 0, 1, 2, 3, 4, 5, 6, 7].map(i => Object.assign({ date: addDays(today, i), high: 18, low: 8, rain: 5, mm: 0, et0: null }, over[i] || {})) });

test("ETo razonable: invierno ~1-1.6, verano ~5-6 mm/día", () => {
  const w = eto(18.4, 7.8, "2026-12-01"), s = eto(31, 21, "2026-07-15");
  assert.ok(w > 0.9 && w < 1.8, "invierno " + w); assert.ok(s > 4.5 && s < 6.5, "verano " + s);
});
test("catálogo: 52 especies con 4 intervalos", () => {
  assert.equal(CAT.length, 52); CAT.forEach(c => assert.equal(c.w.length, 4));
});
test("sin último riego -> comprobar sustrato", () => {
  assert.equal(waterStatus(mk(), makeCtx(today, wx())).k, "check");
});
test("intervalo: barro 0.85 y estación invierno", () => {
  const c = makeCtx(today, null), f = interval(mk(), c); assert.equal(f.base, 6); assert.equal(f.iv, 5);
});
test("atrasada / hoy / pronto / ok", () => {
  const c = makeCtx(today, null);
  assert.equal(waterStatus(mk({ lastWatered: "2026-11-20" }), c).k, "over");
  assert.equal(waterStatus(mk({ lastWatered: "2026-11-26" }), c).k, "due");
  assert.equal(waterStatus(mk({ lastWatered: "2026-11-28" }), c).k, "soon");
  assert.equal(waterStatus(mk({ lastWatered: "2026-12-01" }), c).k, "ok");
});
test("lluvia mañana retiene exterior sin cubrir, no interior ni cubierta", () => {
  const c = makeCtx(today, wx({ 1: { rain: 80, mm: 6 } }));
  assert.equal(rainHold(mk(), c), true); assert.equal(rainHold(mk({ covered: true }), c), false); assert.equal(rainHold(mk({ place: "interior" }), c), false);
});
test("lluvia de ayer ≥ 8 mm cuenta como riego en exterior", () => {
  const c = makeCtx(today, wx({ [-1]: { mm: 12, rain: 100 } }));
  assert.equal(effectiveLast(mk({ lastWatered: "2026-11-20" }), c), "2026-11-30");
  assert.notEqual(waterStatus(mk({ lastWatered: "2026-11-20" }), c).k, "over");
  assert.equal(effectiveLast(mk({ lastWatered: "2026-11-20", place: "interior" }), c), "2026-11-20");
});
test("helada: mínima ≤ umbral+2", () => {
  const c = makeCtx(today, wx({ 1: { low: 1.5 } })); assert.ok(frostRisk(mk({ frost: 0 }), c)); assert.equal(frostRisk(mk({ frost: -5 }), c), null);
});
test("avisos: 21 días, hora 8:00, arrastra pendientes y respeta lluvia", () => {
  const plants = { a: mk({ name: "Jazmín", lastWatered: "2026-11-25" }), b: mk({ name: "Aloe", place: "interior", pot: "plastico", water: [24, 14, 10, 14], lastWatered: "2026-11-01" }) };
  const now = new Date(2026, 11, 1, 6, 0);
  const plan = planNotifications(plants, wx({ 1: { rain: 80, mm: 6 } }), now, { hour: 8, minute: 0 });
  assert.ok(plan.length > 0 && plan.length <= 21);
  assert.equal(plan[0].at.getHours(), 8); assert.equal(plan[0].at.getDate(), 1);
  assert.ok(plan[0].largeBody.includes("Aloe"), plan[0].largeBody);
  assert.ok(plan[0].largeBody.includes("Esperar por lluvia: Jazmín"), plan[0].largeBody);
  const d1 = plan.find(p => p.at.getDate() === 2); assert.ok(d1 && d1.largeBody.includes("Esperar por lluvia"), d1 && d1.largeBody);
  assert.ok(plan.every(p => p.at > now));
});
test("si ya pasaron las 8:00 no se programa hoy", () => {
  const plan = planNotifications({ a: mk({ lastWatered: "2026-11-01" }) }, null, new Date(2026, 11, 1, 9, 0), { hour: 8, minute: 0 });
  assert.ok(plan.every(p => p.at.getDate() !== 1));
});
test("sin plantas no hay avisos", () => { assert.equal(planNotifications({}, null, new Date(2026, 11, 1, 6, 0)).length, 0); });
test("dayReport agrupa", () => {
  const r = dayReport({ a: mk({ lastWatered: "2026-11-20" }), b: mk({ lastWatered: "2026-12-01" }) }, makeCtx(today, null));
  assert.equal(r.water.length, 1); assert.equal(r.hold.length, 0);
});

import { advice, lightClasses } from "../src/logic.js";
test("luz: textos del catálogo", () => {
  assert.deepEqual(lightClasses("Sol directo"), ["sol"]);
  assert.ok(lightClasses("Luz brillante sin sol directo").indexOf("sol") < 0);
  assert.ok(lightClasses("Sol directo o semisombra luminosa").indexOf("semi") >= 0);
  assert.ok(lightClasses("Semisombra").indexOf("sombra") < 0);
});
test("avisos: jazmín en barro al exterior", () => {
  const a = advice({ sci: "Jasminum polyanthum", place: "exterior", pot: "barro", sun: "Sol directo", potL: 12, water: [6, 4, 3, 4] });
  assert.equal(a.items.find(i => i.f === "place").k, "ok");
  assert.equal(a.items.find(i => i.f === "pot").k, "warn");
  assert.equal(a.items.find(i => i.f === "light").k, "ok");
});
test("avisos: lavanda en plástico, sin drenaje y maceta pequeña", () => {
  const a = advice({ cat: "lavanda", place: "exterior", pot: "plastico", light: "sombra", potL: 1, drain: false, water: [16, 10, 7, 10] });
  const k = f => a.items.find(i => i.f === f).k;
  assert.equal(k("pot"), "warn"); assert.equal(k("light"), "warn"); assert.equal(k("size"), "warn"); assert.equal(k("drain"), "bad");
  assert.ok(a.warn >= 4);
});
test("avisos: planta sin especie solo informa", () => {
  const a = advice({ place: "exterior", pot: "barro" });
  assert.equal(a.warn, 0); assert.equal(a.items[0].f, "especie");
});

import { parseCare, carePrompt, GENERIC_W } from "../src/logic.js";
import { matchCatalog } from "../src/plantnet.js";
test("ficha de Claude: JSON válido, con texto alrededor y con errores", () => {
  const c = parseCare('Claro:\n```json\n{"riego":[8,5,4,6],"abono_dias":30,"abono_meses":[4,9],"frio_min":15,"luz":"brillante","ubicacion":"interior","maceta":"plastico","notas":"Agua sin cal."}\n```');
  assert.deepEqual(c.w, [8, 5, 4, 6]); assert.equal(c.fd, 30); assert.deepEqual(c.fm, [4, 9]); assert.equal(c.fr, 15); assert.equal(c.light, "brillante"); assert.equal(c.pl, "interior");
  assert.throws(() => parseCare("sin json")); assert.throws(() => parseCare('{"riego":[1,2]}')); assert.throws(() => parseCare('{"riego":[0,5,5,5]}'));
  assert.deepEqual(parseCare('{"riego":[8,5,4,6],"abono_dias":0,"abono_meses":[4,9]}').fm, [0, 0]);
});
test("planta sin catálogo con ficha de Claude recibe recomendaciones", () => {
  const care = parseCare('{"riego":[8,5,4,6],"abono_dias":30,"abono_meses":[4,9],"frio_min":15,"luz":"brillante","ubicacion":"interior","maceta":"plastico"}');
  const a = advice({ name: "Calathea", care, place: "exterior", pot: "barro", light: "sol", potL: 2 });
  assert.equal(a.items.find(i => i.f === "place").k, "warn"); assert.equal(a.items.find(i => i.f === "light").k, "warn"); assert.ok(a.x);
  assert.ok(carePrompt("Calathea lancifolia", "Goeppertia insignis", "interior").includes("Valencia"));
  assert.deepEqual(GENERIC_W.interior.length, 4);
});
test("PlantNet: sinónimos y género más específico", () => {
  assert.equal(matchCatalog({ sci: "Goeppertia insignis" }).id, "calathea");
  assert.equal(matchCatalog({ sci: "Sansevieria cylindrica" }).id, "sansevieria");
  assert.equal(matchCatalog({ sci: "Dracaena fragrans" }).id, "dracena");
  assert.equal(matchCatalog({ sci: "Dypsis lutescens" }).id, "palmera");
  assert.equal(matchCatalog({ sci: "Monstera deliciosa" }).id, "monstera");
  assert.equal(matchCatalog({ sci: "Quercus robur" }), null);
});
