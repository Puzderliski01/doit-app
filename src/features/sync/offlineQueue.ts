/**
 * DoIT — Features/Sync (čista logika offline queue-a)
 *
 * Verzionisani red neuspešnih/odloženih Firestore upisa (Faza 3 / 4).
 * Bez React-a i bez Firebase-a — sve funkcije su čiste i testabilne:
 *  - koalescencija po entitetu (save+save → najnoviji payload, save+delete → delete,
 *    delete+save → save), zadržava se originalna pozicija i `queuedAt`
 *  - cap broja stavki (najstarije ispadaju, `dropped` se vraća pozivaocu)
 *  - exponential backoff po stavci (`attempts`, `nextAttemptAt`, `lastError`)
 *  - tolerantni parse/serialize (nevalidne stavke se tiho odbacuju)
 */

export type OfflineOpKind =
  | 'task_save'
  | 'task_delete'
  | 'fitness_save'
  | 'fitness_delete'
  | 'profile_save';

export type OfflineOpFamily = 'task' | 'fitness' | 'profile';

export interface OfflineQueueEntry {
  /** Kanonski ključ `<family>:<entityId>`. */
  id: string;
  kind: OfflineOpKind;
  entityId: string;
  /** Prisutan samo za `*_save` opove. */
  payload?: unknown;
  queuedAt: number;
  updatedAt: number;
  attempts: number;
  /** 0 = spremno odmah; inače timestamp (ms) pre kog se stavka preskače. */
  nextAttemptAt: number;
  lastError?: string;
}

export interface EnqueueOfflineResult {
  queue: OfflineQueueEntry[];
  /** Stavke izbačene zbog `OFFLINE_QUEUE_MAX_ENTRIES` cap-a (najstarije prve). */
  dropped: OfflineQueueEntry[];
}

export const OFFLINE_QUEUE_VERSION = 1;
export const OFFLINE_QUEUE_STORAGE_PREFIX = 'doit_offline_queue_v1';
export const OFFLINE_QUEUE_MAX_ENTRIES = 500;
export const OFFLINE_RETRY_BASE_MS = 3000;
export const OFFLINE_RETRY_MAX_MS = 60000;
export const OFFLINE_ERROR_MAX_LENGTH = 180;

export const OFFLINE_OP_KINDS: readonly OfflineOpKind[] = [
  'task_save',
  'task_delete',
  'fitness_save',
  'fitness_delete',
  'profile_save',
];

export function offlineQueueStorageKey(uid: string): string {
  return `${OFFLINE_QUEUE_STORAGE_PREFIX}_${uid}`;
}

export function isOfflineOpKind(value: unknown): value is OfflineOpKind {
  return typeof value === 'string' && (OFFLINE_OP_KINDS as readonly string[]).includes(value);
}

export function offlineOpFamily(kind: OfflineOpKind): OfflineOpFamily {
  if (kind === 'task_save' || kind === 'task_delete') return 'task';
  if (kind === 'fitness_save' || kind === 'fitness_delete') return 'fitness';
  return 'profile';
}

export function offlineOpKey(kind: OfflineOpKind, entityId: string): string {
  return `${offlineOpFamily(kind)}:${entityId}`;
}

export function isOfflineSaveKind(kind: OfflineOpKind): boolean {
  return kind === 'task_save' || kind === 'fitness_save' || kind === 'profile_save';
}

export function createOfflineOp(
  kind: OfflineOpKind,
  entityId: string,
  payload?: unknown,
  now: number = Date.now(),
): OfflineQueueEntry {
  const ts = typeof now === 'number' && Number.isFinite(now) ? now : Date.now();
  const entry: OfflineQueueEntry = {
    id: offlineOpKey(kind, entityId),
    kind,
    entityId,
    queuedAt: ts,
    updatedAt: ts,
    attempts: 0,
    nextAttemptAt: 0,
  };
  if (payload !== undefined) entry.payload = payload;
  return entry;
}

/**
 * Dodaje op u red ili koalescira postojeći op za isti entitet.
 * Nikad ne mutira ulazne stavke niti ulazni niz.
 */
export function enqueueOfflineOp(
  queue: readonly OfflineQueueEntry[],
  incoming: OfflineQueueEntry,
): EnqueueOfflineResult {
  const id = offlineOpKey(incoming.kind, incoming.entityId);
  const isSave = isOfflineSaveKind(incoming.kind);
  const next: OfflineQueueEntry[] = queue.map((entry) => ({ ...entry }));
  const existingIndex = next.findIndex((entry) => entry.id === id);

  if (existingIndex >= 0) {
    const existing = next[existingIndex];
    const merged: OfflineQueueEntry = {
      id,
      kind: incoming.kind,
      entityId: incoming.entityId,
      queuedAt: existing.queuedAt,
      updatedAt: incoming.updatedAt,
      attempts: 0,
      nextAttemptAt: 0,
    };
    if (isSave) merged.payload = incoming.payload;
    next[existingIndex] = merged;
    return { queue: next, dropped: [] };
  }

  const appended: OfflineQueueEntry = {
    id,
    kind: incoming.kind,
    entityId: incoming.entityId,
    queuedAt: incoming.queuedAt,
    updatedAt: incoming.updatedAt,
    attempts: 0,
    nextAttemptAt: 0,
  };
  if (isSave && incoming.payload !== undefined) appended.payload = incoming.payload;
  next.push(appended);

  const dropped: OfflineQueueEntry[] = [];
  while (next.length > OFFLINE_QUEUE_MAX_ENTRIES) {
    const oldest = next.shift();
    if (oldest) dropped.push(oldest);
  }
  return { queue: next, dropped };
}

