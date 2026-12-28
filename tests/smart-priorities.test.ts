import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  applySmartPrioritySuggestion,
  buildSmartPrioritySuggestions,
  computeCategoryHabits,
  quadrantOf,
  suggestTaskQuadrant,
} from '../src/features/ai/smartPriorities.ts';
import type { Task } from '../src/types.ts';

const NOW = new Date(2026, 11, 28, 12, 0); // ponedeljak 28.12.2026. u podne

function makeTask(over: Partial<Task> = {}): Task {
  return {
    id: 't1',
    title: 'Zadatak',
    priority: 'medium',
    categoryId: 'cat-work',
    completed: false,
    createdAt: '2026-12-20T10:00:00.000Z',
    dueDate: '2027-01-20T18:00',
    recurring: { type: 'none' },
    subtasks: [],
    tags: [],
    order: 1,
    ...over,
  };
}

describe('ai/smartPriorities — kvadrant i navike', () => {
  test('quadrantOf mapa', () => {
    assert.equal(quadrantOf(true, true), 1);
    assert.equal(quadrantOf(false, true), 2);
    assert.equal(quadrantOf(true, false), 3);
    assert.equal(quadrantOf(false, false), 4);
  });

  test('computeCategoryHabits računa stopu završenosti po kategoriji (bez kućnih)', () => {
    const tasks = [
      makeTask({ id: '1', categoryId: 'a', completed: true }),
      makeTask({ id: '2', categoryId: 'a', completed: true }),
      makeTask({ id: '3', categoryId: 'a', completed: false }),
      makeTask({ id: '4', categoryId: 'b', completed: false }),
      makeTask({ id: '5', categoryId: 'c', completed: true, houseTaskId: 'h1' }),
    ];
    const habits = computeCategoryHabits(tasks);
    assert.equal(habits.a.total, 3);
    assert.equal(habits.a.completed, 2);
    assert.ok(Math.abs(habits.a.completionRate - 2 / 3) < 1e-9);
    assert.equal(habits.b.completionRate, 0);
    assert.equal(habits.c, undefined);
  });
});

describe('ai/smartPriorities — predlog po zadatku', () => {
  test('prekoračen zadatak → urgentno+važno, priority urgent, razlog pominje rok', () => {
    const task = makeTask({ dueDate: '2026-12-25T18:00', priority: 'medium', isUrgent: false, isImportant: false });
    const s = suggestTaskQuadrant(task, { now: NOW });
    assert.equal(s.isUrgent, true);
    assert.equal(s.isImportant, true);
    assert.equal(s.quadrant, 1);
    assert.equal(s.priority, 'urgent');
    assert.equal(s.changed, true);
    assert.match(s.reason, /rok je prošao/);
  });

  test('rok danas (pre podneva) → hitno, bez važnosti za medium prioritet', () => {
    const task = makeTask({ dueDate: '2026-12-28T23:00', priority: 'medium', isUrgent: false, isImportant: false });
    const s = suggestTaskQuadrant(task, { now: NOW });
    assert.equal(s.isUrgent, true);
    assert.equal(s.isImportant, false); // 25 + 15 = 40 < 45
    assert.equal(s.quadrant, 3);
    assert.equal(s.priority, 'urgent');
    assert.match(s.reason, /rok je danas/);
  });

  test('visok prioritet za 5 dana → važno ali ne hitno (Q2)', () => {
    const task = makeTask({ dueDate: '2027-01-02T18:00', priority: 'high', isUrgent: false, isImportant: false });
    const s = suggestTaskQuadrant(task, { now: NOW });
    assert.equal(s.isUrgent, false);
    assert.equal(s.isImportant, true);
    assert.equal(s.quadrant, 2);
    assert.equal(s.priority, 'high');
  });

  test('nizak prioritet daleko bez navika → Q4 low', () => {
    const task = makeTask({ dueDate: '2027-02-15T18:00', priority: 'low', isUrgent: false, isImportant: false });
    const s = suggestTaskQuadrant(task, { now: NOW });
    assert.equal(s.isUrgent, false);
    assert.equal(s.isImportant, false);
    assert.equal(s.quadrant, 4);
    assert.equal(s.priority, 'low');
    assert.match(s.reason, /bez bližeg roka/);
  });

  test('navika kategorije (≥3 zadatka, ≥70% završenih) diže važnost', () => {
    const tasks = [
      makeTask({ id: 'h1', categoryId: 'health', priority: 'medium', completed: true, dueDate: '2027-03-01T10:00' }),
      makeTask({ id: 'h2', categoryId: 'health', priority: 'medium', completed: true, dueDate: '2027-03-01T10:00' }),
      makeTask({ id: 'h3', categoryId: 'health', priority: 'medium', completed: true, dueDate: '2027-03-01T10:00' }),
      makeTask({ id: 'cur', categoryId: 'health', priority: 'medium', isImportant: false, dueDate: '2027-03-01T10:00' }),
    ];
    const habits = computeCategoryHabits(tasks);
    const s = suggestTaskQuadrant(tasks[3], { now: NOW, categoryHabits: habits });
    assert.equal(s.isImportant, true); // 25 + 20 = 45
    assert.match(s.reason, /često završavaš ovu kategoriju/);
  });
});

