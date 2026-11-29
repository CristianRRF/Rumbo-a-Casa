// IndexedDB sin librerías. Todas las escrituras relacionadas van en una sola transacción.
// Las migraciones nunca borran datos.

import { STORES } from './backup.js';

const DB_NAME = 'rumbo-a-casa';
const DB_VERSION = 1;

const MIGRATIONS = {
  1(db) {
    for (const s of STORES) {
      if (!db.objectStoreNames.contains(s)) {
        db.createObjectStore(s, { keyPath: s === 'settings' ? 'key' : 'id' });
      }
    }
  },
  // 2(db, tx) { ... } — las próximas versiones añaden aquí sus cambios, sin borrar nada.
};

let dbPromise = null;

export function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (ev) => {
      const db = req.result;
      for (let v = ev.oldVersion + 1; v <= DB_VERSION; v++) MIGRATIONS[v](db);
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => { db.close(); dbPromise = null; };
      resolve(db);
    };
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('La base de datos está abierta en otra pestaña'));
  });
  return dbPromise;
}

function done(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error('Operación cancelada'));
  });
}

function request(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function getAll(store) {
  const db = await openDB();
  return request(db.transaction(store, 'readonly').objectStore(store).getAll());
}

export async function loadState() {
  const db = await openDB();
  const tx = db.transaction(STORES, 'readonly');
  const out = {};
  await Promise.all(STORES.map(async (s) => { out[s] = await request(tx.objectStore(s).getAll()); }));
  return out;
}

/**
 * Escritura atómica: ops = [{ store, put?: obj, delete?: key }]. O se guardan todas o ninguna.
 */
export async function write(ops) {
  const db = await openDB();
  const stores = [...new Set(ops.map((o) => o.store))];
  const tx = db.transaction(stores, 'readwrite');
  for (const op of ops) {
    const os = tx.objectStore(op.store);
    if (op.put) os.put(op.put);
    else if (op.delete !== undefined) os.delete(op.delete);
  }
  return done(tx);
}

/** Sustituye todos los datos en una sola transacción (restauración o carga de datos de prueba). */
export async function replaceAll(data) {
  const db = await openDB();
  const tx = db.transaction(STORES, 'readwrite');
  for (const s of STORES) {
    const os = tx.objectStore(s);
    os.clear();
    for (const row of data[s] ?? []) os.put(row);
  }
  return done(tx);
}

export async function clearAll() {
  return replaceAll({});
}

export async function getSetting(key, fallback = null) {
  const db = await openDB();
  const row = await request(db.transaction('settings', 'readonly').objectStore('settings').get(key));
  return row ? row.value : fallback;
}

export async function setSetting(key, value) {
  return write([{ store: 'settings', put: { key, value } }]);
}

/** Pide almacenamiento persistente y devuelve el estado real. */
export async function storageStatus({ ask = false } = {}) {
  const out = { persisted: null, usage: null, quota: null, supported: Boolean(navigator.storage) };
  if (!navigator.storage) return out;
  try {
    out.persisted = navigator.storage.persisted ? await navigator.storage.persisted() : null;
    if (ask && !out.persisted && navigator.storage.persist) out.persisted = await navigator.storage.persist();
    if (navigator.storage.estimate) {
      const e = await navigator.storage.estimate();
      out.usage = e.usage ?? null;
      out.quota = e.quota ?? null;
    }
  } catch { /* algunos navegadores lanzan en contextos restringidos */ }
  return out;
}
