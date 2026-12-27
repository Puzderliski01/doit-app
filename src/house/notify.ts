/**
 * DoIT — House modul: notifikacije iz stanja kuće (Faza 1, tačka 3).
 *
 * Čista logika (bez React-a) — na osnovu `HouseState`-a izvodi događaje:
 *  - "tvoj red za ..." — danas otvorena smena dodeljena meni (rotacija + pasus);
 *  - "Ana je na pasusu" — član je dodao pasus / aktivan je danas;
 *  - "Marko je u marketu" — član je u kupovini (TTL 2h).
 *
 * Deduplikacija: svaki događaj nosi stabilan `dedupeKey`; pozivalac čuva
 * viđene ključeve (localStorage, per-user) da se isti događaj ne ponavlja
 * kroz reload ili periodični tick.
 */
import { readJSON, writeJSON } from '../core/storage';
import { assigneeOn, fmtShort, iso, occursOn, parseISO, periodKey } from './dates';
import type { HouseState, HouseTask } from './types';

/** "u kupovini sam" traje 2 sata — isti TTL kao u store.tsx (`SHOPPING_STATUS_TTL_MS`) */
export const SHOPPING_STATUS_TTL_MS = 2 * 60 * 60 * 1000;

export const HOUSE_NOTIFIED_KEY_PREFIX = 'doit_house_notified_v1';
const MAX_SEEN_KEYS = 200;

export type HouseNotificationKind = 'turn' | 'pasus' | 'shopping';

export interface HouseNotification {
  kind: HouseNotificationKind;
  /** stabilan ključ za deduplikaciju (jedan događaj = jedan ključ) */
  dedupeKey: string;
  title: string;
  message: string;
  actionLabel: string;
}

export interface HouseAssignmentView {
  task: HouseTask;
  key: string;
  assigneeId: string | null;
  status: 'open' | 'done' | 'skipped';
  completedBy: string | null;
}

function unavailableIn(s: HouseState, memberId: string, from: Date, to: Date): boolean {
  return s.availability.some(
    (a) => a.memberId === memberId && parseISO(a.from) <= to && parseISO(a.to) >= from,
  );
}

/** Svi zadaci koji se javljaju na dati dan + kome su dodeljeni (ista logika kao `store.assignmentsFor`). */
export function assignmentsOn(s: HouseState, d: Date): HouseAssignmentView[] {
  const out: HouseAssignmentView[] = [];
  for (const task of s.tasks) {
    if (!occursOn(task, d)) continue;
    const key = periodKey(task, d);
    const assigneeId = assigneeOn(task, d, (memberId, from, to) =>
      unavailableIn(s, memberId, from, to),
    );
    const sh = s.shifts.find((x) => x.taskId === task.id && x.key === key);
    out.push({
      task,
      key,
      assigneeId,
      status: sh?.status ?? (assigneeId ? 'open' : 'skipped'),
      completedBy: sh?.completedBy ?? null,
    });
  }
  return out;
}

/** Da li je neko trenutno "u marketu" (unutar 2h TTL-a). */
export function isShoppingActive(s: HouseState, now: Date): boolean {
  if (!s.inShoppingBy) return false;
  if (!s.inShoppingAt) return true;
  const at = new Date(s.inShoppingAt).getTime();
  if (!Number.isFinite(at)) return false;
  return now.getTime() - at <= SHOPPING_STATUS_TTL_MS;
}

function memberLabel(s: HouseState, id: string | null): { name: string; emoji: string } {
  const m = s.members.find((x) => x.id === id);
  return m ? { name: m.name, emoji: m.emoji } : { name: 'Član', emoji: '' };
}

