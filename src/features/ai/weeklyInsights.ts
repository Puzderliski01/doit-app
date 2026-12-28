/**
 * DoIT — Faza 4 / 5: Chatty uvidi (čista logika, bez React-a).
 *
 * "Kako mi je prošla nedelja?" → odgovor sa brojkama. Deterministički presek
 * poslednjih 7 dana (danas uključen): zadaci, kućne smene i treninzi, plus
 * lokalni odgovarač na srpska pitanja i prompt/parser za Gemini komentar.
 */
import type { FitnessEntry, Task } from '../../types';
import type { HouseState } from '../../house/types';
import { DAN_KRATKO, addDays, assigneeOn, iso, occursOn, parseISO, periodKey } from '../../house/dates';
import { srPlural } from '../../house/coach';

export const WEEKLY_INSIGHTS_DAYS = 7;
export const WEEKLY_INSIGHTS_MAX_ANSWER = 500;

export interface WeeklyInsightsInput {
  tasks: Task[];
  house?: HouseState | null;
  /** Podrazumevano: house.currentUserId */
  memberId?: string;
  fitnessEntries?: FitnessEntry[];
  now?: Date;
}

export interface WeeklyDaySlice {
  date: string;
  /** pon/uto/sre… */
  label: string;
  completed: number;
}

export interface WeeklyTaskStats {
  completed: number;
  prevCompleted: number;
  delta: number;
  created: number;
  pending: number;
  overdue: number;
  byDay: WeeklyDaySlice[];
  bestDay: WeeklyDaySlice | null;
  /** completed / (completed + overdue) u %, cap 100; 0 ako nema ni jednog ni drugog */
  completionRate: number;
}

export interface WeeklyHouseStats {
  assigned: number;
  done: number;
  missed: number;
  open: number;
  completionRate: number;
}

export interface WeeklyFitnessStats {
  workouts: number;
  activeDays: number;
  volume: number;
  volumeUnit: 'kg' | 'lbs';
  durationMinutes: number;
}

export interface WeeklyInsights {
  period: { start: string; end: string; days: number };
  tasks: WeeklyTaskStats;
  /** null kada kuća nije prosleđena */
  house: WeeklyHouseStats | null;
  fitness: WeeklyFitnessStats;
  /** kratka linija za karticu: "5 zadataka · 3/4 smene · 2 treninga" */
  headline: string;
}

export type WeeklyQuestionIntent =
  | 'summary'
  | 'tasks'
  | 'overdue'
  | 'house'
  | 'fitness'
  | 'best_day'
  | 'comparison'
  | 'rate';

export interface WeeklyAnswer {
  intent: WeeklyQuestionIntent;
  text: string;
}

export const WEEKLY_QUESTION_CHIPS: { label: string; intent: WeeklyQuestionIntent }[] = [
  { label: 'Kako mi je prošla nedelja?', intent: 'summary' },
  { label: 'Koliko zadataka?', intent: 'tasks' },
  { label: 'Kako ide kuća?', intent: 'house' },
  { label: 'Trening?', intent: 'fitness' },
];

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function dayKeyFromRaw(raw: string | undefined | null): string | null {
  if (!raw) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return null;
  return iso(d);
}

function weekdayIndexOf(d: Date): number {
  return d.getDay() === 0 ? 6 : d.getDay() - 1;
}

function percent(part: number, whole: number): number {
  return whole > 0 ? Math.min(100, Math.round((part / whole) * 100)) : 0;
}

function unavailableFn(house: HouseState) {
  return (memberId: string, from: Date, to: Date): boolean =>
    house.availability.some(
      (a) => a.memberId === memberId && parseISO(a.from) <= to && parseISO(a.to) >= from,
    );
}

