import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  assignmentsOn,
  deriveHouseNotifications,
  houseNotifiedKey,
  isShoppingActive,
  loadSeenHouseKeys,
  saveSeenHouseKeys,
  SHOPPING_STATUS_TTL_MS,
} from '../src/house/notify.ts';
import type { HouseState, HouseTask } from '../src/house/types.ts';
import { MemoryStorage } from './helpers/memory-storage.ts';

// ponedeljak, 28.12.2026. u 10:00 (lokalno)
const NOW = new Date(2026, 11, 28, 10, 0);

function makeTask(over: Partial<HouseTask> = {}): HouseTask {
  return {
    id: 'task-1',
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

describe('house/notify — assignmentsOn', () => {
  test('današnji zadatak se javlja sa dodelom, nedeljni van dana ne', () => {
    const s = baseState({
      tasks: [
        makeTask({ id: 'daily', repeat: 'daily', weekday: null }),
        makeTask({ id: 'monday', repeat: 'weekly', weekday: 0 }),
        makeTask({ id: 'wednesday', repeat: 'weekly', weekday: 2 }),
      ],
    });
    const list = assignmentsOn(s, NOW);
    assert.deepEqual(
      list.map((a) => a.task.id).sort(),
      ['daily', 'monday'],
    );
    assert.ok(list.every((a) => a.assigneeId === 'me' && a.status === 'open'));
  });

  test('završena smena ima status done i completedBy', () => {
    const task = makeTask({ id: 't1', repeat: 'daily' });
    const s = baseState({
      tasks: [task],
      shifts: [
        {
          taskId: 't1',
          key: '2026-12-28',
          status: 'done',
          completedBy: 'me',
          completedAt: NOW.toISOString(),
        },
      ],
    });
    const [a] = assignmentsOn(s, NOW);
    assert.equal(a.status, 'done');
    assert.equal(a.completedBy, 'me');
  });
});

describe('house/notify — tvoj red', () => {
  test('otvorena smena dodeljena meni → notifikacija sa vremenom', () => {
    const s = baseState({ tasks: [makeTask()] });
    const seen = new Set<string>();
    const notifs = deriveHouseNotifications(null, s, NOW, seen);
    assert.equal(notifs.length, 1);
    assert.equal(notifs[0].kind, 'turn');
    assert.match(notifs[0].title, /Tvoj red: Iznošenje smeća/);
    assert.match(notifs[0].message, /Danas ti je na redu Iznošenje smeća u 18:00/);
    assert.equal(notifs[0].actionLabel, 'Otvori Kuću');
    assert.ok(seen.has(notifs[0].dedupeKey));
  });

  test('dedupe: isti ključ se ne šalje ponovo', () => {
    const s = baseState({ tasks: [makeTask()] });
    const seen = new Set<string>();
    assert.equal(deriveHouseNotifications(null, s, NOW, seen).length, 1);
    assert.equal(deriveHouseNotifications(s, s, NOW, seen).length, 0);
  });

  test('završena smena i tuđa smena ne prave notifikaciju', () => {
    const done = baseState({
      tasks: [makeTask()],
      shifts: [
        {
          taskId: 'task-1',
          key: '2026-12-28',
          status: 'done',
          completedBy: 'me',
          completedAt: NOW.toISOString(),
        },
      ],
    });
    assert.equal(deriveHouseNotifications(null, done, NOW, new Set()).length, 0);

    const other = baseState({ tasks: [makeTask({ rotation: ['ana'] })] });
    assert.equal(deriveHouseNotifications(null, other, NOW, new Set()).length, 0);
  });

  test('nedeljni zadatak na svoj dan daje "tvoj red"', () => {
    const s = baseState({
      tasks: [makeTask({ id: 'w', name: 'Usisavanje', repeat: 'weekly', weekday: 0, time: null })],
    });
    const notifs = deriveHouseNotifications(null, s, NOW, new Set());
    assert.equal(notifs.length, 1);
    assert.match(notifs[0].message, /Danas ti je na redu Usisavanje\.$/);
  });
});

describe('house/notify — pasus', () => {
  test('dodat pasus za drugog člana → notifikacija', () => {
    const prev = baseState();
    const next = baseState({
      availability: [
        { id: 'av1', memberId: 'ana', from: '2026-12-28', to: '2026-12-30', reason: 'Put' },
      ],
    });
    const seen = new Set<string>();
    const notifs = deriveHouseNotifications(prev, next, NOW, seen);
    assert.equal(notifs.length, 1);
    assert.equal(notifs[0].kind, 'pasus');
    assert.equal(notifs[0].dedupeKey, 'pasus:av1');
    assert.equal(notifs[0].title, '🦩 Ana je na pasusu');
    assert.match(notifs[0].message, /Put/);
    // ponovni prolaz sa istim stanjem i seen setom → ništa
    assert.equal(deriveHouseNotifications(next, next, NOW, seen).length, 0);
  });

  test('sopstveni pasus ne pravi notifikaciju', () => {
    const prev = baseState();
    const next = baseState({
      availability: [
        { id: 'av2', memberId: 'me', from: '2026-12-28', to: '2026-12-30', reason: null },
      ],
    });
    assert.equal(deriveHouseNotifications(prev, next, NOW, new Set()).length, 0);
  });

  test('prvi prolaz (prev=null): aktivan pasus danas se javlja, budući ne', () => {
    const s = baseState({
      availability: [
        { id: 'now', memberId: 'ana', from: '2026-12-27', to: '2026-12-29', reason: null },
        { id: 'later', memberId: 'marko', from: '2027-01-05', to: '2027-01-08', reason: null },
      ],
    });
    const notifs = deriveHouseNotifications(null, s, NOW, new Set());
    assert.equal(notifs.length, 1);
    assert.equal(notifs[0].dedupeKey, 'pasus:now');
  });
});

describe('house/notify — "u marketu"', () => {
  const freshAt = new Date(NOW.getTime() - 10 * 60 * 1000).toISOString();

  test('drugi član u marketu → notifikacija sa brojem stavki', () => {
    const prev = baseState();
    const next = baseState({
      inShoppingBy: 'marko',
      inShoppingAt: freshAt,
      list: [
        { id: '1', name: 'Mleko', status: 'needed', addedBy: 'me', boughtBy: null, boughtAt: null },
        { id: '2', name: 'Hleb', status: 'needed', addedBy: 'me', boughtBy: null, boughtAt: null },
        { id: '3', name: 'Kafa', status: 'bought', addedBy: 'me', boughtBy: 'ana', boughtAt: '2026-12-27' },
      ],
    });
    const seen = new Set<string>();
    const notifs = deriveHouseNotifications(prev, next, NOW, seen);
    assert.equal(notifs.length, 1);
    assert.equal(notifs[0].kind, 'shopping');
    assert.equal(notifs[0].title, '🛒 Marko je u marketu');
    assert.match(notifs[0].message, /2 stavke/);
    // isti snapshot ponovo → ništa
    assert.equal(deriveHouseNotifications(next, next, NOW, seen).length, 0);
  });

  test('sopstvena kupovina i istekao TTL ne prave notifikaciju', () => {
    const mine = baseState({ inShoppingBy: 'me', inShoppingAt: freshAt });
    assert.equal(deriveHouseNotifications(null, mine, NOW, new Set()).length, 0);

    const stale = baseState({
      inShoppingBy: 'marko',
      inShoppingAt: new Date(NOW.getTime() - SHOPPING_STATUS_TTL_MS - 1000).toISOString(),
    });
    assert.equal(deriveHouseNotifications(null, stale, NOW, new Set()).length, 0);
    assert.equal(isShoppingActive(stale, NOW), false);
  });

  test('ponovno uključivanje (novi timestamp) je nov događaj', () => {
    const prev = baseState({
      inShoppingBy: 'marko',
      inShoppingAt: new Date(NOW.getTime() - 60 * 60 * 1000).toISOString(),
    });
    const next = baseState({ inShoppingBy: 'marko', inShoppingAt: freshAt });
    const seen = new Set<string>();
    const notifs = deriveHouseNotifications(prev, next, NOW, seen);
    assert.equal(notifs.length, 1);
    assert.equal(notifs[0].dedupeKey, `shopping:marko:${freshAt}`);
  });
});

describe('house/notify — dedupe ključevi (localStorage)', () => {
  test('save/load roundtrip je per-user i capovan na 200', () => {
    const store = new MemoryStorage();
    assert.notEqual(houseNotifiedKey('u1'), houseNotifiedKey(null));

    const keys = new Set<string>();
    for (let i = 0; i < 205; i++) keys.add(`turn:t:${i}`);
    saveSeenHouseKeys('u1', keys, store);

    const loaded = loadSeenHouseKeys('u1', store);
    assert.equal(loaded.size, 200);
    assert.ok(loaded.has('turn:t:204'));
    assert.ok(!loaded.has('turn:t:0'));
    assert.equal(loadSeenHouseKeys('u2', store).size, 0);
    assert.equal(loadSeenHouseKeys(null, store).size, 0);
  });

  test('pokvaren zapis se ignoriše bez bacanja', () => {
    const store = new MemoryStorage();
    store.setItem(houseNotifiedKey(null), '{"nije":"lista"}');
    assert.equal(loadSeenHouseKeys(null, store).size, 0);
  });
});
