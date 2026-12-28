/**
 * DoIT — Features/Sync (offline queue hook)
 *
 * Offline-first red za Firestore upise (Faza 3 / 4):
 *  - svaki task/fitness/profil upis ide kroz red (koalescencija po entitetu)
 *  - red se persistuje u localStorage po uid-u i preživljava reload/logout
 *  - optimistični pending refs ostaju za Firestore subscription overlay
 *  - single-flight FIFO drain: preskače stavke u backoff-u, staje na prvoj
 *    grešci i markira je (exponential backoff do 60s), briše stavku na uspeh
 *  - trigger-i: enqueue, online prelaz (reset backoff-a), 15s interval,
 *    visibilitychange/focus, uid promena (rehydrate), `data:cleared` (reset)
 *  - gost / lokalni korisnik se ne queue-uje
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { MutableRefObject } from 'react';
import type { AuthUser, FitnessEntry, Task, UserProfile } from '../../types';
import type { User } from 'firebase/auth';
import {
  deleteUserFitnessEntryFromFirestore,
  deleteUserTaskFromFirestore,
  saveFitnessEntryToFirestore,
  saveUserProfileToFirestore,
  saveUserTaskToFirestore,
} from '../../firebase';
import { eventBus } from '../../core/eventBus';
import {
  OFFLINE_QUEUE_MAX_ENTRIES,
  createOfflineOp,
  enqueueOfflineOp,
  markOfflineOpFailed,
  offlineQueueStorageKey,
  parseOfflineQueue,
  readyOfflineOps,
  removeOfflineOp,
  resetOfflineBackoff,
  serializeOfflineQueue,
  type OfflineOpKind,
  type OfflineQueueEntry,
} from './offlineQueue';

type CloudUser = AuthUser | User;

export interface UseOfflineQueueOptions {
  currentUser: CloudUser | null;
  isOnline: boolean;
  pendingWritesRef: MutableRefObject<Map<string, Task>>;
  pendingDeletesRef: MutableRefObject<Set<string>>;
  pendingFitnessWritesRef: MutableRefObject<Map<string, FitnessEntry>>;
  pendingFitnessDeletesRef: MutableRefObject<Set<string>>;
  /** Poziva se sa brojem uspešno sinhronizovanih stavki u jednom drain-u. */
  onFlushed?: (syncedCount: number) => void;
}

export interface OfflineQueueController {
  saveTask: (uid: string, task: Task) => void;
  deleteTask: (uid: string, taskId: string) => void;
  saveFitness: (uid: string, entry: FitnessEntry) => void;
  deleteFitness: (uid: string, entryId: string) => void;
  saveProfile: (uid: string, profile: UserProfile) => void;
  flush: () => Promise<void>;
  pendingCount: number;
}

const FLUSH_INTERVAL_MS = 15000;

function isCloudUser(user: CloudUser | null): user is CloudUser {
  return !!user && !(user as AuthUser).isGuest && !(user as AuthUser).isLocal;
}

async function executeRemoteOp(uid: string, op: OfflineQueueEntry): Promise<void> {
  switch (op.kind) {
    case 'task_save':
      await saveUserTaskToFirestore(uid, op.payload as Task);
      break;
    case 'task_delete':
      await deleteUserTaskFromFirestore(uid, op.entityId);
      break;
    case 'fitness_save':
      await saveFitnessEntryToFirestore(uid, op.payload as FitnessEntry);
      break;
    case 'fitness_delete':
      await deleteUserFitnessEntryFromFirestore(uid, op.entityId);
      break;
    case 'profile_save':
      await saveUserProfileToFirestore(uid, op.payload as UserProfile);
      break;
  }
}

