import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  WEEKLY_INSIGHTS_DAYS,
  WEEKLY_INSIGHTS_MAX_ANSWER,
  WEEKLY_QUESTION_CHIPS,
  answerWeeklyQuestion,
  buildWeeklyInsightsPrompt,
  computeWeeklyInsights,
  parseWeeklyInsightsAnswer,
} from '../src/features/ai/weeklyInsights.ts';
import type { FitnessEntry, Task } from '../src/types.ts';
import type { HouseState, HouseTask } from '../src/house/types.ts';

const NOW = new Date(2026, 11, 30, 12, 0); // sreda 30.12.2026. 12:00

function makeTask(over: Partial<Task> = {}): Task {
  return {
    id: 't1',
    title: 'Zadatak',
    priority: 'medium',
    categoryId: 'c1',
    completed: false,
    createdAt: '2026-12-01T08:00:00.000Z',
    dueDate: '2027-01-10T10:00',
    recurring: { type: 'none' },
    subtasks: [],
    tags: [],
    order: 0,
    ...over,
  };
}

function houseTask(over: Partial<HouseTask> = {}): HouseTask {
  return {
    id: 'h1',
    name: 'Sudovi',
    repeat: 'daily',
    weekday: null,
    time: '20:00',
    rotation: ['marko'],
    active: true,
    ...over,
  };
}

function baseHouse(over: Partial<HouseState> = {}): HouseState {
  return {
    house: { name: 'Test', inviteCode: 'ABC123' },
    members: [
      { id: 'marko', name: 'Marko', emoji: '🐻', role: 'host' },
      { id: 'ana', name: 'Ana', emoji: '🦩', role: 'member' },
    ],
    currentUserId: 'marko',
    tasks: [houseTask()],
    shifts: [],
    availability: [],
    list: [],
    shoppingTurnMemberId: 'marko',
    inShoppingBy: null,
    inShoppingAt: null,
    expenses: [],
    settlements: [],
    ...over,
  };
}

function fitnessEntry(over: Partial<FitnessEntry> = {}): FitnessEntry {
  return {
    id: 'e1',
    exerciseId: 'bench_press',
    exerciseName: 'Bench Press',
    muscleGroup: 'chest',
    date: '2026-12-29',
    sets: [{ reps: 8, weight: 80, weightUnit: 'kg', completed: true }],
    totalVolume: 1200,
    estimatedOneRepMax: 100,
    weightUnit: 'kg',
    durationMinutes: 30,
    createdAt: '2026-12-29T10:00:00.000Z',
    ...over,
  };
}

function sampleTasks(): Task[] {
  return [
    makeTask({ id: 't1', title: 'Pon', completed: true, completedAt: '2026-12-28T10:00:00.000Z' }),
    makeTask({ id: 't2', title: 'Danas 1', completed: true, completedAt: '2026-12-30T09:00:00.000Z' }),
    makeTask({ id: 't3', title: 'Danas 2', completed: true, completedAt: '2026-12-30T11:00:00.000Z' }),
    makeTask({ id: 't4', title: 'Prošla nedelja', completed: true, completedAt: '2026-12-20T10:00:00.000Z' }),
    makeTask({ id: 't5', title: 'Kasni', dueDate: '2026-12-29T10:00' }),
    makeTask({ id: 't6', title: 'Budući', dueDate: '2027-01-02T10:00', createdAt: '2026-12-28T08:00:00.000Z' }),
    // Virtualni kućni zadatak — ne ulazi u lične zadatke
    makeTask({
      id: 'virtual',
      houseTaskId: 'h1',
      houseShiftKey: '2026-12-30',
      completed: true,
      completedAt: '2026-12-30T10:00:00.000Z',
    }),
  ];
}

function sampleInsights() {
  return computeWeeklyInsights({
    tasks: sampleTasks(),
    house: baseHouse({
      shifts: [
        { taskId: 'h1', key: '2026-12-28', status: 'done', completedBy: 'marko', completedAt: '2026-12-28T20:00:00.000Z' },
        { taskId: 'h1', key: '2026-12-29', status: 'done', completedBy: 'marko', completedAt: '2026-12-29T20:00:00.000Z' },
      ],
    }),
    fitnessEntries: [
      fitnessEntry(),
      fitnessEntry({
        id: 'e2',
        date: '2026-12-30',
        createdAt: '2026-12-30T09:30:00.000Z',
        totalVolume: 800,
        durationMinutes: 45,
      }),
      fitnessEntry({
        id: 'e-old',
        date: '2026-12-20',
        createdAt: '2026-12-20T09:30:00.000Z',
        totalVolume: 999,
        durationMinutes: 90,
      }),
    ],
    now: NOW,
  });
}

