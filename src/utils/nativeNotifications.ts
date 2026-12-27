/**
 * DoIT — Native podsetnici (Capacitor Local Notifications) — Faza 3, tačka 1.
 *
 * Tanki most između čiste logike (`features/notifications/nativeSchedule.ts`) i
 * `@capacitor/local-notifications` pluginа. Na web-u su sve funkcije no-op
 * (vraćaju `supported: false`); na Androidu/iOS-u zakazuju lokalne notifikacije
 * koje rade i kad app nije otvoren, bez FCM/google-services zavisnosti.
 *
 * Preferenca `doit_native_reminders_enabled` (default uključeno na native).
 * Sync se poziva iz `useNativeReminders` (App) i iz Settings kartice.
 */
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import {
  ANDROID_REMINDER_CHANNEL_ID,
  NATIVE_REMINDER_GROUP,
  notificationId,
  parseReminderExtra,
  planNativeSync,
  type NativeReminder,
  type NativeReminderExtra,
} from '../features/notifications/nativeSchedule';

export type NativePermission = 'granted' | 'denied' | 'prompt' | 'unavailable';

export interface NativeSyncSummary {
  at: number;
  scheduled: number;
  added: number;
  updated: number;
  canceled: number;
  enabled: boolean;
  permission: NativePermission;
  error?: string;
}

export const NATIVE_REMINDERS_ENABLED_KEY = 'doit_native_reminders_enabled';
export const NATIVE_REMINDERS_ASKED_KEY = 'doit_native_notifications_asked';
export const NATIVE_SYNC_STORAGE_KEY = 'doit_native_sync_v1';
export const NATIVE_REMINDERS_EVENT = 'doit-native-reminders';
export const NATIVE_SYNC_EVENT = 'doit-native-sync';

const TEST_NOTIFICATION_ID = notificationId('doit-test');
const TEST_DELAY_MS = 5000;

export function isNativeRemindersSupported(): boolean {
  if (!Capacitor.isNativePlatform()) return false;
  const p = Capacitor.getPlatform();
  return p === 'android' || p === 'ios';
}

export function isNativeRemindersEnabled(): boolean {
  try {
    return localStorage.getItem(NATIVE_REMINDERS_ENABLED_KEY) !== 'false';
  } catch {
    return true;
  }
}

export function setNativeRemindersEnabled(enabled: boolean): void {
  try {
    if (enabled) localStorage.removeItem(NATIVE_REMINDERS_ENABLED_KEY);
    else localStorage.setItem(NATIVE_REMINDERS_ENABLED_KEY, 'false');
  } catch {
    /* storage disabled — ništa */
  }
  notifyRemindersChanged();
}

