/**
 * DoIT — centralni lokalni storage sloj (uzor: LifeOS `core/db.js` + `core/migrations.js`,
 * prilagođeno localStorage-u koji DoIT već koristi).
 *
 * Zadaci:
 *  1. Jedno mesto za sve ključeve i njihove verzije (`STORAGE_KEYS`).
 *  2. Sigurno čitanje pisanje JSON-a (nikad ne baca iznimku ka UI-ju).
 *  3. Verzionisanje šeme + migracije (bez uništavanja podataka korisnika).
 *  4. Per-user namespace (`_uid`) kao što je već u `utils/storage.ts`.
 */

/** Prefiks svih DoIT ključeva — koristi ga i backup da uhvati sve na jednom mestu. */
export const KEY_PREFIX = 'doit';

/** Verzia lokalne šeme podataka (raste kad se menja struktura). */
export const SCHEMA_VERSION_KEY = `${KEY_PREFIX}_schema_version_v1`;
export const CURRENT_SCHEMA_VERSION = 1;

export const STORAGE_KEYS = {
  TASKS: `${KEY_PREFIX}_tasks_v2`,
  CATEGORIES: `${KEY_PREFIX}_categories_v2`,
  THEME: `${KEY_PREFIX}_theme_v2`,
  NOTIFICATIONS: `${KEY_PREFIX}_notification_logs_v2`,
  APP_NOTIFICATIONS: `${KEY_PREFIX}_app_notifications_v1`,
  USER_EMAIL: `${KEY_PREFIX}_user_email_v2`,
  LAST_SYNC: `${KEY_PREFIX}_last_sync_v2`,
  CURRENT_VIEW: `${KEY_PREFIX}_current_view`,
  LANGUAGE: `${KEY_PREFIX}_language`,
  USER_PROFILE: `${KEY_PREFIX}_user_profile`,
  FITNESS_ENTRIES: `${KEY_PREFIX}_fitness_entries`,
  MEAL_ENTRIES: `${KEY_PREFIX}_meal_entries`,
  NUTRITION_TARGET: `${KEY_PREFIX}_nutrition_target`,
  WEEK_PLAN: `${KEY_PREFIX}_meal_week_plan`,
  SOUND: `${KEY_PREFIX}_sound_enabled`,
  HAPTICS: `${KEY_PREFIX}_haptic_enabled`,
  QUICK_NOTES: `${KEY_PREFIX}-quick-notes`,
  STUDY: `${KEY_PREFIX}_study_v1`,
  STUDY_META: `${KEY_PREFIX}_study_meta_v1`,
} as const;

export type StorageKey = (typeof STORAGE_KEYS)[keyof typeof STORAGE_KEYS];

type MaybeStorage = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  key(index: number): string | null;
  length: number;
};

function resolveStorage(storage?: Partial<MaybeStorage>): MaybeStorage | null {
  const candidate = (storage ?? (typeof globalThis !== 'undefined' ? globalThis.localStorage : null)) as
    | Partial<MaybeStorage>
    | null;
  if (!candidate || typeof candidate.getItem !== 'function') return null;
  return candidate as MaybeStorage;
}

/** Ključ za entitet vezan za korisnika (`prefix_uid`), ili običan prefiks za gosta. */
export function userKey(base: string, userId?: string | null): string {
  return userId ? `${base}_${userId}` : base;
}

export function readJSON<T>(key: string, storage?: Partial<MaybeStorage>): T | null {
  const store = resolveStorage(storage);
  if (!store) return null;
  try {
    const raw = store.getItem(key);
    if (raw === null || raw === '') return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function writeJSON<T>(key: string, value: T, storage?: Partial<MaybeStorage>): boolean {
  const store = resolveStorage(storage);
  if (!store) return false;
  try {
    store.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    // pun storage / nedostupan — nikad ne rušimo UI
    return false;
  }
}

export function readString(key: string, fallback = '', storage?: Partial<MaybeStorage>): string {
  const store = resolveStorage(storage);
  if (!store) return fallback;
  try {
    return store.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}

export function writeString(key: string, value: string, storage?: Partial<MaybeStorage>): boolean {
  const store = resolveStorage(storage);
  if (!store) return false;
  try {
    store.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function removeKey(key: string, storage?: Partial<MaybeStorage>): void {
  const store = resolveStorage(storage);
  if (!store) return;
  try {
    store.removeItem(key);
  } catch {
    // tiho
  }
}

/** Svi ključevi koji počinju prefiksom (za backup/brisanje). */
export function listKeys(prefix = KEY_PREFIX, storage?: Partial<MaybeStorage>): string[] {
  const store = resolveStorage(storage);
  if (!store) return [];
  const keys: string[] = [];
  try {
    for (let i = 0; i < store.length; i += 1) {
      const key = store.key(i);
      if (key && key.startsWith(prefix)) keys.push(key);
    }
  } catch {
    // neки browseri bacaju na key() — vrati šta imaš
  }
  return keys;
}

/* ===== Verzionisanje šeme ===== */

export function getSchemaVersion(storage?: Partial<MaybeStorage>): number {
  const raw = readNumber(SCHEMA_VERSION_KEY, storage);
  return Number.isFinite(raw) ? (raw as number) : 0;
}

function readNumber(key: string, storage?: Partial<MaybeStorage>): number | null {
  const store = resolveStorage(storage);
  if (!store) return null;
  try {
    const raw = store.getItem(key);
    if (raw === null) return null;
    const n = Number(raw);
    return Number.isFinite(n) ? n : null;
  } catch {
    return null;
  }
}

/**
 * Migracije idu redom; svaka dobija staru i novu verziju i NE sme baciti iznimku.
 * Dodavanje novog koraka: uvecati `CURRENT_SCHEMA_VERSION` i dodati funkciju ovde.
 */
const MIGRATIONS: Record<number, (from: number, storage: MaybeStorage) => void> = {
  1: (_from, store) => {
    // Baseline: postojeći ključevi već nose `_v2`/`_v1`; samo zabeleži verziju.
    void store;
  },
};

export function migrateSchema(storage?: Partial<MaybeStorage>): number {
  const store = resolveStorage(storage);
  if (!store) return CURRENT_SCHEMA_VERSION;
  let version = getSchemaVersion(store);
  if (version >= CURRENT_SCHEMA_VERSION) return version;

  for (let v = version + 1; v <= CURRENT_SCHEMA_VERSION; v += 1) {
    const step = MIGRATIONS[v];
    if (typeof step === 'function') {
      try {
        step(version, store);
      } catch {
        // loša migracija ne sme da blokira aplikaciju
      }
    }
    version = v;
  }

  writeString(SCHEMA_VERSION_KEY, String(version), store);
  return version;
}