/* Almacenamiento local en el móvil (IndexedDB): plantas, fotos, miniaturas y ajustes. Nada sale del dispositivo. */
let dbp = null;
function open() {
  if (dbp) return dbp;
  dbp = new Promise((res, rej) => {
    const r = indexedDB.open("jardin", 1);
    r.onupgradeneeded = () => {
      const d = r.result;
      ["plants", "photos", "thumbs"].forEach(s => d.createObjectStore(s, { keyPath: "id" }));
      d.createObjectStore("meta", { keyPath: "k" });
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return dbp;
}
function tx(store, mode, fn) {
  return open().then(db => new Promise((res, rej) => {
    const t = db.transaction(store, mode), s = t.objectStore(store), req = fn(s);
    t.oncomplete = () => res(req ? req.result : undefined);
    t.onerror = () => rej(t.error);
    t.onabort = () => rej(t.error);
  }));
}
export const getAll = store => tx(store, "readonly", s => s.getAll());
export const get = (store, id) => tx(store, "readonly", s => s.get(id));
export const put = (store, obj) => tx(store, "readwrite", s => s.put(obj));
export const del = (store, id) => tx(store, "readwrite", s => s.delete(id));
export const getMeta = async k => { const r = await get("meta", k); return r ? r.v : undefined; };
export const setMeta = (k, v) => put("meta", { k, v });

const urls = new Map();
/* URL temporal de una foto o miniatura guardada */
export async function blobUrl(store, id) {
  const key = store + ":" + id;
  if (urls.has(key)) return urls.get(key);
  const rec = await get(store, id);
  if (!rec || !rec.blob) return "";
  const u = URL.createObjectURL(rec.blob);
  urls.set(key, u);
  return u;
}
export async function removePhoto(id) {
  await del("photos", id); await del("thumbs", id);
  ["photos:", "thumbs:"].forEach(p => { const u = urls.get(p + id); if (u) { URL.revokeObjectURL(u); urls.delete(p + id); } });
}
