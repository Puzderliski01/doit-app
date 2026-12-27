/**
 * DoIT — IndexedDB data sloj (fitnes/ishrana) + async backup roundtrip.
 */
import { afterEach, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createMemoryKvBackend,
  kvGet,
  kvSet,
  setKvBackend,
} from '../src/core/idb.ts';
import {
  MEAL_ENTRIES_KEY,
  NUTRITION_TARGET_KEY,
  WEEK_PLAN_KEY,
  clearLocalData,
  fitnessDataKey,
  isIdbDataKey,
  loadFitnessEntries,
  loadMealEntries,
  loadNutritionTarget,
  loadWeekPlan,
  saveFitnessEntries,
  saveMealEntries,
  saveNutritionTarget,
  saveWeekPlan,
} from '../src/core/localData.ts';
import {
  BACKUP_FORMAT,
  BACKUP_SCHEMA_VERSION,
  exportBackupPayloadAsync,
  restoreBackupPayloadAsync,
  validateBackupPayload,
} from '../src/core/backup.ts';
import { STORAGE_KEYS } from '../src/core/storage.ts';
import { useMemoryLocalStorage } from './helpers/memory-storage.ts';

const fitnessEntry = (id: string) => ({
  id,
  exerciseName: 'Bench Press',
  muscleGroup: 'chest',
  date: '2026-12-23T10:00:00.000Z',
  sets: [],
  totalVolume: 0,
  userId: 'guest_user',
}) as any;

const mealEntry = (id: string) => ({
  id,
  name: 'Ovsena kaša',
  calories: 350,
  protein: 12,
  carbs: 60,
  fat: 7,
  mealType: 'breakfast',
  createdAt: '2026-12-23T08:00:00.000Z',
}) as any;

const target = { calories: 2200, protein: 160, carbs: 240, fat: 70 };

let restoreLStorage: (() => void) | null = null;

beforeEach(() => {
  setKvBackend(createMemoryKvBackend());
  restoreLStorage = useMemoryLocalStorage().restore;
});

afterEach(() => {
  restoreLStorage?.();
  restoreLStorage = null;
  setKvBackend(null);
});

describe('core/idb — memory backend', () => {
  test('get/set/del/keys roundtrip', async () => {
    assert.equal(await kvGet('nema'), null);
    assert.equal(await kvSet('a', { x: 1 }), true);
    assert.deepEqual(await kvGet('a'), { x: 1 });
  });
});

describe('core/localData — fitnes', () => {
  test('save/load po korisniku (gost vs uid) koristi odvojene ključeve', async () => {
    assert.equal(fitnessDataKey(null), STORAGE_KEYS.FITNESS_ENTRIES);
    assert.equal(fitnessDataKey('u1'), `${STORAGE_KEYS.FITNESS_ENTRIES}_u1`);

    await saveFitnessEntries([fitnessEntry('g1')], null);
    await saveFitnessEntries([fitnessEntry('u1-a')], 'u1');

    assert.deepEqual((await loadFitnessEntries(null)).map((e) => e.id), ['g1']);
    assert.deepEqual((await loadFitnessEntries('u1')).map((e) => e.id), ['u1-a']);
    assert.deepEqual(await loadFitnessEntries('u2'), []);
  });

  test('migrira legacy localStorage fitnes u IDB i briše staru kopiju', async () => {
    localStorage.setItem(
      fitnessDataKey('guest_user'),
      JSON.stringify([fitnessEntry('legacy-1')]),
    );

    const loaded = await loadFitnessEntries('guest_user');
    assert.deepEqual(loaded.map((e) => e.id), ['legacy-1']);
    // upisano u IDB
    assert.deepEqual(
      ((await kvGet(fitnessDataKey('guest_user'))) as any[]).map((e) => e.id),
      ['legacy-1'],
    );
    // legacy kopija obrisana
    assert.equal(localStorage.getItem(fitnessDataKey('guest_user')), null);

    // drugi load čita iz IDB-a
    localStorage.clear();
    assert.deepEqual((await loadFitnessEntries('guest_user')).map((e) => e.id), ['legacy-1']);
  });
});

describe('core/localData — ishrana', () => {
  test('obroci i target roundtrip + migracija iz localStorage', async () => {
    localStorage.setItem(MEAL_ENTRIES_KEY, JSON.stringify([mealEntry('m1')]));
    localStorage.setItem(NUTRITION_TARGET_KEY, JSON.stringify(target));

    assert.deepEqual((await loadMealEntries()).map((e) => e.id), ['m1']);
    assert.deepEqual(await loadNutritionTarget(), target);
    assert.equal(localStorage.getItem(MEAL_ENTRIES_KEY), null);
    assert.equal(localStorage.getItem(NUTRITION_TARGET_KEY), null);

    await saveMealEntries([mealEntry('m2')]);
    await saveNutritionTarget({ ...target, calories: 2500 });
    assert.deepEqual((await loadMealEntries()).map((e) => e.id), ['m2']);
    assert.equal((await loadNutritionTarget())?.calories, 2500);
  });

  test('clearLocalData briše fitnes (uid + gost), obroke i target', async () => {
    await saveFitnessEntries([fitnessEntry('g1')], null);
    await saveFitnessEntries([fitnessEntry('u1')], 'u1');
    await saveMealEntries([mealEntry('m1')]);
    await saveNutritionTarget(target);

    await clearLocalData('u1');

    assert.deepEqual(await loadFitnessEntries(null), []);
    assert.deepEqual(await loadFitnessEntries('u1'), []);
    assert.deepEqual(await loadMealEntries(), []);
    assert.equal(await loadNutritionTarget(), null);
  });

  test('nedeljni plan ishrane roundtrip + clearLocalData ga briše', async () => {
    const plan = {
      0: [{ id: 'f4', name: 'Egg (whole)' }],
      2: [{ id: 'custom:spanać', name: 'Spanać' }],
    };
    await saveWeekPlan(plan);
    assert.deepEqual(await loadWeekPlan(), plan);
    assert.equal(isIdbDataKey(WEEK_PLAN_KEY), true);

    await clearLocalData('u1');
    assert.equal(await loadWeekPlan(), null);
  });
});

