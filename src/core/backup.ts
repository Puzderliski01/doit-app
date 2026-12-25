/**
 * DoIT — lokalni JSON backup i obnova (uzor: LifeOS `core/backup.js`).
 *
 * Principi (isti kao u LifeOS-u):
 *  - JSON sa verzijom formata i sheme;
 *  - **validacija pre upisa** — nikad ne upisujemo nepoznat/neispravan payload;
 *  - `replace` i `merge` režim obnove;
 *  - izvoz radi kao download u browseru (a na Androidu može i preko share sheet-a).
 *
 * Za razliku od LifeOS-a (IndexedDB store-ovi), DoIT drži podatke u localStorage-u,
 * pa backup obuhvata sve `doit*` ključeve (uključujući Kuću i Study).
 */

import { eventBus } from './eventBus';
import { kvDelete, kvGet, kvKeys, kvSet } from './idb';
import { isIdbDataKey } from './localData';
import { KEY_PREFIX, listKeys, readString, writeString } from './storage';

export const BACKUP_FORMAT = 'doit.backup';
export const BACKUP_SCHEMA_VERSION = 1;

export type DoitBackupPayload = {
  format: typeof BACKUP_FORMAT;
  schemaVersion: number;
  appVersion: string;
  exportedAt: string;
  /** mapa localStorage ključ → sirovi string (čuva i strukturu i tip podataka) */
  entries: Record<string, string>;
};

export type BackupValidation = {
  valid: boolean;
  errors: string[];
  summary: { totalKeys: number; bytes: number; keys: string[] };
};

export type RestoreOptions = {
  mode?: 'replace' | 'merge';
  /** prefiksi koje NIKAD ne diramo (npr. sesija/tokeni) */
  protectedPrefixes?: string[];
};

/** Ključevi koje backup nikad ne prepisuje/ne briše (prijave, sesije). */
export const PROTECTED_KEY_PREFIXES = ['firebase:'];

function safeEntries(raw: unknown): Record<string, string> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const entries: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof value !== 'string') return null;
    entries[key] = value;
  }
  return entries;
}

/**
 * Validira payload Pre nego što ijedan bajt uđe u storage.
 * Odbija: pogrešan format, stariju noviju šemu, ne-DoIT ključeve, ne-string vrednosti.
 */
export function validateBackupPayload(raw: unknown): BackupValidation {
  const errors: string[] = [];
  const summary = { totalKeys: 0, bytes: 0, keys: [] as string[] };

  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      valid: false,
      errors: ['Backup fajl mora biti JSON objekat.'],
      summary,
    };
  }

  const payload = raw as Record<string, unknown>;

  if (payload.format !== BACKUP_FORMAT) {
    errors.push(`Nepodržan format backup-a ("${String(payload.format ?? 'missing')}").`);
  }

  const schemaVersion = payload.schemaVersion;
  if (typeof schemaVersion !== 'number' || !Number.isInteger(schemaVersion) || schemaVersion < 1) {
    errors.push('Nedostaje ili je neispravna schemaVersion.');
  }

  const entries = safeEntries(payload.entries);
  if (!entries) {
    errors.push('Backup ne sadrži validnu mapu "entries" (string → string).');
    return { valid: false, errors, summary };
  }

  for (const [key, value] of Object.entries(entries)) {
    // Zaštićeni ključevi (prijave/sesije) se odbijaju Prvo, sa jasnom porukom.
    if (PROTECTED_KEY_PREFIXES.some((p) => key.startsWith(p))) {
      errors.push(`Ključ "${key}" je zaštićen i ne može se unositi iz backup-a.`);
      continue;
    }
    if (!key.startsWith(KEY_PREFIX)) {
      errors.push(`Ključ "${key}" nije DoIT ključ (prefiks "${KEY_PREFIX}").`);
      continue;
    }
    summary.keys.push(key);
    summary.totalKeys += 1;
    summary.bytes += value.length;
  }

  return { valid: errors.length === 0, errors, summary };
}

/** Sakupi sve DoIT ključeve iz localStorage-a (ili prosleđenog storage-a). */
export function exportBackupPayload(appVersion = '3.0.0'): DoitBackupPayload {
  const entries: Record<string, string> = {};
  for (const key of listKeys(KEY_PREFIX)) {
    if (PROTECTED_KEY_PREFIXES.some((p) => key.startsWith(p))) continue;
    const value = readString(key, '', undefined);
    if (value !== '') entries[key] = value;
  }

  return {
    format: BACKUP_FORMAT,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    appVersion,
    exportedAt: new Date().toISOString(),
    entries,
  };
}

/**
 * Export koji uključuje i IndexedDB kolekcije (fitnes, ishrana) pod istim
 * `doit*` ključevima kao localStorage — format ostaje isti (`doit.backup`).
 */
