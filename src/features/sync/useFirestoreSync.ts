/**
 * DoIT — Features/Sync (hook)
 *
 * Firestore sync sloj izdvojen iz App.tsx:
 *  - real-time subscriptions: tasks / fitness / groups (sa pending writes/delete overlay)
 *  - one-shot non-critical fetch (categories, notifications, profile) + 5-min refresh
 *  - group tasks subscriptions
 *  - one-time migracije lokalnih podataka u Firestore (tasks, fitness)
 *  - polling fallback za tasks (5s inicijalno, pa 5 min)
 *  - localStorage offline cache efekti (tasks, categories, email, profil, fitness)
 */
import { useEffect, useRef } from 'react';
import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import type {
  AppNotification,
  AuthUser,
  Category,
  FitnessEntry,
  Group,
  GroupTask,
  Task,
  UserProfile,
} from '../../types';
import type { User } from 'firebase/auth';
import { storage } from '../../utils/storage';
import { loadFitnessEntries, saveFitnessEntries } from '../../core/localData';
import {
  subscribeToUserTasks,
  subscribeToUserFitness,
  subscribeToUserGroups,
  subscribeToGroupTasks,
  fetchUserTasks,
  fetchUserCategories,
  fetchUserNotifications,
  fetchUserProfile,
} from '../../firebase';
import type { OfflineQueueController } from './useOfflineQueue';

export interface UseFirestoreSyncOptions {
  authReady: boolean;
  currentUser: AuthUser | User | null;
  tasks: Task[];
  setTasks: Dispatch<SetStateAction<Task[]>>;
  categories: Category[];
  setCategories: Dispatch<SetStateAction<Category[]>>;
  userEmail: string;
  userProfile: UserProfile;
  setUserProfile: Dispatch<SetStateAction<UserProfile>>;
  fitnessEntries: FitnessEntry[];
  setFitnessEntries: Dispatch<SetStateAction<FitnessEntry[]>>;
  userGroups: Group[];
  setUserGroups: Dispatch<SetStateAction<Group[]>>;
  setAllGroupTasks: Dispatch<SetStateAction<GroupTask[]>>;
  setLastSyncTime: (iso: string) => void;
  hydrateAppNotifications: (notifs: AppNotification[]) => void;
  pendingWritesRef: MutableRefObject<Map<string, Task>>;
  pendingDeletesRef: MutableRefObject<Set<string>>;
  pendingFitnessWritesRef: MutableRefObject<Map<string, FitnessEntry>>;
  pendingFitnessDeletesRef: MutableRefObject<Set<string>>;
  /** Offline-first red za upise (profil, migracije). */
  offlineQueue: OfflineQueueController;
}

