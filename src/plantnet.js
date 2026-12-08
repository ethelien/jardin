/* Identificación por foto con PlantNet (clave gratuita). Se usa una sola vez, al dar de alta la planta. */
import { CAT } from "./catalog.js";

/* PlantNet usa nombres aceptados recientes: algunos géneros comunes cambiaron de nombre. */
const SYN = { goeppertia: "calathea", ctenanthe: "calathea", stromanthe: "calathea", dypsis: "howea" };
export function matchCatalog(r) {
  if (!r) return null;
  const sci = r.sci.toLowerCase();
  let c = CAT.find(x => x.s.toLowerCase() === sci);
  if (c) return c;
  const g0 = sci.split(" ")[0], g = SYN[g0] || g0;
  if (g0 === "sansevieria") return CAT.find(x => x.id === "sansevieria");
  const same = CAT.filter(x => x.s.toLowerCase().split(/[ \/]/)[0] === g);
  return same.find(x => x.s.split(/[ \/]/).length === 1) || same.find(x => !/ /.test(x.s) || / \//.test(x.s)) || null;
}
export async function identify(blob, key) {
  if (!key) throw new Error("Falta la clave de PlantNet. Añádela en Ajustes.");
  const fd = new FormData();
  fd.append("images", blob, "planta.jpg");
  fd.append("organs", "auto");
  const url = "https://my-api.plantnet.org/v2/identify/all?api-key=" + encodeURIComponent(key) + "&lang=es&nb-results=3";
  let r;
  try { r = await fetch(url, { method: "POST", body: fd }); } catch (e) { throw new Error("No se pudo conectar con PlantNet. Comprueba la conexión."); }
  if (r.status === 404) throw new Error("PlantNet no reconoce una planta en la foto. Prueba con una foto más cercana de hoja o flor.");
  if (r.status === 401 || r.status === 403) throw new Error("PlantNet rechazó la clave (error " + r.status + "). Revísala en Ajustes.");
  if (r.status === 429) throw new Error("Has agotado las identificaciones de hoy en PlantNet.");
  if (!r.ok) throw new Error("PlantNet respondió " + r.status + ".");
  const j = await r.json();
  const results = (j.results || []).slice(0, 3).map(x => ({ score: x.score, sci: x.species.scientificNameWithoutAuthor, common: x.species.commonNames || [] }));
  if (!results.length) throw new Error("PlantNet no devolvió ninguna especie.");
  return { results, remaining: j.remainingIdentificationRequests, match: matchCatalog(results[0]) };
}