export function useOfflineQueue({
  currentUser,
  isOnline,
  pendingWritesRef,
  pendingDeletesRef,
  pendingFitnessWritesRef,
  pendingFitnessDeletesRef,
  onFlushed,
}: UseOfflineQueueOptions): OfflineQueueController {
  const [pendingCount, setPendingCount] = useState(0);
  const queueRef = useRef<OfflineQueueEntry[]>([]);
  const uidRef = useRef<string | null>(null);
  const isOnlineRef = useRef(isOnline);
  const currentUserRef = useRef<CloudUser | null>(currentUser);
  const onFlushedRef = useRef(onFlushed);
  const drainPromiseRef = useRef<Promise<void> | null>(null);

  isOnlineRef.current = isOnline;
  currentUserRef.current = currentUser;
  onFlushedRef.current = onFlushed;

  const persist = useCallback((uid: string, entries: OfflineQueueEntry[]) => {
    try {
      const key = offlineQueueStorageKey(uid);
      if (entries.length === 0) {
        localStorage.removeItem(key);
      } else {
        localStorage.setItem(key, serializeOfflineQueue(entries));
      }
    } catch {
      // Storage nedostupan / pun — red ostaje u memoriji i pokušava ponovo.
    }
  }, []);

  const clearPendingForEntry = useCallback((entry: OfflineQueueEntry) => {
    switch (entry.kind) {
      case 'task_save':
        if (pendingWritesRef.current.get(entry.entityId) === entry.payload) {
          pendingWritesRef.current.delete(entry.entityId);
        }
        break;
      case 'task_delete':
        pendingWritesRef.current.delete(entry.entityId);
        pendingDeletesRef.current.delete(entry.entityId);
        break;
      case 'fitness_save':
        if (pendingFitnessWritesRef.current.get(entry.entityId) === entry.payload) {
          pendingFitnessWritesRef.current.delete(entry.entityId);
        }
        break;
      case 'fitness_delete':
        pendingFitnessWritesRef.current.delete(entry.entityId);
        pendingFitnessDeletesRef.current.delete(entry.entityId);
        break;
      case 'profile_save':
        break;
    }
  }, [pendingWritesRef, pendingDeletesRef, pendingFitnessWritesRef, pendingFitnessDeletesRef]);

  const restorePendingForEntry = useCallback((entry: OfflineQueueEntry) => {
    switch (entry.kind) {
      case 'task_save':
        pendingWritesRef.current.set(entry.entityId, entry.payload as Task);
        pendingDeletesRef.current.delete(entry.entityId);
        break;
      case 'task_delete':
        pendingWritesRef.current.delete(entry.entityId);
        pendingDeletesRef.current.add(entry.entityId);
        break;
      case 'fitness_save':
        pendingFitnessWritesRef.current.set(entry.entityId, entry.payload as FitnessEntry);
        pendingFitnessDeletesRef.current.delete(entry.entityId);
        break;
      case 'fitness_delete':
        pendingFitnessWritesRef.current.delete(entry.entityId);
        pendingFitnessDeletesRef.current.add(entry.entityId);
        break;
      case 'profile_save':
        break;
    }
  }, [pendingWritesRef, pendingDeletesRef, pendingFitnessWritesRef, pendingFitnessDeletesRef]);

  const hydrate = useCallback((uid: string): OfflineQueueEntry[] => {
    let entries: OfflineQueueEntry[] = [];
    try {
      entries = parseOfflineQueue(localStorage.getItem(offlineQueueStorageKey(uid)));
    } catch {
      entries = [];
    }
    queueRef.current = entries;
    setPendingCount(entries.length);
    for (const entry of entries) restorePendingForEntry(entry);
    return entries;
  }, [restorePendingForEntry]);

  const resetBackoffIfNeeded = useCallback((uid: string) => {
    const current = queueRef.current;
    if (!current.some((entry) => entry.attempts > 0 || entry.nextAttemptAt > 0 || !!entry.lastError)) return;
    const reset = resetOfflineBackoff(current);
    queueRef.current = reset;
    setPendingCount(reset.length);
    persist(uid, reset);
  }, [persist]);

  const drain = useCallback((): Promise<void> => {
    if (drainPromiseRef.current) return drainPromiseRef.current;

    let failed = false;
    const run = (async (): Promise<void> => {
      let flushed = 0;
      let iterations = 0;
      while (iterations < OFFLINE_QUEUE_MAX_ENTRIES) {
        iterations += 1;
        const uid = uidRef.current;
        const user = currentUserRef.current;
        if (!uid || !isCloudUser(user) || user.uid !== uid) break;
        if (!isOnlineRef.current) break;

        const ready = readyOfflineOps(queueRef.current, Date.now());
        if (ready.length === 0) break;
        const op = ready[0];

        try {
          await executeRemoteOp(uid, op);
        } catch (err) {
          if (uidRef.current === uid) {
            const marked = markOfflineOpFailed(queueRef.current, op.id, err, Date.now());
            queueRef.current = marked;
            setPendingCount(marked.length);
            persist(uid, marked);
          }
          failed = true;
          break;
        }

        if (uidRef.current !== uid) break;

        const current = queueRef.current.find((entry) => entry.id === op.id);
        if (current === op) {
          const next = removeOfflineOp(queueRef.current, op.id);
          queueRef.current = next;
          setPendingCount(next.length);
          clearPendingForEntry(op);
          persist(uid, next);
          flushed += 1;
        }
        // Ako je stavka u međuvremenu zamenjena novijim opom (superseded),
        // novi op ostaje u redu i bira se u sledećoj iteraciji.
      }
      if (flushed > 0) {
        try {
          onFlushedRef.current?.(flushed);
        } catch {
          // Notifikacija ne sme da obori drain.
        }
      }
    })();

    const wrapped: Promise<void> = run.finally(() => {
      if (drainPromiseRef.current === wrapped) drainPromiseRef.current = null;
    });
    drainPromiseRef.current = wrapped;

    wrapped.then(
      () => {
        if (
          !failed &&
          uidRef.current &&
          isOnlineRef.current &&
          drainPromiseRef.current === null &&
          readyOfflineOps(queueRef.current, Date.now()).length > 0
        ) {
          // Novi op je stigao tačno na kraju prethodnog drain-a — pokreni novi.
          void drain();
        }
      },
      () => undefined,
    );

    return wrapped;
  }, [clearPendingForEntry, persist]);

  const flush = useCallback(async (): Promise<void> => {
    if (!uidRef.current || !isOnlineRef.current) return;
    await drain();
  }, [drain]);

  const enqueue = useCallback((kind: OfflineOpKind, entityId: string, payload?: unknown) => {
    const user = currentUserRef.current;
    if (!isCloudUser(user)) return;
    const uid = user.uid;
    if (uidRef.current !== uid) {
      uidRef.current = uid;
      hydrate(uid);
    }

    const op = createOfflineOp(kind, entityId, payload);
    restorePendingForEntry(op);
    const { queue, dropped } = enqueueOfflineOp(queueRef.current, op);
    for (const droppedEntry of dropped) {
      if (!queue.some((entry) => entry.id === droppedEntry.id)) {
        clearPendingForEntry(droppedEntry);
      }
    }
    queueRef.current = queue;
    setPendingCount(queue.length);
    persist(uid, queue);
    if (isOnlineRef.current) void drain();
  }, [clearPendingForEntry, drain, hydrate, persist, restorePendingForEntry]);

  const submit = useCallback((uid: string, kind: OfflineOpKind, entityId: string, payload?: unknown) => {
    const user = currentUserRef.current;
    if (!isCloudUser(user) || user.uid !== uid) return;
    enqueue(kind, entityId, payload);
  }, [enqueue]);

  const saveTask = useCallback((uid: string, task: Task) => {
    submit(uid, 'task_save', task.id, task);
  }, [submit]);

  const deleteTask = useCallback((uid: string, taskId: string) => {
    submit(uid, 'task_delete', taskId);
  }, [submit]);

  const saveFitness = useCallback((uid: string, entry: FitnessEntry) => {
    submit(uid, 'fitness_save', entry.id, entry);
  }, [submit]);

  const deleteFitness = useCallback((uid: string, entryId: string) => {
    submit(uid, 'fitness_delete', entryId);
  }, [submit]);

  const saveProfile = useCallback((uid: string, profile: UserProfile) => {
    submit(uid, 'profile_save', uid, profile);
  }, [submit]);

  // UID promena: reset pending refs + rehydrate reda iz localStorage-a.
  useEffect(() => {
    const cloud = isCloudUser(currentUser);
    const uid = cloud ? currentUser.uid : null;

    pendingWritesRef.current.clear();
    pendingDeletesRef.current.clear();
    pendingFitnessWritesRef.current.clear();
    pendingFitnessDeletesRef.current.clear();

    uidRef.current = uid;
    if (!uid) {
      queueRef.current = [];
      setPendingCount(0);
      return;
    }

    const entries = hydrate(uid);
    if (isOnlineRef.current && entries.length > 0) {
      resetBackoffIfNeeded(uid);
      void drain();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser?.uid]);

  // Online prelaz: reset backoff-a i odmah drain.
  useEffect(() => {
    isOnlineRef.current = isOnline;
    if (!isOnline) return;
    const uid = uidRef.current;
    if (!uid) return;
    resetBackoffIfNeeded(uid);
    void drain();
  }, [isOnline, drain, resetBackoffIfNeeded]);

  // Periodični retry + povratak u fokus / vidljiv tab.
  useEffect(() => {
    const trigger = () => {
      if (!uidRef.current || !isOnlineRef.current) return;
      void drain();
    };
    const interval = setInterval(trigger, FLUSH_INTERVAL_MS);
    const onVisibility = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') trigger();
    };
    if (typeof window !== 'undefined') window.addEventListener('focus', trigger);
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisibility);
    return () => {
      clearInterval(interval);
      if (typeof window !== 'undefined') window.removeEventListener('focus', trigger);
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [drain]);

  // Settings → Clear Data: obriši red i pending refs.
  useEffect(() => {
    const off = eventBus.on('data:cleared', () => {
      const uid = uidRef.current;
      queueRef.current = [];
      setPendingCount(0);
      if (uid) {
        try {
          localStorage.removeItem(offlineQueueStorageKey(uid));
        } catch {
          // ignore
        }
      }
      pendingWritesRef.current.clear();
      pendingDeletesRef.current.clear();
      pendingFitnessWritesRef.current.clear();
      pendingFitnessDeletesRef.current.clear();
    });
    return () => off();
  }, [pendingWritesRef, pendingDeletesRef, pendingFitnessWritesRef, pendingFitnessDeletesRef]);

  return {
    saveTask,
    deleteTask,
    saveFitness,
    deleteFitness,
    saveProfile,
    flush,
    pendingCount,
  };
}
