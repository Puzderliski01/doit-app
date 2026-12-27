import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_TASK_REMINDER_MINUTES,
  HOUSE_LOOKAHEAD_DAYS,
  HOUSE_REMINDER_LEAD_MINUTES,
  MAX_NATIVE_REMINDERS,
  buildNativeReminders,
  formatDateTime,
  formatDay,
  houseReminders,
  notificationId,
  parseHouseTime,
  parseReminderExtra,
  planNativeSync,
  taskReminders,
} from '../src/features/notifications/nativeSchedule.ts';
import { iso } from '../src/house/dates.ts';
import type { HouseShift, HouseState, HouseTask } from '../src/house/types.ts';
import type { Task } from '../src/types.ts';

// ponedeljak, 28.12.2026. 10:00 (lokalno)
const NOW = new Date(2026, 11, 28, 10, 0);

function makeTask(over: Partial<Task> = {}): Task {
  return {
    id: 't1',
    title: 'Predati izveštaj',
    priority: 'high',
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
    taskId: 'h1',
    key: '2026-12-28',
    status: 'done',
    completedBy: 'me',
    completedAt: '2026-12-28T09:00:00.000Z',
    ...over,
  };
}

function at(y: number, mo: number, d: number, h: number, mi: number): number {
  return new Date(y, mo - 1, d, h, mi).getTime();
}

describe('nativeSchedule — notificationId', () => {
  test('deterministički, pozitivan 31-bit int', () => {
    const a = notificationId('task:t1');
    const b = notificationId('task:t1');
    assert.equal(a, b);
    assert.equal(Number.isInteger(a), true);
    assert.equal(a > 0, true);
    assert.equal(a <= 0x7fffffff, true);
  });

  test('različiti ključevi → različiti ID-jevi', () => {
    const ids = new Set([
      notificationId('task:a'),
      notificationId('task:b'),
      notificationId('house:h1:2026-12-28'),
      notificationId('house:h1:2026-12-29'),
      notificationId('doit-test'),
    ]);
    assert.equal(ids.size, 5);
  });
});

describe('nativeSchedule — formatiranje i parsiranje', () => {
  test('formatDateTime / formatDay', () => {
    const ms = at(2026, 12, 28, 18, 5);
    assert.equal(formatDateTime(ms), '28.12. u 18:05');
    assert.equal(formatDay(ms), '28.12.');
    assert.equal(formatDateTime(at(2027, 1, 3, 7, 0)), '03.01. u 07:00');
  });

  test('parseHouseTime validni formati', () => {
    assert.deepEqual(parseHouseTime('18:00'), { h: 18, m: 0 });
    assert.deepEqual(parseHouseTime('7:05'), { h: 7, m: 5 });
    assert.deepEqual(parseHouseTime(' 12:30 '), { h: 12, m: 30 });
    assert.deepEqual(parseHouseTime('00:00'), { h: 0, m: 0 });
    assert.deepEqual(parseHouseTime('23:59'), { h: 23, m: 59 });
  });

  test('parseHouseTime odbija nevalidno', () => {
    assert.equal(parseHouseTime(null), null);
    assert.equal(parseHouseTime(undefined), null);
    assert.equal(parseHouseTime(''), null);
    assert.equal(parseHouseTime('24:00'), null);
    assert.equal(parseHouseTime('18:60'), null);
    assert.equal(parseHouseTime('18'), null);
    assert.equal(parseHouseTime('18:0'), null);
    assert.equal(parseHouseTime('abc'), null);
    assert.equal(parseHouseTime('-1:00'), null);
  });
});

