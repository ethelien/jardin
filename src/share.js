/* Envía la foto y los datos de la planta a la app de Claude (hoja de compartir de Android) para pedir un diagnóstico */
import { Capacitor } from "@capacitor/core";
import { Share } from "@capacitor/share";
import { Filesystem, Directory } from "@capacitor/filesystem";

function toBase64(blob) {
  return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(",")[1]); r.onerror = rej; r.readAsDataURL(blob); });
}
export function buildPrompt(p, weatherLine) {
  const parts = [
    "Analiza la foto de esta planta y dime cómo está. Soy de Valencia (España).",
    "Planta: " + p.name + (p.sci ? " (" + p.sci + ")" : "") + ". " + (p.place === "interior" ? "Interior" : "Exterior") + (p.spot ? ", " + p.spot : "") + ". Maceta: " + (p.pot || "barro") + (p.potL ? " de " + p.potL + " L" : "") + ".",
    "Último riego: " + (p.lastWatered || "no lo sé") + ". Luz: " + (p.sun || "sin datos") + ".",
    weatherLine || "",
    "Respóndeme con: 1) estado (bien, atención o grave), 2) problemas probables, 3) qué hacer esta semana, con acciones concretas, 4) si debo cambiar la frecuencia de riego."
  ];
  return parts.filter(Boolean).join("\n");
}
export async function shareToClaude(p, photoBlob, weatherLine) {
  const text = buildPrompt(p, weatherLine);
  try { if (navigator.clipboard) await navigator.clipboard.writeText(text); } catch (e) { /* sin portapapeles */ }
  if (!Capacitor.isNativePlatform()) return { mode: "copiado" };
  const path = "share/planta-" + p.id + ".jpg";
  await Filesystem.writeFile({ path, data: await toBase64(photoBlob), directory: Directory.Cache, recursive: true });
  const { uri } = await Filesystem.getUri({ path, directory: Directory.Cache });
  await Share.share({ title: "Diagnóstico de " + p.name, text, files: [uri], dialogTitle: "Enviar a Claude" });
  return { mode: "compartido" };
}
export async function shareFile(name, text, title) {
  if (!Capacitor.isNativePlatform()) return false;
  await Filesystem.writeFile({ path: "share/" + name, data: text, directory: Directory.Cache, encoding: "utf8", recursive: true });
  const { uri } = await Filesystem.getUri({ path: "share/" + name, directory: Directory.Cache });
  await Share.share({ title, files: [uri], dialogTitle: title });
  return true;
}
export async function shareText(title, text) {
  try { if (navigator.clipboard) await navigator.clipboard.writeText(text); } catch (e) { /* sin portapapeles */ }
  if (!Capacitor.isNativePlatform()) return { mode: "copiado" };
  await Share.share({ title, text, dialogTitle: title });
  return { mode: "compartido" };
}