describe('ai/smartPriorities — lista predloga i primena', () => {
  test('buildSmartPrioritySuggestions preskače završene/kućne i zadatke bez promene', () => {
    const tasks = [
      // već je tačno u Q1 urgent — nema promene
      makeTask({ id: 'aligned', dueDate: '2026-12-25T18:00', priority: 'urgent', isUrgent: true, isImportant: true }),
      // treba promena
      makeTask({ id: 'move', dueDate: '2026-12-25T18:00', priority: 'low', isUrgent: false, isImportant: false }),
      makeTask({ id: 'done', completed: true, dueDate: '2026-12-25T18:00', priority: 'low', isUrgent: false, isImportant: false }),
      makeTask({ id: 'house', houseTaskId: 'h1', dueDate: '2026-12-25T18:00', priority: 'low', isUrgent: false, isImportant: false }),
    ];
    const suggestions = buildSmartPrioritySuggestions(tasks, { now: NOW });
    assert.deepEqual(suggestions.map((s) => s.taskId), ['move']);
  });

  test('applySmartPrioritySuggestion menja zastavice i prioritet, bez mutacije originala', () => {
    const task = makeTask({ id: 'move', dueDate: '2026-12-25T18:00', priority: 'low', isUrgent: false, isImportant: false });
    const [s] = buildSmartPrioritySuggestions([task], { now: NOW });
    const updated = applySmartPrioritySuggestion(task, s);
    assert.equal(updated.isUrgent, true);
    assert.equal(updated.isImportant, true);
    assert.equal(updated.priority, 'urgent');
    assert.equal(task.isUrgent, false); // original netaknut
    assert.equal(buildSmartPrioritySuggestions([updated], { now: NOW }).length, 0);
  });

  test('sortira Q1 pre Q2/Q3/Q4', () => {
    const tasks = [
      makeTask({ id: 'q3', dueDate: '2026-12-28T23:00', priority: 'medium', isUrgent: false, isImportant: false }),
      makeTask({ id: 'q2', dueDate: '2027-01-01T10:00', priority: 'high', isUrgent: false, isImportant: false }),
      makeTask({ id: 'q1', dueDate: '2026-12-25T10:00', priority: 'low', isUrgent: false, isImportant: false }),
    ];
    const suggestions = buildSmartPrioritySuggestions(tasks, { now: NOW });
    assert.deepEqual(suggestions.map((s) => s.quadrant), [1, 2, 3]);
    assert.deepEqual(suggestions.map((s) => s.taskId), ['q1', 'q2', 'q3']);
  });
});
