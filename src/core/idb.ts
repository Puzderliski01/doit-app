/**
 * DoIT — tanki promise wrapper nad IndexedDB (KV store `doit-db` / `kv`).
 *
 * Koristi se za velike lokalne kolekcije (fitnes, ishrana) koje bi vremenom
 * probile ~5 MB localStorage kvotu. Ako IndexedDB nije dostupan (Node testovi,
 * stari WebView), koristi se in-memory backend — API je isti i ništa ne puca.
 *
 * Sve operacije su fail-safe: greška se guta i vraća neutralnu vrednost
 * (null / false / []), nikad ne obara UI.
 */

export interface KvBackend {
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown): Promise<void>;
  del(key: string): Promise<void>;
  keys(): Promise<string[]>;
  clear(): Promise<void>;
}

const DB_NAME = 'doit-db';
const DB_VERSION = 1;
const STORE_NAME = 'kv';

/** In-memory backend — fallback bez IndexedDB i osnova za testove. */
export function createMemoryKvBackend(): KvBackend {
  const map = new Map<string, unknown>();
  return {
    async get(key) {
      return map.has(key) ? map.get(key) : null;
    },
    async set(key, value) {
      map.set(key, value);
    },
    async del(key) {
      map.delete(key);
    },
    async keys() {
      return [...map.keys()];
    },
    async clear() {
      map.clear();
    },
  };
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      dbPromise = null;
      reject(new Error('IndexedDB nije dostupan.'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };
    request.onerror = () => {
      dbPromise = null;
      reject(request.error ?? new Error('IndexedDB open nije uspeo.'));
    };
    request.onblocked = () => {
      dbPromise = null;
      reject(new Error('IndexedDB je blokiran drugom karticom.'));
    };
  });
  return dbPromise;
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB zahtev nije uspeo.'));
  });
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transakcija nije uspela.'));
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transakcija je prekinuta.'));
  });
}

/** IndexedDB backend nad object store-om `kv` (out-of-line ključevi). */
export function createIndexedDbBackend(): KvBackend {
  return {
    async get(key) {
      const db = await openDb();
      const tx = db.transaction(STORE_NAME, 'readonly');
      const result = await requestToPromise(tx.objectStore(STORE_NAME).get(key));
      return result === undefined ? null : result;
    },
    async set(key, value) {
      const db = await openDb();
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(value, key);
      await txDone(tx);
    },
    async del(key) {
      const db = await openDb();
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(key);
      await txDone(tx);
    },
    async keys() {
      const db = await openDb();
      const tx = db.transaction(STORE_NAME, 'readonly');
      const result = await requestToPromise(tx.objectStore(STORE_NAME).getAllKeys());
      return result.map((key) => String(key));
    },
    async clear() {
      const db = await openDb();
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      await txDone(tx);
    },
  };
}

let backend: KvBackend | null = null;

function resolveBackend(): KvBackend {
  if (backend) return backend;
  backend = typeof indexedDB !== 'undefined' ? createIndexedDbBackend() : createMemoryKvBackend();
  return backend;
}

/**
 * Test/dijagnostika hook: postavi backend (ili `null` za ponovno lenjo
 * otvaranje IndexedDB-a). Vraća prethodni backend.
 */
export function setKvBackend(next: KvBackend | null): KvBackend | null {
  const previous = backend;
  backend = next;
  return previous;
}

export async function kvGet<T = unknown>(key: string): Promise<T | null> {
  try {
    const value = await resolveBackend().get(key);
    return (value ?? null) as T | null;
  } catch {
    return null;
  }
}

export async function kvSet(key: string, value: unknown): Promise<boolean> {
  try {
    await resolveBackend().set(key, value);
    return true;
  } catch {
    return false;
  }
}

export async function kvDelete(key: string): Promise<void> {
  try {
    await resolveBackend().del(key);
  } catch {
    // tiho — brisanje ne sme da obori UI
  }
}

export async function kvKeys(): Promise<string[]> {
  try {
    return await resolveBackend().keys();
  } catch {
    return [];
  }
}

export async function kvClear(): Promise<void> {
  try {
    await resolveBackend().clear();
  } catch {
    // tiho
  }
}