describe('nativeSchedule — taskReminders', () => {
  test('default lead 30 min: 18:00 → 17:30, ID/ključ/tekst', () => {
    const items = taskReminders([makeTask()], NOW.getTime());
    assert.equal(items.length, 1);
    const r = items[0];
    assert.equal(r.id, notificationId('task:t1'));
    assert.equal(r.key, 'task:t1');
    assert.equal(r.kind, 'task');
    assert.equal(r.at, at(2026, 12, 28, 17, 30));
    assert.equal(r.title, '⏰ Predati izveštaj');
    assert.equal(r.body, 'Rok: 28.12. u 18:00 · za 30 min');
    assert.deepEqual(r.extra, { kind: 'task', taskId: 't1' });
  });

  test('custom lead (120 min) i lead 0 (tačno u rok)', () => {
    const twoHours = taskReminders([makeTask({ reminderMinutesBefore: 120 })], NOW.getTime());
    assert.equal(twoHours[0].at, at(2026, 12, 28, 16, 0));
    assert.equal(twoHours[0].body, 'Rok: 28.12. u 18:00 · za 120 min');

    const zero = taskReminders(
      [makeTask({ id: 't2', reminderMinutesBefore: 0, dueDate: '2026-12-28T10:30' })],
      NOW.getTime(),
    );
    assert.equal(zero.length, 1);
    assert.equal(zero[0].at, at(2026, 12, 28, 10, 30));
    assert.equal(zero[0].body, 'Rok je sada: 28.12. u 10:30');
  });

  test('preskače završene, reminderSent, virtualne kućne i bez dueDate', () => {
    const items = taskReminders(
      [
        makeTask({ id: 'done', completed: true }),
        makeTask({ id: 'sent', reminderSent: true }),
        makeTask({ id: 'house', houseTaskId: 'h1', houseShiftKey: '2026-12-28' }),
        makeTask({ id: 'nodate', dueDate: '' }),
        makeTask({ id: 'bad', dueDate: 'not-a-date' }),
        makeTask({ id: 'ok' }),
      ],
      NOW.getTime(),
    );
    assert.deepEqual(items.map((r) => r.key), ['task:ok']);
  });

  test('preskače prošle i trenutne podsetnike (at <= now)', () => {
    const items = taskReminders(
      [
        // 10:10 - 30 min = 09:40 (prošlo)
        makeTask({ id: 'past', dueDate: '2026-12-28T10:10' }),
        // 10:00 - 0 = 10:00 (tačno sada → preskoči)
        makeTask({ id: 'now', dueDate: '2026-12-28T10:00', reminderMinutesBefore: 0 }),
        // 10:30 - 0 = 10:30 (buduće)
        makeTask({ id: 'soon', dueDate: '2026-12-28T10:30', reminderMinutesBefore: 0 }),
      ],
      NOW.getTime(),
    );
    assert.deepEqual(items.map((r) => r.key), ['task:soon']);
  });

  test('negativan reminderMinutesBefore pada na default 30', () => {
    const items = taskReminders([makeTask({ reminderMinutesBefore: -5 })], NOW.getTime());
    assert.equal(items[0].at, at(2026, 12, 28, 18, 0) - DEFAULT_TASK_REMINDER_MINUTES * 60000);
  });
});

