import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCalendarEvents,
  dayKeyOf,
  eventsByDay,
  filterBySources,
  houseEventsForRange,
  sourceCounts,
  taskEvents,
  timeOf,
  workoutEvents,
  workoutSummary,
} from '../src/house/calendarBridge.ts';
import type { FitnessEntry, Task } from '../src/types.ts';
import type { HouseShift, HouseState, HouseTask } from '../src/house/types.ts';

// ponedeljak, 28.12.2026. (lokalno) — isti dan kao house-task-bridge testovi
const MON = new Date(2026, 11, 28, 10, 0);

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

function makeWorkout(over: Partial<FitnessEntry> = {}): FitnessEntry {
  return {
    id: 'w1',
    exerciseId: 'bench_press',
    exerciseName: 'Bench Press',
    muscleGroup: 'chest',
    date: '2026-12-28',
    sets: [
      { reps: 8, weight: 80, weightUnit: 'kg', completed: true },
      { reps: 8, weight: 80, weightUnit: 'kg', completed: true },
      { reps: 6, weight: 80, weightUnit: 'kg', completed: true },
    ],
    totalVolume: 1760,
    estimatedOneRepMax: 100,
    weightUnit: 'kg',
    createdAt: '2026-12-28T17:00:00.000Z',
    ...over,
  };
}

function shift(over: Partial<HouseShift> = {}): HouseShift {
  return {
    taskId: 't1',
    key: '2026-12-28',
    status: 'done',
    completedBy: 'me',
    completedAt: '2026-12-28T18:05:00.000Z',
    ...over,
  };
}

describe('house/calendarBridge — dayKeyOf / timeOf', () => {
  test('dayKeyOf: yyyy-mm-dd, ISO timestamp (slice 10) i nevalidan unos', () => {
    assert.equal(dayKeyOf('2026-12-28'), '2026-12-28');
    assert.equal(dayKeyOf('2026-12-28T18:30'), '2026-12-28');
    assert.equal(dayKeyOf('2026-12-28T18:30:00.000Z'), '2026-12-28');
    assert.equal(dayKeyOf(''), null);
    assert.equal(dayKeyOf(null), null);
    assert.equal(dayKeyOf('nije-datum'), null);
  });

  test('timeOf: vadi HH:mm iz dueDate, bez vremena → null', () => {
    assert.equal(timeOf('2026-12-28T18:30'), '18:30');
    assert.equal(timeOf('2026-12-28T09:05:00.000Z'), '09:05');
    assert.equal(timeOf('2026-12-28'), null);
    assert.equal(timeOf(''), null);
  });
});

describe('house/calendarBridge — taskEvents', () => {
  test('task → CalendarEvent sa datumom, vremenom, prioritetom i referencom', () => {
    const t = makeTask({ completed: true, priority: 'urgent' });
    const [ev] = taskEvents([t]);
    assert.equal(ev.id, 'task:task1');
    assert.equal(ev.source, 'task');
    assert.equal(ev.title, 'Završi izveštaj');
    assert.equal(ev.date, '2026-12-28');
    assert.equal(ev.time, '18:00');
    assert.equal(ev.completed, true);
    assert.equal(ev.priority, 'urgent');
    assert.equal(ev.task, t);
  });

  test('zadatak bez dueDate se preskače', () => {
    const events = taskEvents([makeTask({ dueDate: '' }), makeTask({ id: 't2' })]);
    assert.equal(events.length, 1);
    assert.equal(events[0].id, 'task:t2');
  });
});

