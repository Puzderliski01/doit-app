/**
 * DoIT — House modul: jedinstveni achievement-i (Faza 2, tačka 5).
 *
 * Jedan katalog za sve module:
 *  - fitness (postojeći `ACHIEVEMENTS` iz `utils/fitness.ts`),
 *  - house (prva smena, 10/50/100 smena, „7 dana bez izgubljene smene",
 *    „šef kuće meseca"),
 *  - tasks (završeni lični zadaci: 1/10/50/100).
 *
 * Sve se izvodi deterministički iz `FitnessStats + HouseState + Task[]`;
 * ništa se ne upisuje u profil, pa su undo / reload / cloud sync tačni sami
 * po sebi (isti princip kao `xpBridge.ts`).
 *
 * Čista logika (bez React-a) — koriste je `FitnessDashboard` i `HouseView`.
 */
import type { Achievement, FitnessStats, Rank, Task } from '../types';
import { ACHIEVEMENTS, RANKS, getUnlockedAchievements } from '../utils/fitness';
import { addDays, iso, parseISO } from './dates';
import { assignmentsOn } from './notify';
import { HOUSE_SHIFT_XP } from './xpBridge';
import type { HouseState } from './types';

export type AchievementSource = 'fitness' | 'house' | 'tasks';

export const ACHIEVEMENT_SOURCES: readonly AchievementSource[] = ['fitness', 'house', 'tasks'];

export const ACHIEVEMENT_SOURCE_LABEL: Record<AchievementSource, string> = {
  fitness: 'Fitness',
  house: 'House',
  tasks: 'Tasks',
};

export const ACHIEVEMENT_SOURCE_COLOR: Record<AchievementSource, string> = {
  fitness: '#c6a667',
  house: '#7f9c78',
  tasks: '#6e8ca0',
};

export type AchievementCategory = Achievement['category'] | 'house' | 'tasks';

export interface AchievementDef {
  id: string;
  name: string;
  description: string;
  icon: string;
  category: AchievementCategory;
  source: AchievementSource;
  requirement: number;
}

export interface UnifiedAchievement extends AchievementDef {
  /** 0..requirement */
  progress: number;
  unlocked: boolean;
}

export interface AchievementSummary {
  items: UnifiedAchievement[];
  unlocked: UnifiedAchievement[];
  locked: UnifiedAchievement[];
  unlockedCount: number;
  totalCount: number;
  bySource: Record<AchievementSource, { unlocked: number; total: number }>;
}

const FITNESS_DEFS: AchievementDef[] = ACHIEVEMENTS.map((a) => ({
  id: a.id,
  name: a.name,
  description: a.description,
  icon: a.icon,
  category: a.category,
  source: 'fitness',
  requirement: a.requirement,
}));

export const HOUSE_ACHIEVEMENTS: AchievementDef[] = [
  { id: 'house-first-shift', name: 'Helping Hand', description: 'Complete your first house shift', icon: '🧹', category: 'house', source: 'house', requirement: 1 },
  { id: 'house-shifts-10', name: 'Good Housemate', description: 'Complete 10 house shifts', icon: '🏡', category: 'house', source: 'house', requirement: 10 },
  { id: 'house-shifts-50', name: 'House Keeper', description: 'Complete 50 house shifts', icon: '🧽', category: 'house', source: 'house', requirement: 50 },
  { id: 'house-shifts-100', name: 'House Legend', description: 'Complete 100 house shifts', icon: '🏆', category: 'house', source: 'house', requirement: 100 },
  { id: 'house-streak-7', name: 'Clean Week', description: '7 days in a row without a missed house shift', icon: '📅', category: 'house', source: 'house', requirement: 7 },
  { id: 'house-chief-month', name: 'House Chief', description: 'Lead the house points in a month', icon: '👑', category: 'house', source: 'house', requirement: 1 },
];

export const TASK_ACHIEVEMENTS: AchievementDef[] = [
  { id: 'tasks-first', name: 'First Check', description: 'Complete your first task', icon: '✅', category: 'tasks', source: 'tasks', requirement: 1 },
  { id: 'tasks-10', name: 'Task Tackler', description: 'Complete 10 tasks', icon: '📝', category: 'tasks', source: 'tasks', requirement: 10 },
  { id: 'tasks-50', name: 'Task Master', description: 'Complete 50 tasks', icon: '🗂️', category: 'tasks', source: 'tasks', requirement: 50 },
  { id: 'tasks-100', name: 'Task Centurion', description: 'Complete 100 tasks', icon: '🎯', category: 'tasks', source: 'tasks', requirement: 100 },
];

