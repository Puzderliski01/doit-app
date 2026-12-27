import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  HOUSE_TASK_TAG,
  houseTaskId,
  houseTasksForDay,
  isHouseTask,
} from '../src/house/taskBridge.ts';
import type { HouseState, HouseTask } from '../src/house/types.ts';

// ponedeljak, 28.12.2026. u 10:00 (lokalno) — isti dan kao house-notify testovi
const NOW = new Date(2026, 11, 28, 10, 0);

function makeTask(over: Partial<HouseTask> = {}): HouseTask {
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

describe('house/taskBridge — mapiranje smene u Task', () => {
  test('dnevni zadatak sa vremenom → sva polja virtualnog Task-a', () => {
    const s = baseState({ tasks: [makeTask()] });
    const [t] = houseTasksForDay(s, NOW);

    assert.equal(t.id, houseTaskId('t1', '2026-12-28'));
    assert.equal(t.id, 'house:t1:2026-12-28');
    assert.equal(t.title, 'Iznošenje smeća');
    assert.equal(t.description, '🦊 Stefan · 18:00');
    assert.equal(t.priority, 'medium');
    assert.equal(t.categoryId, '');
    assert.equal(t.completed, false);
    assert.equal(t.completedAt, undefined);
    assert.equal(t.createdAt, '2026-12-28T00:00');
    assert.equal(t.dueDate, '2026-12-28T18:00');
    assert.deepEqual(t.recurring, { type: 'none' });
    assert.deepEqual(t.subtasks, []);
    assert.deepEqual(t.tags, [HOUSE_TASK_TAG]);
    assert.equal(t.isImportant, true);
    assert.equal(t.isUrgent, false);
    assert.equal(t.order, 0);
    assert.equal(t.houseTaskId, 't1');
    assert.equal(t.houseShiftKey, '2026-12-28');
    assert.equal(t.houseAssignee, 'me');
    assert.equal(isHouseTask(t), true);
  });

  test('zadatak bez vremena → dueDate 23:59 i opis bez tačke-vremena', () => {
    const s = baseState({ tasks: [makeTask({ time: null })] });
    const [t] = houseTasksForDay(s, NOW);
    assert.equal(t.dueDate, '2026-12-28T23:59');
    assert.equal(t.description, '🦊 Stefan');
  });

  test('tuđa smena → isImportant false, opis nosi tog člana', () => {
    const s = baseState({ tasks: [makeTask({ rotation: ['ana'] })] });
    const [t] = houseTasksForDay(s, NOW);
    assert.equal(t.houseAssignee, 'ana');
    assert.equal(t.description, '🦩 Ana · 18:00');
    assert.equal(t.isImportant, false);
  });

  test('završena smena → completed true i completedAt iz shifts', () => {
    const completedAt = '2026-12-28T09:15:00.000Z';
    const s = baseState({
      tasks: [makeTask()],
      shifts: [
        { taskId: 't1', key: '2026-12-28', status: 'done', completedBy: 'me', completedAt },
      ],
    });
    const [t] = houseTasksForDay(s, NOW);
    assert.equal(t.completed, true);
    assert.equal(t.completedAt, completedAt);
  });

  test('više zadataka → redosled i unique id-jevi', () => {
    const s = baseState({
      tasks: [
        makeTask({ id: 'a' }),
        makeTask({ id: 'b', name: 'Pranje sudova', time: '20:00' }),
      ],
    });
    const list = houseTasksForDay(s, NOW);
    assert.equal(list.length, 2);
    assert.deepEqual(list.map((t) => t.order), [0, 1]);
    assert.notEqual(list[0].id, list[1].id);
    assert.deepEqual(
      list.map((t) => t.id),
      ['house:a:2026-12-28', 'house:b:2026-12-28'],
    );
  });
});

describe('house/taskBridge — preskakanje', () => {
  test('jedini član na pasusu (skipped) → nema virtualnog zadatka', () => {
    const s = baseState({
      tasks: [makeTask()],
      availability: [
        { id: 'av1', memberId: 'me', from: '2026-12-28', to: '2026-12-30', reason: 'Put' },
      ],
    });
    assert.deepEqual(houseTasksForDay(s, NOW), []);
  });

  test('neaktivan zadatak, pogrešan dan i prazna rotacija se preskaču', () => {
    const s = baseState({
      tasks: [
        makeTask({ id: 'off', active: false }),
        makeTask({ id: 'wed', repeat: 'weekly', weekday: 2, time: null }),
        makeTask({ id: 'empty', rotation: [] }),
      ],
    });
    assert.deepEqual(houseTasksForDay(s, NOW), []);
  });

  test('prazna kuća → prazna lista', () => {
    assert.deepEqual(houseTasksForDay(baseState(), NOW), []);
  });
});

describe('house/taskBridge — nedeljne smene i ključ perioda', () => {
  test('nedeljni zadatak u nedelju nosi ključ ponedeljka te nedelje, dueDate je taj dan', () => {
    const sunday = new Date(2027, 0, 3, 8, 0); // nedelja, 3.1.2027.
    const s = baseState({
      tasks: [makeTask({ id: 'w', repeat: 'weekly', weekday: 6, time: '11:00' })],
    });
    const [t] = houseTasksForDay(s, sunday);
    assert.equal(t.id, 'house:w:2026-12-28');
    assert.equal(t.houseShiftKey, '2026-12-28');
    assert.equal(t.dueDate, '2027-01-03T11:00');
  });
});

describe('house/taskBridge — isHouseTask', () => {
  test('obicni task nije kućni; null/undefined bezbedni', () => {
    assert.equal(isHouseTask({ houseTaskId: undefined }), false);
    assert.equal(isHouseTask({ houseTaskId: 't1' }), true);
    assert.equal(isHouseTask(null), false);
    assert.equal(isHouseTask(undefined), false);
  });
});
