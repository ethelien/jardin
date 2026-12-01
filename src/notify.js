/* Avisos programados en el propio móvil (LocalNotifications). No dependen de ningún servidor ni de Claude. */
import { Capacitor } from "@capacitor/core";
import { LocalNotifications } from "@capacitor/local-notifications";
import { planNotifications } from "./logic.js";

export const isNative = () => Capacitor.isNativePlatform();
const ID_MIN = 2000, ID_MAX = 2100;

export async function ensureChannel() {
  if (!isNative()) return;
  try { await LocalNotifications.createChannel({ id: "riego", name: "Riego diario", description: "Aviso diario de riego y cuidados", importance: 4, visibility: 1, vibration: true }); } catch (e) { /* ya existe */ }
}
export async function permissionState() {
  if (!isNative()) return "web";
  try { return (await LocalNotifications.checkPermissions()).display; } catch (e) { return "error"; }
}
export async function requestPermission() {
  if (!isNative()) return "web";
  try { const p = await LocalNotifications.requestPermissions(); return p.display; } catch (e) { return "error"; }
}
async function cancelPlanned() {
  const p = await LocalNotifications.getPending();
  const ids = (p.notifications || []).filter(n => n.id >= ID_MIN && n.id < ID_MAX).map(n => ({ id: n.id }));
  if (ids.length) await LocalNotifications.cancel({ notifications: ids });
}
/* Reprograma los próximos 21 días de avisos con el estado actual de las plantas y el último pronóstico */
export async function replan(plants, weather, st) {
  if (!isNative()) return { state: "web", scheduled: 0 };
  try {
    if (!st.notifOn) { await cancelPlanned(); return { state: "off", scheduled: 0 }; }
    if ((await permissionState()) !== "granted") return { state: "sin-permiso", scheduled: 0 };
    await ensureChannel();
    await cancelPlanned();
    const plan = planNotifications(plants, weather, new Date(), { hour: st.hour, minute: st.minute });
    if (!plan.length) return { state: "vacio", scheduled: 0 };
    await LocalNotifications.schedule({
      notifications: plan.map(n => ({
        id: n.id, title: n.title, body: n.body, largeBody: n.largeBody, summaryText: "Jardín Valencia",
        channelId: "riego", smallIcon: "ic_stat_jardin", schedule: { at: n.at, allowWhileIdle: true }
      }))
    });
    return { state: "ok", scheduled: plan.length, first: plan[0].at };
  } catch (e) {
    return { state: "error", scheduled: 0, error: String(e && e.message || e) };
  }
}
export async function testNotification() {
  if (!isNative()) throw new Error("Solo funciona en la app instalada en el móvil.");
  if ((await permissionState()) !== "granted" && (await requestPermission()) !== "granted") throw new Error("Falta el permiso de notificaciones.");
  await ensureChannel();
  await LocalNotifications.schedule({ notifications: [{ id: 1999, title: "Prueba de aviso", body: "Así te llegará el aviso diario de riego.", channelId: "riego", smallIcon: "ic_stat_jardin", schedule: { at: new Date(Date.now() + 5000), allowWhileIdle: true } }] });
}