export const UNIFIED_ACHIEVEMENTS: AchievementDef[] = [
  ...FITNESS_DEFS,
  ...HOUSE_ACHIEVEMENTS,
  ...TASK_ACHIEVEMENTS,
];

/** Koliko dana unazad se skenira za house streak (štiti od beskonačnog opsega). */
export const MAX_STREAK_LOOKBACK_DAYS = 400;

/* ===== house izvori ===== */

/** Završene smene koje se pripisuju članu (isti uslov kao `monthlyScores` / `xpBridge`). */
export function houseShiftsDoneBy(house: HouseState, memberId: string): number {
  let count = 0;
  for (const sh of house.shifts) {
    if (sh.status === 'done' && sh.completedBy === memberId && !!sh.completedAt) count += 1;
  }
  return count;
}

function monthPrefix(now: Date): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

/** Kućni bodovi tekućeg meseca po članu (10 bodova po završenoj smeni). */
export function houseMonthScores(house: HouseState, now: Date = new Date()): Record<string, number> {
  const prefix = monthPrefix(now);
  const out: Record<string, number> = {};
  for (const m of house.members) out[m.id] = 0;
  for (const sh of house.shifts) {
    if (sh.status !== 'done' || !sh.completedBy || !sh.completedAt) continue;
    if (sh.completedAt.slice(0, 7) !== prefix) continue;
    out[sh.completedBy] = (out[sh.completedBy] ?? 0) + HOUSE_SHIFT_XP;
  }
  return out;
}

/** Meseci (yyyy-mm) u kojima je član bio jedini vodeći po bodovima (sa > 0 bodova). */
export function houseChiefMonths(house: HouseState, memberId: string): string[] {
  const perMonth = new Map<string, Map<string, number>>();
  for (const sh of house.shifts) {
    if (sh.status !== 'done' || !sh.completedBy || !sh.completedAt) continue;
    const month = sh.completedAt.slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(month)) continue;
    let scores = perMonth.get(month);
    if (!scores) {
      scores = new Map();
      perMonth.set(month, scores);
    }
    scores.set(sh.completedBy, (scores.get(sh.completedBy) ?? 0) + HOUSE_SHIFT_XP);
  }

  const out: string[] = [];
  for (const [month, scores] of perMonth) {
    let best = 0;
    let leaders: string[] = [];
    for (const [id, points] of scores) {
      if (points > best) {
        best = points;
        leaders = [id];
      } else if (points === best) {
        leaders.push(id);
      }
    }
    if (best > 0 && leaders.length === 1 && leaders[0] === memberId) out.push(month);
  }
  return out.sort();
}

/**
 * "Čist" dan za člana: ima bar jednu svoju smenu tog dana i sve njegove smene
 * tog dana su završene (`done`). Dan bez smena ili sa otvorenom smenom prekida niz.
 */
function isCleanHouseDay(house: HouseState, memberId: string, day: Date): boolean {
  let assigned = 0;
  for (const a of assignmentsOn(house, day)) {
    if (a.assigneeId !== memberId) continue;
    assigned += 1;
    if (a.status !== 'done') return false;
  }
  return assigned > 0;
}

/**
 * Najduži niz uzastopnih "čistih" dana za člana ("7 dana bez izgubljene smene").
 * Skenira od najranije završene smene (min `completedAt` u kući) do danas,
 * najviše `MAX_STREAK_LOOKBACK_DAYS` dana unazad.
 */
export function bestHouseShiftStreak(
  house: HouseState,
  memberId: string,
  now: Date = new Date(),
): number {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const todayKey = iso(today);

  let earliest: string | null = null;
  for (const sh of house.shifts) {
    if (sh.status !== 'done' || !sh.completedAt) continue;
    const day = sh.completedAt.slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day > todayKey) continue;
    if (!earliest || day < earliest) earliest = day;
  }
  if (!earliest) return 0;

  const capStart = addDays(today, -(MAX_STREAK_LOOKBACK_DAYS - 1));
  const earliestDate = parseISO(earliest);
  const start = earliestDate > capStart ? earliestDate : capStart;

  let best = 0;
  let run = 0;
  for (let d = start; iso(d) <= todayKey; d = addDays(d, 1)) {
    if (isCleanHouseDay(house, memberId, d)) {
      run += 1;
      if (run > best) best = run;
    } else {
      run = 0;
    }
  }
  return best;
}

