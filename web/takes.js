const DB_NAME = "throwing-hands";
const STORE = "takes";

function openDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: "id" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export function labelFor(ms) {
  const stamp = new Date(ms);
  const hour = stamp.getHours();
  const minute = String(stamp.getMinutes()).padStart(2, "0");
  const clock = `${hour % 12 || 12}:${minute}${hour < 12 ? "a" : "p"}`;
  const now = new Date();
  const today = stamp.getFullYear() === now.getFullYear()
    && stamp.getMonth() === now.getMonth()
    && stamp.getDate() === now.getDate();
  return today ? clock : `${stamp.getMonth() + 1}/${stamp.getDate()} ${clock}`;
}

export async function listTakes() {
  const db = await openDb();
  const rows = await new Promise((resolve, reject) => {
    const request = db.transaction(STORE, "readonly").objectStore(STORE).getAll();
    request.onsuccess = () => resolve(request.result || []);
    request.onerror = () => reject(request.error);
  });
  rows.sort((a, b) => b.created - a.created);
  return rows.map((row) => ({ ...row, label: labelFor(row.created) }));
}

export async function saveTake(blob, thumb) {
  const db = await openDb();
  const created = Date.now();
  const take = { id: `${created}`, created, blob, thumb };
  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(take);
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
  return { ...take, label: labelFor(created) };
}

export function thumbBlob(source) {
  const canvas = document.createElement("canvas");
  canvas.width = 192;
  canvas.height = 108;
  canvas.getContext("2d").drawImage(source, 0, 0, 192, 108);
  return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.72));
}
