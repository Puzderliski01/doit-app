import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ACHIEVEMENT_SOURCES,
  ACHIEVEMENT_SOURCE_COLOR,
  ACHIEVEMENT_SOURCE_LABEL,
  HOUSE_ACHIEVEMENTS,
  MAX_STREAK_LOOKBACK_DAYS,
  TASK_ACHIEVEMENTS,
  UNIFIED_ACHIEVEMENTS,
  bestHouseShiftStreak,
  completedTasksCount,
  evaluateUnifiedAchievements,
  houseAchievements,
  houseChiefMonths,
  houseMonthScores,
  houseShiftsDoneBy,
} from '../src/house/achievementBridge.ts';
import { addDays, iso } from '../src/house/dates.ts';
import type { HouseShift, HouseState, HouseTask } from '../src/house/types.ts';
import type { FitnessStats, Task } from '../src/types.ts';
import { DEFAULT_FITNESS_STATS } from '../src/utils/fitness.ts';

// nedelja, 27.12.2026. (lokalno)
const NOW = new Date(2026, 11, 27, 10, 0);

function makeHouseTask(over: Partial<HouseTask> = {}): HouseTask {
  return {
    id: 't1',
    name: 'Iznošenje smeća',
    repeat: 'daily',
    weekday: null,
    time: '18:00',
    rotation: ['me'],
    active: true,
    ...over,
  };
}

function baseState(over: Partial<HouseState> = {}): HouseState {
  return {
    house: { name: 'Test kuća', inviteCode: 'ABC123' },
    members: [
      { id: 'me', name: 'Stefan', emoji: '🦊', role: 'host' },
      { id: 'ana', name: 'Ana', emoji: '🦩', role: 'member' },
      { id: 'marko', name: 'Marko', emoji: '🐻', role: 'member' },
    ],
    currentUserId: 'me',
    tasks: [],
    shifts: [],
    availability: [],
    list: [],
    shoppingTurnMemberId: 'me',
    inShoppingBy: null,
    inShoppingAt: null,
    expenses: [],
    settlements: [],
    ...over,
  };
}

function shift(over: Partial<HouseShift> = {}): HouseShift {
  return {
    taskId: 't1',
    key: '2026-12-27',
    status: 'done',
    completedBy: 'me',
    completedAt: '2026-12-27T18:05:00.000Z',
    ...over,
  };
}

function makeStats(over: Partial<FitnessStats> = {}): FitnessStats {
  return { ...DEFAULT_FITNESS_STATS, ...over };
}

function makeTask(over: Partial<Task> = {}): Task {
  return {
    id: 'task1',
    title: 'Završi izveštaj',
    priority: 'high',
    categoryId: 'work',
    completed: false,
    createdAt: '2026-12-27T10:00',
    dueDate: '2026-12-28T18:00',
    recurring: { type: 'none' },
    subtasks: [],
    tags: [],
    order: 0,
    ...over,
  };
}

/** done smene za `count` uzastopnih dana počev od `start` (lokalno). */
function doneDayShifts(start: Date, count: number, by = 'me', taskId = 't1'): HouseShift[] {
  const out: HouseShift[] = [];
  for (let i = 0; i < count; i++) {
    const d = addDays(start, i);
    const key = iso(d);
    out.push(shift({ taskId, key, completedBy: by, completedAt: `${key}T18:05:00.000Z` }));
  }
  return out;
}

describe('house/achievementBridge — houseShiftsDoneBy', () => {
  test('broji samo done smene sa completedBy i completedAt', () => {
    const s = baseState({
      shifts: [
        shift({ key: '2026-12-20' }),
        shift({ key: '2026-12-21', completedBy: 'me' }),
        shift({ key: '2026-12-22', completedBy: 'ana' }),
        shift({ key: '2026-12-23', status: 'open', completedBy: null, completedAt: null }),
        shift({ key: '2026-12-24', completedBy: 'me', completedAt: null }),
        shift({ key: '2026-12-25', completedBy: 'me' }),
      ],
    });
    assert.equal(houseShiftsDoneBy(s, 'me'), 3);
    assert.equal(houseShiftsDoneBy(s, 'ana'), 1);
    assert.equal(houseShiftsDoneBy(s, 'marko'), 0);
  });
});