export async function exportBackupPayloadAsync(appVersion = '3.0.0'): Promise<DoitBackupPayload> {
  const base = exportBackupPayload(appVersion);
  const entries: Record<string, string> = {};
  for (const [key, value] of Object.entries(base.entries)) {
    if (isIdbDataKey(key)) continue; // IDB je izvor istine za ove ključeve
    entries[key] = value;
  }
  for (const key of await kvKeys()) {
    if (!key.startsWith(KEY_PREFIX) || !isIdbDataKey(key)) continue;
    if (PROTECTED_KEY_PREFIXES.some((p) => key.startsWith(p))) continue;
    const value = await kvGet(key);
    if (value !== null && value !== undefined) entries[key] = JSON.stringify(value);
  }
  // Legacy localStorage kopije IDB ključeva koje još nisu migrirane (npr. fitnes
  // nikad otvoren posle update-a) — ne smeju se izgubiti iz backup-a.
  for (const [key, value] of Object.entries(base.entries)) {
    if (isIdbDataKey(key) && entries[key] === undefined) entries[key] = value;
  }
  return { ...base, entries };
}

function parseIdbValue(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

/**
 * Obnova iz backup-a uključujući IndexedDB kolekcije.
 * Validira pre bilo kakvog upisa; `replace` briše i localStorage i IDB DoIT
 * ključeve, `merge` samo upisuje ono što fajl sadrži.
 */
export async function restoreBackupPayloadAsync(
  raw: unknown,
  options: RestoreOptions = {}
): Promise<{ restored: number; skipped: string[] }> {
  const validation = validateBackupPayload(raw);
  if (!validation.valid) {
    throw new Error(validation.errors.join(' '));
  }

  const mode = options.mode ?? 'replace';
  const protectedPrefixes = [...PROTECTED_KEY_PREFIXES, ...(options.protectedPrefixes ?? [])];
  const entries = (raw as DoitBackupPayload).entries;

  if (mode === 'replace') {
    for (const key of listKeys(KEY_PREFIX)) {
      if (protectedPrefixes.some((p) => key.startsWith(p))) continue;
      try {
        globalThis.localStorage?.removeItem(key);
      } catch {
        // tiho
      }
    }
    for (const key of await kvKeys()) {
      if (!key.startsWith(KEY_PREFIX) || !isIdbDataKey(key)) continue;
      if (protectedPrefixes.some((p) => key.startsWith(p))) continue;
      await kvDelete(key);
    }
  }

  let restored = 0;
  const skipped: string[] = [];
  for (const [key, value] of Object.entries(entries)) {
    if (protectedPrefixes.some((p) => key.startsWith(p))) {
      skipped.push(key);
      continue;
    }
    const ok = isIdbDataKey(key)
      ? await kvSet(key, parseIdbValue(value))
      : writeString(key, value);
    if (ok) restored += 1;
    else skipped.push(key);
  }

  eventBus.emit('backup:restored', { keys: restored });
  return { restored, skipped };
}

/**
 * Obnavlja podatke iz validiranog payload-a.
 * `replace` prvo briše sve postojeće DoIT ključeve, `merge` samo prepiše ono što ima u fajlu.
 */
export function restoreBackupPayload(
  raw: unknown,
  options: RestoreOptions = {}
): { restored: number; skipped: string[] } {
  const validation = validateBackupPayload(raw);
  if (!validation.valid) {
    throw new Error(validation.errors.join(' '));
  }

  const mode = options.mode ?? 'replace';
  const protectedPrefixes = [...PROTECTED_KEY_PREFIXES, ...(options.protectedPrefixes ?? [])];
  const entries = (raw as DoitBackupPayload).entries;

  if (mode === 'replace') {
    for (const key of listKeys(KEY_PREFIX)) {
      if (protectedPrefixes.some((p) => key.startsWith(p))) continue;
      // removeKey je u storage.ts; ovde pozivamo direktno da izbegnemo ciklus import-a
      try {
        globalThis.localStorage?.removeItem(key);
      } catch {
        // tiho
      }
    }
  }

  let restored = 0;
  const skipped: string[] = [];
  for (const [key, value] of Object.entries(entries)) {
    if (protectedPrefixes.some((p) => key.startsWith(p))) {
      skipped.push(key);
      continue;
    }
    const ok = writeString(key, value);
    if (ok) restored += 1;
    else skipped.push(key);
  }

  eventBus.emit('backup:restored', { keys: restored });
  return { restored, skipped };
}

/** Ime fajla: `doit-backup-2026-12-22.json` (+ `-HHMMSS` na zahtev). */
export function createBackupFilename(date = new Date(), { includeTime = false } = {}): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const base = `${KEY_PREFIX}-backup-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  if (!includeTime) return `${base}.json`;
  return `${base}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}.json`;
}

/** Preuzme backup kao JSON fajl (browser). Na Androidu koristi se share sheet (kasnije). */
export function downloadBackupJson(payload: DoitBackupPayload, filename?: string): { filename: string } {
  const name = filename ?? createBackupFilename(new Date(), { includeTime: true });
  const json = JSON.stringify(payload, null, 2);

  if (typeof document === 'undefined' || typeof Blob === 'undefined') {
    throw new Error('Browser API za preuzimanje fajla nije dostupan.');
  }

  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);

  return { filename: name };
}

/** Čita i parsira JSON koji je korisnik izabrao. */
export async function readBackupFile(file: File): Promise<unknown> {
  const text = await file.text();
  try {
    return JSON.parse(text);
  } catch {
    throw new Error('Izabrani fajl nije validan JSON.');
  }
}