describe('nativeSchedule — houseReminders', () => {
  test('daily smena 18:00 za mene: danas..+7 dana, svaki dan u 17:45', () => {
    const house = baseState({ tasks: [makeHouseTask()] });
    const items = houseReminders(house, NOW);
    assert.equal(items.length, HOUSE_LOOKAHEAD_DAYS + 1);
    const first = items[0];
    assert.equal(first.id, notificationId('house:h1:2026-12-28'));
    assert.equal(first.key, 'house:h1:2026-12-28');
    assert.equal(first.kind, 'house');
    assert.equal(first.at, at(2026, 12, 28, 17, 45));
    assert.equal(first.title, '🏠 Iznošenje smeća');
    assert.equal(first.body, 'Tvoj red: 28.12. u 18:00 · Test kuća');
    assert.deepEqual(first.extra, { kind: 'house', houseTaskId: 'h1', houseShiftKey: '2026-12-28' });
    assert.equal(HOUSE_REMINDER_LEAD_MINUTES, 15);
    // poslednji je +7 dana (04.01.2027), +8 ne postoji
    const last = items[items.length - 1];
    assert.equal(last.key, 'house:h1:2027-01-04');
    assert.equal(last.at, at(2027, 1, 4, 17, 45));
  });

  test('done smena danas se preskače, ostali dani ostaju', () => {
    const house = baseState({
      tasks: [makeHouseTask()],
      shifts: [shift({ key: iso(NOW) })],
    });
    const items = houseReminders(house, NOW);
    assert.equal(items.length, HOUSE_LOOKAHEAD_DAYS);
    assert.equal(items.some((r) => r.key === 'house:h1:2026-12-28'), false);
    assert.equal(items[0].key, 'house:h1:2026-12-29');
  });

  test('tuđa rotacija: meni ništa, Ani sve', () => {
    const house = baseState({ tasks: [makeHouseTask({ rotation: ['ana'] })] });
    assert.equal(houseReminders(house, NOW).length, 0);
    assert.equal(houseReminders(house, NOW, 'ana').length, HOUSE_LOOKAHEAD_DAYS + 1);
  });

  test('zadatak bez vremena / neaktivan se preskače', () => {
    const house = baseState({
      tasks: [
        makeHouseTask({ id: 'notime', time: null }),
        makeHouseTask({ id: 'inactive', active: false }),
        makeHouseTask({ id: 'battime', time: '25:00' }),
      ],
    });
    assert.equal(houseReminders(house, NOW).length, 0);
  });

  test('prošlo vreme danas (09:50 → 09:35) se preskače, sutra ostaje', () => {
    const house = baseState({ tasks: [makeHouseTask({ time: '09:50' })] });
    const items = houseReminders(house, NOW);
    assert.equal(items.length, HOUSE_LOOKAHEAD_DAYS);
    assert.equal(items[0].key, 'house:h1:2026-12-29');
    assert.equal(items[0].at, at(2026, 12, 29, 9, 35));
  });

  test('weekly zadatak (ponedeljak): danas i sledeći ponedeljak', () => {
    const house = baseState({
      tasks: [makeHouseTask({ repeat: 'weekly', weekday: 0 })],
    });
    const items = houseReminders(house, NOW);
    assert.deepEqual(items.map((r) => r.key), [
      'house:h1:2026-12-28',
      'house:h1:2027-01-04',
    ]);
  });

  test('pasus (nedostupan član) preskače dane dok je na odmoru', () => {
    const house = baseState({
      tasks: [makeHouseTask()],
      availability: [
        { id: 'a1', memberId: 'me', from: '2026-12-28', to: '2026-12-30', reason: null },
      ],
    });
    const items = houseReminders(house, NOW);
    // 28, 29, 30 preskočeni → 31.12, 01.01, 02.01, 03.01, 04.01 = 5
    assert.deepEqual(items.map((r) => r.key), [
      'house:h1:2026-12-31',
      'house:h1:2027-01-01',
      'house:h1:2027-01-02',
      'house:h1:2027-01-03',
      'house:h1:2027-01-04',
    ]);
  });

  test('currentUserId kao default memberId', () => {
    const house = baseState({
      currentUserId: 'ana',
      tasks: [makeHouseTask({ rotation: ['ana'] })],
    });
    assert.equal(houseReminders(house, NOW).length, HOUSE_LOOKAHEAD_DAYS + 1);
  });
});

