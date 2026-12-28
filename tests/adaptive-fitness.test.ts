import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAdaptiveFitnessPlan,
  buildAdaptiveFitnessPrompt,
  goalFromProfileGoals,
  parseAdaptiveFitnessNarrative,
  suggestWeightProgression,
} from '../src/features/ai/adaptiveFitness.ts';
import { DEFAULT_FITNESS_STATS } from '../src/utils/fitness.ts';
import { detectWeakPoints, generateWeeklyPlan } from '../src/utils/trainer.ts';
import type { FitnessEntry, FitnessStats, MuscleGroup } from '../src/types.ts';

const NOW = new Date(2026, 11, 28, 12, 0);

function baseStats(over: Partial<FitnessStats> = {}): FitnessStats {
  return {
    ...DEFAULT_FITNESS_STATS,
    muscleRanks: { ...DEFAULT_FITNESS_STATS.muscleRanks },
    muscleGroupFrequency: { ...DEFAULT_FITNESS_STATS.muscleGroupFrequency },
    weeklyVolume: [],
    exerciseHistory: {},
    ...over,
  };
}

function weakChestStats(): FitnessStats {
  const stats = baseStats();
  const muscles: MuscleGroup[] = ['chest', 'back', 'shoulders', 'biceps', 'triceps', 'legs', 'glutes', 'core'];
  for (const m of muscles) {
    stats.muscleRanks[m] = m === 'chest'
      ? { xp: 0, rank: 'Beginner' }
      : { xp: 300000, rank: 'Master I' };
  }
  return stats;
}

function makeEntry(over: Partial<FitnessEntry> = {}): FitnessEntry {
  return {
    id: 'e1',
    exerciseId: 'bench_press',
    exerciseName: 'Bench Press',
    muscleGroup: 'chest',
    date: '2026-12-20',
    sets: [
      { reps: 8, weight: 80, weightUnit: 'kg', completed: true },
      { reps: 8, weight: 80, weightUnit: 'kg', completed: true },
      { reps: 8, weight: 80, weightUnit: 'kg', completed: true },
    ],
    totalVolume: 1920,
    estimatedOneRepMax: 101,
    weightUnit: 'kg',
    createdAt: '2026-12-20T10:00:00.000Z',
    ...over,
  };
}

describe('ai/adaptiveFitness — ciljevi i progresija težine', () => {
  test('goalFromProfileGoals mapira ciljeve profila', () => {
    assert.equal(goalFromProfileGoals(['lose_weight']), 'fat_loss');
    assert.equal(goalFromProfileGoals(['gain_muscle']), 'hypertrophy');
    assert.equal(goalFromProfileGoals(['strength']), 'strength');
    assert.equal(goalFromProfileGoals(['endurance']), 'endurance');
    assert.equal(goalFromProfileGoals(['maintain']), 'general_fitness');
    assert.equal(goalFromProfileGoals(undefined), 'hypertrophy');
  });

  test('suggestWeightProgression: sve serije → +2.5 kg; nepotpune → zadrži; lbs → +5', () => {
    const entries: FitnessEntry[] = [
      makeEntry({ createdAt: '2026-12-01T10:00:00.000Z', date: '2026-12-01', sets: [
        { reps: 8, weight: 70, weightUnit: 'kg', completed: true },
      ] }),
      makeEntry({ createdAt: '2026-12-20T10:00:00.000Z' }),
      makeEntry({
        id: 'e2',
        exerciseId: 'squat',
        exerciseName: 'Squat',
        muscleGroup: 'legs',
        createdAt: '2026-12-20T10:00:00.000Z',
        sets: [
          { reps: 8, weight: 80, weightUnit: 'kg', completed: true },
          { reps: 8, weight: 80, weightUnit: 'kg', completed: false },
        ],
      }),
      makeEntry({
        id: 'e3',
        exerciseId: 'pullup',
        exerciseName: 'Pull-up',
        muscleGroup: 'back',
        weightUnit: 'lbs',
        createdAt: '2026-12-20T10:00:00.000Z',
        sets: [{ reps: 8, weight: 100, weightUnit: 'lbs', completed: true }],
      }),
    ];
    const prog = suggestWeightProgression(entries);
    const byId = new Map(prog.map((p) => [p.exerciseId, p]));

    assert.equal(byId.get('bench_press')!.action, 'increase');
    assert.equal(byId.get('bench_press')!.weight, 82.5);
    assert.match(byId.get('bench_press')!.reason, /sve serije završene/);

    assert.equal(byId.get('squat')!.action, 'maintain');
    assert.equal(byId.get('squat')!.weight, 80);
    assert.match(byId.get('squat')!.reason, /zadrži težinu/);

    assert.equal(byId.get('pullup')!.action, 'increase');
    assert.equal(byId.get('pullup')!.weight, 105);
    assert.equal(byId.get('pullup')!.weightUnit, 'lbs');
  });
});

