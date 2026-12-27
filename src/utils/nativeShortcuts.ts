/**
 * DoIT — Native Android app shortcuts bridge (Faza 3, tačka 3 — Brze akcije).
 *
 * Tanki most ka custom Capacitor plugin-u `DoitShortcuts` (Java:
 * `android/app/src/main/java/doit/app/DoitShortcutsPlugin.java`).
 *
 * Static shortcuts u `res/xml/shortcuts.xml` šalju intent na MainActivity sa
 * extra `doitShortcutAction` (`new_task` / `open_list`). Plugin akciju čuva u
 * SharedPreferences i:
 *  - `getPendingAction()` → `{ action }` (čita i briše pending),
 *  - event `shortcutAction` → signal bez payload-a (JS sam drainuje queue da
 *    ne bi dvaput primenio istu akciju).
 *
 * Na web-u su sve funkcije no-op (`supported: false`).
 */
import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { parseQuickAction, type QuickActionId } from '../features/quickactions/quickActions';

export const SHORTCUTS_PLUGIN_NAME = 'DoitShortcuts';

interface DoitShortcutsPlugin {
  getPendingAction(): Promise<{ action?: string }>;
  addListener(
    eventName: 'shortcutAction',
    listenerFunc: (event: { available?: boolean }) => void,
  ): Promise<PluginListenerHandle>;
}

const DoitShortcuts = registerPlugin<DoitShortcutsPlugin>(SHORTCUTS_PLUGIN_NAME);

export function isNativeShortcutsSupported(): boolean {
  if (Capacitor.getPlatform() !== 'android') return false;
  try {
    return Capacitor.isPluginAvailable(SHORTCUTS_PLUGIN_NAME);
  } catch {
    return false;
  }
}

/** Preuzmi i očisti pending akciju iz native shortcut-a; `null` ako je nema/nevalidna. */
export async function consumeNativeShortcutAction(): Promise<QuickActionId | null> {
  if (!isNativeShortcutsSupported()) return null;
  try {
    const res = await DoitShortcuts.getPendingAction();
    return parseQuickAction(res);
  } catch (err) {
    console.warn('[NativeShortcuts] consume failed', err);
    return null;
  }
}

/**
 * Signal da je native shortcut zabeležio akciju (dok je app u životu).
 * Handler treba da pozove `consumeNativeShortcutAction()` — payload se ne duplira.
 * Vraća cleanup funkciju.
 */
export function onNativeShortcutAction(handler: () => void): () => void {
  if (!isNativeShortcutsSupported()) return () => {};
  let disposed = false;
  let remove: (() => Promise<void>) | null = null;
  DoitShortcuts.addListener('shortcutAction', () => {
    handler();
  })
    .then((handle) => {
      if (disposed) {
        handle.remove().catch(() => {});
      } else {
        remove = () => handle.remove();
      }
    })
    .catch((err) => console.warn('[NativeShortcuts] listener failed', err));
  return () => {
    disposed = true;
    if (remove) {
      remove().catch(() => {});
      remove = null;
    }
  };
}