function stavkeLabel(n: number): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return `${n} stavka`;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${n} stavke`;
  return `${n} stavki`;
}

/**
 * Izvedi notifikacije iz prelaza `prev → next` (ili samo iz `next` kad je `prev` null).
 * Ključeve dodaje u `seen` — pozivalac snima `seen` posle emitovanja.
 */
export function deriveHouseNotifications(
  prev: HouseState | null,
  next: HouseState,
  now: Date,
  seen: Set<string>,
): HouseNotification[] {
  const out: HouseNotification[] = [];
  const push = (n: HouseNotification) => {
    if (seen.has(n.dedupeKey)) return;
    seen.add(n.dedupeKey);
    out.push(n);
  };

  /* --- 1) tvoj red: danas otvorena smena dodeljena meni --- */
  for (const a of assignmentsOn(next, now)) {
    if (a.assigneeId !== next.currentUserId || a.status !== 'open') continue;
    push({
      kind: 'turn',
      dedupeKey: `turn:${a.task.id}:${a.key}`,
      title: `🏠 Tvoj red: ${a.task.name}`,
      message: `Danas ti je na redu ${a.task.name}${a.task.time ? ` u ${a.task.time}` : ''}.`,
      actionLabel: 'Otvori Kuću',
    });
  }

  /* --- 2) pasus: član je odsutan --- */
  const todayIso = iso(now);
  const prevAvailIds = new Set((prev?.availability ?? []).map((a) => a.id));
  for (const a of next.availability) {
    if (a.memberId === next.currentUserId) continue; // sopstveni pasus — znaš da si ga dodao
    const isNew = prev !== null && !prevAvailIds.has(a.id);
    const isActiveNow = a.from <= todayIso && a.to >= todayIso;
    if (!isNew && !(prev === null && isActiveNow)) continue;
    const who = memberLabel(next, a.memberId);
    push({
      kind: 'pasus',
      dedupeKey: `pasus:${a.id}`,
      title: `${who.emoji ? `${who.emoji} ` : ''}${who.name} je na pasusu`,
      message: `Odsutan/na od ${fmtShort(parseISO(a.from))} do ${fmtShort(parseISO(a.to))}${
        a.reason ? ` (${a.reason})` : ''
      }. Smene preuzima sledeći u rotaciji.`,
      actionLabel: 'Otvori Kuću',
    });
  }

  /* --- 3) "u marketu" --- */
  if (
    next.inShoppingBy &&
    next.inShoppingBy !== next.currentUserId &&
    isShoppingActive(next, now)
  ) {
    const changed =
      prev === null ||
      prev.inShoppingBy !== next.inShoppingBy ||
      prev.inShoppingAt !== next.inShoppingAt;
    if (changed) {
      const who = memberLabel(next, next.inShoppingBy);
      const needed = next.list.filter((it) => it.status === 'needed').length;
      push({
        kind: 'shopping',
        dedupeKey: `shopping:${next.inShoppingBy}:${next.inShoppingAt ?? ''}`,
        title: `🛒 ${who.name} je u marketu`,
        message:
          needed > 0
            ? `Na listi je ${stavkeLabel(needed)} za kupovinu.`
            : 'Lista je trenutno prazna.',
        actionLabel: 'Otvori Kuću',
      });
    }
  }

  return out;
}

/* ===== per-user dedupe (localStorage) ===== */

export function houseNotifiedKey(userId?: string | null): string {
  return userId ? `${HOUSE_NOTIFIED_KEY_PREFIX}_${userId}` : HOUSE_NOTIFIED_KEY_PREFIX;
}

type StorageArg = Parameters<typeof readJSON>[1];

export function loadSeenHouseKeys(userId?: string | null, storage?: StorageArg): Set<string> {
  const raw = readJSON<unknown>(houseNotifiedKey(userId), storage);
  if (!Array.isArray(raw)) return new Set();
  return new Set(raw.filter((x): x is string => typeof x === 'string'));
}

export function saveSeenHouseKeys(
  userId: string | null | undefined,
  seen: Set<string>,
  storage?: StorageArg,
): void {
  // Set čuva insertion order → poslednjih 200 je najskorije viđeno.
  writeJSON(houseNotifiedKey(userId), [...seen].slice(-MAX_SEEN_KEYS), storage);
}