describe('core/backup — async export/import sa IndexedDB', () => {
  test('export uključuje i localStorage i IDB ključeve bez dupliranja', async () => {
    localStorage.setItem(STORAGE_KEYS.TASKS, JSON.stringify([{ id: 't1' }]));
    // legacy kopija fitnesa u localStorage se preskače u korist IDB-a
    localStorage.setItem(fitnessDataKey(null), JSON.stringify([fitnessEntry('staro')]));

    // legacy ključ za korisnika koga još nema u IDB-u mora da preživi export
    localStorage.setItem(fitnessDataKey('u7'), JSON.stringify([fitnessEntry('legacy-u7')]));

    await saveFitnessEntries([fitnessEntry('f1')], null);
    await saveFitnessEntries([fitnessEntry('fu1')], 'u1');
    await saveMealEntries([mealEntry('m1')]);
    await saveNutritionTarget(target);

    const payload = await exportBackupPayloadAsync('3.0.0');
    assert.equal(payload.format, BACKUP_FORMAT);
    assert.equal(payload.schemaVersion, BACKUP_SCHEMA_VERSION);
    assert.deepEqual(JSON.parse(payload.entries[STORAGE_KEYS.TASKS]), [{ id: 't1' }]);
    assert.equal(JSON.parse(payload.entries[fitnessDataKey(null)])[0].id, 'f1');
    assert.equal(JSON.parse(payload.entries[fitnessDataKey('u1')])[0].id, 'fu1');
    assert.equal(JSON.parse(payload.entries[fitnessDataKey('u7')])[0].id, 'legacy-u7');
    assert.equal(JSON.parse(payload.entries[MEAL_ENTRIES_KEY])[0].id, 'm1');
    assert.deepEqual(JSON.parse(payload.entries[NUTRITION_TARGET_KEY]), target);
    assert.equal(validateBackupPayload(payload).valid, true);
    assert.equal(isIdbDataKey(fitnessDataKey('u1')), true);
    assert.equal(isIdbDataKey(STORAGE_KEYS.TASKS), false);
  });

  test('restore replace briše stare IDB/localStorage DoIT ključeve i upisuje backup', async () => {
    localStorage.setItem(STORAGE_KEYS.TASKS, JSON.stringify([{ id: 'stari' }]));
    await saveFitnessEntries([fitnessEntry('stari-f')], null);
    await saveFitnessEntries([fitnessEntry('stari-u')], 'u9');
    await saveMealEntries([mealEntry('stari-m')]);

    const payload = {
      format: BACKUP_FORMAT,
      schemaVersion: BACKUP_SCHEMA_VERSION,
      appVersion: '3.0.0',
      exportedAt: '2026-12-25T10:00:00.000Z',
      entries: {
        [STORAGE_KEYS.TASKS]: JSON.stringify([{ id: 'novi' }]),
        [fitnessDataKey(null)]: JSON.stringify([fitnessEntry('novi-f')]),
        [MEAL_ENTRIES_KEY]: JSON.stringify([mealEntry('novi-m')]),
        [NUTRITION_TARGET_KEY]: JSON.stringify(target),
      },
    };

    const result = await restoreBackupPayloadAsync(payload, { mode: 'replace' });
    assert.equal(result.restored, 4);
    assert.deepEqual(JSON.parse(localStorage.getItem(STORAGE_KEYS.TASKS)!), [{ id: 'novi' }]);
    assert.deepEqual((await loadFitnessEntries(null)).map((e) => e.id), ['novi-f']);
    assert.deepEqual((await loadFitnessEntries('u9')).map((e) => e.id), []);
    assert.deepEqual((await loadMealEntries()).map((e) => e.id), ['novi-m']);
    assert.deepEqual(await loadNutritionTarget(), target);
  });

  test('restore merge čuva postojeće IDB ključeve kojih nema u fajlu', async () => {
    await saveFitnessEntries([fitnessEntry('fu1')], 'u1');
    await saveMealEntries([mealEntry('stari-m')]);

    const payload = {
      format: BACKUP_FORMAT,
      schemaVersion: BACKUP_SCHEMA_VERSION,
      appVersion: '3.0.0',
      exportedAt: '2026-12-25T10:00:00.000Z',
      entries: {
        [NUTRITION_TARGET_KEY]: JSON.stringify(target),
      },
    };

    const result = await restoreBackupPayloadAsync(payload, { mode: 'merge' });
    assert.equal(result.restored, 1);
    assert.deepEqual((await loadFitnessEntries('u1')).map((e) => e.id), ['fu1']);
    assert.deepEqual((await loadMealEntries()).map((e) => e.id), ['stari-m']);
    assert.deepEqual(await loadNutritionTarget(), target);
  });

  test('restore odbija nevalidan payload i ne dira podatke', async () => {
    await saveFitnessEntries([fitnessEntry('original')], null);
    await assert.rejects(
      () => restoreBackupPayloadAsync({ format: 'krivi', entries: {} }),
      /Nepodržan format/,
    );
    assert.deepEqual((await loadFitnessEntries(null)).map((e) => e.id), ['original']);
  });
});
