/**
 * DoIT — House modul: jedinstveni kalendar (Faza 2, tačka 4).
 *
 * Spaja sve izvore na jednu vremensku liniju:
 *  - lični zadaci (`Task.dueDate`),
 *  - kućne smene (`assignmentsOn` za svaki dan u opsegu),
 *  - trening zapisi (`FitnessEntry.date`).
 *
 * Čista logika (bez React-a) — koristi je `FullCalendar`.
 */
import type { FitnessEntry, Priority, Task } from '../types';
import { addDays, iso } from './dates';
import { assignmentsOn } from './notify';
import type { HouseState } from './types';

export const CALENDAR_SOURCES = ['task', 'house', 'workout'] as const;
export type CalendarSource = (typeof CALENDAR_SOURCES)[number];

export const CALENDAR_SOURCE_LABEL: Record<CalendarSource, string> = {
  task: 'Tasks',
  house: 'House',
  workout: 'Workouts',
};

/** Hex boja izvora za dot/legendu u kalendaru. */
export const CALENDAR_SOURCE_COLOR: Record<CalendarSource, string> = {
  task: '#c6a667',
  house: '#7f9c78',
  workout: '#6e8ca0',
};

export interface CalendarEvent {
  id: string;
  source: CalendarSource;
  title: string;
  /** lokalni yyyy-mm-dd */
  date: string;
  /** "HH:mm" ili null (celodnevni / bez vremena) */
  time: string | null;
  completed: boolean;
  /** task izvor */
  task?: Task;
  priority?: Priority;
  /** house izvor */
  houseTaskId?: string;
  houseShiftKey?: string;
  houseAssigneeId?: string | null;
  houseAssigneeName?: string | null;
  houseAssigneeEmoji?: string | null;
  /** workout izvor */
  workout?: FitnessEntry;
}

const ISO_DAY_RE = /^(\d{4}-\d{2}-\d{2})/;
const ISO_TIME_RE = /T(\d{2}:\d{2})/;
const MAX_RANGE_DAYS = 400;

const SOURCE_ORDER: Record<CalendarSource, number> = { task: 0, house: 1, workout: 2 };

/**
 * Lokalni dan (yyyy-mm-dd) iz stringa datuma.
 * Za ISO stringove uzima prvih 10 znakova — ista konvencija kao ostatak app-a
 * (`dueDate.slice(0, 10)` u `getTasksForDate`, `FitnessEntry.date` je već yyyy-mm-dd).
 */
export function dayKeyOf(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const s = String(raw).trim();
  const m = ISO_DAY_RE.exec(s);
  if (m) return m[1];
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return null;
  return iso(d);
}

/** "HH:mm" iz dueDate stringa, ili null kad nema vremena. */
export function timeOf(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const m = ISO_TIME_RE.exec(raw);
  return m ? m[1] : null;
}

/** Lični zadaci → kalendarski događaji (bez filtriranja po opsegu). */
export function taskEvents(tasks: readonly Task[]): CalendarEvent[] {
  const out: CalendarEvent[] = [];
  for (const task of tasks) {
    const date = dayKeyOf(task.dueDate);
    if (!date) continue;
    out.push({
      id: `task:${task.id}`,
      source: 'task',
      title: task.title,
      date,
      time: timeOf(task.dueDate),
      completed: task.completed,
      task,
      priority: task.priority,
    });
  }
  return out;
}

/**
 * Kućne smene za svaki dan u opsegu [from, to] (inkluzivno).
 * Preskaču se smene bez dodeljenog člana i `skipped` — isto kao `houseTasksForDay`.
 */
export function houseEventsForRange(house: HouseState, from: Date, to: Date): CalendarEvent[] {
  const out: CalendarEvent[] = [];
  const start = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  const toKey = iso(to);
  if (iso(start) > toKey) return out;

  let day = start;
  for (let i = 0; i < MAX_RANGE_DAYS && iso(day) <= toKey; i++) {
    const dayKey = iso(day);
    for (const a of assignmentsOn(house, day)) {
      if (a.status === 'skipped' || !a.assigneeId) continue;
      const member = house.members.find((m) => m.id === a.assigneeId);
      out.push({
        id: `house:${a.task.id}:${a.key}`,
        source: 'house',
        title: a.task.name,
        date: dayKey,
        time: a.task.time ?? null,
        completed: a.status === 'done',
        houseTaskId: a.task.id,
        houseShiftKey: a.key,
        houseAssigneeId: a.assigneeId,
        houseAssigneeName: member?.name ?? 'Član',
        houseAssigneeEmoji: member?.emoji ?? '',
      });
    }
    day = addDays(day, 1);
  }
  return out;
}