describe('house/calendarBridge — workoutEvents / workoutSummary', () => {
  test('trening zapis → event na dan zapisa, completed true', () => {
    const w = makeWorkout();
    const [ev] = workoutEvents([w]);
    assert.equal(ev.id, 'workout:w1');
    assert.equal(ev.source, 'workout');
    assert.equal(ev.title, 'Bench Press');
    assert.equal(ev.date, '2026-12-28');
    assert.equal(ev.time, null);
    assert.equal(ev.completed, true);
    assert.equal(ev.workout, w);
  });

  test('nevalidan date pada na createdAt, bez oba se preskače', () => {
    const fallback = workoutEvents([
      makeWorkout({ id: 'w2', date: '', createdAt: '2026-12-30T08:00:00.000Z' }),
      makeWorkout({ id: 'w3', date: '', createdAt: '' }),
    ]);
    assert.equal(fallback.length, 1);
    assert.equal(fallback[0].date, '2026-12-30');
  });

  test('workoutSummary: množina i jednina', () => {
    assert.equal(workoutSummary(makeWorkout()), '3 sets · 1760 kg');
    assert.equal(
      workoutSummary(
        makeWorkout({
          sets: [{ reps: 5, weight: 60, weightUnit: 'kg', completed: true }],
          totalVolume: 300.4,
          weightUnit: 'lbs',
        }),
      ),
      '1 set · 300 lbs',
    );
  });
});

describe('house/calendarBridge — houseEventsForRange', () => {
  test('dnevni zadatak → event svaki dan u opsegu, sa emojijem i vremenom', () => {
    const s = baseState({ tasks: [makeHouseTask()] });
    const from = new Date(2026, 11, 28);
    const to = new Date(2026, 11, 30);
    const events = houseEventsForRange(s, from, to);

    assert.deepEqual(events.map((e) => e.date), ['2026-12-28', '2026-12-29', '2026-12-30']);
    assert.deepEqual(events.map((e) => e.id), [
      'house:t1:2026-12-28',
      'house:t1:2026-12-29',
      'house:t1:2026-12-30',
    ]);
    const [first] = events;
    assert.equal(first.source, 'house');
    assert.equal(first.title, 'Iznošenje smeća');
    assert.equal(first.time, '18:00');
    assert.equal(first.completed, false);
    assert.equal(first.houseTaskId, 't1');
    assert.equal(first.houseShiftKey, '2026-12-28');
    assert.equal(first.houseAssigneeId, 'me');
    assert.equal(first.houseAssigneeName, 'Stefan');
    assert.equal(first.houseAssigneeEmoji, '🦊');
  });

  test('nedeljni zadatak se javlja samo na svom danu (sreda 30.12.)', () => {
    const s = baseState({
      tasks: [makeHouseTask({ id: 't2', name: 'Kupovina', repeat: 'weekly', weekday: 2, time: null })],
    });
    const events = houseEventsForRange(s, new Date(2026, 11, 28), new Date(2027, 0, 3));
    assert.equal(events.length, 1);
    assert.equal(events[0].date, '2026-12-30');
    assert.equal(events[0].houseShiftKey, '2026-12-28');
    assert.equal(events[0].time, null);
  });

  test('done smena → completed true; skipped i nedodeljena se preskaču', () => {
    const s = baseState({
      tasks: [makeHouseTask(), makeHouseTask({ id: 't2', name: 'Prazna rotacija', rotation: [] })],
      shifts: [
        shift({ key: '2026-12-28', status: 'done' }),
        shift({ key: '2026-12-29', status: 'skipped', completedBy: null, completedAt: null }),
      ],
    });
    const events = houseEventsForRange(s, new Date(2026, 11, 28), new Date(2026, 11, 30));
    assert.deepEqual(events.map((e) => e.date), ['2026-12-28', '2026-12-30']);
    assert.equal(events[0].completed, true);
    assert.equal(events[1].completed, false);
  });

  test('pasus: smena prelazi na sledećeg u rotaciji', () => {
    const s = baseState({
      tasks: [makeHouseTask({ rotation: ['me', 'ana'] })],
      availability: [{ id: 'a1', memberId: 'me', from: '2026-12-30', to: '2026-12-30', reason: 'pasus' }],
    });
    const events = houseEventsForRange(s, new Date(2026, 11, 28), new Date(2026, 11, 30));
    assert.deepEqual(events.map((e) => e.houseAssigneeId), ['me', 'ana', 'ana']);
  });

  test('obrnut opseg → prazno', () => {
    const s = baseState({ tasks: [makeHouseTask()] });
    assert.deepEqual(houseEventsForRange(s, new Date(2026, 11, 30), new Date(2026, 11, 28)), []);
  });
});

