/**
 * DoIT — Native Android home screen widget bridge (Faza 3, tačka 2).
 *
 * Tanki most ka custom Capacitor plugin-u `DoitWidget` (Java:
 * `android/app/src/main/java/doit/app/DoitWidgetPlugin.java`). Plugin postoji
 * samo na Androidu; na web-u su sve funkcije no-op (`supported: false`).
 *
 * Wire contract:
 *  - `update({ snapshot })` — JSON string `WidgetSnapshot` (vidi `features/widget/widgetData.ts`),
 *    native ga čuva u SharedPreferences i re-renderuje sve widgete preko RemoteViews.
 *  - `getPendingActions()` — vraća `{ raw }`: JSON niz akcija koje je korisnik
 *    pokrenuo iz widgeta (toggle kupovine / tap na zadatak) i briše queue.
 *  - event `widgetAction` — signal da je pristigla nova akcija; listener ne
 *    nosi payload (da ne bi došlo do dvostruke primene), samo poziva drain.
 */
import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import {
  parseWidgetActions,
  type WidgetAction,
  type WidgetSnapshot,
} from '../features/widget/widgetData';

export const WIDGET_PLUGIN_NAME = 'DoitWidget';

interface DoitWidgetPlugin {
  update(options: { snapshot: string }): Promise<void>;
  getPendingActions(): Promise<{ raw: string }>;
  addListener(
    eventName: 'widgetAction',
    listenerFunc: (event: { available?: boolean }) => void,
  ): Promise<PluginListenerHandle>;
}

const DoitWidget = registerPlugin<DoitWidgetPlugin>(WIDGET_PLUGIN_NAME);

export function isNativeWidgetSupported(): boolean {
  if (Capacitor.getPlatform() !== 'android') return false;
  try {
    return Capacitor.isPluginAvailable(WIDGET_PLUGIN_NAME);
  } catch {
    return false;
  }
}

/** Pošalji snapshot native widgetu; `true` ako je plugin prihvatio. */
export async function syncNativeWidget(snapshot: WidgetSnapshot): Promise<boolean> {
  if (!isNativeWidgetSupported()) return false;
  try {
    await DoitWidget.update({ snapshot: JSON.stringify(snapshot) });
    return true;
  } catch (err) {
    console.warn('[NativeWidget] sync failed', err);
    return false;
  }
}

/** Preuzmi i očisti pending akcije iz widgeta (validirane kroz `parseWidgetActions`). */
export async function consumeNativeWidgetActions(): Promise<WidgetAction[]> {
  if (!isNativeWidgetSupported()) return [];
  try {
    const res = await DoitWidget.getPendingActions();
    return parseWidgetActions(res?.raw);
  } catch (err) {
    console.warn('[NativeWidget] consume failed', err);
    return [];
  }
}

/**
 * Signal da je native widget zabeležio akciju (dok je app u životu).
 * Handler treba da pozove `consumeNativeWidgetActions()` — payload se ne duplira.
 * Vraća cleanup funkciju.
 */
export function onNativeWidgetAction(handler: () => void): () => void {
  if (!isNativeWidgetSupported()) return () => {};
  let disposed = false;
  let remove: (() => Promise<void>) | null = null;
  DoitWidget.addListener('widgetAction', () => {
    handler();
  })
    .then((handle) => {
      if (disposed) {
        handle.remove().catch(() => {});
      } else {
        remove = () => handle.remove();
      }
    })
    .catch((err) => console.warn('[NativeWidget] listener failed', err));
  return () => {
    disposed = true;
    if (remove) {
      remove().catch(() => {});
      remove = null;
    }
  };
}