describe('house/achievementBridge — houseMonthScores', () => {
  test('samo tekući mesec, 10 bodova po završenoj smeni, svi članovi inicijalizovani', () => {
    const s = baseState({
      shifts: [
        shift({ key: '2026-12-05', completedAt: '2026-12-05T18:00:00.000Z' }),
        shift({ key: '2026-12-06', completedAt: '2026-12-06T18:00:00.000Z', completedBy: 'me' }),
        shift({ key: '2026-12-07', completedAt: '2026-12-07T18:00:00.000Z', completedBy: 'ana' }),
        shift({ key: '2026-11-30', completedAt: '2026-11-30T18:00:00.000Z', completedBy: 'me' }),
        shift({ key: '2026-12-08', status: 'skipped', completedBy: null, completedAt: null }),
        shift({ key: '2026-12-09', status: 'done', completedBy: 'me', completedAt: null }),
      ],
    });
    assert.deepEqual(houseMonthScores(s, NOW), { me: 20, ana: 10, marko: 0 });
  });
});

describe('house/achievementBridge — houseChiefMonths', () => {
  test('jedini lider meseca; izjednačenje nema šefa; rezultat sortiran', () => {
    const s = baseState({
      shifts: [
        // septembar: me 20, ana 0 → me
        shift({ key: '2026-09-10', completedAt: '2026-09-10T10:00:00.000Z', completedBy: 'me' }),
        shift({ key: '2026-09-11', completedAt: '2026-09-11T10:00:00.000Z', completedBy: 'me' }),
        // oktobar: 1:1 → niko
        shift({ key: '2026-10-10', completedAt: '2026-10-10T10:00:00.000Z', completedBy: 'me' }),
        shift({ key: '2026-10-11', completedAt: '2026-10-11T10:00:00.000Z', completedBy: 'ana' }),
        // novembar: me 20, ana 10 → me
        shift({ key: '2026-11-10', completedAt: '2026-11-10T10:00:00.000Z', completedBy: 'me' }),
        shift({ key: '2026-11-11', completedAt: '2026-11-11T10:00:00.000Z', completedBy: 'me' }),
        shift({ key: '2026-11-12', completedAt: '2026-11-12T10:00:00.000Z', completedBy: 'ana' }),
        // skipped / bez completedAt se ignorišu
        shift({ key: '2026-08-01', completedAt: '2026-08-01T10:00:00.000Z', completedBy: 'marko', status: 'skipped' }),
        shift({ key: '2026-08-02', completedAt: null, completedBy: 'marko' }),
      ],
    });
    assert.deepEqual(houseChiefMonths(s, 'me'), ['2026-09', '2026-11']);
    assert.deepEqual(houseChiefMonths(s, 'ana'), []);
    assert.deepEqual(houseChiefMonths(s, 'marko'), []);
  });

  test('drugi član je jedini lider → broji se njemu, ne meni', () => {
    const s = baseState({
      shifts: [
        shift({ key: '2026-12-01', completedAt: '2026-12-01T10:00:00.000Z', completedBy: 'ana' }),
        shift({ key: '2026-12-02', completedAt: '2026-12-02T10:00:00.000Z', completedBy: 'ana' }),
        shift({ key: '2026-12-03', completedAt: '2026-12-03T10:00:00.000Z', completedBy: 'me' }),
      ],
    });
    assert.deepEqual(houseChiefMonths(s, 'ana'), ['2026-12']);
    assert.deepEqual(houseChiefMonths(s, 'me'), []);
  });
});

