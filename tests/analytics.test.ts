import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ANALYTICS_MAX_DAYS,
  ANALYTICS_OPT_OUT_KEY,
  ANALYTICS_SCREEN_LABELS,
  ANALYTICS_STORAGE_KEY,
  createEmptyAnalytics,
  normalizeAnalytics,
  recordAction,
  recordScreen,
  setAnalyticsEnabled,
  summarizeAnalytics,
} from '../src/features/analytics/analytics.ts';

const D1 = new Date(2026, 11, 28, 9, 0);
const D2 = new Date(2026, 11, 29, 10, 30);

describe('analytics — privatna lokalna analytics', () => {
  test('prazno stanje i sažetak', () => {
    const s = createEmptyAnalytics();
    assert.equal(s.version, 1);
    assert.equal(s.enabled, true);
    assert.equal(s.totalEvents, 0);
    const summary = summarizeAnalytics(s);
    assert.equal(summary.totalEvents, 0);
    assert.equal(summary.activeDays, 0);
    assert.equal(summary.topScreen, null);
    assert.equal(summary.topAction, null);
    assert.equal(summary.lastScreen, null);
    assert.match(summary.usageLine, /0 događaja/);
    assert.equal(ANALYTICS_STORAGE_KEY, 'doit_analytics_v1');
    assert.equal(ANALYTICS_OPT_OUT_KEY, 'doit_analytics_opt_out');
  });

  test('recordScreen i recordAction broje po ekranu/akciji i pamte zadnji', () => {
    let s = createEmptyAnalytics();
    s = recordScreen(s, 'home', D1);
    s = recordScreen(s, 'home', D1);
    s = recordScreen(s, 'tasks', D2);
    s = recordAction(s, 'house_shift_done', D2);
    s = recordAction(s, 'house_shift_done', D2);
    s = recordAction(s, 'ai_used', D2);

    assert.equal(s.totalEvents, 6);
    assert.equal(s.screens.home, 2);
    assert.equal(s.screens.tasks, 1);
    assert.equal(s.actions.house_shift_done, 2);
    assert.equal(s.actions.ai_used, 1);
    assert.equal(s.lastScreen, 'tasks');
    assert.equal(s.lastAction, 'ai_used');
    assert.deepEqual(s.activeDays, ['2026-12-28', '2026-12-29']);
    assert.equal(s.lastActiveAt, D2.toISOString());

    const summary = summarizeAnalytics(s);
    assert.equal(summary.topScreen?.name, 'home');
    assert.equal(summary.topScreen?.count, 2);
    assert.equal(summary.topAction?.name, 'house_shift_done');
    assert.equal(summary.topAction?.count, 2);
    assert.equal(summary.activeDays, 2);
    assert.match(summary.usageLine, /Najviše|najviše: Početna \(2\)/);
    assert.match(summary.usageLine, /zadnji ekran: Zadaci/);
  });

  test('opt-out: isključeno ne beleži ništa, uključeno nastavlja', () => {
    let s = createEmptyAnalytics();
    s = recordScreen(s, 'home', D1);
    s = setAnalyticsEnabled(s, false);
    const frozen = recordScreen(s, 'tasks', D2);
    const frozenAction = recordAction(s, 'ai_used', D2);
    assert.equal(frozen, s);
    assert.equal(frozenAction, s);
    assert.equal(s.totalEvents, 1);
    assert.equal(s.lastScreen, 'home');

    const on = setAnalyticsEnabled(s, true);
    const next = recordScreen(on, 'fitness', D2);
    assert.equal(next.totalEvents, 2);
    assert.equal(next.screens.fitness, 1);
  });

  test('activeDays se deduplikuje i cap-uje na 60 dana', () => {
    let s = createEmptyAnalytics();
    for (let i = 0; i < ANALYTICS_MAX_DAYS + 15; i++) {
      const d = new Date(2026, 0, 1 + i, 12, 0);
      s = recordScreen(s, 'home', d);
    }
    assert.equal(s.activeDays.length, ANALYTICS_MAX_DAYS);
    assert.equal(s.activeDays[0], '2026-01-16'); // 75 dana → zadnjih 60: 16. jan – 16. mar
    assert.equal(s.activeDays[s.activeDays.length - 1], '2026-03-16');
  });

  test('normalizeAnalytics čisti nevalidan/spoljašnji JSON', () => {
    const empty = normalizeAnalytics(null, false);
    assert.equal(empty.enabled, false);
    assert.equal(empty.totalEvents, 0);

    const dirty = normalizeAnalytics({
      screens: { home: 4, bad: -2, huge: 1e12, str: '9', longkey: 1 },
      actions: { ai_used: 2 },
      lastScreen: 'home',
      lastAction: 42,
      lastActiveAt: '2026-12-28T09:00:00.000Z',
      activeDays: ['2026-12-28', '2026-12-28', 'nope', 12],
      totalEvents: -5,
    });
    assert.equal(dirty.screens.home, 4);
    assert.equal(dirty.screens.bad, undefined);
    assert.equal(dirty.screens.str, undefined);
    assert.equal(dirty.screens.huge, 1_000_000);
    assert.equal(dirty.actions.ai_used, 2);
    assert.equal(dirty.lastAction, null);
    assert.deepEqual(dirty.activeDays, ['2026-12-28']);
    assert.equal(dirty.totalEvents, 0);
    assert.equal(dirty.enabled, true);
  });

  test('labеле ekrana pokrivaju sve ViewMode vrednosti i landing/login', () => {
    for (const screen of [
      'home', 'tasks', 'fitness', 'settings', 'groups', 'matrix', 'calendar',
      'browse', 'meal', 'rewards', 'house', 'study', 'landing', 'login',
    ] as const) {
      assert.ok(ANALYTICS_SCREEN_LABELS[screen], screen);
    }
  });
});