/** Presek poslednjih 7 dana (danas uključen) — zadaci, kućne smene, treninzi. */
export function computeWeeklyInsights(input: WeeklyInsightsInput): WeeklyInsights {
  const now = input.now ?? new Date();
  const today = startOfDay(now);
  const todayKey = iso(today);
  const start = addDays(today, -(WEEKLY_INSIGHTS_DAYS - 1));
  const startKey = iso(start);
  const prevStart = addDays(start, -WEEKLY_INSIGHTS_DAYS);
  const prevEnd = addDays(start, -1);
  const prevStartKey = iso(prevStart);
  const prevEndKey = iso(prevEnd);

  const inWindow = (key: string | null, from: string, to: string): boolean =>
    key !== null && key >= from && key <= to;

  const personal = input.tasks.filter((t) => !t.houseTaskId);

  const byDayMap = new Map<string, number>();
  for (let i = 0; i < WEEKLY_INSIGHTS_DAYS; i++) {
    byDayMap.set(iso(addDays(start, i)), 0);
  }

  let completed = 0;
  let created = 0;
  let pending = 0;
  let overdue = 0;
  let prevCompleted = 0;

  for (const t of personal) {
    if (t.completed) {
      const doneKey = dayKeyFromRaw(t.completedAt);
      if (inWindow(doneKey, startKey, todayKey)) {
        completed += 1;
        byDayMap.set(doneKey!, (byDayMap.get(doneKey!) ?? 0) + 1);
      } else if (inWindow(doneKey, prevStartKey, prevEndKey)) {
        prevCompleted += 1;
      }
    } else {
      pending += 1;
      const due = new Date(t.dueDate);
      if (!Number.isNaN(due.getTime()) && due.getTime() < now.getTime()) overdue += 1;
    }
    if (inWindow(dayKeyFromRaw(t.createdAt), startKey, todayKey)) created += 1;
  }

  const byDay: WeeklyDaySlice[] = [];
  for (let i = 0; i < WEEKLY_INSIGHTS_DAYS; i++) {
    const d = addDays(start, i);
    const key = iso(d);
    byDay.push({
      date: key,
      label: DAN_KRATKO[weekdayIndexOf(d)],
      completed: byDayMap.get(key) ?? 0,
    });
  }

  let bestDay: WeeklyDaySlice | null = null;
  for (const slice of byDay) {
    if (slice.completed > 0 && (!bestDay || slice.completed > bestDay.completed)) bestDay = slice;
  }

  const taskStats: WeeklyTaskStats = {
    completed,
    prevCompleted,
    delta: completed - prevCompleted,
    created,
    pending,
    overdue,
    byDay,
    bestDay,
    completionRate: percent(completed, completed + overdue),
  };

  // --- Kuća: moje smene u prozoru ---
  let houseStats: WeeklyHouseStats | null = null;
  if (input.house) {
    const house = input.house;
    const memberId = input.memberId ?? house.currentUserId;
    const isUnavailable = unavailableFn(house);
    const seen = new Set<string>();
    let done = 0;
    let missed = 0;
    let open = 0;

    for (let i = 0; i < WEEKLY_INSIGHTS_DAYS; i++) {
      const day = addDays(start, i);
      const isToday = iso(day) === todayKey;
      for (const task of house.tasks) {
        if (!occursOn(task, day)) continue;
        const key = periodKey(task, day);
        const dedupe = `${task.id}@${key}`;
        if (seen.has(dedupe)) continue;
        seen.add(dedupe);
        if (assigneeOn(task, day, isUnavailable) !== memberId) continue;
        const sh = house.shifts.find((s) => s.taskId === task.id && s.key === key);
        const status = sh?.status ?? 'open';
        if (status === 'done') done += 1;
        else if (status === 'skipped') continue;
        else if (isToday) open += 1;
        else missed += 1;
      }
    }

    houseStats = {
      assigned: done + missed + open,
      done,
      missed,
      open,
      completionRate: percent(done, done + missed + open),
    };
  }

  // --- Fitnes ---
  let workouts = 0;
  let volume = 0;
  let durationMinutes = 0;
  let volumeUnit: 'kg' | 'lbs' = 'kg';
  const activeDaySet = new Set<string>();
  for (const e of input.fitnessEntries ?? []) {
    const key = dayKeyFromRaw(e.createdAt || e.date);
    if (!inWindow(key, startKey, todayKey)) continue;
    workouts += 1;
    activeDaySet.add(key!);
    volume += Number.isFinite(e.totalVolume) ? e.totalVolume : 0;
    durationMinutes += Number.isFinite(e.durationMinutes) ? Number(e.durationMinutes) : 0;
    if (e.weightUnit === 'kg' || e.weightUnit === 'lbs') volumeUnit = e.weightUnit;
  }

  const fitnessStats: WeeklyFitnessStats = {
    workouts,
    activeDays: activeDaySet.size,
    volume: Math.round(volume),
    volumeUnit,
    durationMinutes: Math.round(durationMinutes),
  };

  const parts: string[] = [
    `${completed} ${srPlural(completed, 'zadatak', 'zadatka', 'zadataka')}`,
  ];
  if (houseStats) {
    parts.push(`${houseStats.done}/${houseStats.assigned} ${srPlural(houseStats.assigned, 'smena', 'smene', 'smena')}`);
  }
  parts.push(`${workouts} ${srPlural(workouts, 'trening', 'treninga', 'treninga')}`);

  return {
    period: { start: startKey, end: todayKey, days: WEEKLY_INSIGHTS_DAYS },
    tasks: taskStats,
    house: houseStats,
    fitness: fitnessStats,
    headline: parts.join(' · '),
  };
}

