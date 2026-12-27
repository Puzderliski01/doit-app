/**
 * DoIT — HUD store i task pulse testovi.
 */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  summarizeTaskPulse,
  summarizeFocus,
  getHud,
  subscribeHud,
  publishHud,
} from '../src/core/hud.ts';
import type { Task } from '../src/types.ts';
import type { StudyState, PomodoroState, StudySubject } from '../src/features/study/types.ts';

function makeTask(over: Partial<Task> = {}): Task {
  return {
    id: 't1',
    title: 'Test zadatak',
    priority: 'medium',
    categoryId: 'cat-personal',
    completed: false,
    createdAt: '2026-12-01T10:00',
    dueDate: '2026-12-23T10:00',
    recurring: { type: 'none' },
    subtasks: [],
    tags: [],
    order: 0,
    ...over,
  };
}

const today = new Date('2026-12-23T12:00');
const yesterday = new Date('2026-12-22T12:00');

describe('hud — summarizeTaskPulse', () => {
  test('prazan niz → sve nule', () => {
    const pulse = summarizeTaskPulse([], today);
    assert.equal(pulse.dueToday, 0);
    assert.equal(pulse.overdue, 0);
    assert.equal(pulse.pending, 0);
    assert.equal(pulse.doneToday, 0);
  });

  test('due today + overdue + pending', () => {
    const tasks = [
      makeTask({ id: '1', completed: false, dueDate: '2026-12-23T10:00' }), // due today
      makeTask({ id: '2', completed: false, dueDate: '2026-12-20T10:00' }), // overdue
      makeTask({ id: '3', completed: false, dueDate: '2026-12-25T10:00' }), // pending (future)
    ];
    const pulse = summarizeTaskPulse(tasks, today);
    assert.equal(pulse.dueToday, 1);
    assert.equal(pulse.overdue, 1);
    assert.equal(pulse.pending, 3);
  });

  test('done today (completedAt ili dueDate)', () => {
    const tasks = [
      makeTask({ id: '1', completed: true, completedAt: '2026-12-23T09:00' }),
      makeTask({ id: '2', completed: true, completedAt: '2026-12-22T09:00' }), // jučerašnji
    ];
    const pulse = summarizeTaskPulse(tasks, today);
    assert.equal(pulse.doneToday, 1);
  });
});

describe('hud — summarizeFocus', () => {
  const makeStudyState = (over: Partial<StudyState> = {}): StudyState => ({
    version: 1,
    subjects: [],
    sessions: [],
    targets: { dailyMinutes: 60, weeklyMinutes: 420 },
    pomodoro: {
      focusMinutes: 25,
      shortBreakMinutes: 5,
      longBreakMinutes: 15,
      cyclesBeforeLongBreak: 4,
    },
    pomodoroState: {
      phase: 'focus',
      phaseStartedAt: null,
      pausedRemainingSeconds: null,
      completedCycles: 0,
      running: false,
    },
    activeTimer: null,
    ...over,
  });

  test('nema fokusa ni tajmera → null', () => {
    const state = makeStudyState();
    const focus = summarizeFocus(state, today);
    assert.equal(focus, null);
  });

  test('pomodoro running → countdown snapshot', () => {
    const state = makeStudyState({
      pomodoroState: {
        phase: 'focus',
        phaseStartedAt: '2026-12-23T11:00:00Z',
        pausedRemainingSeconds: null,
        completedCycles: 0,
        running: true,
      },
    });
    const focus = summarizeFocus(state, today);
    assert.ok(focus);
    assert.equal(focus.kind, 'pomodoro');
    assert.equal(focus.label, 'Focus');
  });

  test('activeTimer (count-up) → timer snapshot', () => {
    const state = makeStudyState({
      activeTimer: {
        subjectId: 's1',
        kind: 'study',
        startedAt: '2026-12-23T11:00:00Z',
        note: '',
      },
      subjects: [{ id: 's1', name: 'Matematika', color: '#c6a667', archived: false, createdAt: '2026-01-01' }],
    });
    const focus = summarizeFocus(state, today);
    assert.ok(focus);
    assert.equal(focus.kind, 'timer');
    assert.equal(focus.label, 'Matematika');
  });
});

describe('hud — store pub/sub', () => {
  test('publishHud i subscribeHud', () => {
    const initial = getHud();
    assert.ok(initial);

    let notified = 0;
    const unsub = subscribeHud(() => { notified++; });

    publishHud({ unread: 5 });
    assert.ok(notified > 0);

    unsub();
  });
});