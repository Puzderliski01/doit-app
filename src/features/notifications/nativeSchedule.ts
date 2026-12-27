/**
 * DoIT — Features/Notifications: raspored native (Capacitor Local Notifications) podsetnika (Faza 3, tačka 1).
 *
 * Čista logika bez Capacitor importa — iz `Task[]` i `HouseState` izvodi listu
 * zakazanih lokalnih notifikacija koje rade i kad app nije otvoren:
 *  - rokovi zadataka: `dueDate - reminderMinutesBefore` (default 30 min),
 *  - kućne smene: dan smene u `task.time - 15 min`, samo za mene i samo `open` smene.
 *
 * ID-jevi su deterministički (FNV-1a 31-bit) iz stabilnog ključa, pa sync sa
 * native pluginom samo otkaže ono čega više nema, ažurira postojeće i zakaže novo.
 * Web build ovo ne koristi — tamo ostaje Service Worker / Notification API.
 */
import type { Task } from '../../types';
import { addDays } from '../../house/dates';
import { assignmentsOn } from '../../house/notify';
import type { HouseState } from '../../house/types';

export const ANDROID_REMINDER_CHANNEL_ID = 'doit-reminders';
export const NATIVE_REMINDER_GROUP = 'doit-reminders';
export const DEFAULT_TASK_REMINDER_MINUTES = 30;
export const HOUSE_REMINDER_LEAD_MINUTES = 15;
export const HOUSE_LOOKAHEAD_DAYS = 7;
/** iOS dozvoljava 64 pending notifikacije; ostavljamo headroom za test/buduće. */
export const MAX_NATIVE_REMINDERS = 40;

export type NativeReminderKind = 'task' | 'house';

export interface NativeReminderExtra {
  kind: NativeReminderKind;
  taskId?: string;
  houseTaskId?: string;
  houseShiftKey?: string;
}

export interface NativeReminder {
  /** 32-bit pozitivan int (Android notification id) */
  id: number;
  /** stabilan semantički ključ, npr. `task:<id>` ili `house:<taskId>:<key>` */
  key: string;
  kind: NativeReminderKind;
  title: string;
  body: string;
  /** epoch ms */
  at: number;
  extra: NativeReminderExtra;
}

export interface NativeSyncPlan {
  /** pending ID-jevi kojih više nema u željenom rasporedu */
  toCancel: number[];
  /** nove notifikacije */
  toSchedule: NativeReminder[];
  /** postojeće — `update` po ID-u */
  toUpdate: NativeReminder[];
}

