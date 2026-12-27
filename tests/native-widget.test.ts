import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  WIDGET_HARD_ROW_CAP,
  WIDGET_MAX_TASKS,
  buildWidgetSnapshot,
  formatWidgetHeader,
  parseWidgetActions,
  stavkeLabel,
  widgetDayKeyOfDue,
  widgetTimeOfDue,
} from '../src/features/widget/widgetData.ts';
import { iso } from '../src/house/dates.ts';
import type { HouseShift, HouseState, HouseTask } from '../src/house/types.ts';
import type { Task } from '../src/types.ts';

// ponedeljak, 28.12.2026. 10:00 (lokalno)
const NOW = new Date(2026, 11, 28, 10, 0);
const TODAY = iso(NOW); // 2026-12-28

function makeTask(over: Partial<Task> = {}): Task {
  return {
    id: 't1',
    title: 'Predati izveštaj',
    priority: 'medium',
    categoryId: 'work',
    completed: false,
    createdAt: '2026-12-28T08:00',
    dueDate: '2026-12-28T18:00',
    recurring: { type: 'none' },
    subtasks: [],
    tags: [],
    order: 0,
    ...over,
  };
}

function makeHouseTask(over: Partial<HouseTask> = {}): HouseTask {
  return {
    id: 'h1',
    name: 'Pranje sudova',
    repeat: 'daily',
    weekday: null,
    time: '20:00',
    rotation: ['me'],
    active: true,
    ...over,
  };
}

function shift(over: Partial<HouseShift> = {}): HouseShift {
  return {
    taskId: 'h1',
    key: TODAY,
    status: 'done',
    completedBy: 'me',
    completedAt: '2026-12-28T09:00:00.000Z',
    ...over,
  };
}

