/* Cámara y galería nativas (Capacitor Camera). En el navegador devuelve null y la ficha usa un <input>. */
import { Capacitor } from "@capacitor/core";
import { Camera, CameraResultType, CameraSource } from "@capacitor/camera";

function dataUrlToBlob(u) {
  const i = u.indexOf(","), mime = /^data:([^;,]+)/.exec(u)[1], bin = atob(u.slice(i + 1)), a = new Uint8Array(bin.length);
  for (let k = 0; k < bin.length; k++) a[k] = bin.charCodeAt(k);
  return new Blob([a], { type: mime });
}
export const nativeCamera = () => Capacitor.isNativePlatform();
/* source: "camera" | "gallery". null = cancelado o no disponible; lanza Error con mensaje claro si falla. */
export async function pickPhoto(source) {
  if (!nativeCamera()) return null;
  try {
    const r = await Camera.getPhoto({ quality: 85, width: 1600, height: 1600, correctOrientation: true, resultType: CameraResultType.DataUrl, source: source === "camera" ? CameraSource.Camera : CameraSource.Photos });
    return r && r.dataUrl ? dataUrlToBlob(r.dataUrl) : null;
  } catch (e) {
    const m = String((e && e.message) || e);
    if (/cancel/i.test(m)) return null;
    if (/permission|denied/i.test(m)) throw new Error("Android no ha dado permiso a la cámara. Actívalo en Ajustes del móvil → Apps → Jardín Valencia → Permisos.");
    throw new Error("No se pudo abrir la cámara: " + m);
  }
}