/** FNV-1a 32-bit → pozitivan 31-bit ID (nikad 0). */
export function notificationId(key: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  const id = (h >>> 0) & 0x7fffffff;
  return id === 0 ? 1 : id;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/** „28.12. u 18:00" (lokalno vreme) */
export function formatDateTime(ms: number): string {
  const d = new Date(ms);
  return `${pad2(d.getDate())}.${pad2(d.getMonth() + 1)}. u ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

/** „28.12." (lokalno) */
export function formatDay(ms: number): string {
  const d = new Date(ms);
  return `${pad2(d.getDate())}.${pad2(d.getMonth() + 1)}.`;
}

function parseDueMs(dueDate: string | undefined): number | null {
  if (!dueDate) return null;
  const ms = new Date(dueDate).getTime();
  return Number.isFinite(ms) ? ms : null;
}

/** "18:00" → { h, m } ili null za prazno/nevalidno */
export function parseHouseTime(raw: string | null | undefined): { h: number; m: number } | null {
  if (!raw) return null;
  const m = /^(\d{1,2}):(\d{2})$/.exec(raw.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return { h, m: min };
}

/**
 * Podsetnici za rokove zadataka.
 * Preskače završene, već poslate (`reminderSent`), virtualne kućne zadatke i
 * sve čiji je trenutak podsetnika već prošao. `reminderMinutesBefore: 0` je validan (tačno u rok).
 */
export function taskReminders(tasks: Task[], nowMs: number): NativeReminder[] {
  const out: NativeReminder[] = [];
  for (const task of tasks) {
    if (task.completed || task.reminderSent || task.houseTaskId) continue;
    const due = parseDueMs(task.dueDate);
    if (due === null) continue;
    const rawLead = task.reminderMinutesBefore;
    const lead =
      typeof rawLead === 'number' && Number.isFinite(rawLead) && rawLead >= 0
        ? rawLead
        : DEFAULT_TASK_REMINDER_MINUTES;
    const at = due - lead * 60000;
    if (at <= nowMs) continue;
    const key = `task:${task.id}`;
    out.push({
      id: notificationId(key),
      key,
      kind: 'task',
      title: `⏰ ${task.title}`,
      body:
        lead > 0
          ? `Rok: ${formatDateTime(due)} · za ${lead} min`
          : `Rok je sada: ${formatDateTime(due)}`,
      at,
      extra: { kind: 'task', taskId: task.id },
    });
  }
  return out;
}

/**
 * Podsetnici za kućne smene: od danas do `HOUSE_LOOKAHEAD_DAYS` dana unaprijed,
 * samo smene dodeljene `memberId`-ju (default `house.currentUserId`) koje su `open`
 * i imaju vreme. Vreme podsetnika = `task.time - HOUSE_REMINDER_LEAD_MINUTES`.
 */
export function houseReminders(
  house: HouseState,
  now: Date,
  memberId?: string,
): NativeReminder[] {
  const who = memberId ?? house.currentUserId;
  const base = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const nowMs = now.getTime();
  const houseName = house.house?.name?.trim();
  const seen = new Set<string>();
  const out: NativeReminder[] = [];

  for (let i = 0; i <= HOUSE_LOOKAHEAD_DAYS; i++) {
    const day = addDays(base, i);
    for (const a of assignmentsOn(house, day)) {
      if (a.assigneeId !== who || a.status !== 'open') continue;
      const hm = parseHouseTime(a.task.time);
      if (!hm) continue;
      const key = `house:${a.task.id}:${a.key}`;
      if (seen.has(key)) continue;
      const shiftMs = new Date(day.getFullYear(), day.getMonth(), day.getDate(), hm.h, hm.m).getTime();
      const at = shiftMs - HOUSE_REMINDER_LEAD_MINUTES * 60000;
      if (at <= nowMs) continue;
      seen.add(key);
      out.push({
        id: notificationId(key),
        key,
        kind: 'house',
        title: `🏠 ${a.task.name}`,
        body: `Tvoj red: ${formatDay(day.getTime())} u ${pad2(hm.h)}:${pad2(hm.m)}${houseName ? ` · ${houseName}` : ''}`,
        at,
        extra: { kind: 'house', houseTaskId: a.task.id, houseShiftKey: a.key },
      });
    }
  }
  return out;
}

/**
 * Spaja zadatke i smene, sortira po vremenu (pa po ključu), deduplikuje po ID-u
 * i seče na `maxReminders` (default `MAX_NATIVE_REMINDERS`).
 */
export function buildNativeReminders(input: {
  tasks: Task[];
  house?: HouseState | null;
  now?: Date;
  memberId?: string;
  maxReminders?: number;
}): NativeReminder[] {
  const now = input.now ?? new Date();
  const rawCap = input.maxReminders ?? MAX_NATIVE_REMINDERS;
  const cap = Math.max(1, Math.min(MAX_NATIVE_REMINDERS, Math.floor(rawCap)));
  const all = [
    ...taskReminders(input.tasks, now.getTime()),
    ...(input.house ? houseReminders(input.house, now, input.memberId) : []),
  ];
  all.sort((a, b) => a.at - b.at || a.key.localeCompare(b.key));
  const seen = new Set<number>();
  const unique: NativeReminder[] = [];
  for (const r of all) {
    if (seen.has(r.id)) continue;
    seen.add(r.id);
    unique.push(r);
  }
  return unique.slice(0, cap);
}

/** Šta treba otkazati / zakazati / ažurirati u odnosu na trenutno pending ID-jeve. */
export function planNativeSync(pendingIds: number[], desired: NativeReminder[]): NativeSyncPlan {
  const desiredIds = new Set(desired.map((r) => r.id));
  const pendingSet = new Set(pendingIds);
  return {
    toCancel: pendingIds.filter((id) => !desiredIds.has(id)),
    toSchedule: desired.filter((r) => !pendingSet.has(r.id)),
    toUpdate: desired.filter((r) => pendingSet.has(r.id)),
  };
}

/** Validira `extra` payload iz native notifikacije (dolazi izvan TS tipova). */
export function parseReminderExtra(value: unknown): NativeReminderExtra | null {
  if (!value || typeof value !== 'object') return null;
  const v = value as Record<string, unknown>;
  if (v.kind === 'task') {
    return typeof v.taskId === 'string' && v.taskId ? { kind: 'task', taskId: v.taskId } : null;
  }
  if (v.kind === 'house') {
    return { kind: 'house' };
  }
  return null;
}