/** Reset preference (npr. clear data) — vraća default (uključeno). */
export function resetNativeRemindersPref(): void {
  try {
    localStorage.removeItem(NATIVE_REMINDERS_ENABLED_KEY);
    localStorage.removeItem(NATIVE_REMINDERS_ASKED_KEY);
    localStorage.removeItem(NATIVE_SYNC_STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

export function wasNativePermissionAsked(): boolean {
  try {
    return localStorage.getItem(NATIVE_REMINDERS_ASKED_KEY) === 'true';
  } catch {
    return false;
  }
}

export function markNativePermissionAsked(): void {
  try {
    localStorage.setItem(NATIVE_REMINDERS_ASKED_KEY, 'true');
  } catch {
    /* ignore */
  }
}

function mapPermission(display: string | undefined): NativePermission {
  if (display === 'granted') return 'granted';
  if (display === 'denied') return 'denied';
  if (display === 'prompt' || display === 'prompt-with-rationale') return 'prompt';
  return 'unavailable';
}

export async function getNativeReminderPermission(): Promise<NativePermission> {
  if (!isNativeRemindersSupported()) return 'unavailable';
  try {
    const status = await LocalNotifications.checkPermissions();
    return mapPermission(status.display);
  } catch {
    return 'unavailable';
  }
}

export async function requestNativeReminderPermission(): Promise<NativePermission> {
  if (!isNativeRemindersSupported()) return 'unavailable';
  try {
    markNativePermissionAsked();
    const status = await LocalNotifications.requestPermissions();
    return mapPermission(status.display);
  } catch {
    return 'unavailable';
  }
}

async function ensureNativeChannel(): Promise<void> {
  if (Capacitor.getPlatform() !== 'android') return;
  try {
    await LocalNotifications.createChannel({
      id: ANDROID_REMINDER_CHANNEL_ID,
      name: 'DoIT podsetnici',
      description: 'Podsetnici za rokove zadataka i kućne smene',
      importance: 4,
      visibility: 1,
      lights: true,
      lightColor: '#c6a667',
      vibration: true,
    });
  } catch (err) {
    console.warn('[NativeNotifications] channel failed', err);
  }
}

function toLocalNotification(r: NativeReminder) {
  return {
    id: r.id,
    title: r.title,
    body: r.body,
    schedule: { at: new Date(r.at), allowWhileIdle: true },
    channelId: ANDROID_REMINDER_CHANNEL_ID,
    iconColor: '#c6a667',
    autoCancel: true,
    group: NATIVE_REMINDER_GROUP,
    extra: r.extra,
    // Inexact alarm: ne otvara „Alarms & reminders" sistemski ekran; podsetnik stiže u okviru minute.
    isExactNotification: false,
  };
}

export function readLastNativeSync(): NativeSyncSummary | null {
  try {
    const raw = localStorage.getItem(NATIVE_SYNC_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as NativeSyncSummary;
    if (!parsed || typeof parsed.at !== 'number') return null;
    return parsed;
  } catch {
    return null;
  }
}

function saveLastNativeSync(summary: NativeSyncSummary): void {
  try {
    localStorage.setItem(NATIVE_SYNC_STORAGE_KEY, JSON.stringify(summary));
  } catch {
    /* ignore */
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent<NativeSyncSummary>(NATIVE_SYNC_EVENT, { detail: summary }));
  }
}

function notifyRemindersChanged(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(NATIVE_REMINDERS_EVENT));
  }
}

async function cancelAllPending(): Promise<number> {
  try {
    const pending = await LocalNotifications.getPending();
    const ids = pending.notifications.map((n) => n.id);
    if (ids.length > 0) {
      await LocalNotifications.cancel({ notifications: ids.map((id) => ({ id })) });
    }
    return ids.length;
  } catch {
    return 0;
  }
}

/**
 * Usklađuje native pending notifikacije sa željenim rasporedom:
 * otkazuje stale, dodaje nove, ažurira postojeće po ID-u.
 * Ako je preferenca isključena ili permission nije `granted` → otkazuje pending i vraća summary.
 */
export async function syncNativeReminders(reminders: NativeReminder[]): Promise<NativeSyncSummary> {
  const base: NativeSyncSummary = {
    at: Date.now(),
    scheduled: 0,
    added: 0,
    updated: 0,
    canceled: 0,
    enabled: isNativeRemindersEnabled(),
    permission: 'unavailable',
  };
  if (!isNativeRemindersSupported()) {
    return { ...base, scheduled: reminders.length };
  }

  const permission = await getNativeReminderPermission();
  const summary: NativeSyncSummary = { ...base, permission };

  if (!summary.enabled) {
    summary.canceled = await cancelAllPending();
    saveLastNativeSync(summary);
    return summary;
  }

  if (permission !== 'granted') {
    saveLastNativeSync(summary);
    return summary;
  }

  try {
    await ensureNativeChannel();
    const pending = await LocalNotifications.getPending();
    const plan = planNativeSync(
      pending.notifications.map((n) => n.id),
      reminders,
    );

    if (plan.toCancel.length > 0) {
      await LocalNotifications.cancel({ notifications: plan.toCancel.map((id) => ({ id })) });
    }
    if (plan.toSchedule.length > 0) {
      await LocalNotifications.schedule({ notifications: plan.toSchedule.map(toLocalNotification) });
    }
    if (plan.toUpdate.length > 0) {
      await LocalNotifications.update({ notifications: plan.toUpdate.map(toLocalNotification) });
    }

    summary.canceled = plan.toCancel.length;
    summary.added = plan.toSchedule.length;
    summary.updated = plan.toUpdate.length;
    summary.scheduled = reminders.length;
  } catch (err) {
    summary.error = err instanceof Error ? err.message : String(err);
    console.warn('[NativeNotifications] sync failed', err);
  }

  saveLastNativeSync(summary);
  return summary;
}

/** Uključi podsetnike: traži permission (ako treba) i pokreće re-sync kroz event. */
export async function enableNativeReminders(): Promise<NativePermission> {
  setNativeRemindersEnabled(true);
  let permission = await getNativeReminderPermission();
  if (permission === 'prompt') {
    permission = await requestNativeReminderPermission();
  }
  notifyRemindersChanged();
  return permission;
}

/** Isključi podsetnike: otkazuje sve pending i pamti preferencu. */
export async function disableNativeReminders(): Promise<void> {
  setNativeRemindersEnabled(false);
  const canceled = await cancelAllPending();
  saveLastNativeSync({
    at: Date.now(),
    scheduled: 0,
    added: 0,
    updated: 0,
    canceled,
    enabled: false,
    permission: await getNativeReminderPermission(),
  });
}

/** Zakaže testnu notifikaciju za ~5 sekundi (traži permission ako je `prompt`). */
export async function sendTestNativeReminder(): Promise<{ ok: boolean; permission: NativePermission; error?: string }> {
  if (!isNativeRemindersSupported()) return { ok: false, permission: 'unavailable' };
  let permission = await getNativeReminderPermission();
  if (permission === 'prompt') {
    permission = await requestNativeReminderPermission();
  }
  if (permission !== 'granted') return { ok: false, permission };
  try {
    await ensureNativeChannel();
    await LocalNotifications.schedule({
      notifications: [
        {
          id: TEST_NOTIFICATION_ID,
          title: '⏰ DoIT test',
          body: 'Ako vidiš ovu poruku, podsetnici rade.',
          schedule: { at: new Date(Date.now() + TEST_DELAY_MS), allowWhileIdle: true },
          channelId: ANDROID_REMINDER_CHANNEL_ID,
          iconColor: '#c6a667',
          autoCancel: true,
          extra: { kind: 'test' },
          isExactNotification: false,
        },
      ],
    });
    return { ok: true, permission };
  } catch (err) {
    return { ok: false, permission, error: err instanceof Error ? err.message : String(err) };
  }
}

/**
 * Sluša tap na native notifikaciju. Vraća cleanup funkciju (async).
 * `extra` se validira kroz `parseReminderExtra` pre nego što stigne do UI-a.
 */
export function onNativeNotificationTap(
  handler: (extra: NativeReminderExtra) => void,
): () => void {
  if (!isNativeRemindersSupported()) return () => {};
  let disposed = false;
  let remove: (() => Promise<void>) | null = null;
  LocalNotifications.addListener('localNotificationActionPerformed', (ev) => {
    const extra = parseReminderExtra(ev.notification?.extra);
    if (extra) handler(extra);
  })
    .then((handle) => {
      if (disposed) {
        handle.remove().catch(() => {});
      } else {
        remove = () => handle.remove();
      }
    })
    .catch((err) => console.warn('[NativeNotifications] listener failed', err));
  return () => {
    disposed = true;
    if (remove) {
      remove().catch(() => {});
      remove = null;
    }
  };
}
