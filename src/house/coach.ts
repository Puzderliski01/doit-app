/**
 * DoIT — Faza 4 / 3: Kuća coach (čista logika, bez React-a).
 *
 * Nedeljni presek kućnih smena (ponedeljak–nedelja) po članu i kratki uvidi
 * na srpskom: ko kasni sa smenama, šta čeka na listi za kupovinu, da li je
 * sve završeno. Predlog podsetnika se šalje kao in-app notifikacija.
 */
import type { HouseMember, HouseState } from './types';
import { addDays, assigneeOn, iso, occursOn, parseISO, periodKey, weekStart } from './dates';

export interface MemberWeeklyStats {
  memberId: string;
  name: string;
  emoji: string;
  role: HouseMember['role'];
  /** smene dodeljene članu u ovoj nedelji (pon–ned) */
  assigned: number;
  /** završene smene ove nedelje */
  done: number;
  /** propuštene: otvorene smene čiji je dan već prošao */
  missed: number;
  /** otvorene smene danas ili u narednim danima */
  open: number;
  /** završeno danas */
  doneToday: number;
  /** done / assigned (0 ako nema dodeljenih) */
  completionRate: number;
}

export interface HouseWeekSummary {
  weekStart: string;
  weekEnd: string;
  members: MemberWeeklyStats[];
  totalAssigned: number;
  totalDone: number;
  totalMissed: number;
  totalOpen: number;
}

export type CoachInsightKind = 'member_behind' | 'shopping' | 'all_done' | 'on_track' | 'empty';
export type CoachTone = 'warn' | 'info' | 'positive' | 'success';

export interface CoachReminder {
  memberId: string;
  title: string;
  message: string;
}

export interface CoachInsight {
  id: string;
  kind: CoachInsightKind;
  tone: CoachTone;
  title: string;
  message: string;
  memberId?: string;
  reminder?: CoachReminder;
}

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function unavailableFn(state: HouseState) {
  return (memberId: string, from: Date, to: Date): boolean =>
    state.availability.some(
      (a) => a.memberId === memberId && parseISO(a.from) <= to && parseISO(a.to) >= from,
    );
}

/** Srpski plural: 1 smena, 2–4 smene, 5+ smena (po mod 10/100). */
export function srPlural(n: number, one: string, few: string, many: string): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}

