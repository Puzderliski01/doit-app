import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  VIEW_ROUTES,
  viewToRoute,
  routeToView,
  hashPath,
  isKnownHash,
} from '../src/core/router.ts';

describe('core/router', () => {
  it('viewToRoute preslika view u hash', () => {
    assert.equal(viewToRoute('tasks'), '#/tasks');
    assert.equal(viewToRoute('study'), '#/study');
  });

  it('routeToView vraća view za poznate rute', () => {
    assert.equal(routeToView('#/tasks'), 'tasks');
    assert.equal(routeToView('#/fitness'), 'fitness');
    assert.equal(routeToView('#/house'), 'house');
  });

  it('routeToView vraća null za nepoznate rute', () => {
    assert.equal(routeToView('#/nepostojeci'), null);
    assert.equal(routeToView('#/'), null);
    assert.equal(routeToView('#'), null);
    assert.equal(routeToView('tasks'), null);
  });

  it('routeToView radi sa query-em i dubokim putanjama', () => {
    assert.equal(routeToView('#/tasks?filter=all'), 'tasks');
    assert.equal(routeToView('#/tasks/list'), null);
  });

  it('hashPath izbacuje query i fallback-uje na #/home', () => {
    assert.equal(hashPath('#/tasks?filter=all'), '#/tasks');
    assert.equal(hashPath(''), '#/home');
    assert.equal(hashPath('#'), '#/home');
  });

  it('isKnownHash prepoznaje poznate i nepoznate', () => {
    assert.equal(isKnownHash('#/tasks'), true);
    assert.equal(isKnownHash('#/nepostojeci'), false);
    assert.equal(isKnownHash('#/home'), true);
  });

  it('svi view-ovi iz ViewMode-a su u ruti (nakon uvođenja novog view-a)', () => {
    // Proverava da svaki čisti ViewMode ima rutu i obrnutu mapu.
    for (const view of VIEW_ROUTES) {
      assert.equal(routeToView(viewToRoute(view)), view);
    }
  });
});