describe('ai/adaptiveFitness — plan prilagođen napretku', () => {
  test('podrazumevano 3 dana za početnika, 4 za iskusnije', () => {
    const fresh = buildAdaptiveFitnessPlan({ stats: baseStats(), now: NOW });
    assert.equal(fresh.trainingDays, 3);
    assert.equal(fresh.plan.workouts.length, 3);
    assert.equal(fresh.deload, false);
    assert.equal(fresh.weakMuscles.length, 0);
    assert.match(fresh.summary, /Adaptivni plan: 3 dana/);

    const experienced = buildAdaptiveFitnessPlan({ stats: baseStats({ totalWorkouts: 20 }), now: NOW });
    assert.equal(experienced.trainingDays, 4);
    assert.equal(experienced.plan.workouts.length, 4);
  });

  test('slaba tačka (high) dobija +1 seriju i fokus u razlozima', () => {
    const stats = weakChestStats();
    const result = buildAdaptiveFitnessPlan({ stats, now: NOW });
    assert.deepEqual(result.weakMuscles, ['chest']);
    assert.match(result.summary, /fokus: grudi/);
    assert.ok(result.reasons.some((r) => r.includes('slabe tačke') && r.includes('grudi')));

    const weakPoints = detectWeakPoints(stats);
    const base = generateWeeklyPlan(
      result.goal,
      result.splitType,
      result.trainingDays,
      'beginner',
      weakPoints,
      [],
      stats,
    );

    let chestExercises = 0;
    result.plan.workouts.forEach((workout, wi) => {
      for (const ex of workout.exercises) {
        if (ex.muscleGroup !== 'chest') continue;
        chestExercises += 1;
        const baseEx = base.workouts[wi].exercises.find(
          (b) => b.exerciseId === ex.exerciseId && b.muscleGroup === ex.muscleGroup,
        )!;
        assert.equal(ex.sets, Math.min(6, baseEx.sets + 1));
        assert.match(ex.notes ?? '', /Weak point priority/);
      }
    });
    assert.ok(chestExercises > 0);
  });

  test('skok volumena > 30% → deload nedelja (−1 serija, min 2)', () => {
    const stats = baseStats({
      totalWorkouts: 14,
      weeklyVolume: [
        { week: '2026-12-14', volume: 1000 },
        { week: '2026-12-21', volume: 1400 },
      ],
    });
    const result = buildAdaptiveFitnessPlan({ stats, now: NOW });
    assert.equal(result.deload, true);
    assert.ok(result.reasons.some((r) => r.includes('deload')));
    assert.match(result.summary, /deload/);

    const base = generateWeeklyPlan(
      result.goal,
      result.splitType,
      result.trainingDays,
      'beginner',
      [],
      [],
      stats,
    );
    const firstEx = result.plan.workouts[0].exercises[0];
    const baseEx = base.workouts[0].exercises.find((b) => b.exerciseId === firstEx.exerciseId)!;
    assert.equal(firstEx.sets, Math.max(2, baseEx.sets - 1));
    assert.match(firstEx.notes ?? '', /Deload week/);
  });

  test('težine iz zapisa ulaze u plan i notes; nepotpune serije zadržavaju težinu', () => {
    const base = buildAdaptiveFitnessPlan({ stats: baseStats(), now: NOW });
    const ex = base.plan.workouts[0].exercises[0];

    const doneEntry = makeEntry({
      exerciseId: ex.exerciseId,
      exerciseName: ex.exerciseName,
      muscleGroup: ex.muscleGroup,
    });
    const withProgression = buildAdaptiveFitnessPlan({
      stats: baseStats(),
      entries: [doneEntry],
      now: NOW,
    });
    const progressed = withProgression.plan.workouts
      .flatMap((w) => w.exercises)
      .find((e) => e.exerciseId === ex.exerciseId)!;
    assert.equal(progressed.weight, 82.5);
    assert.equal(progressed.weightUnit, 'kg');
    assert.match(progressed.notes ?? '', /Progression: 82\.5 kg/);
    assert.ok(withProgression.reasons.some((r) => r.includes('Predložena progresija težine')));
    assert.ok(Array.isArray(withProgression.progression));

    const incompleteEntry = makeEntry({
      exerciseId: ex.exerciseId,
      exerciseName: ex.exerciseName,
      muscleGroup: ex.muscleGroup,
      sets: [
        { reps: 8, weight: 80, weightUnit: 'kg', completed: true },
        { reps: 8, weight: 80, weightUnit: 'kg', completed: false },
      ],
    });
    const kept = buildAdaptiveFitnessPlan({
      stats: baseStats(),
      entries: [incompleteEntry],
      now: NOW,
    });
    const keptEx = kept.plan.workouts
      .flatMap((w) => w.exercises)
      .find((e) => e.exerciseId === ex.exerciseId)!;
    assert.equal(keptEx.weight, 80);
    assert.doesNotMatch(keptEx.notes ?? '', /Progression:/);
  });

  test('prompt i parser AI komentara', () => {
    const result = buildAdaptiveFitnessPlan({ stats: weakChestStats(), now: NOW });
    const prompt = buildAdaptiveFitnessPrompt(result);
    assert.match(prompt, /Serbian/);
    assert.match(prompt, /grudi/);
    assert.match(prompt, /Workouts:/);

    const parsed = parseAdaptiveFitnessNarrative('```md\n# **Dobar plan**\nFokus na grudi.\n```');
    assert.equal(parsed, 'Dobar plan\nFokus na grudi.');
    assert.equal(parseAdaptiveFitnessNarrative('   '), null);
    assert.equal(parseAdaptiveFitnessNarrative(42), null);
    const long = parseAdaptiveFitnessNarrative('a'.repeat(500))!;
    assert.ok(long.length <= 400);
    assert.ok(long.endsWith('…'));
  });
});
