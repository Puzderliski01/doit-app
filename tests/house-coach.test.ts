import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCoachInsights,
  buildCoachReminder,
  memberWeeklyStats,
  srPlural,
} from '../src/house/coach.ts';
import { periodKey } from '../src/house/dates.ts';
import type { HouseState, HouseTask } from '../src/house/types.ts';

const WED = new Date(2026, 11, 30, 12, 0); // sreda 30.12.2026.
const MON = new Date(2026, 11, 28, 10, 0); // ponedeljak 28.12.2026.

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

function baseState(over: Partial<HouseState> = {}): HouseState {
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

describe('house/coach — nedeljna statistika', () => {
  test('srPlural pravi srpski plural', () => {
    assert.equal(srPlural(1, 'smena', 'smene', 'smena'), 'smena');
    assert.equal(srPlural(2, 'smena', 'smene', 'smena'), 'smene');
    assert.equal(srPlural(4, 'smena', 'smene', 'smena'), 'smene');
    assert.equal(srPlural(5, 'smena', 'smene', 'smena'), 'smena');
    assert.equal(srPlural(11, 'smena', 'smene', 'smena'), 'smena');
    assert.equal(srPlural(21, 'smena', 'smene', 'smena'), 'smena');
    assert.equal(srPlural(22, 'smena', 'smene', 'smena'), 'smene');
  });

  test('memberWeeklyStats broji pon–ned po članu, uključujući dnevne i nedeljne smene', () => {
    const state = baseState({
      tasks: [
        houseTask(),
        houseTask({ id: 'h2', name: 'Kupovina', repeat: 'weekly', weekday: 5, rotation: ['marko'] }),
        houseTask({ id: 'h3', name: 'Neaktivan', active: false }),
      ],
      shifts: [
        {
          taskId: 'h1',
          key: '2026-12-28',
          status: 'done',
          completedBy: 'marko',
          completedAt: '2026-12-28T20:05:00.000Z',
        },
        {
          taskId: 'h1',
          key: '2026-12-29',
          status: 'done',
          completedBy: 'marko',
          completedAt: '2026-12-29T20:05:00.000Z',
        },
      ],
    });
    const summary = memberWeeklyStats(state, WED);
    assert.equal(summary.weekStart, '2026-12-28');
    assert.equal(summary.weekEnd, '2027-01-03');

    const marko = summary.members.find((m) => m.memberId === 'marko')!;
    // 7 dnevnih + 1 nedeljna (subota)
    assert.equal(marko.assigned, 8);
    assert.equal(marko.done, 2);
    assert.equal(marko.doneToday, 0); // danas je sreda, ništa završeno danas
    assert.equal(marko.missed, 0);
    assert.equal(marko.open, 6);
    assert.equal(marko.completionRate, 2 / 8);

    const ana = summary.members.find((m) => m.memberId === 'ana')!;
    assert.equal(ana.assigned, 0);
    assert.equal(ana.completionRate, 0);

    assert.equal(summary.totalAssigned, 8);
    assert.equal(summary.totalDone, 2);
    assert.equal(summary.totalMissed, 0);
    assert.equal(summary.totalOpen, 6);
  });

  test('propuštene otvorene smene iz prošlih dana se broje kao missed, a pasus prebacuje na sledećeg', () => {
    const state = baseState({
      members: [
        { id: 'marko', name: 'Marko', emoji: '🐻', role: 'host' },
        { id: 'ana', name: 'Ana', emoji: '🦩', role: 'member' },
      ],
      tasks: [houseTask({ id: 'h1', rotation: ['marko', 'ana'] })],
      availability: [
        { id: 'a1', memberId: 'marko', from: '2026-12-31', to: '2027-01-01', reason: 'put' },
      ],
    });
    const summary = memberWeeklyStats(state, WED);
    const totalAssigned = summary.totalAssigned;
    // Daily task occurs 7 days; one assignee per day, even when marko is on pasus.
    assert.equal(totalAssigned, 7);
    const marko = summary.members.find((m) => m.memberId === 'marko')!;
    const ana = summary.members.find((m) => m.memberId === 'ana')!;
    assert.ok(marko.assigned > 0);
    assert.ok(ana.assigned > 0);
    // U ponedeljak i utorak (prošli dani) Marko je na rotaciji bar jednom — propušteno.
    assert.ok(marko.missed >= 1);
  });

  test('kada je jedini član na pasusu, smena se ne broji nikome', () => {
    const state = baseState({
      tasks: [houseTask()],
      availability: [
        { id: 'a1', memberId: 'marko', from: '2026-12-31', to: '2027-01-01', reason: null },
      ],
    });
    const summary = memberWeeklyStats(state, WED);
    const marko = summary.members.find((m) => m.memberId === 'marko')!;
    assert.equal(marko.assigned, 5); // 7 dana - 2 dana pasusa
    assert.equal(summary.totalAssigned, 5);
  });
});

describe('house/coach — uvidi i podsetnici', () => {
  test('član bez završene smene i sa propuštenim dobija member_behind uvid i podsetnik', () => {
    const state = baseState(); // daily zadatak za Marka, bez ijedne završene smene
    const summary = memberWeeklyStats(state, WED);
    const marko = summary.members.find((m) => m.memberId === 'marko')!;
    assert.equal(marko.assigned, 7);
    assert.equal(marko.done, 0);
    assert.equal(marko.missed, 2); // pon + uto
    assert.equal(marko.open, 5);

    const reminder = buildCoachReminder(marko);
    assert.equal(reminder.memberId, 'marko');
    assert.match(reminder.title, /Marko/);
    assert.match(reminder.message, /7 otvorenih smena/);
    assert.match(reminder.message, /2 propuštene/);

    const insights = buildCoachInsights(state, WED);
    const behind = insights.find((i) => i.id === 'member:marko');
    assert.ok(behind);
    assert.equal(behind!.kind, 'member_behind');
    assert.equal(behind!.tone, 'warn');
    assert.match(behind!.title, /Ove nedelje Marko nije završio\/la ništa/);
    assert.deepEqual(behind!.reminder, reminder);
  });

  test('kupovina na listi i ko je na redu', () => {
    const state = baseState({
      tasks: [],
      list: [
        { id: 'l1', name: 'Mleko', status: 'needed', addedBy: 'marko', boughtBy: null, boughtAt: null },
        { id: 'l2', name: 'Hleb', status: 'needed', addedBy: 'marko', boughtBy: null, boughtAt: null },
        { id: 'l3', name: 'Jaja', status: 'bought', addedBy: 'marko', boughtBy: 'marko', boughtAt: '2026-12-29' },
      ],
      shoppingTurnMemberId: 'ana',
    });
    const insights = buildCoachInsights(state, WED);
    const shop = insights.find((i) => i.id === 'shopping')!;
    assert.equal(shop.kind, 'shopping');
    assert.match(shop.title, /2 stavke/);
    assert.match(shop.message, /Ana/);

    const inMarket = baseState({
      tasks: [],
      list: [{ id: 'l1', name: 'Mleko', status: 'needed', addedBy: 'marko', boughtBy: null, boughtAt: null }],
      inShoppingBy: 'marko',
      inShoppingAt: '2026-12-30T11:00:00.000Z',
    });
    const shop2 = buildCoachInsights(inMarket, WED).find((i) => i.id === 'shopping')!;
    assert.match(shop2.message, /Marko je trenutno u marketu/);
  });

  test('sve završeno → all_done; delimično → on_track; prazno → empty', () => {
    // Nedeljni zadatak u ponedeljak, završen → 1/1
    const weekly = houseTask({ id: 'w1', name: 'Kupovina', repeat: 'weekly', weekday: 0 });
    const doneState = baseState({
      tasks: [weekly],
      shifts: [
        {
          taskId: 'w1',
          key: periodKey(weekly, MON),
          status: 'done',
          completedBy: 'marko',
          completedAt: MON.toISOString(),
        },
      ],
    });
    const doneInsights = buildCoachInsights(doneState, MON);
    const allDone = doneInsights.find((i) => i.id === 'all_done')!;
    assert.equal(allDone.kind, 'all_done');
    assert.equal(allDone.tone, 'positive');
    assert.match(allDone.message, /1\/1/);

    // Samo ponedeljak završen od 7 dnevnih → on_track
    const trackState = baseState({
      shifts: [
        { taskId: 'h1', key: '2026-12-28', status: 'done', completedBy: 'marko', completedAt: MON.toISOString() },
      ],
    });
    const trackInsights = buildCoachInsights(trackState, MON);
    const onTrack = trackInsights.find((i) => i.id === 'on_track')!;
    assert.equal(onTrack.kind, 'on_track');
    assert.match(onTrack.message, /Završeno 1 od 7 smena/);
    assert.equal(trackInsights.some((i) => i.kind === 'member_behind'), false);

    // Nema aktivnih zadataka → empty
    const emptyInsights = buildCoachInsights(baseState({ tasks: [] }), MON);
    assert.equal(emptyInsights[0].id, 'empty');
    assert.equal(emptyInsights[0].kind, 'empty');
  });
});