/** Trening zapisi → kalendarski događaji (jedan zapis = jedna vežba). */
export function workoutEvents(entries: readonly FitnessEntry[]): CalendarEvent[] {
  const out: CalendarEvent[] = [];
  for (const entry of entries) {
    const date = dayKeyOf(entry.date) ?? dayKeyOf(entry.createdAt);
    if (!date) continue;
    out.push({
      id: `workout:${entry.id}`,
      source: 'workout',
      title: entry.exerciseName,
      date,
      time: null,
      completed: true,
      workout: entry,
    });
  }
  return out;
}

/** Kratak opis trening zapisa: "3 sets · 2400 kg". */
export function workoutSummary(entry: FitnessEntry): string {
  const count = entry.sets.length;
  const volume = Math.round(entry.totalVolume);
  return `${count} ${count === 1 ? 'set' : 'sets'} · ${volume} ${entry.weightUnit}`;
}

function compareEvents(a: CalendarEvent, b: CalendarEvent): number {
  if (a.date !== b.date) return a.date < b.date ? -1 : 1;
  if (a.time !== b.time) {
    if (!a.time) return 1;
    if (!b.time) return -1;
    return a.time < b.time ? -1 : 1;
  }
  if (a.source !== b.source) return SOURCE_ORDER[a.source] - SOURCE_ORDER[b.source];
  const byTitle = a.title.localeCompare(b.title, 'sr-Latn-RS');
  if (byTitle !== 0) return byTitle;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

export interface BuildCalendarEventsInput {
  tasks?: readonly Task[];
  house?: HouseState | null;
  workouts?: readonly FitnessEntry[];
  /** pocetak opsega (ukljucivo) */
  from: Date;
  /** kraj opsega (ukljucivo) */
  to: Date;
}

/**
 * Svi događaji (zadaci + kućne smene + treninzi) u opsegu [from, to], sortirani:
 * dan → vreme (bez vremena na kraju) → izvor (task, house, workout) → naslov.
 */
export function buildCalendarEvents(input: BuildCalendarEventsInput): CalendarEvent[] {
  const fromKey = iso(input.from);
  const toKey = iso(input.to);
  if (fromKey > toKey) return [];

  const out: CalendarEvent[] = [];
  for (const e of taskEvents(input.tasks ?? [])) {
    if (e.date >= fromKey && e.date <= toKey) out.push(e);
  }
  if (input.house) out.push(...houseEventsForRange(input.house, input.from, input.to));
  for (const e of workoutEvents(input.workouts ?? [])) {
    if (e.date >= fromKey && e.date <= toKey) out.push(e);
  }
  return out.sort(compareEvents);
}

/** Grupisanje događaja po danu (yyyy-mm-dd → lista). */
export function eventsByDay(events: readonly CalendarEvent[]): Map<string, CalendarEvent[]> {
  const map = new Map<string, CalendarEvent[]>();
  for (const event of events) {
    const list = map.get(event.date);
    if (list) list.push(event);
    else map.set(event.date, [event]);
  }
  return map;
}

/** Broj događaja po izvoru. */
export function sourceCounts(events: readonly CalendarEvent[]): Record<CalendarSource, number> {
  const counts: Record<CalendarSource, number> = { task: 0, house: 0, workout: 0 };
  for (const event of events) counts[event.source]++;
  return counts;
}

/** Filtriraj događaje na aktivne izvore (chip filteri). */
export function filterBySources(
  events: readonly CalendarEvent[],
  sources: readonly CalendarSource[] | ReadonlySet<CalendarSource>,
): CalendarEvent[] {
  const set = sources instanceof Set ? sources : new Set(sources);
  return events.filter((e) => set.has(e.source));
}