describe('house/achievementBridge — bestHouseShiftStreak', () => {
  test('7 uzastopnih dnevnik smena (rotacija [me]) → streak 7', () => {
    const s = baseState({
      tasks: [makeHouseTask()],
      shifts: doneDayShifts(addDays(NOW, -6), 7),
    });
    assert.equal(bestHouseShiftStreak(s, 'me', NOW), 7);
  });

  test('prazan dan prekida niz — najduži run se pamti', () => {
    // 20–22 done (3), 23 bez smene (open), 24–27 done (4) → najduži 4
    const start = addDays(NOW, -7); // 20.12.
    const shifts = [
      ...doneDayShifts(start, 3),
      ...doneDayShifts(addDays(NOW, -3), 4),
    ];
    const s = baseState({ tasks: [makeHouseTask()], shifts });
    assert.equal(bestHouseShiftStreak(s, 'me', NOW), 4);
  });

  test('otvorena smena danas prekida niz (danas se još ne računa)', () => {
    // 21–25 done (5), 26 i 27 bez upisa → open → best 5
    const s = baseState({
      tasks: [makeHouseTask()],
      shifts: doneDayShifts(addDays(NOW, -6), 5),
    });
    assert.equal(bestHouseShiftStreak(s, 'me', NOW), 5);
  });

  test('tuđe smene se ne računaju meni', () => {
    const s = baseState({
      tasks: [makeHouseTask({ rotation: ['ana'] })],
      shifts: doneDayShifts(addDays(NOW, -6), 7, 'ana'),
    });
    assert.equal(bestHouseShiftStreak(s, 'me', NOW), 0);
    assert.equal(bestHouseShiftStreak(s, 'ana', NOW), 7);
  });

  test('dva zadatka u istom danu: oba moraju biti done da bi dan bio čist', () => {
    const s = baseState({
      tasks: [makeHouseTask({ id: 't1' }), makeHouseTask({ id: 't2', name: 'Sudovi' })],
      shifts: [
        ...doneDayShifts(addDays(NOW, -2), 3, 'me', 't1'),
        ...doneDayShifts(addDays(NOW, -2), 2, 'me', 't2'), // zadnji dan t2 otvoren
      ],
    });
    assert.equal(bestHouseShiftStreak(s, 'me', NOW), 2);
  });

  test('cap: 401 dan istorije → najviše MAX_STREAK_LOOKBACK_DAYS (400)', () => {
    const s = baseState({
      tasks: [makeHouseTask()],
      shifts: doneDayShifts(addDays(NOW, -MAX_STREAK_LOOKBACK_DAYS), MAX_STREAK_LOOKBACK_DAYS + 1),
    });
    assert.equal(bestHouseShiftStreak(s, 'me', NOW), MAX_STREAK_LOOKBACK_DAYS);
  });

  test('nema završenih smena → 0', () => {
    const s = baseState({ tasks: [makeHouseTask()] });
    assert.equal(bestHouseShiftStreak(s, 'me', NOW), 0);
  });
});

describe('house/achievementBridge — houseAchievements', () => {
  test('7 dana niza → first-shift + streak-7 + chief-month; 10 smena na 7/10', () => {
    const s = baseState({
      tasks: [makeHouseTask()],
      shifts: doneDayShifts(addDays(NOW, -6), 7),
    });
    const items = houseAchievements(s, 'me', NOW);
    const byId = new Map(items.map((i) => [i.id, i]));

    assert.equal(items.length, HOUSE_ACHIEVEMENTS.length);
    assert.equal(byId.get('house-first-shift')?.unlocked, true);
    assert.equal(byId.get('house-streak-7')?.unlocked, true);
    assert.equal(byId.get('house-streak-7')?.progress, 7);
    assert.equal(byId.get('house-chief-month')?.unlocked, true);
    assert.equal(byId.get('house-shifts-10')?.unlocked, false);
    assert.equal(byId.get('house-shifts-10')?.progress, 7);
    assert.equal(byId.get('house-shifts-50')?.progress, 7);
    assert.equal(byId.get('house-shifts-100')?.progress, 7);
  });

  test('izjednačen mesec → chief-month zaključan; podrazumevani član je currentUserId', () => {
    const s = baseState({
      shifts: [
        shift({ key: '2026-12-26', completedAt: '2026-12-26T18:00:00.000Z', completedBy: 'me' }),
        shift({ key: '2026-12-27', completedAt: '2026-12-27T18:00:00.000Z', completedBy: 'ana' }),
      ],
    });
    const items = houseAchievements(s, undefined, NOW);
    const byId = new Map(items.map((i) => [i.id, i]));
    assert.equal(byId.get('house-first-shift')?.unlocked, true);
    assert.equal(byId.get('house-chief-month')?.unlocked, false);
    assert.equal(byId.get('house-chief-month')?.progress, 0);
  });

  test('prazna kuća → sve zaključano, progres 0', () => {
    const items = houseAchievements(baseState(), 'me', NOW);
    assert.equal(items.every((i) => !i.unlocked && i.progress === 0), true);
  });
});

describe('house/achievementBridge — completedTasksCount', () => {
  test('broji samo completed zadatke', () => {
    const tasks = [
      makeTask({ id: 'a', completed: true }),
      makeTask({ id: 'b', completed: false }),
      makeTask({ id: 'c', completed: true }),
      makeTask({ id: 'd' }),
    ];
    assert.equal(completedTasksCount(tasks), 2);
    assert.equal(completedTasksCount([]), 0);
  });
});

