/**
 * DoIT — House modul: most ka Fitnesu (Faza 2, tačka 2).
 *
 * Kućne smene donose fitnes XP: svaka završena smena = HOUSE_SHIFT_XP (10 XP),
 * isto kao 10 kućnih bodova u tekućem mesecu. XP se NE upisuje u
 * `fitnessStats.xp` — izvodi se deterministički iz `HouseState.shifts`, pa su
 * undo (`uncompleteShift`), reload i cloud sync automatski tačni bez migracija.
 *
 * `unifiedProfile` spaja fitnes XP iz treninga i XP iz kuće u jedan profil
 * (ukupan XP, rang, progres ka sledećem rangu) + kućne bodove tekućeg meseca.
 */
import type { FitnessStats, Rank, RankInfo } from '../types';
import { calculateRank, getProgressToNextRank, getRankInfo } from '../utils/fitness';
import type { HouseShift, HouseState } from './types';

export const HOUSE_SHIFT_XP = 10;

export interface HouseXPSummary {
  memberId: string;
  /** ukupan XP iz završenih kućnih smena (sve vreme) */
  xp: number;
  /** ukupno završenih smena */
  shifts: number;
  /** završene smene u tekućem mesecu */
  monthShifts: number;
  /** kućni bodovi tekućeg meseca (10 po smeni — isto kao monthlyScores) */
  monthPoints: number;
}

export interface UnifiedProfile {
  workoutXP: number;
  houseXP: number;
  totalXP: number;
  rank: Rank;
  rankInfo: RankInfo;
  progress: ReturnType<typeof getProgressToNextRank>;
  monthPoints: number;
  shifts: number;
  monthShifts: number;
}

export const EMPTY_HOUSE_XP_SUMMARY: HouseXPSummary = {
  memberId: '',
  xp: 0,
  shifts: 0,
  monthShifts: 0,
  monthPoints: 0,
};

function monthPrefix(now: Date): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

/** Završena smena koja se pripisuje članu (isti uslov kao monthlyScores). */
function isOwnDoneShift(sh: HouseShift, memberId: string): boolean {
  return sh.status === 'done' && sh.completedBy === memberId && !!sh.completedAt;
}

/** XP iz kućnih smena za člana — 10 XP po završenoj smeni. */
export function houseXPFor(shifts: readonly HouseShift[], memberId: string): number {
  let count = 0;
  for (const sh of shifts) {
    if (isOwnDoneShift(sh, memberId)) count += 1;
  }
  return count * HOUSE_SHIFT_XP;
}

/** Sažetak kućnih XP/bodova za trenutnog člana (default: `s.currentUserId`). */
export function houseXPSummary(
  s: HouseState,
  memberId: string = s.currentUserId,
  now: Date = new Date(),
): HouseXPSummary {
  const prefix = monthPrefix(now);
  let shifts = 0;
  let monthShifts = 0;
  for (const sh of s.shifts) {
    if (!isOwnDoneShift(sh, memberId)) continue;
    shifts += 1;
    if (sh.completedAt!.slice(0, 7) === prefix) monthShifts += 1;
  }
  return {
    memberId,
    xp: shifts * HOUSE_SHIFT_XP,
    shifts,
    monthShifts,
    monthPoints: monthShifts * HOUSE_SHIFT_XP,
  };
}

/**
 * Fitnes statistika sa dodatim XP-om iz kuće (novi objekat; original se ne menja).
 * Kad je bonus 0, vraća isti objekat bez alokacije.
 */
export function withHouseXP(stats: FitnessStats, bonusXP: number): FitnessStats {
  const bonus = Math.max(0, Math.round(bonusXP));
  if (bonus === 0) return stats;
  const xp = stats.xp + bonus;
  return { ...stats, xp, rank: calculateRank(xp) };
}

/** Jedinstveni profil: trening XP + kuća XP = ukupan XP i rang, plus kućni bodovi. */
export function unifiedProfile(stats: FitnessStats, house: HouseXPSummary): UnifiedProfile {
  const totalXP = stats.xp + house.xp;
  const rank = calculateRank(totalXP);
  return {
    workoutXP: stats.xp,
    houseXP: house.xp,
    totalXP,
    rank,
    rankInfo: getRankInfo(rank),
    progress: getProgressToNextRank(totalXP),
    monthPoints: house.monthPoints,
    shifts: house.shifts,
    monthShifts: house.monthShifts,
  };
}
