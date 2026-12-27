import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  EMPTY_HOUSE_XP_SUMMARY,
  HOUSE_SHIFT_XP,
  houseXPFor,
  houseXPSummary,
  unifiedProfile,
  withHouseXP,
} from '../src/house/xpBridge.ts';
import { DEFAULT_FITNESS_STATS, calculateRank, getProgressToNextRank, getRankInfo } from '../src/utils/fitness.ts';
import type { FitnessStats } from '../src/types.ts';
import type { HouseShift, HouseState } from '../src/house/types.ts';

const NOW = new Date(2026, 11, 27, 10, 0); // 27.12.2026.

function shift(over: Partial<HouseShift> = {}): HouseShift {
  return {
    taskId: 't1',
    key: '2026-12-27',
    status: 'done',
    completedBy: 'me',
    completedAt: '2026-12-27T09:15:00.000Z',
    ...over,
  };
}

function baseState(shifts: HouseShift[] = []): HouseState {
  return {
    house: { name: 'Test kuća', inviteCode: 'ABC123' },
    members: [
      { id: 'me', name: 'Stefan', emoji: '🦊', role: 'host' },
      { id: 'ana', name: 'Ana', emoji: '🦩', role: 'member' },
    ],
    currentUserId: 'me',
    tasks: [],
    shifts,
    availability: [],
    list: [],
    shoppingTurnMemberId: 'me',
    inShoppingBy: null,
    inShoppingAt: null,
    expenses: [],
    settlements: [],
  };
}

function stats(over: Partial<FitnessStats> = {}): FitnessStats {
  return {
    ...DEFAULT_FITNESS_STATS,
    personalRecords: {},
    muscleGroupFrequency: { ...DEFAULT_FITNESS_STATS.muscleGroupFrequency },
    weeklyVolume: [],
    exerciseHistory: {},
    ...over,
  };
}

describe('house/xpBridge — houseXPFor', () => {
  test('prazna lista smena → 0 XP', () => {
    assert.equal(houseXPFor([], 'me'), 0);
  });

  test('broji samo svoje završene smene sa completedAt', () => {
    const shifts: HouseShift[] = [
      shift(),
      shift({ key: '2026-12-26' }),
      shift({ completedBy: 'ana' }), // tuđa smena
      shift({ status: 'open', completedBy: null, completedAt: null }), // otvorena
      shift({ status: 'skipped' }), // preskočena
      shift({ completedAt: null }), // done bez vremena — ne računa se
    ];
    assert.equal(houseXPFor(shifts, 'me'), 2 * HOUSE_SHIFT_XP);
  });

  test('undo smene (vraćena na open) skida XP bez ostatka', () => {
    const shifts: HouseShift[] = [shift()];
    assert.equal(houseXPFor(shifts, 'me'), 10);
    shifts[0] = { ...shifts[0], status: 'open', completedBy: null, completedAt: null };
    assert.equal(houseXPFor(shifts, 'me'), 0);
  });
});

describe('house/xpBridge — houseXPSummary', () => {
  test('ukupno i ovaj mesec se razlikuju; koristi default currentUserId', () => {
    const s = baseState([
      shift({ key: '2026-12-27', completedAt: '2026-12-27T09:15:00.000Z' }), // dec
      shift({ key: '2026-12-01', completedAt: '2026-12-01T18:20:00.000Z' }), // dec
      shift({ key: '2026-11-30', completedAt: '2026-11-30T19:00:00.000Z' }), // nov
      shift({ completedBy: 'ana', key: '2026-12-27' }), // Ana
    ]);
    const sum = houseXPSummary(s, undefined, NOW);
    assert.deepEqual(sum, {
      memberId: 'me',
      xp: 30,
      shifts: 3,
      monthShifts: 2,
      monthPoints: 20,
    });
  });

  test('bez smena → nule, bezbedno za praznu kuću', () => {
    const sum = houseXPSummary(baseState(), 'me', NOW);
    assert.equal(sum.xp, 0);
    assert.equal(sum.monthPoints, 0);
    assert.equal(sum.shifts, 0);
  });

  test('promena meseca sama resetuje monthPoints, ukupan XP ostaje', () => {
    const s = baseState([shift({ completedAt: '2026-12-27T09:15:00.000Z' })]);
    const dec = houseXPSummary(s, 'me', NOW);
    const jan = houseXPSummary(s, 'me', new Date(2027, 0, 2, 9, 0));
    assert.equal(dec.monthPoints, 10);
    assert.equal(jan.monthPoints, 0);
    assert.equal(jan.xp, 10);
    assert.equal(jan.shifts, 1);
  });
});

describe('house/xpBridge — withHouseXP', () => {
  test('dodaje XP i preračunava rang bez mutacije originala', () => {
    const base = stats({ xp: 490, rank: calculateRank(490) });
    const boosted = withHouseXP(base, 10);
    assert.equal(base.xp, 490);
    assert.equal(base.rank, 'Beginner');
    assert.equal(boosted.xp, 500);
    assert.equal(boosted.rank, 'Weak Rookie I');
    assert.notEqual(boosted, base);
  });

  test('bonus 0 ili negativan → isti objekat', () => {
    const base = stats({ xp: 120 });
    assert.equal(withHouseXP(base, 0), base);
    assert.equal(withHouseXP(base, -50), base);
  });

  test('čuva ostale fitness stats netaknute', () => {
    const base = stats({ xp: 100, totalWorkouts: 7 });
    const boosted = withHouseXP(base, 30);
    assert.equal(boosted.totalWorkouts, 7);
    assert.equal(boosted.xp, 130);
  });
});

describe('house/xpBridge — unifiedProfile', () => {
  test('spaja workout XP i kuća XP, rang i progres dolaze iz ukupnog XP-a', () => {
    const base = stats({ xp: 450, rank: calculateRank(450) });
    const house = { memberId: 'me', xp: 60, shifts: 6, monthShifts: 3, monthPoints: 30 };
    const u = unifiedProfile(base, house);

    assert.equal(u.workoutXP, 450);
    assert.equal(u.houseXP, 60);
    assert.equal(u.totalXP, 510);
    assert.equal(u.rank, calculateRank(510));
    assert.equal(u.rank, 'Weak Rookie I');
    assert.deepEqual(u.rankInfo, getRankInfo('Weak Rookie I'));
    assert.deepEqual(u.progress, getProgressToNextRank(510));
    assert.equal(u.monthPoints, 30);
    assert.equal(u.shifts, 6);
    assert.equal(u.monthShifts, 3);
  });

  test('bez kućnih XP-a profil je identičan čisto fitnes rangu', () => {
    const base = stats({ xp: 3500, rank: calculateRank(3500) });
    const u = unifiedProfile(base, EMPTY_HOUSE_XP_SUMMARY);
    assert.equal(u.totalXP, 3500);
    assert.equal(u.rank, 'Rookie I');
    assert.equal(u.rankInfo.rank, 'Rookie I');
    assert.equal(u.progress.percent, getProgressToNextRank(3500).percent);
  });
});
