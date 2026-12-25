import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  RANKS,
  calculateRank,
  getRankInfo,
  getProgressToNextRank,
  calculateOneRepMax,
  calculateTotalVolume,
  calculateXPForWorkout,
  calculateStreak,
  isBodyweightExercise,
} from '../src/utils/fitness.ts';
import type { ExerciseSet, FitnessEntry } from '../src/types.ts';

function makeEntry(over: Partial<FitnessEntry> = {}): FitnessEntry {
  const now = new Date().toISOString();
  return {
    id: 'e1',
    exerciseId: 'bench_press',
    exerciseName: 'Bench Press',
    muscleGroup: 'chest',
    date: now,
    sets: [],
    totalVolume: 0,
    estimatedOneRepMax: 0,
    weightUnit: 'kg',
    createdAt: now,
    ...over,
  };
}

function makeSet(over: Partial<ExerciseSet> = {}): ExerciseSet {
  return { reps: 10, weight: 50, weightUnit: 'kg', completed: true, ...over };
}

describe('fitness — rangovi', () => {
  test('calculateRank po minimalnom XP-u', () => {
    assert.equal(calculateRank(0), 'Beginner');
    assert.equal(calculateRank(499), 'Beginner');
    assert.equal(calculateRank(500), 'Weak Rookie I');
    assert.equal(calculateRank(3500), 'Rookie I');
    assert.equal(calculateRank(1_600_000), 'God of Physic');
    assert.equal(calculateRank(99_999_999), 'God of Physic');
  });

  test('svaki RANKS prag daje tačno taj rang (monotonost)', () => {
    for (const r of RANKS) {
      assert.equal(calculateRank(r.minXP), r.rank);
    }
    // pragovi su strogo rastući
    for (let i = 1; i < RANKS.length; i++) {
      assert.ok(RANKS[i].minXP > RANKS[i - 1].minXP);
    }
  });

  test('getRankInfo vraća podatke ili fallback', () => {
    const info = getRankInfo('Beginner');
    assert.equal(info.minXP, 0);
  });

  test('getProgressToNextRank', () => {
    const p0 = getProgressToNextRank(0);
    assert.equal(p0.nextRank?.rank, 'Weak Rookie I');
    assert.equal(p0.needed, 500);
    assert.equal(p0.percent, 0);

    const pMid = getProgressToNextRank(250);
    assert.equal(pMid.percent, 50);

    const pMax = getProgressToNextRank(1_600_000);
    assert.equal(pMax.nextRank, null);
    assert.equal(pMax.percent, 100);
  });
});

describe('fitness — proračuni', () => {
  test('calculateOneRepMax', () => {
    assert.equal(calculateOneRepMax(100, 1), 100);
    assert.equal(calculateOneRepMax(100, 0), 0);
    assert.equal(calculateOneRepMax(100, 5), 117); // round(100 * (1 + 5/30))
  });

  test('calculateTotalVolume računa samo završene serije', () => {
    assert.equal(calculateTotalVolume([]), 0);
    const sets = [makeSet({ reps: 10, weight: 50 }), makeSet({ reps: 5, weight: 60, completed: false })];
    assert.equal(calculateTotalVolume(sets), 500);
  });

  test('isBodyweightExercise', () => {
    assert.equal(isBodyweightExercise('pushup'), true);
    assert.equal(isBodyweightExercise('nepostojeci'), false);
  });
});

describe('fitness — XP', () => {
  test('nema završenih serija → 0 XP', () => {
    assert.equal(calculateXPForWorkout(makeEntry({ sets: [] })), 0);
    assert.equal(
      calculateXPForWorkout(makeEntry({ sets: [makeSet({ completed: false })] })),
      0
    );
  });

  test('bodyweight serije daju XP po repovima', () => {
    const entry = makeEntry({
      exerciseId: 'pushup',
      exerciseName: 'Push-ups',
      sets: [makeSet({ weight: 0, reps: 10 })],
    });
    assert.ok(calculateXPForWorkout(entry) > 0);
  });

  test('težina daje positive XP i skale sa kilažom', () => {
    const light = makeEntry({ weightUnit: 'kg', sets: [makeSet({ weight: 50, reps: 5 })] });
    const heavy = makeEntry({ weightUnit: 'kg', sets: [makeSet({ weight: 100, reps: 5 })] });
    assert.ok(calculateXPForWorkout(light) > 0);
    assert.ok(calculateXPForWorkout(heavy) > calculateXPForWorkout(light));
  });
});

describe('fitness — streak', () => {
  test('calculateStreak', () => {
    assert.equal(calculateStreak(null), 0);
    assert.equal(calculateStreak(new Date().toISOString()), 1);
    // jutrošnji datum u 00:01 — diff je manji od 1 dana → 1
    const older = new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString();
    assert.equal(calculateStreak(older), 0);
  });
});
