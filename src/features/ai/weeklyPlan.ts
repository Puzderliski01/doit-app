/**
 * DoIT — Faza 4 / 1: Nedeljni plan (čista logika, bez React-a).
 *
 * Spaja lične zadatke i moje kućne smene za narednih 7 dana u predlog
 * rasporeda. Deterministički lokalni plan je i fallback i osnova za AI
 * predlog (Gemini raspoređuje iste task id-jeve po danima; kućne smene su
 * fiksne jer zavise od rotacije/pasusa).
 */
import type { HouseState } from '../../house/types';
import { DAN_KRATKO, addDays, assigneeOn, iso, occursOn, parseISO, periodKey } from '../../house/dates';
import type { Priority, Task } from '../../types';

export const WEEK_PLAN_DAYS = 7;
/** Meka dnevna granica za lične zadatke (minuti) — preko nje se bira lakši dan. */
export const WEEK_PLAN_DAY_CAPACITY = 180;
/** Podrazumevano trajanje kućne smene u proceni opterećenja. */
export const HOUSE_SHIFT_MINUTES = 15;

export interface WeeklyPlanItem {
  kind: 'task' | 'house';
  /** task.id ili `${houseTaskId}@${periodKey}` */
  refId: string;
  title: string;
  /** yyyy-mm-dd (lokalno) */
  date: string;
  startTime?: string | null;
  minutes?: number;
  priority?: Priority;
  reason?: string;
}

export interface WeeklyPlanDay {
  date: string;
  /** 0 = ponedeljak … 6 = nedelja */
  weekday: number;
  /** npr. "pon 28.12." */
  label: string;
  items: WeeklyPlanItem[];
}

export interface WeeklyPlanProposal {
  days: WeeklyPlanDay[];
  source: 'local' | 'ai';
  summary?: string;
  generatedAt: string;
}

export interface TaskHistoryProfile {
  /** broj završenih zadataka po danu u nedelji (poslednjih 28 dana) */
  completedByWeekday: number[];
  totalCompleted: number;
  /** dani od najviše ka najmanje završenih zadataka */
  preferredWeekdays: number[];
  avgEstimateMinutes: number;
}

export interface WeeklyPlanInput {
  tasks: Task[];
  house?: HouseState | null;
  /** Podrazumevano: house.currentUserId */
  memberId?: string;
  now?: Date;
}

const PRIORITY_RANK: Record<Priority, number> = {
  urgent: 0,
  high: 1,
  medium: 2,
  low: 3,
};

export function weekdayIndex(d: Date): number {
  return d.getDay() === 0 ? 6 : d.getDay() - 1;
}

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

/** Lokalni yyyy-mm-dd iz dueDate stringa (bez UTC pomaka). */
export function dueDayKey(dueDate: string): string {
  return /^\d{4}-\d{2}-\d{2}/.test(dueDate) ? dueDate.slice(0, 10) : '';
}

export function planHorizon(now: Date = new Date()): Date[] {
  const base = startOfDay(now);
  return Array.from({ length: WEEK_PLAN_DAYS }, (_, i) => addDays(base, i));
}

export function dayLabel(d: Date): string {
  const wd = weekdayIndex(d);
  const dd = d.getDate();
  const mm = d.getMonth() + 1;
  return `${DAN_KRATKO[wd]} ${dd}.${mm}.`;
}

/** Istorija završavanja zadataka — koji dani u nedelji korisniku najbolje leže. */
export function analyzeTaskHistory(tasks: Task[], now: Date = new Date()): TaskHistoryProfile {
  const completedByWeekday = [0, 0, 0, 0, 0, 0, 0];
  const cutoff = startOfDay(now).getTime() - 28 * 86400000;
  let totalCompleted = 0;
  let estimateSum = 0;
  let estimateCount = 0;

  for (const t of tasks) {
    if (t.completed && t.completedAt) {
      const ts = new Date(t.completedAt);
      if (!Number.isNaN(ts.getTime()) && ts.getTime() >= cutoff) {
        completedByWeekday[weekdayIndex(ts)] += 1;
        totalCompleted += 1;
      }
    }
    if (typeof t.estimatedMinutes === 'number' && t.estimatedMinutes > 0) {
      estimateSum += t.estimatedMinutes;
      estimateCount += 1;
    }
  }

  const preferredWeekdays = [0, 1, 2, 3, 4, 5, 6].sort(
    (a, b) => completedByWeekday[b] - completedByWeekday[a] || a - b,
  );

  return {
    completedByWeekday,
    totalCompleted,
    preferredWeekdays,
    avgEstimateMinutes: estimateCount > 0 ? Math.round(estimateSum / estimateCount) : 30,
  };
}