function normalizeQuestion(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/đ/g, 'dj')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function pluralTasks(n: number): string {
  return `${n} ${srPlural(n, 'zadatak', 'zadatka', 'zadataka')}`;
}

function pluralShifts(n: number): string {
  return `${n} ${srPlural(n, 'smena', 'smene', 'smena')}`;
}

function pluralWorkouts(n: number): string {
  return `${n} ${srPlural(n, 'trening', 'treninga', 'treninga')}`;
}

/** Deterministički odgovor na srpsko pitanje o nedelji — uvek sa brojkama. */
export function answerWeeklyQuestion(question: string, insights: WeeklyInsights): WeeklyAnswer {
  const q = normalizeQuestion(question);
  const t = insights.tasks;
  const h = insights.house;
  const f = insights.fitness;

  const has = (...needles: string[]): boolean => needles.some((n) => q.includes(n));

  let intent: WeeklyQuestionIntent = 'summary';
  if (has('najbolji dan', 'najjaci dan', 'najvise')) intent = 'best_day';
  else if (has('uporedi', 'prethodna nedelja', 'razlika', 'prosle nedelje', 'nego prosle', 'proslom nedeljom')) intent = 'comparison';
  else if (has('kuca', 'kucu', 'kuce', 'smen', 'domacinstv')) intent = 'house';
  else if (has('treni', 'fitnes', 'vezb', 'teretan')) intent = 'fitness';
  else if (has('zakasn', 'overdue', 'propust', 'probio', 'rok')) intent = 'overdue';
  else if (has('procen', 'stopa', 'uspes', 'efikas')) intent = 'rate';
  else if (has('koliko', 'zadat', 'task', 'posl')) intent = 'tasks';
  else intent = 'summary';

  let text: string;
  switch (intent) {
    case 'best_day':
      text = t.bestDay
        ? `Najviše završenih zadataka: ${t.bestDay.label} (${pluralTasks(t.bestDay.completed)}).`
        : 'Ove nedelje još nema završenih zadataka — prvi je najbolji dan.';
      break;
    case 'comparison': {
      const sign = t.delta > 0 ? `+${t.delta}` : String(t.delta);
      const word = t.delta > 0 ? 'više' : t.delta < 0 ? 'manje' : 'isto';
      text = `Ove nedelje ${pluralTasks(t.completed)} vs prošle ${pluralTasks(t.prevCompleted)} (${sign}, ${word}). U toku: ${pluralTasks(t.pending)}.`;
      break;
    }
    case 'house':
      if (!h) {
        text = 'Kuća nije povezana sa ovim profilom — uključi je u tabu Kuća da bih brojao smene.';
      } else if (h.assigned === 0) {
        text = 'Ove nedelje nemaš dodeljenih kućnih smena.';
      } else {
        text =
          `Kuća ove nedelje: ${h.done}/${h.assigned} ${srPlural(h.assigned, 'smena', 'smene', 'smena')} završeno (${h.completionRate}%)` +
          `, propušteno ${h.missed}, otvoreno ${h.open}.`;
      }
      break;
    case 'fitness':
      text =
        f.workouts === 0
          ? 'Ove nedelje nema treninga. Prvi sledeći upiši kroz Workout Mode.'
          : `Trening ove nedelje: ${pluralWorkouts(f.workouts)} u ${f.activeDays} ${srPlural(f.activeDays, 'dan', 'dana', 'dana')}` +
            `, volumen ${f.volume} ${f.volumeUnit}` +
            `${f.durationMinutes > 0 ? `, ${f.durationMinutes} min` : ''}.`;
      break;
    case 'overdue':
      text = `U zakašnjenju: ${pluralTasks(t.overdue)}. Završeno ove nedelje: ${pluralTasks(t.completed)}. U toku: ${pluralTasks(t.pending)}.`;
      break;
    case 'rate':
      text = `Stopa završavanja: ${t.completionRate}% (${pluralTasks(t.completed)} završeno, ${pluralTasks(t.overdue)} u zakašnjenju).`;
      break;
    case 'tasks': {
      const best = t.bestDay ? ` Najbolji dan: ${t.bestDay.label} (${t.bestDay.completed}).` : '';
      text = `Ove nedelje: ${pluralTasks(t.completed)} završeno, ${pluralTasks(t.pending)} u toku, ${pluralTasks(t.overdue)} u zakašnjenju.${best}`;
      break;
    }
    case 'summary':
    default: {
      const housePart = h
        ? ` Kuća: ${h.done}/${h.assigned} ${srPlural(h.assigned, 'smena', 'smene', 'smena')}.`
        : '';
      const best = t.bestDay ? ` Najbolji dan: ${t.bestDay.label} (${t.bestDay.completed}).` : '';
      const trend =
        t.delta === 0
          ? ' isto kao prošle nedelje'
          : t.delta > 0
            ? ` +${t.delta} u odnosu na prošlu nedelju`
            : ` ${t.delta} u odnosu na prošlu nedelju`;
      text =
        `Ove nedelje (${insights.period.start} – ${insights.period.end}): ${pluralTasks(t.completed)} završeno (${trend.trim()}), ` +
        `${pluralTasks(t.pending)} u toku, ${pluralTasks(t.overdue)} u zakašnjenju.${best}` +
        `${housePart} Trening: ${pluralWorkouts(f.workouts)}.`;
      break;
    }
  }

  return { intent, text };
}

