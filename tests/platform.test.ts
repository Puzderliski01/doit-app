import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  APP_DOWNLOAD_URL,
  LANDING_ACTION_LABELS,
  LANDING_FEATURES,
  LANDING_HASH,
  WEB_APP_HASH,
  isDownloadUrl,
  isLandingHash,
  landingActions,
} from '../src/features/platform/landing.ts';
import {
  AI_PRO_NOTICE,
  FREE_LIMITS,
  PLAN_FEATURES,
  PLAN_STORAGE_KEY,
  PRO_LIMITS,
  canCreateGroup,
  canCreateHouse,
  canUseAI,
  hasFeature,
  normalizePlanTier,
  planLimitMessage,
  planLimits,
  planTierLabel,
  togglePlanTier,
} from '../src/features/billing/plan.ts';

describe('platform/landing — web laka varijanta', () => {
  test('rute: #/landing je landing, #/home je web app', () => {
    assert.equal(LANDING_HASH, '#/landing');
    assert.equal(WEB_APP_HASH, '#/home');
    assert.equal(isLandingHash('#/landing'), true);
    assert.equal(isLandingHash('#/landing?utm=beta'), true);
    assert.equal(isLandingHash('#/landing/'), true);
    assert.equal(isLandingHash('#/home'), false);
    assert.equal(isLandingHash('#/tasks'), false);
    assert.equal(isLandingHash(''), false);
  });

  test('akcije i linkovi: preuzimanje je HTTPS, labele postoje', () => {
    assert.equal(isDownloadUrl(APP_DOWNLOAD_URL), true);
    assert.match(APP_DOWNLOAD_URL, /^https:\/\/github\.com\/Puzderliski01\/doit-app\/releases/);
    assert.equal(isDownloadUrl('http://insecure.example/apk'), false);
    assert.equal(LANDING_ACTION_LABELS.download, 'Preuzmi app');
    assert.equal(LANDING_ACTION_LABELS.openWeb, 'Otvori na webu');
    assert.deepEqual(landingActions(false), { download: true, openWeb: true });
    assert.deepEqual(landingActions(true), { download: false, openWeb: false });
  });

  test('landing ističe 4 ključne oblasti (zadaci, kuća, fitnes, AI)', () => {
    assert.deepEqual(
      LANDING_FEATURES.map((f) => f.id),
      ['tasks', 'house', 'fitness', 'ai'],
    );
    for (const feature of LANDING_FEATURES) {
      assert.ok(feature.title.length > 2);
      assert.ok(feature.description.length > 10);
    }
  });
});

describe('billing/plan — freemium entitlements', () => {
  test('normalizacija: nepoznato je uvek free (fail closed)', () => {
    assert.equal(normalizePlanTier('pro'), 'pro');
    assert.equal(normalizePlanTier('free'), 'free');
    assert.equal(normalizePlanTier('premium'), 'free');
    assert.equal(normalizePlanTier(null), 'free');
    assert.equal(normalizePlanTier(undefined), 'free');
    assert.equal(normalizePlanTier(42), 'free');
    assert.equal(PLAN_STORAGE_KEY, 'doit_plan_v1');
  });

  test('limiti: Free 1 kuća / 1 grupa, Pro više', () => {
    assert.deepEqual(planLimits('free'), FREE_LIMITS);
    assert.deepEqual(planLimits('pro'), PRO_LIMITS);
    assert.equal(FREE_LIMITS.houses, 1);
    assert.equal(FREE_LIMITS.groups, 1);
    assert.ok(PRO_LIMITS.houses > FREE_LIMITS.houses);
    assert.ok(PRO_LIMITS.groups > FREE_LIMITS.groups);

    assert.equal(canCreateHouse(0, 'free'), true);
    assert.equal(canCreateHouse(1, 'free'), false);
    assert.equal(canCreateHouse(1, 'pro'), true);
    assert.equal(canCreateHouse(PRO_LIMITS.houses, 'pro'), false);
    assert.equal(canCreateGroup(0, 'free'), true);
    assert.equal(canCreateGroup(1, 'free'), false);
    assert.equal(canCreateGroup(1, 'pro'), true);
    // Negativan / nevalidan broj se tretira kao 0.
    assert.equal(canCreateHouse(-3, 'free'), true);
    assert.equal(canCreateHouse(Number.NaN, 'free'), true);
  });

  test('funkcije: Free nema Pro stvari, Pro ima sve', () => {
    assert.equal(canUseAI('free'), false);
    assert.equal(canUseAI('pro'), true);
    for (const feature of PLAN_FEATURES) {
      assert.equal(hasFeature('free', feature.id), false, `free ${feature.id}`);
      assert.equal(hasFeature('pro', feature.id), true, `pro ${feature.id}`);
    }
    assert.ok(PLAN_FEATURES.some((f) => f.id === 'ai'));
    assert.ok(PLAN_FEATURES.some((f) => f.id === 'advanced_reports'));
    assert.ok(PLAN_FEATURES.some((f) => f.id === 'widget_pack'));
  });

  test('poruke, labele i toggle', () => {
    assert.match(planLimitMessage('houses', 'free'), /1 kuću/);
    assert.match(planLimitMessage('groups', 'free'), /1 grupu/);
    assert.equal(planLimitMessage('houses', 'pro'), '');
    assert.equal(planTierLabel('free'), 'Free');
    assert.match(planTierLabel('pro'), /Pro/);
    assert.equal(togglePlanTier('free'), 'pro');
    assert.equal(togglePlanTier('pro'), 'free');
    assert.match(AI_PRO_NOTICE, /Pro/);
  });
});