export function removeOfflineOp(
  queue: readonly OfflineQueueEntry[],
  id: string,
): OfflineQueueEntry[] {
  return queue.filter((entry) => entry.id !== id);
}

export function offlineRetryDelayMs(attempts: number): number {
  const n = Number.isFinite(attempts) && attempts > 0 ? Math.floor(attempts) : 1;
  return Math.min(OFFLINE_RETRY_MAX_MS, OFFLINE_RETRY_BASE_MS * 2 ** (n - 1));
}

export function truncateOfflineError(error: unknown): string {
  let message: string;
  if (error instanceof Error) {
    message = error.message || error.name || 'Error';
  } else if (typeof error === 'string') {
    message = error;
  } else if (error && typeof error === 'object' && typeof (error as { message?: unknown }).message === 'string') {
    message = (error as { message: string }).message;
  } else {
    message = 'Unknown error';
  }
  const clean = message.replace(/\s+/g, ' ').trim() || 'Unknown error';
  if (clean.length <= OFFLINE_ERROR_MAX_LENGTH) return clean;
  return `${clean.slice(0, OFFLINE_ERROR_MAX_LENGTH - 1)}…`;
}

export function markOfflineOpFailed(
  queue: readonly OfflineQueueEntry[],
  id: string,
  error: unknown,
  now: number = Date.now(),
): OfflineQueueEntry[] {
  return queue.map((entry) => {
    if (entry.id !== id) return { ...entry };
    const attempts = entry.attempts + 1;
    return {
      ...entry,
      attempts,
      nextAttemptAt: now + offlineRetryDelayMs(attempts),
      lastError: truncateOfflineError(error),
    };
  });
}

export function resetOfflineBackoff(queue: readonly OfflineQueueEntry[]): OfflineQueueEntry[] {
  return queue.map((entry) => {
    const { lastError: _lastError, ...rest } = entry;
    return { ...rest, attempts: 0, nextAttemptAt: 0 };
  });
}

export function readyOfflineOps(
  queue: readonly OfflineQueueEntry[],
  now: number = Date.now(),
): OfflineQueueEntry[] {
  return queue.filter((entry) => entry.nextAttemptAt <= now);
}

export function serializeOfflineQueue(queue: readonly OfflineQueueEntry[]): string {
  return JSON.stringify({ version: OFFLINE_QUEUE_VERSION, entries: queue });
}

function finiteOr(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function normalizeOfflineEntry(item: unknown): OfflineQueueEntry | null {
  if (!item || typeof item !== 'object' || Array.isArray(item)) return null;
  const rec = item as Record<string, unknown>;
  if (!isOfflineOpKind(rec.kind)) return null;
  if (typeof rec.entityId !== 'string' || rec.entityId.trim().length === 0) return null;

  const isSave = isOfflineSaveKind(rec.kind);
  if (isSave) {
    if (!rec.payload || typeof rec.payload !== 'object' || Array.isArray(rec.payload)) return null;
  }

  const queuedAt = finiteOr(rec.queuedAt, 0);
  const updatedAt = finiteOr(rec.updatedAt, queuedAt);
  const attempts = Math.max(0, Math.floor(finiteOr(rec.attempts, 0)));
  const nextAttemptAt = Math.max(0, finiteOr(rec.nextAttemptAt, 0));

  const entry: OfflineQueueEntry = {
    id: offlineOpKey(rec.kind, rec.entityId),
    kind: rec.kind,
    entityId: rec.entityId,
    queuedAt,
    updatedAt,
    attempts,
    nextAttemptAt,
  };
  if (isSave) entry.payload = rec.payload;
  if (typeof rec.lastError === 'string' && rec.lastError.length > 0) {
    entry.lastError = truncateOfflineError(rec.lastError);
  }
  return entry;
}

/**
 * Tolerantni parser: nevalidan JSON / pogrešna verzija / nevalidne stavke se
 * odbacuju. Duplikati po kanonskom id-u se koalesciraju (kasnija stavka pobeđuje),
 * a rezultat se seče na poslednjih `OFFLINE_QUEUE_MAX_ENTRIES`.
 */
export function parseOfflineQueue(raw: string | null | undefined): OfflineQueueEntry[] {
  if (typeof raw !== 'string' || raw.length === 0) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!parsed || typeof parsed !== 'object') return [];

  let list: unknown[];
  if (Array.isArray(parsed)) {
    list = parsed;
  } else {
    const envelope = parsed as Record<string, unknown>;
    if (envelope.version !== OFFLINE_QUEUE_VERSION) return [];
    if (!Array.isArray(envelope.entries)) return [];
    list = envelope.entries;
  }

  const out: OfflineQueueEntry[] = [];
  const indexById = new Map<string, number>();
  for (const item of list) {
    const entry = normalizeOfflineEntry(item);
    if (!entry) continue;
    const existingIndex = indexById.get(entry.id);
    if (existingIndex !== undefined) {
      out[existingIndex] = entry;
    } else {
      indexById.set(entry.id, out.length);
      out.push(entry);
    }
  }
  if (out.length > OFFLINE_QUEUE_MAX_ENTRIES) {
    return out.slice(out.length - OFFLINE_QUEUE_MAX_ENTRIES);
  }
  return out;
}