describe('house/calendarBridge — buildCalendarEvents', () => {
  const house = baseState({ tasks: [makeHouseTask()] });
  const tasks = [
    makeTask({ id: 'a', title: 'Task A', dueDate: '2026-12-28T18:00' }),
    makeTask({ id: 'b', title: 'Task B', dueDate: '2026-12-28T09:00', priority: 'low' }),
    makeTask({ id: 'c', title: 'Task C', dueDate: '2026-12-29T08:00' }),
    makeTask({ id: 'd', title: 'Task D van opsega', dueDate: '2027-01-05T08:00' }),
  ];
  const workouts = [
    makeWorkout({ id: 'w1', date: '2026-12-28' }),
    makeWorkout({ id: 'w2', date: '2026-12-29' }),
    makeWorkout({ id: 'w3', date: '2027-01-10' }),
  ];
  const events = buildCalendarEvents({
    tasks,
    house,
    workouts,
    from: new Date(2026, 11, 28),
    to: new Date(2026, 11, 30),
  });

  test('spaja sva tri izvora i filtrira po opsegu (ukljucivo)', () => {
    assert.equal(events.length, 8); // 3 taska + 3 smene + 2 treninga
    assert.deepEqual(sourceCounts(events), { task: 3, house: 3, workout: 2 });
    assert.equal(events.some((e) => e.id === 'task:d'), false);
    assert.equal(events.some((e) => e.id === 'workout:w3'), false);
  });

  test('sortiranje: dan → vreme (bez vremena na kraju) → izvor (task pre house)', () => {
    assert.deepEqual(
      events.map((e) => `${e.date} ${e.time ?? '--:--'} ${e.id}`),
      [
        '2026-12-28 09:00 task:b',
        '2026-12-28 18:00 task:a',
        '2026-12-28 18:00 house:t1:2026-12-28',
        '2026-12-28 --:-- workout:w1',
        '2026-12-29 08:00 task:c',
        '2026-12-29 18:00 house:t1:2026-12-29',
        '2026-12-29 --:-- workout:w2',
        '2026-12-30 18:00 house:t1:2026-12-30',
      ],
    );
  });

  test('bez house/workouts radi samo sa zadacima; obrnut opseg → []', () => {
    const onlyTasks = buildCalendarEvents({
      tasks: [makeTask()],
      from: new Date(2026, 11, 28),
      to: new Date(2026, 11, 28),
    });
    assert.equal(onlyTasks.length, 1);
    assert.deepEqual(
      buildCalendarEvents({ tasks, from: new Date(2026, 11, 30), to: new Date(2026, 11, 28) }),
      [],
    );
  });

  test('eventsByDay grupiše po danu', () => {
    const byDay = eventsByDay(events);
    assert.deepEqual(
      [...byDay.keys()],
      ['2026-12-28', '2026-12-29', '2026-12-30'],
    );
    assert.deepEqual(byDay.get('2026-12-28')?.map((e) => e.source), ['task', 'task', 'house', 'workout']);
    assert.equal(byDay.get('2026-12-30')?.length, 1);
  });

  test('filterBySources prima niz ili Set', () => {
    assert.deepEqual(
      filterBySources(events, ['house', 'workout']).map((e) => e.id),
      events.filter((e) => e.source !== 'task').map((e) => e.id),
    );
    const set = new Set(['workout'] as const);
    assert.equal(filterBySources(events, set).length, 2);
    assert.equal(filterBySources(events, []).length, 0);
  });
});
