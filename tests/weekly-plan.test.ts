import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  WEEK_PLAN_DAYS,
  analyzeTaskHistory,
  buildLocalWeeklyPlan,
  buildWeeklyPlanDueUpdates,
  buildWeeklyPlanPrompt,
  dayLabel,
  dueDayKey,
  myHouseItemsForDay,
  parseWeeklyPlanProposal,
  planHorizon,
  type WeeklyPlanProposal,
} from '../src/features/ai/weeklyPlan.ts';
import { iso, periodKey } from '../src/house/dates.ts';
import type { HouseState, HouseTask } from '../src/house/types.ts';
import type { Task } from '../src/types.ts';

const NOW = new Date(2026, 11, 28, 9, 0); // ponedeljak, 28.12.2026.

function makeTask(over: Partial<Task> = {}): Task {
  return {
    id: 't1',
    title: 'Zadatak',
    priority: 'medium',
    categoryId: 'cat-work',
    completed: false,
    createdAt: '2026-12-20T10:00:00.000Z',
    dueDate: '2026-12-30T18:00',
    recurring: { type: 'none' },
    subtasks: [],
    tags: [],
    order: 1,
    estimatedMinutes: 30,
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

function houseState(over: Partial<HouseState> = {}): HouseState {
  return {
    house: { name: 'Test', inviteCode: 'ABC123' },
    members: [
      { id: 'marko', name: 'Marko', emoji: '🐻', role: 'host' },
      { id: 'ana', name: 'Ana', emoji: '🦩', role: 'member' },
    ],
    currentUserId: 'marko',
    tasks: [houseTask(), houseTask({ id: 'h2', name: 'Smeće', rotation: ['ana'] })],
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

describe('ai/weeklyPlan — horizont i istorija', () => {
  test('planHorizon daje 7 lokalnih dana od danas', () => {
    const days = planHorizon(NOW);
    assert.equal(days.length, WEEK_PLAN_DAYS);
    assert.equal(iso(days[0]), '2026-12-28');
    assert.equal(iso(days[6]), '2027-01-03');
  });

  test('dayLabel i dueDayKey', () => {
    assert.equal(dayLabel(NOW), 'pon 28.12.');
    assert.equal(dueDayKey('2026-12-30T18:00'), '2026-12-30');
    assert.equal(dueDayKey('nije-datum'), '');
  });

  test('analyzeTaskHistory broji završene po danu u poslednjih 28 dana', () => {
    const tasks = [
      // ponedeljak 21.12.2026.
      makeTask({ id: 'a', completed: true, completedAt: new Date(2026, 11, 21, 12).toISOString() }),
      makeTask({ id: 'b', completed: true, completedAt: new Date(2026, 11, 21, 15).toISOString() }),
      // sreda 23.12.2026.
      makeTask({ id: 'c', completed: true, completedAt: new Date(2026, 11, 23, 9).toISOString() }),
      // staro — van 28 dana
      makeTask({ id: 'd', completed: true, completedAt: new Date(2026, 9, 1, 9).toISOString() }),
      makeTask({ id: 'e', estimatedMinutes: 60 }),
    ];
    const h = analyzeTaskHistory(tasks, NOW);
    assert.equal(h.totalCompleted, 3);
    assert.equal(h.completedByWeekday[0], 2); // ponedeljak
    assert.equal(h.completedByWeekday[2], 1); // sreda
    assert.equal(h.completedByWeekday[3], 0);
    assert.equal(h.preferredWeekdays[0], 0);
    assert.equal(h.avgEstimateMinutes, 36); // (30+30+30+30+60)/5
  });
});

describe('ai/weeklyPlan — kućne smene i lokalni plan', () => {
  test('myHouseItemsForDay uzima samo moje aktivne smene i preskače završene', () => {
    const state = houseState();
    const monday = planHorizon(NOW)[0];
    const items = myHouseItemsForDay(state, monday);
    assert.equal(items.length, 1);
    assert.equal(items[0].title, 'Sudovi');
    assert.equal(items[0].startTime, '20:00');
    assert.equal(items[0].refId, `h1@${periodKey(state.tasks[0], monday)}`);

    const doneKey = periodKey(state.tasks[0], monday);
    const withDone = houseState({
      shifts: [{ taskId: 'h1', key: doneKey, status: 'done', completedBy: 'marko', completedAt: NOW.toISOString() }],
    });
    assert.equal(myHouseItemsForDay(withDone, monday).length, 0);
  });

  test('lokalni plan: prekoračen zadatak danas, rok u horizontu pre roka, daleki ravnomerno', () => {
    const tasks = [
      makeTask({ id: 'overdue', title: 'Prekoračen', dueDate: '2026-12-25T10:00', priority: 'high' }),
      makeTask({ id: 'dueWed', title: 'Do srede', dueDate: '2026-12-30T16:00' }),
      makeTask({ id: 'far', title: 'Dalek', dueDate: '2027-01-20T12:00' }),
      makeTask({ id: 'done', title: 'Završen', completed: true, dueDate: '2026-12-29T12:00' }),
      makeTask({ id: 'houseVirtual', title: 'Kućni', houseTaskId: 'h1', dueDate: '2026-12-29T12:00' }),
    ];
    const plan = buildLocalWeeklyPlan({ tasks, house: houseState(), now: NOW });
    assert.equal(plan.days.length, 7);
    assert.equal(plan.source, 'local');

    const findDay = (id: string) =>
      plan.days.find((d) => d.items.some((it) => it.kind === 'task' && it.refId === id))?.date;

    assert.equal(findDay('overdue'), '2026-12-28');
    assert.ok(findDay('dueWed')! <= '2026-12-30');
    assert.ok(findDay('far')! >= '2026-12-28' && findDay('far')! <= '2027-01-03');
    assert.equal(findDay('done'), undefined);
    assert.equal(findDay('houseVirtual'), undefined);

    // kućna smena je na svakom danu (daily, marko), tuđa (ana) nije
    for (const day of plan.days) {
      const house = day.items.filter((it) => it.kind === 'house');
      assert.equal(house.length, 1);
      assert.equal(house[0].title, 'Sudovi');
    }
  });

  test('buildWeeklyPlanDueUpdates čuva vreme i vraća samo promenjene dane', () => {
    const tasks = [
      makeTask({ id: 'a', dueDate: '2026-12-29T09:30' }),
      makeTask({ id: 'b', dueDate: '2026-12-28T14:15' }),
    ];
    const proposal: WeeklyPlanProposal = {
      source: 'ai',
      generatedAt: NOW.toISOString(),
      days: [
        {
          date: '2026-12-28',
          weekday: 0,
          label: 'pon 28.12.',
          items: [{ kind: 'task', refId: 'a', title: 'Zadatak', date: '2026-12-28' }],
        },
        {
          date: '2026-12-28',
          weekday: 0,
          label: 'pon 28.12.',
          items: [{ kind: 'task', refId: 'b', title: 'Zadatak', date: '2026-12-28' }],
        },
      ],
    };
    const updates = buildWeeklyPlanDueUpdates(proposal, tasks);
    assert.deepEqual(updates, [{ taskId: 'a', dueDate: '2026-12-28T09:30' }]);
  });
});

describe('ai/weeklyPlan — prompt i parsiranje AI odgovora', () => {
  test('buildWeeklyPlanPrompt sadrži id-jeve, rokove i kućne smene', () => {
    const tasks = [makeTask({ id: 't-abc', title: 'Napisati izveštaj', dueDate: '2026-12-30T18:00' })];
    const prompt = buildWeeklyPlanPrompt({ tasks, house: houseState(), now: NOW });
    assert.match(prompt, /t-abc/);
    assert.match(prompt, /2026-12-28/);
    assert.match(prompt, /Sudovi/);
    assert.match(prompt, /"days"/);
  });

  test('parseWeeklyPlanProposal prima fenced JSON, ignoriše nepoznate id-jeve i poštuje rok', () => {
    const tasks = [
      makeTask({ id: 'a', dueDate: '2026-12-30T18:00' }),
      makeTask({ id: 'b', dueDate: '2026-12-29T18:00' }),
    ];
    const raw = '```json\n' + JSON.stringify({
      summary: 'Lagan tjedan.',
      days: [
        { date: '2026-12-29', taskIds: ['a', 'nepostoji'] },
        { date: '2026-12-31', taskIds: ['b'] }, // posle roka — ignoriše se
        { date: '2026-01-01', taskIds: ['a'] }, // van horizonta
      ],
    }) + '\n```';
    const proposal = parseWeeklyPlanProposal(raw, { tasks, house: houseState(), now: NOW });
    assert.ok(proposal);
    assert.equal(proposal!.source, 'ai');
    assert.equal(proposal!.summary, 'Lagan tjedan.');
    assert.equal(proposal!.days.length, 7);

    const dayOf = (id: string) =>
      proposal!.days.find((d) => d.items.some((it) => it.kind === 'task' && it.refId === id))?.date;
    assert.equal(dayOf('a'), '2026-12-29');
    // b nije validno raspoređen — pada na lokalni raspored (pre roka)
    assert.ok(dayOf('b')! <= '2026-12-29');
    // kućne smene ostaju na svim danima
    assert.equal(proposal!.days.filter((d) => d.items.some((it) => it.kind === 'house')).length, 7);
  });

  test('parseWeeklyPlanProposal vraća null za nevalidan odgovor', () => {
    const input = { tasks: [makeTask()], house: houseState(), now: NOW };
    assert.equal(parseWeeklyPlanProposal('nema json-a', input), null);
    assert.equal(parseWeeklyPlanProposal('{"summary":"x"}', input), null);
    assert.equal(parseWeeklyPlanProposal({ days: [{ date: '2026-12-29', taskIds: ['unknown'] }] }, input), null);
  });
});
