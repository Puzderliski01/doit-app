import { describe, test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  QUICK_ACTION_IDS,
  QUICK_ACTION_LABELS,
  isQuickActionId,
  parseQuickAction,
  quickActionLabel,
} from '../src/features/quickactions/quickActions.ts';
import {
  HOUSE_TAB_IDS,
  consumePendingHouseTab,
  isHouseTabId,
  onHouseTabRequest,
  requestHouseTab,
  resetHouseTabRequests,
  type HouseTabId,
} from '../src/house/tabRequest.ts';

describe('quickActions — parseQuickAction', () => {
  test('validni stringovi (trim) prolaze', () => {
    assert.equal(parseQuickAction('new_task'), 'new_task');
    assert.equal(parseQuickAction('open_list'), 'open_list');
    assert.equal(parseQuickAction('  new_task  '), 'new_task');
    assert.equal(parseQuickAction('\topen_list\n'), 'open_list');
  });

  test('validan objekat { action } prolazi', () => {
    assert.equal(parseQuickAction({ action: 'new_task' }), 'new_task');
    assert.equal(parseQuickAction({ action: ' open_list ' }), 'open_list');
    assert.equal(parseQuickAction({ action: 'new_task', extra: 1 }), 'new_task');
  });

  test('nepoznate akcije i pogrešan tip → null', () => {
    assert.equal(parseQuickAction(''), null);
    assert.equal(parseQuickAction('   '), null);
    assert.equal(parseQuickAction('delete_all'), null);
    assert.equal(parseQuickAction('NEW_TASK'), null);
    assert.equal(parseQuickAction({ action: '' }), null);
    assert.equal(parseQuickAction({ action: 'unknown' }), null);
    assert.equal(parseQuickAction({ action: 42 }), null);
    assert.equal(parseQuickAction({ action: null }), null);
    assert.equal(parseQuickAction({}), null);
    assert.equal(parseQuickAction(null), null);
    assert.equal(parseQuickAction(undefined), null);
    assert.equal(parseQuickAction(42), null);
    assert.equal(parseQuickAction(true), null);
    assert.equal(parseQuickAction(['new_task']), null);
    assert.equal(parseQuickAction('"new_task"'), null);
  });

  test('isQuickActionId i quickActionLabel', () => {
    assert.deepEqual([...QUICK_ACTION_IDS], ['new_task', 'open_list']);
    assert.equal(isQuickActionId('new_task'), true);
    assert.equal(isQuickActionId('open_list'), true);
    assert.equal(isQuickActionId('other'), false);
    assert.equal(isQuickActionId(1), false);
    assert.equal(isQuickActionId(null), false);
    assert.equal(quickActionLabel('new_task'), 'Novi zadatak');
    assert.equal(quickActionLabel('open_list'), 'Lista za kupovinu');
    assert.deepEqual(QUICK_ACTION_LABELS, {
      new_task: 'Novi zadatak',
      open_list: 'Lista za kupovinu',
    });
  });
});

describe('tabRequest — House pod-tab kanal', () => {
  beforeEach(() => {
    resetHouseTabRequests();
  });

  test('isHouseTabId / HOUSE_TAB_IDS', () => {
    assert.deepEqual([...HOUSE_TAB_IDS], ['danas', 'zadaci', 'lista', 'kuca']);
    for (const id of HOUSE_TAB_IDS) assert.equal(isHouseTabId(id), true);
    assert.equal(isHouseTabId('shopping'), false);
    assert.equal(isHouseTabId(''), false);
    assert.equal(isHouseTabId(2), false);
    assert.equal(isHouseTabId(null), false);
  });

  test('bez listenera: zahtev ostaje pending i consume ga vraća tačno jednom', () => {
    assert.equal(consumePendingHouseTab(), null);
    requestHouseTab('lista');
    assert.equal(consumePendingHouseTab(), 'lista');
    assert.equal(consumePendingHouseTab(), null);
  });

  test('novi zahtev pre consume-a prepisuje stari pending', () => {
    requestHouseTab('danas');
    requestHouseTab('zadaci');
    assert.equal(consumePendingHouseTab(), 'zadaci');
  });

  test('sa listenerom: zahtev se isporučuje odmah, pending ostaje prazan', () => {
    const seen: HouseTabId[] = [];
    const off = onHouseTabRequest((tab) => seen.push(tab));
    requestHouseTab('lista');
    requestHouseTab('kuca');
    assert.deepEqual(seen, ['lista', 'kuca']);
    assert.equal(consumePendingHouseTab(), null);
    off();
  });

  test('više listenera + unsubscribe zaustavlja isporuku', () => {
    const a: HouseTabId[] = [];
    const b: HouseTabId[] = [];
    const offA = onHouseTabRequest((tab) => a.push(tab));
    const offB = onHouseTabRequest((tab) => b.push(tab));

    requestHouseTab('zadaci');
    assert.deepEqual(a, ['zadaci']);
    assert.deepEqual(b, ['zadaci']);

    offA();
    requestHouseTab('lista');
    assert.deepEqual(a, ['zadaci']);
    assert.deepEqual(b, ['zadaci', 'lista']);

    // Kada ostane samo B, i dalje se isporučuje odmah (nema pending-a).
    assert.equal(consumePendingHouseTab(), null);

    offB();
    // Nakon što nema listenera, zahtev ponovo ide u pending.
    requestHouseTab('danas');
    assert.equal(consumePendingHouseTab(), 'danas');
  });

  test('resetHouseTabRequests briše i pending i listenere', () => {
    const seen: HouseTabId[] = [];
    const off = onHouseTabRequest((tab) => seen.push(tab));
    requestHouseTab('kuca');
    assert.deepEqual(seen, ['kuca']);
    resetHouseTabRequests();
    requestHouseTab('lista');
    assert.equal(consumePendingHouseTab(), 'lista');
    assert.deepEqual(seen, ['kuca']);
    // Stari listener je odjavljen, pa novi zahtev ne stiže do njega.
    requestHouseTab('danas');
    assert.deepEqual(seen, ['kuca']);
    off();
  });
});