/** House achievement-i za jednog člana (koristi ih i HouseView kartica i unified katalog). */
export function houseAchievements(
  house: HouseState,
  memberId: string = house.currentUserId,
  now: Date = new Date(),
): UnifiedAchievement[] {
  const shifts = houseShiftsDoneBy(house, memberId);
  const streak = bestHouseShiftStreak(house, memberId, now);
  const chief = houseChiefMonths(house, memberId).length > 0;

  return HOUSE_ACHIEVEMENTS.map((def) => {
    let current = shifts;
    if (def.id === 'house-streak-7') current = streak;
    else if (def.id === 'house-chief-month') current = chief ? 1 : 0;
    const progress = Math.max(0, Math.min(def.requirement, current));
    return { ...def, progress, unlocked: progress >= def.requirement };
  });
}

/* ===== tasks izvor ===== */

export function completedTasksCount(tasks: readonly Task[]): number {
  let count = 0;
  for (const t of tasks) {
    if (t.completed) count += 1;
  }
  return count;
}

/* ===== fitness izvor ===== */

const RANK_GOALS: Record<string, Rank> = {
  'rank-rookie': 'Rookie I',
  'rank-soldier': 'Soldier I',
  'rank-master': 'Master I',
  'rank-titan': 'Titan I',
  'rank-spartan': 'Spartan',
};

const RANK_ORDER: Rank[] = RANKS.map((r) => r.rank);

function fitnessProgress(def: AchievementDef, stats: FitnessStats, unlocked: ReadonlySet<string>): number {
  switch (def.category) {
    case 'consistency':
      return stats.totalWorkouts ?? 0;
    case 'streak':
      return stats.bestStreak ?? 0;
    case 'volume':
      return stats.totalVolume ?? 0;
    case 'strength':
      return Object.keys(stats.personalRecords ?? {}).length;
    case 'milestone': {
      if (def.id === 'all-muscles') {
        return Object.values(stats.muscleGroupFrequency ?? {}).filter((c) => c > 0).length;
      }
      const goal = RANK_GOALS[def.id];
      if (goal) {
        const idx = RANK_ORDER.indexOf(stats.rank);
        const goalIdx = RANK_ORDER.indexOf(goal);
        return idx >= 0 && goalIdx >= 0 && idx >= goalIdx ? 1 : 0;
      }
      if (def.id === 'first-workout') return stats.totalWorkouts ?? 0;
      return unlocked.has(def.id) ? def.requirement : 0;
    }
    default:
      return unlocked.has(def.id) ? def.requirement : 0;
  }
}

/* ===== unified ===== */

export interface EvaluateAchievementsInput {
  /** Fitnes statistika (u dashboardu `effectiveStats` — sa kućnim XP-om). */
  stats: FitnessStats;
  house?: HouseState | null;
  tasks?: readonly Task[];
  now?: Date;
  /** Podrazumevano `house.currentUserId`. */
  memberId?: string;
}

/** Jedinstvena lista achievement-a sa progresom i brojem po izvoru. */
export function evaluateUnifiedAchievements(input: EvaluateAchievementsInput): AchievementSummary {
  const { stats, house = null, tasks = [], now = new Date() } = input;
  const memberId = input.memberId ?? house?.currentUserId ?? '';

  const unlockedFitness = new Set(getUnlockedAchievements(stats).map((a) => a.id));
  const houseItems = house ? houseAchievements(house, memberId, now) : null;
  const houseById = new Map<string, UnifiedAchievement>();
  if (houseItems) {
    for (const item of houseItems) houseById.set(item.id, item);
  }
  const doneTasks = completedTasksCount(tasks);

  const items: UnifiedAchievement[] = UNIFIED_ACHIEVEMENTS.map((def) => {
    if (def.source === 'fitness') {
      const progress = Math.max(0, Math.min(def.requirement, Math.floor(fitnessProgress(def, stats, unlockedFitness))));
      return { ...def, progress, unlocked: unlockedFitness.has(def.id) };
    }
    if (def.source === 'house') {
      const item = houseById.get(def.id);
      if (item) return item;
      return { ...def, progress: 0, unlocked: false };
    }
    const progress = Math.max(0, Math.min(def.requirement, doneTasks));
    return { ...def, progress, unlocked: progress >= def.requirement };
  });

  const bySource: Record<AchievementSource, { unlocked: number; total: number }> = {
    fitness: { unlocked: 0, total: 0 },
    house: { unlocked: 0, total: 0 },
    tasks: { unlocked: 0, total: 0 },
  };
  const unlocked: UnifiedAchievement[] = [];
  const locked: UnifiedAchievement[] = [];
  for (const item of items) {
    bySource[item.source].total += 1;
    if (item.unlocked) {
      bySource[item.source].unlocked += 1;
      unlocked.push(item);
    } else {
      locked.push(item);
    }
  }

  return {
    items,
    unlocked,
    locked,
    unlockedCount: unlocked.length,
    totalCount: items.length,
    bySource,
  };
}