export function useFirestoreSync({
  authReady,
  currentUser,
  tasks,
  setTasks,
  categories,
  setCategories,
  userEmail,
  userProfile,
  setUserProfile,
  fitnessEntries,
  setFitnessEntries,
  userGroups,
  setUserGroups,
  setAllGroupTasks,
  setLastSyncTime,
  hydrateAppNotifications,
  pendingWritesRef,
  pendingDeletesRef,
  pendingFitnessWritesRef,
  pendingFitnessDeletesRef,
  offlineQueue,
}: UseFirestoreSyncOptions) {
  // Fitness se čuva u IndexedDB (core/localData); save efekat čeka hidrataciju
  // da prazan početni state ne prepiše postojeće unose.
  const fitnessHydratedRef = useRef(false);

  // Real-time Firestore Sync for Authenticated User (Disabled in Guest & Local Mode)
  useEffect(() => {
    if (!authReady) return;
    if (!currentUser) {
      setTasks([]);
      return;
    }

    const isGuest = (currentUser as AuthUser).isGuest ?? false;
    const isLocal = (currentUser as AuthUser).isLocal ?? false;
    let cancelled = false;
    fitnessHydratedRef.current = false;

    // In Guest Mode or Local Mode, load only from local storage
    if (isGuest || isLocal) {
      const userTasks = storage.getTasks(currentUser.uid);
      setTasks(userTasks);
      loadFitnessEntries(currentUser.uid).then((entries) => {
        if (cancelled) return;
        fitnessHydratedRef.current = true;
        setFitnessEntries(entries);
      });
      return () => { cancelled = true; };
    }

    // Authenticated User: first load cached tasks/fitness for this user
    const cached = storage.getTasks(currentUser.uid);
    if (cached && cached.length > 0) {
      setTasks(cached);
    }
    loadFitnessEntries(currentUser.uid).then((entries) => {
      if (cancelled) return;
      fitnessHydratedRef.current = true;
      if (entries.length > 0) {
        setFitnessEntries(prev => (prev.length > 0 ? prev : entries));
      }
    });

    const unsubscribeTasks = subscribeToUserTasks(
      currentUser.uid,
      (userTasks) => {
        setTasks(prev => {
          const pending = pendingWritesRef.current;
          const deletes = pendingDeletesRef.current;
          if (pending.size === 0 && deletes.size === 0) {
            // No pending writes — use Firestore data directly
            // But also include any local-only tasks (created while offline)
            const firestoreIds = new Set(userTasks.map(t => t.id));
            const localOnly = prev.filter(t => !firestoreIds.has(t.id));
            const merged = [...userTasks, ...localOnly];
            storage.saveTasks(merged, currentUser.uid);
            setLastSyncTime(new Date().toISOString());
            return merged;
          }
          // Start with Firestore data, excluding any pending deletes
          const firestoreMap = new Map(userTasks.filter(t => !deletes.has(t.id)).map(t => [t.id, t]));
          // Overlay pending writes (new + edited tasks)
          for (const [id, localTask] of pending) {
            firestoreMap.set(id, localTask);
          }
          const merged = Array.from(firestoreMap.values());
          storage.saveTasks(merged, currentUser.uid);
          setLastSyncTime(new Date().toISOString());
          return merged;
        });
      },
      (err) => {
        console.warn('Firestore user tasks subscription note:', err);
      }
    );

    // Real-time fitness subscription (same pattern as tasks)
    const unsubscribeFitness = subscribeToUserFitness(
      currentUser.uid,
      (userFitness) => {
        setFitnessEntries(prev => {
          const pending = pendingFitnessWritesRef.current;
          const deletes = pendingFitnessDeletesRef.current;
          if (pending.size === 0 && deletes.size === 0) {
            const firestoreIds = new Set(userFitness.map(e => e.id));
            const localOnly = prev.filter(e => !firestoreIds.has(e.id));
            const merged = [...userFitness, ...localOnly];
            void saveFitnessEntries(merged, currentUser.uid);
            return merged;
          }
          const firestoreMap = new Map(userFitness.filter(e => !deletes.has(e.id)).map(e => [e.id, e]));
          for (const [id, localEntry] of pending) {
            firestoreMap.set(id, localEntry);
          }
          const merged = Array.from(firestoreMap.values());
          void saveFitnessEntries(merged, currentUser.uid);
          return merged;
        });
      }
    );

    // One-shot fetch for non-critical data (saves Firestore quota)
    const loadNonCritical = async () => {
      const [cats, notifs, profile] = await Promise.all([
        fetchUserCategories(currentUser!.uid),
        fetchUserNotifications(currentUser!.uid),
        fetchUserProfile(currentUser!.uid),
      ]);
      if (cats.length > 0) setCategories(cats);
      if (notifs.length > 0) hydrateAppNotifications(notifs);
      if (profile) {
        setUserProfile(prev => {
          const merged = { ...prev, ...profile };
          if (profile.fitnessStats?.muscleRanks && Object.keys(profile.fitnessStats.muscleRanks).length > 0) {
            merged.fitnessStats = { ...prev.fitnessStats, ...profile.fitnessStats };
          }
          return merged;
        });
      }
    };

    loadNonCritical().catch(console.error);

    // Refresh non-critical data every 5 minutes
    const nonCriticalInterval = setInterval(loadNonCritical, 300000);

    // Subscribe to user groups
    const unsubscribeGroups = subscribeToUserGroups(currentUser.uid, setUserGroups);

    return () => {
      cancelled = true;
      unsubscribeTasks();
      unsubscribeFitness();
      unsubscribeGroups();
      clearInterval(nonCriticalInterval);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady, currentUser?.uid]);

  // Subscribe to group tasks for all user's groups
  useEffect(() => {
    if (!userGroups.length) {
      setAllGroupTasks([]);
      return;
    }
    const unsubscribers: (() => void)[] = [];
    for (const group of userGroups) {
      const unsub = subscribeToGroupTasks(group.id, (groupTasks) => {
        setAllGroupTasks(prev => {
          const others = prev.filter(t => t.groupId !== group.id);
          return [...others, ...groupTasks];
        });
      });
      if (typeof unsub === 'function') unsubscribers.push(unsub);
    }
    return () => { unsubscribers.forEach(u => u()); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userGroups.map(g => g.id).join(',')]);

  // One-time migration: push local fitness data to Firestore on first login
  useEffect(() => {
    if (!authReady || !currentUser?.uid || (currentUser as AuthUser).isGuest || (currentUser as AuthUser).isLocal) return;
    const migratedKey = `doit_fitness_migrated_${currentUser.uid}`;
    if (localStorage.getItem(migratedKey)) return;

    // Check if we have local data to migrate (guest/unscoped fitness iz IDB-a)
    const localProfile = JSON.parse(localStorage.getItem('doit_user_profile') || 'null');
    const uid = currentUser.uid;
    let cancelled = false;

    const migrate = (localEntries: FitnessEntry[]) => {
      if (cancelled) return;
      if (localEntries.length > 0 || (localProfile && localProfile.fitnessStats?.xp > 0)) {
        // Push local entries to Firestore through the offline queue
        localEntries.forEach((entry: FitnessEntry) => {
          offlineQueue.saveFitness(uid, entry);
        });
        // Push profile to Firestore
        if (localProfile && typeof localProfile === 'object') {
          offlineQueue.saveProfile(uid, localProfile);
        }
      }
      localStorage.setItem(migratedKey, '1');
    };

    loadFitnessEntries(null).then(migrate).catch(() => migrate([]));
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady, currentUser?.uid]);

  // One-time migration: push local tasks to Firestore on first login
  useEffect(() => {
    if (!authReady || !currentUser || (currentUser as AuthUser).isGuest || (currentUser as AuthUser).isLocal) return;
    const migratedKey = `doit_tasks_migrated_${currentUser.uid}`;
    if (localStorage.getItem(migratedKey)) return;

    const localTasks = storage.getTasks(currentUser.uid);
    if (localTasks.length > 0) {
      console.log('[Migration] Pushing', localTasks.length, 'local tasks to Firestore');
      localTasks.forEach((task) => {
        offlineQueue.saveTask(currentUser!.uid, task);
      });
    }
    localStorage.setItem(migratedKey, '1');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady, currentUser?.uid]);

  // Polling fallback: fetch tasks from Firestore every 15s as backup for onSnapshot
  useEffect(() => {
    if (!authReady || !currentUser?.uid || (currentUser as AuthUser).isGuest || (currentUser as AuthUser).isLocal) return;

    const poll = async () => {
      try {
        const firestoreTasks = await fetchUserTasks(currentUser!.uid);
        if (firestoreTasks.length === 0) return; // Don't overwrite local data with empty

        setTasks(prev => {
          const pending = pendingWritesRef.current;
          const deletes = pendingDeletesRef.current;
          const firestoreIds = new Set(firestoreTasks.map(t => t.id));
          const localOnly = prev.filter(t => !firestoreIds.has(t.id) && !deletes.has(t.id));
          const firestoreMap = new Map(firestoreTasks.filter(t => !deletes.has(t.id)).map(t => [t.id, t]));
          // Overlay pending writes (unconfirmed local changes)
          for (const [id, localTask] of pending) {
            firestoreMap.set(id, localTask);
          }
          const merged = [...firestoreMap.values(), ...localOnly];
          // Only update if something actually changed
          if (merged.length !== prev.length || merged.some((t, i) => t.id !== prev[i]?.id)) {
            storage.saveTasks(merged, currentUser!.uid);
            return merged;
          }
          return prev;
        });
      } catch (err) {
        console.warn('[Polling] Failed:', err);
      }
    };

    // Initial poll after 5 seconds
    const initialTimeout = setTimeout(poll, 5000);
    // Then every 5 minutes (reduced from 60s to save Firestore quota)
    const interval = setInterval(poll, 300000);
    return () => {
      clearTimeout(initialTimeout);
      clearInterval(interval);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady, currentUser?.uid]);

  // Sync to localStorage as offline cache for current user / guest
  useEffect(() => {
    if (currentUser?.uid) {
      storage.saveTasks(tasks, currentUser.uid);
    }
    setLastSyncTime(new Date().toISOString());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tasks, currentUser?.uid]);

  useEffect(() => {
    storage.saveCategories(categories);
  }, [categories]);

  useEffect(() => {
    storage.saveUserEmail(userEmail);
  }, [userEmail]);

  // Fitness persistence — localStorage + Firestore (through the offline queue)
  useEffect(() => {
    localStorage.setItem('doit_user_profile', JSON.stringify(userProfile));
    if (currentUser?.uid && !(currentUser as AuthUser).isGuest && !(currentUser as AuthUser).isLocal) {
      offlineQueue.saveProfile(currentUser.uid, userProfile);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userProfile, currentUser?.uid]);

  useEffect(() => {
    if (!fitnessHydratedRef.current) return;
    void saveFitnessEntries(fitnessEntries, currentUser?.uid);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitnessEntries, currentUser?.uid]);
}