function unavailableFn(state: HouseState) {
  return (memberId: string, from: Date, to: Date): boolean =>
    state.availability.some(
      (a) => a.memberId === memberId && parseISO(a.from) <= to && parseISO(a.to) >= from,
    );
}

/** Moje nezavršene kućne smene za dati dan (rotacija + pasus). */
export function myHouseItemsForDay(
  state: HouseState,
  day: Date,
  memberId: string = state.currentUserId,
): WeeklyPlanItem[] {
  const dayKey = iso(day);
  const isUnavailable = unavailableFn(state);
  const items: WeeklyPlanItem[] = [];
  for (const task of state.tasks) {
    if (!task.active || !occursOn(task, day)) continue;
    const assignee = assigneeOn(task, day, isUnavailable);
    if (assignee !== memberId) continue;
    const key = periodKey(task, day);
    const shift = state.shifts.find((s) => s.taskId === task.id && s.key === key);
    if (shift?.status === 'done' || shift?.status === 'skipped') continue;
    items.push({
      kind: 'house',
      refId: `${task.id}@${key}`,
      title: task.name,
      date: dayKey,
      startTime: task.time,
      minutes: HOUSE_SHIFT_MINUTES,
      reason: 'Kućna smena',
    });
  }
  return items;
}

function isSchedulableTask(t: Task): boolean {
  return !t.completed && !t.houseTaskId && dueDayKey(t.dueDate) !== '';
}

function taskMinutes(t: Task): number {
  return typeof t.estimatedMinutes === 'number' && t.estimatedMinutes > 0 ? t.estimatedMinutes : 30;
}

function daysUntilDue(task: Task, today: Date): number {
  const due = parseISO(dueDayKey(task.dueDate));
  return Math.round((due.getTime() - today.getTime()) / 86400000);
}

/**
 * Deterministički nedeljni predlog:
 * - prekoračeni zadaci → danas;
 * - zadaci sa rokom u horizontu → najkasnije na dan roka, na najslobodniji
 *   dan uz bonus za dane kada korisnik inače završava zadatke;
 * - zadaci sa rokom posle horizonta → ravnomerno u horizont.
 */
export function buildLocalWeeklyPlan(input: WeeklyPlanInput): WeeklyPlanProposal {
  const now = input.now ?? new Date();
  const today = startOfDay(now);
  const horizon = planHorizon(now);
  const history = analyzeTaskHistory(input.tasks, now);
  const houseItemsByDay: WeeklyPlanItem[][] = horizon.map((d) =>
    input.house ? myHouseItemsForDay(input.house, d, input.memberId ?? input.house.currentUserId) : [],
  );

  const load = horizon.map((_, i) =>
    houseItemsByDay[i].reduce((sum, it) => sum + (it.minutes ?? HOUSE_SHIFT_MINUTES), 0),
  );
  const personalByDay: WeeklyPlanItem[][] = horizon.map(() => []);

  // Rasporedi zadatke u redosledu hitnosti; svaki utiče na opterećenje dana.
  const candidates = input.tasks
    .filter(isSchedulableTask)
    .sort((a, b) => {
      const da = daysUntilDue(a, today);
      const db = daysUntilDue(b, today);
      const ha = da < 0 ? 0 : 1;
      const hb = db < 0 ? 0 : 1;
      if (ha !== hb) return ha - hb;
      if (ha === 1 && da !== db) return da - db;
      if (ha === 0 && da !== db) return da - db; // stariji prekoračeni prvi
      const pa = PRIORITY_RANK[a.priority] ?? 2;
      const pb = PRIORITY_RANK[b.priority] ?? 2;
      if (pa !== pb) return pa - pb;
      return a.id.localeCompare(b.id);
    });

  for (const task of candidates) {
    const dueDiff = daysUntilDue(task, today);
    const maxIndex = dueDiff < 0 ? 0 : Math.min(WEEK_PLAN_DAYS - 1, dueDiff);
    const minutes = taskMinutes(task);

    let bestIndex = 0;
    let bestScore = Number.POSITIVE_INFINITY;
    for (let i = 0; i <= maxIndex; i++) {
      const wd = weekdayIndex(horizon[i]);
      const historyBonus = (history.completedByWeekday[wd] ?? 0) * 5;
      const capacityPenalty = load[i] + minutes > WEEK_PLAN_DAY_CAPACITY ? 60 : 0;
      const score = load[i] + capacityPenalty - historyBonus + i * 2;
      if (score < bestScore) {
        bestScore = score;
        bestIndex = i;
      }
    }

    load[bestIndex] += minutes;
    const reason =
      dueDiff < 0
        ? 'prekoračen rok'
        : dueDiff <= WEEK_PLAN_DAYS - 1
          ? 'predloženo pre roka'
          : 'ravnomerno u nedelji';
    personalByDay[bestIndex].push({
      kind: 'task',
      refId: task.id,
      title: task.title,
      date: iso(horizon[bestIndex]),
      minutes,
      priority: task.priority,
      reason,
    });
  }

  const days: WeeklyPlanDay[] = horizon.map((d, i) => {
    const items = [...houseItemsByDay[i], ...personalByDay[i]].sort((a, b) => {
      const ta = a.startTime || '';
      const tb = b.startTime || '';
      if (ta && tb && ta !== tb) return ta.localeCompare(tb);
      if (ta && !tb) return -1;
      if (!ta && tb) return 1;
      if (a.kind !== b.kind) return a.kind === 'house' ? -1 : 1;
      return (PRIORITY_RANK[a.priority ?? 'medium'] ?? 2) - (PRIORITY_RANK[b.priority ?? 'medium'] ?? 2);
    });
    return {
      date: iso(d),
      weekday: weekdayIndex(d),
      label: dayLabel(d),
      items,
    };
  });

  return {
    days,
    source: 'local',
    generatedAt: now.toISOString(),
  };
}