describe('ai/weeklyInsights — presek nedelje', () => {
  test('prozor je poslednjih 7 dana sa danas uključenim', () => {
    const insights = sampleInsights();
    assert.equal(WEEKLY_INSIGHTS_DAYS, 7);
    assert.deepEqual(insights.period, { start: '2026-12-24', end: '2026-12-30', days: 7 });
    assert.equal(insights.tasks.byDay.length, 7);
    assert.deepEqual(
      insights.tasks.byDay.map((d) => d.label),
      ['čet', 'pet', 'sub', 'ned', 'pon', 'uto', 'sre'],
    );
  });

  test('zadaci: završeni, prethodna nedelja, delta, created, pending, overdue, bestDay, rate', () => {
    const { tasks } = sampleInsights();
    assert.equal(tasks.completed, 3);
    assert.equal(tasks.prevCompleted, 1);
    assert.equal(tasks.delta, 2);
    assert.equal(tasks.created, 1);
    assert.equal(tasks.pending, 2);
    assert.equal(tasks.overdue, 1);
    assert.equal(tasks.completionRate, 75); // 3 / (3 + 1)
    assert.deepEqual(tasks.bestDay, { date: '2026-12-30', label: 'sre', completed: 2 });
    assert.equal(tasks.byDay.find((d) => d.date === '2026-12-28')!.completed, 1);
    assert.equal(tasks.byDay.find((d) => d.date === '2026-12-30')!.completed, 2);
    assert.equal(tasks.byDay.find((d) => d.date === '2026-12-24')!.completed, 0);
    // Virtualni house zadatak nije ušao u lične (3, ne 4)
  });

  test('kuća: samo moje smene u prozoru, propuštene/otvorene', () => {
    const insights = sampleInsights();
    assert.ok(insights.house);
    // 7 dnevnih smena: 2 done, 4 missed (24–27.12), 1 open (danas)
    assert.equal(insights.house!.assigned, 7);
    assert.equal(insights.house!.done, 2);
    assert.equal(insights.house!.missed, 4);
    assert.equal(insights.house!.open, 1);
    assert.equal(insights.house!.completionRate, 29);

    const noHouse = computeWeeklyInsights({ tasks: [], now: NOW });
    assert.equal(noHouse.house, null);
    assert.equal(noHouse.tasks.completionRate, 0);
    assert.equal(noHouse.tasks.bestDay, null);
    assert.equal(noHouse.fitness.workouts, 0);
  });

  test('fitnes: broj treninga, aktivni dani, volumen, trajanje u prozoru', () => {
    const insights = sampleInsights();
    assert.equal(insights.fitness.workouts, 2);
    assert.equal(insights.fitness.activeDays, 2);
    assert.equal(insights.fitness.volume, 2000);
    assert.equal(insights.fitness.volumeUnit, 'kg');
    assert.equal(insights.fitness.durationMinutes, 75);
    assert.equal(insights.headline, '3 zadatka · 2/7 smena · 2 treninga');
  });
});