function baseHouse(over: Partial<HouseState> = {}): HouseState {
  return {
    house: { name: 'Test kuća', inviteCode: 'ABC123' },
    members: [
      { id: 'me', name: 'Stefan', emoji: '🦊', role: 'host' },
      { id: 'ana', name: 'Ana', emoji: '🦩', role: 'member' },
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

describe('widgetData — formatiranje', () => {
  test('formatWidgetHeader: srpski dan + dan.mesec', () => {
    assert.equal(formatWidgetHeader(NOW), 'pon, 28.12.');
    assert.equal(formatWidgetHeader(new Date(2027, 0, 3, 12, 0)), 'ned, 03.01.');
    assert.equal(formatWidgetHeader(new Date(2026, 11, 31, 12, 0)), 'čet, 31.12.');
  });

  test('stavkeLabel: srpski plural', () => {
    assert.equal(stavkeLabel(1), '1 stavka');
    assert.equal(stavkeLabel(2), '2 stavke');
    assert.equal(stavkeLabel(4), '4 stavke');
    assert.equal(stavkeLabel(5), '5 stavki');
    assert.equal(stavkeLabel(11), '11 stavki');
    assert.equal(stavkeLabel(12), '12 stavki');
    assert.equal(stavkeLabel(14), '14 stavki');
    assert.equal(stavkeLabel(21), '21 stavka');
    assert.equal(stavkeLabel(22), '22 stavke');
    assert.equal(stavkeLabel(25), '25 stavki');
  });

  test('widgetDayKeyOfDue: ISO prefiks, Date fallback, nevalidno → null', () => {
    assert.equal(widgetDayKeyOfDue('2026-12-28T18:00'), '2026-12-28');
    assert.equal(widgetDayKeyOfDue('2026-12-28'), '2026-12-28');
    assert.equal(widgetDayKeyOfDue('2026-12-28T23:59:00.000Z'), '2026-12-28');
    const local = new Date(2026, 11, 28, 18, 0).toString();
    assert.equal(widgetDayKeyOfDue(local), '2026-12-28');
    assert.equal(widgetDayKeyOfDue(''), null);
    assert.equal(widgetDayKeyOfDue(undefined), null);
    assert.equal(widgetDayKeyOfDue('nije-datum'), null);
  });

  test('widgetTimeOfDue: samo T HH:mm', () => {
    assert.equal(widgetTimeOfDue('2026-12-28T18:00'), '18:00');
    assert.equal(widgetTimeOfDue('2026-12-28T07:05:00.000Z'), '07:05');
    assert.equal(widgetTimeOfDue('2026-12-28'), null);
    assert.equal(widgetTimeOfDue('2026-12-28 18:00'), null);
    assert.equal(widgetTimeOfDue(undefined), null);
  });
});

describe('widgetData — buildWidgetSnapshot: zadaci', () => {
  test('prazno → poruka i default kupovina', () => {
    const snap = buildWidgetSnapshot({ tasks: [], house: null, now: NOW });
    assert.equal(snap.header, 'pon, 28.12.');
    assert.equal(snap.footer, 'Nema zadataka za danas');
    assert.deepEqual(snap.tasks, []);
    assert.equal(snap.shoppingActive, false);
    assert.equal(snap.shoppingMine, false);
    assert.equal(snap.shoppingButton, 'U kupovini sam');
    assert.equal(snap.shoppingStatus, 'Lista za kupovinu je prazna');
    assert.equal(snap.generatedAt, NOW.getTime());
  });

  test('današnji lični zadaci: pending po vremenu, pa prioritet, završeni na kraju', () => {
    const tasks = [
      makeTask({ id: 'done', title: 'Završen', completed: true, dueDate: '2026-12-28T09:00' }),
      makeTask({ id: 'late', title: 'Popodne', priority: 'low', dueDate: '2026-12-28T18:00' }),
      makeTask({ id: 'notime', title: 'Bez vremena', dueDate: '2026-12-28' }),
      makeTask({ id: 'urgent', title: 'Hitno u 12', priority: 'urgent', dueDate: '2026-12-28T12:00' }),
      makeTask({ id: 'medium', title: 'Srednje u 12', priority: 'medium', dueDate: '2026-12-28T12:00' }),
    ];
    const snap = buildWidgetSnapshot({ tasks, now: NOW });
    assert.deepEqual(
      snap.tasks.map((t) => t.id),
      ['urgent', 'medium', 'late', 'notime', 'done'],
    );
    assert.deepEqual(snap.tasks[0], {
      id: 'urgent',
      title: 'Hitno u 12',
      meta: '12:00',
      completed: false,
    });
    assert.equal(snap.tasks[3].meta, '');
    assert.equal(snap.tasks[4].completed, true);
    assert.equal(snap.footer, '4 za danas · 1 završeno');
  });

  test('preskače druge dane i virtualne kućne zadatke; sve završeno → „Sve završeno"', () => {
    const tasks = [
      makeTask({ id: 'tomorrow', dueDate: '2026-12-29T10:00' }),
      makeTask({ id: 'yesterday', dueDate: '2026-12-27T10:00' }),
      makeTask({ id: 'house', houseTaskId: 'h1', houseShiftKey: TODAY }),
      makeTask({ id: 'done1', completed: true, dueDate: '2026-12-28T08:00' }),
      makeTask({ id: 'done2', completed: true, dueDate: '2026-12-28T09:00' }),
    ];
    const snap = buildWidgetSnapshot({ tasks, now: NOW });
    assert.deepEqual(snap.tasks.map((t) => t.id), ['done1', 'done2']);
    assert.equal(snap.footer, 'Sve završeno · 2');
  });

  test('kuća: samo moje smene (assignee === currentUserId), 📌 meta i done status', () => {
    const house = baseHouse({
      tasks: [
        makeHouseTask({ id: 'h1', name: 'Pranje sudova', time: '20:00', rotation: ['me'] }),
        makeHouseTask({ id: 'h2', name: 'Tuđa smena', time: '19:00', rotation: ['ana'] }),
        makeHouseTask({ id: 'h3', name: 'Bez vremena', time: null, rotation: ['me'] }),
      ],
      shifts: [shift({ taskId: 'h1', key: TODAY })],
    });
    const snap = buildWidgetSnapshot({ tasks: [], house, now: NOW });
    const ids = snap.tasks.map((t) => t.id);
    assert.equal(ids.includes('house:h2:2026-12-28'), false);
    assert.equal(ids.includes('house:h1:2026-12-28'), true);
    assert.equal(ids.includes('house:h3:2026-12-28'), true);
    // pending (h3, 23:59 bez vremena) pre završene (h1, 20:00)
    assert.deepEqual(ids, ['house:h3:2026-12-28', 'house:h1:2026-12-28']);
    const h3 = snap.tasks[0];
    assert.equal(h3.title, 'Bez vremena');
    assert.equal(h3.meta, '🏠');
    assert.equal(h3.completed, false);
    const h1 = snap.tasks[1];
    assert.equal(h1.title, 'Pranje sudova');
    assert.equal(h1.meta, '🏠 20:00');
    assert.equal(h1.completed, true);
    assert.equal(snap.footer, '1 za danas · 1 završeno');
  });

  test('isti termin: lični zadatak ide pre kućne smene', () => {
    const house = baseHouse({
      tasks: [makeHouseTask({ id: 'h1', name: 'Smena', time: '18:00' })],
    });
    const tasks = [makeTask({ id: 't1', title: 'Lični', dueDate: '2026-12-28T18:00' })];
    const snap = buildWidgetSnapshot({ tasks, house, now: NOW });
    assert.deepEqual(snap.tasks.map((t) => t.id), ['t1', 'house:h1:2026-12-28']);
  });

  test('cap: default 5 redova + „+N" u footeru; custom cap; hard cap', () => {
    const tasks = Array.from({ length: 7 }, (_, i) =>
      makeTask({
        id: `t${i}`,
        title: `Zadatak ${i}`,
        dueDate: `2026-12-28T${String(11 + i).padStart(2, '0')}:00`,
      }),
    );
    const snap = buildWidgetSnapshot({ tasks, now: NOW });
    assert.equal(snap.tasks.length, WIDGET_MAX_TASKS);
    assert.equal(snap.tasks.length, 5);
    assert.deepEqual(snap.tasks.map((t) => t.id), ['t0', 't1', 't2', 't3', 't4']);
    assert.equal(snap.footer, '7 za danas · +2');

    const small = buildWidgetSnapshot({ tasks, now: NOW, maxTasks: 2 });
    assert.deepEqual(small.tasks.map((t) => t.id), ['t0', 't1']);
    assert.equal(small.footer, '7 za danas · +5');

    const huge = buildWidgetSnapshot({
      tasks: Array.from({ length: 12 }, (_, i) =>
        makeTask({ id: `x${i}`, dueDate: `2026-12-28T${String(8 + i).padStart(2, '0')}:00` }),
      ),
      now: NOW,
      maxTasks: 999,
    });
    assert.equal(huge.tasks.length, WIDGET_HARD_ROW_CAP);
    assert.equal(WIDGET_HARD_ROW_CAP, 8);
    assert.equal(huge.footer, '12 za danas · +4');
  });
});

describe('widgetData — buildWidgetSnapshot: kupovina', () => {
  test('idle sa stavkama: „N stavke za kupovinu", bought se ne broji', () => {
    const house = baseHouse({
      list: [
        { id: '1', name: 'Mleko', status: 'needed', addedBy: 'me', boughtBy: null, boughtAt: null },
        { id: '2', name: 'Hleb', status: 'needed', addedBy: 'me', boughtBy: null, boughtAt: null },
        { id: '3', name: 'Jaja', status: 'bought', addedBy: 'me', boughtBy: 'me', boughtAt: TODAY },
      ],
    });
    const snap = buildWidgetSnapshot({ tasks: [], house, now: NOW });
    assert.equal(snap.shoppingActive, false);
    assert.equal(snap.shoppingMine, false);
    assert.equal(snap.shoppingStatus, '2 stavke za kupovinu');
    assert.equal(snap.shoppingIdleStatus, '2 stavke za kupovinu');
    assert.equal(snap.shoppingButton, 'U kupovini sam');
  });

  test('ja sam u kupovini (unutar 2h TTL-a) → „Ti si u kupovini" + „Završi kupovinu"', () => {
    const at = new Date(NOW.getTime() - 30 * 60000).toISOString();
    const house = baseHouse({
      inShoppingBy: 'me',
      inShoppingAt: at,
      list: [
        { id: '1', name: 'Mleko', status: 'needed', addedBy: 'me', boughtBy: null, boughtAt: null },
      ],
    });
    const snap = buildWidgetSnapshot({ tasks: [], house, now: NOW });
    assert.equal(snap.shoppingActive, true);
    assert.equal(snap.shoppingMine, true);
    assert.equal(snap.shoppingStatus, 'Ti si u kupovini · 1 stavka');
    assert.equal(snap.shoppingButton, 'Završi kupovinu');
  });

  test('drugi član je u kupovini → ime u statusu, dugme ostaje „U kupovini sam"', () => {
    const at = new Date(NOW.getTime() - 10 * 60000).toISOString();
    const house = baseHouse({ inShoppingBy: 'ana', inShoppingAt: at });
    const snap = buildWidgetSnapshot({ tasks: [], house, now: NOW });
    assert.equal(snap.shoppingActive, true);
    assert.equal(snap.shoppingMine, false);
    assert.equal(snap.shoppingStatus, 'Ana je u kupovini');
    assert.equal(snap.shoppingButton, 'U kupovini sam');
  });

  test('TTL istekao (> 2h) → tretira se kao idle', () => {
    const at = new Date(NOW.getTime() - 3 * 60 * 60 * 1000).toISOString();
    const house = baseHouse({ inShoppingBy: 'me', inShoppingAt: at });
    const snap = buildWidgetSnapshot({ tasks: [], house, now: NOW });
    assert.equal(snap.shoppingActive, false);
    assert.equal(snap.shoppingMine, false);
    assert.equal(snap.shoppingStatus, 'Lista za kupovinu je prazna');
    assert.equal(snap.shoppingButton, 'U kupovini sam');
  });
});

describe('widgetData — parseWidgetActions', () => {
  test('JSON niz: validne akcije prolaze, nevalidne se odbacuju', () => {
    const raw = JSON.stringify([
      { type: 'toggle_shopping' },
      { type: 'open_task', taskId: 't1' },
      { type: 'open_task' },
      { type: 'open_task', taskId: '' },
      { type: 'open_task', taskId: 42 },
      { type: 'nepoznato' },
      null,
      'string',
      { type: 'open_task', taskId: '  t2  ' },
    ]);
    assert.deepEqual(parseWidgetActions(raw), [
      { type: 'toggle_shopping' },
      { type: 'open_task', taskId: 't1' },
      { type: 'open_task', taskId: 't2' },
    ]);
  });

  test('prihvata pojedinačan objekat, već parsiran niz i objekat', () => {
    assert.deepEqual(parseWidgetActions('{"type":"toggle_shopping"}'), [{ type: 'toggle_shopping' }]);
    assert.deepEqual(parseWidgetActions({ type: 'open_task', taskId: 'x' }), [
      { type: 'open_task', taskId: 'x' },
    ]);
    assert.deepEqual(parseWidgetActions([{ type: 'toggle_shopping' }]), [{ type: 'toggle_shopping' }]);
  });

  test('nevalidan unos → []', () => {
    assert.deepEqual(parseWidgetActions(''), []);
    assert.deepEqual(parseWidgetActions('   '), []);
    assert.deepEqual(parseWidgetActions('nije json'), []);
    assert.deepEqual(parseWidgetActions(null), []);
    assert.deepEqual(parseWidgetActions(undefined), []);
    assert.deepEqual(parseWidgetActions(42), []);
    assert.deepEqual(parseWidgetActions('"toggle_shopping"'), []);
    assert.deepEqual(parseWidgetActions('[]'), []);
  });

  test('cap 20 akcija', () => {
    const raw = JSON.stringify(Array.from({ length: 30 }, () => ({ type: 'toggle_shopping' })));
    assert.equal(parseWidgetActions(raw).length, 20);
  });
});