describe('house/achievementBridge — katalog', () => {
  test('unified katalog spaja fitness + house + tasks sa izvorima', () => {
    assert.equal(UNIFIED_ACHIEVEMENTS.length, 22 + 6 + 4);
    assert.equal(HOUSE_ACHIEVEMENTS.length, 6);
    assert.equal(TASK_ACHIEVEMENTS.length, 4);
    assert.equal(UNIFIED_ACHIEVEMENTS.filter((a) => a.source === 'fitness').length, 22);
    assert.equal(UNIFIED_ACHIEVEMENTS.filter((a) => a.source === 'house').length, 6);
    assert.equal(UNIFIED_ACHIEVEMENTS.filter((a) => a.source === 'tasks').length, 4);
    assert.deepEqual([...ACHIEVEMENT_SOURCES], ['fitness', 'house', 'tasks']);
    assert.equal(ACHIEVEMENT_SOURCE_LABEL.house, 'House');
    assert.equal(ACHIEVEMENT_SOURCE_COLOR.tasks, '#6e8ca0');
    assert.equal(new Set(UNIFIED_ACHIEVEMENTS.map((a) => a.id)).size, UNIFIED_ACHIEVEMENTS.length);
  });
});

describe('house/achievementBridge — evaluateUnifiedAchievements', () => {
  test('prazno stanje: sve zaključano, bySource totals 22/6/4', () => {
    const summary = evaluateUnifiedAchievements({ stats: makeStats(), now: NOW });
    assert.equal(summary.totalCount, 32);
    assert.equal(summary.unlockedCount, 0);
    assert.equal(summary.unlocked.length, 0);
    assert.equal(summary.locked.length, 32);
    assert.deepEqual(summary.bySource, {
      fitness: { unlocked: 0, total: 22 },
      house: { unlocked: 0, total: 6 },
      tasks: { unlocked: 0, total: 4 },
    });
    assert.equal(summary.items.every((i) => i.progress === 0 && !i.unlocked), true);
  });

  test('fitnes: 100 treninga → Centurion (workouts-100) otključan, 250 na progresu 100', () => {
    const summary = evaluateUnifiedAchievements({
      stats: makeStats({ totalWorkouts: 100 }),
      now: NOW,
    });
    const byId = new Map(summary.items.map((i) => [i.id, i]));

    assert.equal(byId.get('workouts-100')?.name, 'Centurion');
    assert.equal(byId.get('workouts-100')?.unlocked, true);
    assert.equal(byId.get('workouts-100')?.progress, 100);
    assert.equal(byId.get('workouts-250')?.unlocked, false);
    assert.equal(byId.get('workouts-250')?.progress, 100);
    assert.equal(byId.get('workouts-50')?.unlocked, true);
    assert.equal(byId.get('first-workout')?.unlocked, true);
    assert.equal(summary.bySource.fitness.unlocked, 4); // first-workout, workouts-10, workouts-50, workouts-100
  });

  test('fitnes: streak, volume, PR, sve mišićne grupe i rang', () => {
    const summary = evaluateUnifiedAchievements({
      stats: makeStats({
        totalWorkouts: 1,
        bestStreak: 7,
        totalVolume: 1000,
        rank: 'Rookie I',
        personalRecords: {
          bench: { weight: 100, reps: 5, date: '2026-12-01' },
          squat: { weight: 140, reps: 5, date: '2026-12-02' },
        },
        muscleGroupFrequency: {
          chest: 1, back: 1, shoulders: 1, biceps: 1, triceps: 1,
          legs: 1, glutes: 1, core: 1, cardio: 1, full_body: 1,
        },
      }),
      now: NOW,
    });
    const byId = new Map(summary.items.map((i) => [i.id, i]));

    assert.equal(byId.get('first-workout')?.unlocked, true);
    assert.equal(byId.get('streak-7')?.unlocked, true);
    assert.equal(byId.get('streak-30')?.unlocked, false);
    assert.equal(byId.get('streak-30')?.progress, 7);
    assert.equal(byId.get('volume-1000')?.unlocked, true);
    assert.equal(byId.get('volume-10000')?.progress, 1000);
    assert.equal(byId.get('pr-10')?.progress, 2);
    assert.equal(byId.get('pr-10')?.unlocked, false);
    assert.equal(byId.get('all-muscles')?.unlocked, true);
    assert.equal(byId.get('all-muscles')?.progress, 10);
    assert.equal(byId.get('rank-rookie')?.unlocked, true);
    assert.equal(byId.get('rank-soldier')?.unlocked, false);
    assert.equal(byId.get('rank-soldier')?.progress, 0);
  });

  test('kuća: 7 dana niza → streak-7 + first-shift + chief-month; 10 smena 7/10', () => {
    const house = baseState({
      tasks: [makeHouseTask()],
      shifts: doneDayShifts(addDays(NOW, -6), 7),
    });
    const summary = evaluateUnifiedAchievements({ stats: makeStats(), house, now: NOW });
    const byId = new Map(summary.items.map((i) => [i.id, i]));

    assert.equal(byId.get('house-first-shift')?.unlocked, true);
    assert.equal(byId.get('house-streak-7')?.unlocked, true);
    assert.equal(byId.get('house-chief-month')?.unlocked, true);
    assert.equal(byId.get('house-shifts-10')?.unlocked, false);
    assert.equal(byId.get('house-shifts-10')?.progress, 7);
    assert.equal(byId.get('house-shifts-10')?.requirement, 10);
    assert.deepEqual(summary.bySource.house, { unlocked: 3, total: 6 });
  });

  test('kuća: izjednačenje za šefa → chief-month zaključan', () => {
    const house = baseState({
      shifts: [
        shift({ key: '2026-12-26', completedAt: '2026-12-26T18:00:00.000Z', completedBy: 'me' }),
        shift({ key: '2026-12-27', completedAt: '2026-12-27T18:00:00.000Z', completedBy: 'ana' }),
      ],
    });
    const summary = evaluateUnifiedAchievements({ stats: makeStats(), house, now: NOW });
    const byId = new Map(summary.items.map((i) => [i.id, i]));
    assert.equal(byId.get('house-chief-month')?.unlocked, false);
    assert.equal(byId.get('house-chief-month')?.progress, 0);
    assert.equal(byId.get('house-first-shift')?.unlocked, true);
  });

  test('memberId override bira drugog člana', () => {
    const house = baseState({
      shifts: [
        shift({ key: '2026-12-01', completedAt: '2026-12-01T10:00:00.000Z', completedBy: 'ana' }),
        shift({ key: '2026-12-02', completedAt: '2026-12-02T10:00:00.000Z', completedBy: 'ana' }),
      ],
    });
    const summary = evaluateUnifiedAchievements({ stats: makeStats(), house, now: NOW, memberId: 'ana' });
    const byId = new Map(summary.items.map((i) => [i.id, i]));
    assert.equal(byId.get('house-chief-month')?.unlocked, true);
    assert.equal(byId.get('house-shifts-10')?.progress, 2);
  });

  test('zadaci: 10 završenih → tasks-first + tasks-10; tasks-50 na 10/50', () => {
    const tasks = [
      ...Array.from({ length: 10 }, (_, i) => makeTask({ id: `d${i}`, completed: true })),
      makeTask({ id: 'p1', completed: false }),
      makeTask({ id: 'p2', completed: false }),
    ];
    const summary = evaluateUnifiedAchievements({ stats: makeStats(), tasks, now: NOW });
    const byId = new Map(summary.items.map((i) => [i.id, i]));

    assert.equal(byId.get('tasks-first')?.unlocked, true);
    assert.equal(byId.get('tasks-10')?.unlocked, true);
    assert.equal(byId.get('tasks-50')?.unlocked, false);
    assert.equal(byId.get('tasks-50')?.progress, 10);
    assert.equal(byId.get('tasks-100')?.progress, 10);
    assert.deepEqual(summary.bySource.tasks, { unlocked: 2, total: 4 });
  });

  test('kombinovano: unlocked + locked = items, unlockedCount = unlocked.length', () => {
    const house = baseState({
      tasks: [makeHouseTask()],
      shifts: doneDayShifts(addDays(NOW, -2), 3),
    });
    const tasks = [makeTask({ id: 't1', completed: true })];
    const summary = evaluateUnifiedAchievements({
      stats: makeStats({ totalWorkouts: 10 }),
      house,
      tasks,
      now: NOW,
    });
    assert.equal(summary.unlocked.length + summary.locked.length, summary.items.length);
    assert.equal(summary.unlockedCount, summary.unlocked.length);
    assert.equal(
      summary.bySource.fitness.unlocked + summary.bySource.house.unlocked + summary.bySource.tasks.unlocked,
      summary.unlockedCount,
    );
  });
});