describe('ai/weeklyInsights — odgovori na srpska pitanja', () => {
  test('chips sadrže osnovna pitanja', () => {
    assert.ok(WEEKLY_QUESTION_CHIPS.length >= 4);
    assert.ok(WEEKLY_QUESTION_CHIPS.some((c) => c.intent === 'summary'));
    assert.ok(WEEKLY_QUESTION_CHIPS.some((c) => c.intent === 'house'));
  });

  test('"Kako mi je prošla nedelja?" → summary sa brojkama', () => {
    const insights = sampleInsights();
    const ans = answerWeeklyQuestion('Kako mi je prošla nedelja?', insights);
    assert.equal(ans.intent, 'summary');
    assert.match(ans.text, /2026-12-24 – 2026-12-30/);
    assert.match(ans.text, /3 zadatka završeno/);
    assert.match(ans.text, /\+2 u odnosu na prošlu nedelju/);
    assert.match(ans.text, /2 zadatka u toku/);
    assert.match(ans.text, /1 zadatak u zakašnjenju/);
    assert.match(ans.text, /Najbolji dan: sre \(2\)/);
    assert.match(ans.text, /Kuća: 2\/7 smena/);
    assert.match(ans.text, /Trening: 2 treninga/);
  });

  test('intenti: tasks, overdue, house, fitness, best_day, comparison, rate', () => {
    const insights = sampleInsights();

    const tasks = answerWeeklyQuestion('Koliko sam zadataka završio?', insights);
    assert.equal(tasks.intent, 'tasks');
    assert.match(tasks.text, /3 zadatka završeno, 2 zadatka u toku, 1 zadatak u zakašnjenju/);
    assert.match(tasks.text, /Najbolji dan: sre \(2\)/);

    const overdue = answerWeeklyQuestion('Šta je u zakašnjenju?', insights);
    assert.equal(overdue.intent, 'overdue');
    assert.match(overdue.text, /U zakašnjenju: 1 zadatak/);

    const house = answerWeeklyQuestion('Kako ide kuća?', insights);
    assert.equal(house.intent, 'house');
    assert.match(house.text, /Kuća ove nedelje: 2\/7 smena završeno \(29%\)/);
    assert.match(house.text, /propušteno 4, otvoreno 1/);

    const houseNoDiacritics = answerWeeklyQuestion('kako ide kuca', insights);
    assert.equal(houseNoDiacritics.intent, 'house');

    const fitness = answerWeeklyQuestion('Koliko sam trenirao?', insights);
    assert.equal(fitness.intent, 'fitness');
    assert.match(fitness.text, /2 treninga u 2 dana, volumen 2000 kg, 75 min/);

    const best = answerWeeklyQuestion('Koji je najbolji dan?', insights);
    assert.equal(best.intent, 'best_day');
    assert.match(best.text, /sre \(2 zadatka\)/);

    const comparison = answerWeeklyQuestion('Uporedi sa prošlom nedeljom', insights);
    assert.equal(comparison.intent, 'comparison');
    assert.match(comparison.text, /3 zadatka vs prošle 1 zadatak \(\+2, više\)/);

    const rate = answerWeeklyQuestion('Kolika je stopa završavanja?', insights);
    assert.equal(rate.intent, 'rate');
    assert.match(rate.text, /Stopa završavanja: 75%/);
  });

  test('rubni slučajevi: prazna nedelja, kuća bez smena, bez kuće', () => {
    const empty = computeWeeklyInsights({ tasks: [], house: null, now: NOW });
    assert.match(answerWeeklyQuestion('Kako mi je prošla nedelja?', empty).text, /0 zadataka završeno/);
    assert.equal(answerWeeklyQuestion('Kako ide kuća?', empty).intent, 'house');
    assert.match(answerWeeklyQuestion('Kako ide kuća?', empty).text, /Kuća nije povezana/);
    assert.match(answerWeeklyQuestion('Koliko sam trenirao?', empty).text, /nema treninga/);
    assert.match(answerWeeklyQuestion('Koji je najbolji dan?', empty).text, /nema završenih zadataka/);

    const houseNoShifts = computeWeeklyInsights({
      tasks: [],
      house: baseHouse({ tasks: [], shifts: [] }),
      now: NOW,
    });
    assert.match(answerWeeklyQuestion('Kako ide kuća?', houseNoShifts).text, /nemaš dodeljenih kućnih smena/);
    assert.match(answerWeeklyQuestion('', houseNoShifts).text, /Ove nedelje/);
  });
});

describe('ai/weeklyInsights — AI prompt i parser', () => {
  test('prompt nosi pitanje i brojke', () => {
    const insights = sampleInsights();
    const prompt = buildWeeklyInsightsPrompt('Kako mi je prošla nedelja?', insights);
    assert.match(prompt, /Serbian/);
    assert.match(prompt, /Kako mi je prošla nedelja\?/);
    assert.match(prompt, /"completed":3/);
    assert.match(prompt, /"workouts":2/);
    assert.match(prompt, /"done":2/);
  });

  test('parser skida markdown, odbija prazno i cap-uje na 500', () => {
    assert.equal(
      parseWeeklyInsightsAnswer('```md\n# **Super nedelja**\n3 zadatka.\n```'),
      'Super nedelja\n3 zadatka.',
    );
    assert.equal(parseWeeklyInsightsAnswer('   '), null);
    assert.equal(parseWeeklyInsightsAnswer(null), null);
    assert.equal(parseWeeklyInsightsAnswer(42), null);
    const long = parseWeeklyInsightsAnswer('x'.repeat(700))!;
    assert.equal(long.length, WEEKLY_INSIGHTS_MAX_ANSWER);
    assert.ok(long.endsWith('…'));
  });
});
