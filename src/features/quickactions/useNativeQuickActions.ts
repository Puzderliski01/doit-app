/**
 * DoIT — Features/QuickActions: App-level prijem Android app shortcuts (Faza 3, tačka 3).
 *
 * Hook živi u App-u:
 *  - na mount / povratak u foreground (`visibilitychange`), `focus`, `online` i
 *    na native `shortcutAction` signal → `consumeNativeShortcutAction()`,
 *  - `new_task` → `onNewTask()` (otvara modal za novi zadatak),
 *  - `open_list` → `onOpenShoppingList()` (Kuća → Lista).
 *
 * Na web-u je potpuni no-op (`isNativeShortcutsSupported()` je false).
 */
import { useCallback, useEffect, useRef } from 'react';
import type { QuickActionId } from './quickActions';
import {
  consumeNativeShortcutAction,
  isNativeShortcutsSupported,
  onNativeShortcutAction,
} from '../../utils/nativeShortcuts';

export interface UseNativeQuickActionsOptions {
  onNewTask: () => void;
  onOpenShoppingList: () => void;
}

export function useNativeQuickActions({
  onNewTask,
  onOpenShoppingList,
}: UseNativeQuickActionsOptions): void {
  const supported = isNativeShortcutsSupported();

  const newTaskRef = useRef(onNewTask);
  newTaskRef.current = onNewTask;
  const openListRef = useRef(onOpenShoppingList);
  openListRef.current = onOpenShoppingList;

  const applyAction = useCallback((action: QuickActionId) => {
    if (action === 'new_task') {
      newTaskRef.current();
    } else if (action === 'open_list') {
      openListRef.current();
    }
  }, []);

  const drain = useCallback(async () => {
    if (!supported) return;
    const action = await consumeNativeShortcutAction();
    if (action) applyAction(action);
  }, [supported, applyAction]);

  const drainRef = useRef(drain);
  drainRef.current = drain;

  useEffect(() => {
    if (!supported) return;
    void drainRef.current();

    const offSignal = onNativeShortcutAction(() => {
      void drainRef.current();
    });

    const onVisible = () => {
      if (document.visibilityState === 'visible') void drainRef.current();
    };
    const onFocus = () => {
      void drainRef.current();
    };

    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onFocus);
    window.addEventListener('online', onVisible);
    return () => {
      offSignal();
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('online', onVisible);
    };
  }, [supported]);
}