/** Prompt za Gemini: isti podaci koje lokalni plan koristi + stroga JSON šema. */
export function buildWeeklyPlanPrompt(input: WeeklyPlanInput): string {
  const now = input.now ?? new Date();
  const today = startOfDay(now);
  const horizon = planHorizon(now);
  const history = analyzeTaskHistory(input.tasks, now);
  const local = buildLocalWeeklyPlan(input);

  const personal = input.tasks
    .filter(isSchedulableTask)
    .map((t) => ({
      id: t.id,
      title: t.title,
      priority: t.priority,
      dueDate: dueDayKey(t.dueDate),
      estimatedMinutes: taskMinutes(t),
      overdue: daysUntilDue(t, today) < 0,
    }));

  const house = local.days
    .flatMap((d) => d.items.filter((it) => it.kind === 'house'))
    .map((it) => ({ title: it.title, date: it.date, time: it.startTime || null }));

  return `You are a practical weekly planner. Propose a schedule for the next 7 days (${iso(horizon[0])} .. ${iso(horizon[horizon.length - 1])}).

Rules:
- Assign every personal task id to exactly one date inside the 7-day window.
- Never schedule a task after its dueDate; overdue tasks go on the first day.
- Spread work across days (about ${WEEK_PLAN_DAY_CAPACITY} minutes/day max), respecting preferred weekdays.
- House shifts are fixed and already placed; do not move them.
- Respond in Serbian (Latin script), concise.

Task history:
${JSON.stringify({ preferredWeekdays: history.preferredWeekdays, completedByWeekday: history.completedByWeekday, avgEstimateMinutes: history.avgEstimateMinutes })}

Days: ${JSON.stringify(horizon.map((d) => ({ date: iso(d), weekday: weekdayIndex(d) })))}
House shifts (fixed): ${JSON.stringify(house)}
Personal tasks: ${JSON.stringify(personal)}

Return ONLY valid JSON (no markdown):
{
  "summary": "one short sentence about the week",
  "days": [
    { "date": "yyyy-mm-dd", "taskIds": ["task-id-1", "task-id-2"] }
  ]
}`;
}