/** Nedeljni presek po članu kuće za nedelju koja sadrži `now` (pon–ned). */
export function memberWeeklyStats(state: HouseState, now: Date = new Date()): HouseWeekSummary {
  const monday = weekStart(now);
  const today = startOfDay(now);
  const isUnavailable = unavailableFn(state);

  const byMember = new Map<string, MemberWeeklyStats>();
  for (const m of state.members) {
    byMember.set(m.id, {
      memberId: m.id,
      name: m.name,
      emoji: m.emoji,
      role: m.role,
      assigned: 0,
      done: 0,
      missed: 0,
      open: 0,
      doneToday: 0,
      completionRate: 0,
    });
  }

  // Dedupe: weekly/biweekly zadatak ima isti periodKey kroz sve dane nedelje.
  const seen = new Set<string>();

  for (let i = 0; i < 7; i++) {
    const day = addDays(monday, i);
    const dayKey = iso(day);
    const isPast = day.getTime() < today.getTime();
    const isToday = dayKey === iso(today);

    for (const task of state.tasks) {
      if (!occursOn(task, day)) continue;
      const key = periodKey(task, day);
      const dedupeKey = `${task.id}@${key}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);

      const assigneeId = assigneeOn(task, day, isUnavailable);
      if (!assigneeId) continue;
      const stats = byMember.get(assigneeId);
      if (!stats) continue;

      const shift = state.shifts.find((s) => s.taskId === task.id && s.key === key);
      const status = shift?.status ?? 'open';

      stats.assigned += 1;
      if (status === 'done') {
        stats.done += 1;
        if (isToday) stats.doneToday += 1;
      } else if (status === 'open') {
        if (isPast) stats.missed += 1;
        else stats.open += 1;
      }
    }
  }

  const members = [...byMember.values()].map((m) => ({
    ...m,
    completionRate: m.assigned > 0 ? m.done / m.assigned : 0,
  }));

  return {
    weekStart: iso(monday),
    weekEnd: iso(addDays(monday, 6)),
    members,
    totalAssigned: members.reduce((sum, m) => sum + m.assigned, 0),
    totalDone: members.reduce((sum, m) => sum + m.done, 0),
    totalMissed: members.reduce((sum, m) => sum + m.missed, 0),
    totalOpen: members.reduce((sum, m) => sum + m.open, 0),
  };
}

/** Predlog in-app notifikacije (podsetnik članu koji kasni sa smenama). */
export function buildCoachReminder(stats: MemberWeeklyStats): CoachReminder {
  const remaining = Math.max(0, stats.assigned - stats.done);
  const openPart = `${remaining} ${srPlural(remaining, 'otvorena smena', 'otvorene smene', 'otvorenih smena')}`;
  const missedPart =
    stats.missed > 0
      ? ` (${stats.missed} ${srPlural(stats.missed, 'propuštena', 'propuštene', 'propuštenih')})`
      : '';
  return {
    memberId: stats.memberId,
    title: `Podsetnik za kuću · ${stats.name}`,
    message: `${stats.name} — ${openPart} ove nedelje${missedPart}.`,
  };
}

/** Lista uvida za "Kuća coach" karticu. Deterministički, bez AI poziva. */
export function buildCoachInsights(state: HouseState, now: Date = new Date()): CoachInsight[] {
  const summary = memberWeeklyStats(state, now);
  const insights: CoachInsight[] = [];

  const behind = summary.members
    .filter((m) => m.assigned > 0 && m.done === 0 && m.missed > 0)
    .sort((a, b) => b.missed - a.missed || a.name.localeCompare(b.name));

  for (const m of behind) {
    insights.push({
      id: `member:${m.memberId}`,
      kind: 'member_behind',
      tone: 'warn',
      memberId: m.memberId,
      title: `Ove nedelje ${m.name} nije završio/la ništa`,
      message: `Završeno 0/${m.assigned} · propušteno ${m.missed}. Pošalji podsetnik?`,
      reminder: buildCoachReminder(m),
    });
  }

  const needed = state.list.filter((i) => i.status === 'needed');
  if (needed.length > 0) {
    const inMarket = state.inShoppingBy
      ? state.members.find((m) => m.id === state.inShoppingBy)
      : null;
    const turn = state.members.find((m) => m.id === state.shoppingTurnMemberId);
    let tail: string;
    if (inMarket) tail = `${inMarket.name} je trenutno u marketu.`;
    else if (turn) tail = `Na redu za kupovinu: ${turn.emoji} ${turn.name}.`;
    else tail = 'Niko nije na redu za kupovinu.';
    insights.push({
      id: 'shopping',
      kind: 'shopping',
      tone: 'info',
      title: `Na listi za kupovinu: ${needed.length} ${srPlural(needed.length, 'stavka', 'stavke', 'stavki')}`,
      message: tail,
    });
  }

  if (summary.totalAssigned > 0 && summary.totalDone === summary.totalAssigned) {
    insights.push({
      id: 'all_done',
      kind: 'all_done',
      tone: 'positive',
      title: 'Sve smene ove nedelje su završene',
      message: `Završeno ${summary.totalDone}/${summary.totalAssigned} smena. Kuća blista.`,
    });
  } else if (summary.totalAssigned > 0) {
    insights.push({
      id: 'on_track',
      kind: 'on_track',
      tone: 'info',
      title: behind.length > 0 ? 'Ostali idu po planu' : 'Kuća je na dobrom putu',
      message: `Završeno ${summary.totalDone} od ${summary.totalAssigned} smena · otvoreno ${summary.totalOpen}.`,
    });
  } else {
    insights.push({
      id: 'empty',
      kind: 'empty',
      tone: 'info',
      title: 'Ove nedelje nema dodeljenih smena',
      message:
        state.tasks.some((t) => t.active)
          ? 'Svi su na pasusu ili smene ne padaju na ovu nedelju.'
          : 'Dodaj prvi kućni zadatak u tabu Zadaci.',
    });
  }

  return insights;
}