/** Prompt za Gemini: kratak čitljiv odgovor na pitanje, oslonjen na brojke. */
export function buildWeeklyInsightsPrompt(question: string, insights: WeeklyInsights): string {
  const numbers = {
    period: insights.period,
    tasks: {
      completed: insights.tasks.completed,
      prevCompleted: insights.tasks.prevCompleted,
      delta: insights.tasks.delta,
      created: insights.tasks.created,
      pending: insights.tasks.pending,
      overdue: insights.tasks.overdue,
      completionRate: insights.tasks.completionRate,
      byDay: insights.tasks.byDay,
      bestDay: insights.tasks.bestDay,
    },
    house: insights.house,
    fitness: insights.fitness,
  };
  return `You are DoIT's concise weekly coach. Answer the user's question in Serbian (Latin script), 1-3 short sentences, friendly and practical, using ONLY the numbers below. Include concrete numbers. Plain text only (no markdown, no JSON).

Question: ${question}

Week numbers: ${JSON.stringify(numbers)}`;
}

/** AI odgovor je čist tekst — skida markdown i cap-uje na 500 znakova. */
export function parseWeeklyInsightsAnswer(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw
    .replace(/```(?:\w+)?/g, '')
    .replace(/^#+\s*/gm, '')
    .replace(/\*\*/g, '')
    .trim();
  if (!cleaned) return null;
  return cleaned.length > WEEKLY_INSIGHTS_MAX_ANSWER
    ? `${cleaned.slice(0, WEEKLY_INSIGHTS_MAX_ANSWER - 1).trimEnd()}…`
    : cleaned;
}
