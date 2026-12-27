/**
 * DoIT — Features/Widget: App-level sync ka Android home screen widgetu (Faza 3, tačka 2).
 *
 * Hook živi u App-u (unutar HouseProvider-a):
 *  - na svaku promenu `tasks` / kuće (debounce 700ms) gradi `WidgetSnapshot` i
 *    šalje ga native plugin-u (`DoitWidget.update`),
 *  - na mount / povratak u foreground / fokus / online / 2s poll dok je vidljiv:
 *    preuzima pending akcije iz widgeta (`toggle_shopping` → `toggleInShopping`,
 *    `open_task` → `onOpenTask`).
 *
 * Na web-u je potpuni no-op (`isNativeWidgetSupported()` je false).
 */
import { useCallback, useEffect, useRef } from 'react';
import type { Task } from '../../types';
import { useHouse } from '../../house/store';
import { buildWidgetSnapshot, type WidgetAction } from './widgetData';
import {
  consumeNativeWidgetActions,
  isNativeWidgetSupported,
  onNativeWidgetAction,
  syncNativeWidget,
} from '../../utils/nativeWidget';

const SYNC_DEBOUNCE_MS = 700;
const ACTION_POLL_MS = 2000;

export interface UseNativeWidgetOptions {
  tasks: Task[];
  onOpenTask: (taskId: string) => void;
}

export function useNativeWidget({ tasks, onOpenTask }: UseNativeWidgetOptions): void {
  const { s, toggleInShopping } = useHouse();
  const supported = isNativeWidgetSupported();

  const tasksRef = useRef(tasks);
  tasksRef.current = tasks;
  const houseRef = useRef(s);
  houseRef.current = s;
  const toggleRef = useRef(toggleInShopping);
  toggleRef.current = toggleInShopping;
  const openTaskRef = useRef(onOpenTask);
  openTaskRef.current = onOpenTask;

  const applyActions = useCallback((actions: WidgetAction[]) => {
    for (const action of actions) {
      if (action.type === 'toggle_shopping') {
        toggleRef.current();
      } else if (action.type === 'open_task') {
        openTaskRef.current(action.taskId);
      }
    }
  }, []);

  const drainActions = useCallback(async () => {
    if (!supported) return;
    const actions = await consumeNativeWidgetActions();
    if (actions.length > 0) applyActions(actions);
  }, [supported, applyActions]);

  const syncNow = useCallback(async () => {
    if (!supported) return;
    const snapshot = buildWidgetSnapshot({
      tasks: tasksRef.current,
      house: houseRef.current,
      now: new Date(),
    });
    await syncNativeWidget(snapshot);
  }, [supported]);

  const timerRef = useRef<number | null>(null);
  const syncRef = useRef(syncNow);
  syncRef.current = syncNow;
  const drainRef = useRef(drainActions);
  drainRef.current = drainActions;

  const scheduleSync = useCallback(() => {
    if (!supported) return;
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      void syncRef.current();
    }, SYNC_DEBOUNCE_MS);
  }, [supported]);

  // Inicijalni sync + listener + drain na resume/fokus/online + poll dok je vidljiv.
  useEffect(() => {
    if (!supported) return;
    void syncRef.current();
    void drainRef.current();

    const offSignal = onNativeWidgetAction(() => {
      void drainRef.current();
    });

    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void drainRef.current();
        scheduleSync();
      }
    };
    const onFocus = () => {
      void drainRef.current();
    };
    const poll = window.setInterval(() => {
      if (document.visibilityState === 'visible') void drainRef.current();
    }, ACTION_POLL_MS);

    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onFocus);
    window.addEventListener('online', onVisible);
    return () => {
      offSignal();
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('online', onVisible);
      window.clearInterval(poll);
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [supported, scheduleSync]);

  // Promena podataka → debounced re-sync.
  useEffect(() => {
    if (!supported) return;
    scheduleSync();
  }, [supported, tasks, s, scheduleSync]);
}