describe('nativeSchedule — buildNativeReminders', () => {
  test('spaja zadatke i kuću i sortira po vremenu', () => {
    const house = baseState({ tasks: [makeHouseTask()] }); // danas 17:45
    const tasks = [
      makeTask({ id: 'late', dueDate: '2026-12-28T20:00' }), // 19:30
      makeTask({ id: 'early', dueDate: '2026-12-28T12:00' }), // 11:30
    ];
    const items = buildNativeReminders({ tasks, house, now: NOW, memberId: 'me' });
    assert.equal(items[0].key, 'task:early');
    assert.equal(items[1].key, 'house:h1:2026-12-28');
    assert.equal(items[2].key, 'task:late');
    // ukupno 2 zadatka + (danas..+7) 8 smena
    assert.equal(items.length, 2 + HOUSE_LOOKAHEAD_DAYS + 1);
    for (let i = 1; i < items.length; i++) {
      assert.equal(items[i].at >= items[i - 1].at, true);
    }
  });

  test('bez kuće → samo zadaci; prazno → []', () => {
    assert.deepEqual(buildNativeReminders({ tasks: [], now: NOW }), []);
    const items = buildNativeReminders({ tasks: [makeTask()], now: NOW });
    assert.equal(items.length, 1);
    assert.equal(items[0].key, 'task:t1');
  });

  test('cap maxReminders čuva najbliže', () => {
    const tasks = [0, 1, 2, 3, 4].map((i) =>
      makeTask({
        id: `t${i}`,
        dueDate: `2026-12-28T${String(12 + i).padStart(2, '0')}:00`,
        reminderMinutesBefore: 0,
      }),
    );
    const items = buildNativeReminders({ tasks, now: NOW, maxReminders: 3 });
    assert.deepEqual(items.map((r) => r.key), ['task:t0', 'task:t1', 'task:t2']);
  });

  test('cap se klampuje na MAX_NATIVE_REMINDERS', () => {
    const tasks = Array.from({ length: 60 }, (_, i) =>
      makeTask({
        id: `m${i}`,
        dueDate: '2026-12-29T00:00',
        reminderMinutesBefore: 0,
      }),
    );
    // svi isti timestamp → tie-break po ključu; samo broj je bitan
    const items = buildNativeReminders({ tasks, now: NOW, maxReminders: 999 });
    assert.equal(items.length, MAX_NATIVE_REMINDERS);
    assert.equal(MAX_NATIVE_REMINDERS, 40);
  });
});

describe('nativeSchedule — planNativeSync', () => {
  const r = (key: string, id: number) => ({
    id,
    key,
    kind: 'task' as const,
    title: key,
    body: key,
    at: 1,
    extra: { kind: 'task' as const, taskId: key },
  });

  test('otkazuje stale, dodaje nove, ažurira postojeće', () => {
    const desired = [r('b', 2), r('c', 3), r('d', 4)];
    const plan = planNativeSync([1, 2, 3], desired);
    assert.deepEqual(plan.toCancel, [1]);
    assert.deepEqual(plan.toSchedule.map((x) => x.id), [4]);
    assert.deepEqual(plan.toUpdate.map((x) => x.id), [2, 3]);
  });

  test('prazan pending → sve novo; prazan desired → sve se otkazuje', () => {
    const plan1 = planNativeSync([], [r('a', 10), r('b', 11)]);
    assert.deepEqual(plan1.toCancel, []);
    assert.deepEqual(plan1.toSchedule.map((x) => x.id), [10, 11]);
    assert.deepEqual(plan1.toUpdate, []);

    const plan2 = planNativeSync([10, 11], []);
    assert.deepEqual(plan2.toCancel, [10, 11]);
    assert.deepEqual(plan2.toSchedule, []);
    assert.deepEqual(plan2.toUpdate, []);
  });

  test('identičan skup → ništa se ne menja', () => {
    const plan = planNativeSync([5, 6], [r('a', 5), r('b', 6)]);
    assert.deepEqual(plan.toCancel, []);
    assert.deepEqual(plan.toSchedule, []);
    assert.equal(plan.toUpdate.length, 2);
  });
});

describe('nativeSchedule — parseReminderExtra', () => {
  test('validni payloadi', () => {
    assert.deepEqual(parseReminderExtra({ kind: 'task', taskId: 't1' }), { kind: 'task', taskId: 't1' });
    assert.deepEqual(
      parseReminderExtra({ kind: 'house', houseTaskId: 'h1', houseShiftKey: '2026-12-28' }),
      { kind: 'house' },
    );
  });

  test('nevalidni payloadi → null', () => {
    assert.equal(parseReminderExtra(null), null);
    assert.equal(parseReminderExtra(undefined), null);
    assert.equal(parseReminderExtra('task:t1'), null);
    assert.equal(parseReminderExtra({}), null);
    assert.equal(parseReminderExtra({ kind: 'test' }), null);
    assert.equal(parseReminderExtra({ kind: 'task' }), null);
    assert.equal(parseReminderExtra({ kind: 'task', taskId: '' }), null);
    assert.equal(parseReminderExtra({ kind: 'task', taskId: 42 }), null);
  });
});
