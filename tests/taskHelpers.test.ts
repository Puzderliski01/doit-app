import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  getTaskKanbanColumn,
  groupTasksByColumn,
  getTotalTrackedTime,
  formatDuration,
  rescheduleTask,
  groupTasksBySection,
  getPriorityDistribution,
  getTagColor,
  createTaskFromTemplate,
  DEFAULT_TASK_TEMPLATES,
} from '../src/utils/taskHelpers.ts';
import { formatISODateInput } from '../src/utils/dateHelpers.ts';
import type { Task } from '../src/types.ts';

function makeTask(over: Partial<Task> = {}): Task {
  return {
    id: 't1',
    title: 'Test zadatak',
    priority: 'medium',
    categoryId: 'cat-personal',
    completed: false,
    createdAt: '2026-12-01T10:00',
    dueDate: '2026-12-22T10:00',
    recurring: { type: 'none' },
    subtasks: [],
    tags: [],
    order: 0,
    ...over,
  };
}

const daysFromNow = (days: number) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return formatISODateInput(d);
};

describe('taskHelpers — kanban', () => {
  test('getTaskKanbanColumn', () => {
    assert.equal(getTaskKanbanColumn(makeTask()), 'todo');
    assert.equal(getTaskKanbanColumn(makeTask({ kanbanColumn: 'backlog' })), 'backlog');
    assert.equal(getTaskKanbanColumn(makeTask({ completed: true })), 'done');
    // completed nadjačava ručno postavljenu kolonu
    assert.equal(getTaskKanbanColumn(makeTask({ completed: true, kanbanColumn: 'review' })), 'done');
  });

  test('groupTasksByColumn razdvaja po kolonama', () => {
    const tasks = [
      makeTask({ id: '1' }),
      makeTask({ id: '2', kanbanColumn: 'backlog' }),
      makeTask({ id: '3', completed: true }),
      makeTask({ id: '4', kanbanColumn: 'in_progress' }),
      makeTask({ id: '5', kanbanColumn: 'in_progress', completed: true }),
    ];
    const g = groupTasksByColumn(tasks);
    assert.deepEqual(g.todo.map((t) => t.id), ['1']);
    assert.deepEqual(g.backlog.map((t) => t.id), ['2']);
    assert.deepEqual(g.in_progress.map((t) => t.id), ['4']);
    assert.deepEqual(g.review.map((t) => t.id), []);
    assert.deepEqual(g.done.map((t) => t.id), ['3', '5']);
  });
});

describe('taskHelpers — vreme', () => {
  test('getTotalTrackedTime sabira trajanja', () => {
    assert.equal(getTotalTrackedTime(makeTask()), 0);
    const t = makeTask({
      timeEntries: [
        { id: 'a', start: '', durationMs: 1500 },
        { id: 'b', start: '', durationMs: 2500 },
      ],
    });
    assert.equal(getTotalTrackedTime(t), 4000);
  });

  test('formatDuration', () => {
    assert.equal(formatDuration(0), '0m');
    assert.equal(formatDuration(90_000), '1m');
    assert.equal(formatDuration(90 * 60_000), '1h 30m');
    assert.equal(formatDuration(2 * 60 * 60_000), '2h');
  });
});

describe('taskHelpers — rescheduleTask', () => {
  test('pomera rok za N dana', () => {
    const t = makeTask({ dueDate: '2026-12-22T10:00' }); // utorak
    const out = rescheduleTask(t, 2);
    const d = new Date(out.dueDate);
    assert.equal(d.getDate(), 24);
    assert.equal(out.reminderSent, false);
    assert.equal(t.dueDate, '2026-12-22T10:00'); // original se ne menja
  });

  test('ako upadne u vikend, prebacuje na ponedeljak', () => {
    // 2026-12-26 je subota → +1 = nedelja 27. → +1 = ponedeljak 28.
    const out = rescheduleTask(makeTask({ dueDate: '2026-12-26T10:00' }), 1);
    const d = new Date(out.dueDate);
    assert.equal(d.getDay(), 1); // ponedeljak
    assert.equal(d.getDate(), 28);
  });
});

describe('taskHelpers — sekcije i statistika', () => {
  test('groupTasksBySection razvrstava', () => {
    const tasks = [
      makeTask({ id: 'overdue', dueDate: daysFromNow(-2) }),
      makeTask({ id: 'upcoming', dueDate: daysFromNow(3) }),
      makeTask({ id: 'far', dueDate: daysFromNow(30) }),
      makeTask({ id: 'done', completed: true }),
    ];
    const groups = groupTasksBySection(tasks);
    const byId = Object.fromEntries(groups.map((g) => [g.id, g.tasks.map((t) => t.id)]));
    assert.ok(byId.overdue.includes('overdue'));
    assert.ok(byId.upcoming.includes('upcoming'));
    assert.ok((byId['no-deadline'] ?? []).includes('far'));
    assert.deepEqual(byId.completed, ['done']);
    // redosled grupa je fiksan
    assert.deepEqual(groups.map((g) => g.id), ['overdue', 'upcoming', 'no-deadline', 'completed']);
  });

  test('overdue sekcija je sortirana od najstarijeg roka', () => {
    const tasks = [
      makeTask({ id: 'stariji', dueDate: daysFromNow(-5) }),
      makeTask({ id: 'noviji', dueDate: daysFromNow(-1) }),
    ];
    const overdue = groupTasksBySection(tasks).find((g) => g.id === 'overdue')!;
    assert.deepEqual(overdue.tasks.map((t) => t.id), ['stariji', 'noviji']);
  });

  test('getPriorityDistribution broji samo nezavršene', () => {
    const tasks = [
      makeTask({ id: 'u', priority: 'urgent' }),
      makeTask({ id: 'h', priority: 'high' }),
      makeTask({ id: 'h2', priority: 'high' }),
      makeTask({ id: 'done', priority: 'urgent', completed: true }),
    ];
    const dist = getPriorityDistribution(tasks);
    const byP = Object.fromEntries(dist.map((d) => [d.priority, d]));
    assert.equal(byP.urgent.count, 1);
    assert.equal(byP.high.count, 2);
    assert.equal(byP.medium.count, 0);
    assert.equal(byP.low.count, 0);
    assert.equal(byP.high.percent, 67);
  });
});

describe('taskHelpers — ostalo', () => {
  test('getTagColor je deterministički hex', () => {
    const c1 = getTagColor('fitness');
    const c2 = getTagColor('fitness');
    assert.equal(c1, c2);
    assert.match(c1, /^#[0-9a-f]{6}$/i);
  });

  test('createTaskFromTemplate pravi nedovršen zadatak sa subtaskovima', () => {
    const tpl = DEFAULT_TASK_TEMPLATES[0];
    const task = createTaskFromTemplate(tpl);
    assert.equal(task.title, tpl.title);
    assert.equal(task.completed, false);
    assert.equal(task.subtasks.length, tpl.subtasks.length);
    assert.ok(task.subtasks.every((st) => st.completed === false));
    assert.equal(task.kanbanColumn, 'todo');
    assert.deepEqual(task.recurring, tpl.recurring);
  });
});
