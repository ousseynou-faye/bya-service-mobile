import {blank} from "./model.js";

const name = "bya-service-mobile:" + new URL("../", import.meta.url).pathname;
let database;

function open() {
  if (!database) {
    database = new Promise((resolve, reject) => {
      const request = indexedDB.open(name, 1);
      request.onupgradeneeded = () => request.result.createObjectStore("boutique");
      request.onsuccess = () => {
        const connection = request.result;
        connection.onversionchange = () => { connection.close(); database = undefined; };
        resolve(connection);
      };
      request.onerror = () => reject(new Error("Impossible d’ouvrir le stockage de cet appareil."));
    }).catch(error => { database = undefined; throw error; });
  }
  return database;
}

export async function transact(write, action, key = "data") {
  const connection = await open();
  return new Promise((resolve, reject) => {
    const tx = connection.transaction("boutique", write ? "readwrite" : "readonly");
    const store = tx.objectStore("boutique");
    const request = store.get(key);
    let result, failure;
    request.onsuccess = () => {
      const current = request.result ?? (key === "data" ? blank() : null);
      try {
        result = action(current, store);
        if (write) {
          if (key === "data") detachPhotos(current, store);
          store.put(current, key);
        }
      } catch (error) {
        failure = error;
        tx.abort();
      }
    };
    tx.oncomplete = () => resolve(result);
    tx.onabort = () => reject(failure ?? new Error("Enregistrement impossible. Vérifiez l’espace de stockage de l’appareil."));
  });
}

// Les photos sont rangées à part : enregistrer une vente ne réécrit plus les images du catalogue.
// Dans la fiche, product.picture contient la clé de la photo. product.photo ne sert qu’au passage d’une nouvelle image.
function detachPhotos(state, store) {
  for (const product of state.products) {
    if (!("photo" in product)) continue;
    if (product.photo) {
      const key = "photo:" + requestId();
      store.put(product.photo, key);
      product.picture = key;
    } else delete product.picture;
    delete product.photo;
  }
}
const requestId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, "0")).join("");

async function run(mode, action) {
  const connection = await open();
  return new Promise((resolve, reject) => {
    const tx = connection.transaction("boutique", mode);
    const result = action(tx.objectStore("boutique"));
    tx.oncomplete = () => resolve(result);
    tx.onabort = () => reject(tx.error ?? new Error("Accès au stockage impossible."));
  });
}

// Photos déjà lues, gardées en mémoire : une clé désigne toujours la même image
const pictures = new Map();
export async function attachPhotos(products) {
  const missing = [...new Set(products.map(p => p.picture).filter(key => key && !pictures.has(key)))];
  if (missing.length) await run("readonly", store => {
    for (const key of missing) store.get(key).onsuccess = event => { if (event.target.result) pictures.set(key, event.target.result); };
  });
  return products.map(({picture, ...p}) => pictures.has(picture) ? {...p, photo: pictures.get(picture)} : p);
}

// À l’ouverture : sort les photos des anciennes fiches et supprime celles qui ne servent plus
export function tidyPhotos() {
  return run("readwrite", store => {
    const data = store.get("data"), kept = store.get("before-restore"), keys = store.getAllKeys();
    keys.onsuccess = () => {
      if (data.result?.products.some(p => "photo" in p)) {
        detachPhotos(data.result, store);
        store.put(data.result, "data");
      }
      const used = new Set([data.result, kept.result].flatMap(state => state?.products || []).map(p => p.picture));
      for (const key of keys.result) if (String(key).startsWith("photo:") && !used.has(key)) store.delete(key);
    };
  });
}

// Réglages propres à l’appareil, absents des sauvegardes (code d’accès)
export async function readRecord(key) {
  const box = await run("readonly", store => {
    const result = {};
    store.get(key).onsuccess = event => { result.value = event.target.result; };
    return result;
  });
  return box.value ?? null;
}
export const writeRecord = (key, value) => run("readwrite", store => { if (value === null) store.delete(key); else store.put(value, key); });

export function restoreState(replacement) {
  return transact(true, (current, store) => {
    store.put(current, "before-restore");
    for (const product of replacement.products) delete product.picture;
    Object.assign(current, replacement);
    return {ok: true};
  });
}