function stripFences(text: string): string {
  return text.replace(/```(?:json)?/gi, '').trim();
}

function extractJsonValue(raw: unknown): any {
  if (raw && typeof raw === 'object') return raw;
  if (typeof raw !== 'string') return null;
  const cleaned = stripFences(raw);
  try {
    return JSON.parse(cleaned);
  } catch {
    const objMatch = cleaned.match(/\{[\s\S]*\}/);
    if (!objMatch) return null;
    try {
      return JSON.parse(objMatch[0]);
    } catch {
      return null;
    }
  }
}

/**
 * AI odgovor → validan predlog. Nepoznati id-jevi i datumi van horizonta se
 * ignorišu; zadatak koji AI zaboravi pada na lokalni raspored. Vraća null
 * ako odgovor uopšte nema prepoznatljivu listu dana.
 */
export function parseWeeklyPlanProposal(raw: unknown, input: WeeklyPlanInput): WeeklyPlanProposal | null {
  const parsed = extractJsonValue(raw);
  if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.days)) return null;

  const now = input.now ?? new Date();
  const local = buildLocalWeeklyPlan(input);
  const horizonKeys = local.days.map((d) => d.date);
  const personalTasks = new Map(
    input.tasks.filter(isSchedulableTask).map((t) => [t.id, t]),
  );
  const houseByDate = new Map<string, WeeklyPlanItem[]>();
  for (const d of local.days) {
    houseByDate.set(d.date, d.items.filter((it) => it.kind === 'house'));
  }

  const assigned = new Map<string, string>();
  for (const entry of parsed.days) {
    if (!entry || typeof entry !== 'object') continue;
    const date = typeof entry.date === 'string' ? entry.date.slice(0, 10) : '';
    if (!horizonKeys.includes(date)) continue;
    const ids: unknown[] = Array.isArray(entry.taskIds)
      ? entry.taskIds
      : Array.isArray(entry.tasks)
        ? entry.tasks
        : [];
    for (const id of ids) {
      if (typeof id !== 'string') continue;
      const task = personalTasks.get(id);
      if (!task) continue;
      if (assigned.has(id)) continue;
      // Ne dozvoli AI-ju da zadatak pomeri posle njegovog roka.
      if (date > dueDayKey(task.dueDate)) continue;
      assigned.set(id, date);
    }
  }

  if (assigned.size === 0) return null;

  const itemsByDate = new Map<string, WeeklyPlanItem[]>();
  for (const date of horizonKeys) itemsByDate.set(date, [...(houseByDate.get(date) ?? [])]);

  // Zadatak koji AI nije rasporedio ostaje na lokalnom danu.
  for (const [id, task] of personalTasks) {
    const date = assigned.get(id) ?? local.days.find((d) => d.items.some((it) => it.kind === 'task' && it.refId === id))?.date;
    if (!date) continue;
    itemsByDate.get(date)?.push({
      kind: 'task',
      refId: task.id,
      title: task.title,
      date,
      minutes: taskMinutes(task),
      priority: task.priority,
      reason: assigned.has(id) ? 'AI raspored' : 'lokalni raspored',
    });
  }

  const days: WeeklyPlanDay[] = local.days.map((d) => {
    const items = [...(itemsByDate.get(d.date) ?? [])].sort((a, b) => {
      const ta = a.startTime || '';
      const tb = b.startTime || '';
      if (ta && tb && ta !== tb) return ta.localeCompare(tb);
      if (ta && !tb) return -1;
      if (!ta && tb) return 1;
      if (a.kind !== b.kind) return a.kind === 'house' ? -1 : 1;
      return (PRIORITY_RANK[a.priority ?? 'medium'] ?? 2) - (PRIORITY_RANK[b.priority ?? 'medium'] ?? 2);
    });
    return { ...d, items };
  });

  const summary = typeof parsed.summary === 'string' ? parsed.summary.trim().slice(0, 300) : undefined;
  return {
    days,
    source: 'ai',
    summary: summary || undefined,
    generatedAt: now.toISOString(),
  };
}

/**
 * Predlog → izmene `dueDate`-a (datum ostaje, vreme iz originalnog roka se
 * čuva; ako ga nema, 18:00). Vraća samo zadatke kojima se dan stvarno menja.
 */
export function buildWeeklyPlanDueUpdates(
  proposal: WeeklyPlanProposal,
  tasks: Task[],
): { taskId: string; dueDate: string }[] {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const updates: { taskId: string; dueDate: string }[] = [];
  const seen = new Set<string>();
  for (const day of proposal.days) {
    for (const item of day.items) {
      if (item.kind !== 'task' || seen.has(item.refId)) continue;
      seen.add(item.refId);
      const task = byId.get(item.refId);
      if (!task || task.completed) continue;
      if (dueDayKey(task.dueDate) === item.date) continue;
      const time = /^\d{4}-\d{2}-\d{2}T(\d{2}:\d{2})/.exec(task.dueDate)?.[1] ?? '18:00';
      updates.push({ taskId: task.id, dueDate: `${item.date}T${time}` });
    }
  }
  return updates;
}
