/**
 * DoIT — Features/Notifications: native podsetnici (Faza 3, tačka 1).
 *
 * Hook živi u App-u (unutar HouseProvider-a):
 *  - na svaku promenu zadataka / kuće (debounce 1.2s) izračuna željeni raspored
 *    (`buildNativeReminders`) i uskladi ga sa Capacitor Local Notifications,
 *  - na prvom pokretanju traži permission (jednom; dalje Settings preuzima),
 *  - tap na notifikaciju otvara zadatak (edit modal) ili Kuću.
 *
 * Na web-u je potpuni no-op (`isNativeRemindersSupported()` je false).
 */
import { useCallback, useEffect, useRef } from 'react';
import type { Task } from '../../types';
import { useHouse } from '../../house/store';
import { buildNativeReminders } from './nativeSchedule';
import {
  NATIVE_REMINDERS_EVENT,
  getNativeReminderPermission,
  isNativeRemindersEnabled,
  isNativeRemindersSupported,
  onNativeNotificationTap,
  requestNativeReminderPermission,
  syncNativeReminders,
  wasNativePermissionAsked,
} from '../../utils/nativeNotifications';

const SYNC_DEBOUNCE_MS = 1200;

export interface UseNativeRemindersOptions {
  tasks: Task[];
  onOpenTask: (taskId: string) => void;
  onOpenHouse: () => void;
}

export function useNativeReminders({ tasks, onOpenTask, onOpenHouse }: UseNativeRemindersOptions): void {
  const { s, me } = useHouse();
  const supported = isNativeRemindersSupported();

  const tasksRef = useRef(tasks);
  tasksRef.current = tasks;
  const houseRef = useRef(s);
  houseRef.current = s;
  const memberRef = useRef(me.id);
  memberRef.current = me.id;
  const callbacksRef = useRef({ onOpenTask, onOpenHouse });
  callbacksRef.current = { onOpenTask, onOpenHouse };

  const timerRef = useRef<number | null>(null);
  const runningRef = useRef(false);
  const dirtyRef = useRef(false);
  const syncRef = useRef<() => Promise<void>>(async () => {});
  const scheduleRef = useRef<() => void>(() => {});

  const runSync = useCallback(async () => {
    if (!supported) return;
    if (runningRef.current) {
      dirtyRef.current = true;
      return;
    }
    runningRef.current = true;
    try {
      if (!isNativeRemindersEnabled()) {
        // sync sa praznom listom = otkaži sve pending
        await syncNativeReminders([]);
        return;
      }
      const permission = await getNativeReminderPermission();
      if (permission === 'prompt' && !wasNativePermissionAsked()) {
        await requestNativeReminderPermission();
      }
      const desired = buildNativeReminders({
        tasks: tasksRef.current,
        house: houseRef.current,
        now: new Date(),
        memberId: memberRef.current,
      });
      await syncNativeReminders(desired);
    } finally {
      runningRef.current = false;
      if (dirtyRef.current) {
        dirtyRef.current = false;
        scheduleRef.current();
      }
    }
  }, [supported]);

  const scheduleSync = useCallback(() => {
    if (!supported) return;
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      void syncRef.current();
    }, SYNC_DEBOUNCE_MS);
  }, [supported]);

  scheduleRef.current = scheduleSync;
  syncRef.current = runSync;

  // Prvi sync + tap listener + reakcija na Settings toggle / resume.
  useEffect(() => {
    if (!supported) return;
    void runSync();
    const offTap = onNativeNotificationTap((extra) => {
      if (extra.kind === 'task' && extra.taskId) {
        callbacksRef.current.onOpenTask(extra.taskId);
      } else if (extra.kind === 'house') {
        callbacksRef.current.onOpenHouse();
      }
    });
    const onRemindersChanged = () => scheduleRef.current();
    const onVisible = () => {
      if (document.visibilityState === 'visible') scheduleRef.current();
    };
    window.addEventListener(NATIVE_REMINDERS_EVENT, onRemindersChanged);
    window.addEventListener('online', onRemindersChanged);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      offTap();
      window.removeEventListener(NATIVE_REMINDERS_EVENT, onRemindersChanged);
      window.removeEventListener('online', onRemindersChanged);
      document.removeEventListener('visibilitychange', onVisible);
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [supported, runSync]);

  // Promena podataka → debounced re-sync.
  useEffect(() => {
    if (!supported) return;
    scheduleSync();
  }, [supported, tasks, s, me.id, scheduleSync]);
}
