/**
 * DoIT — lokalni podaci u IndexedDB: fitnes unosi, obroci, nutritivni cilj
 * i nedeljni plan ishrane.
 *
 * Ključevi su isti kao ranije u localStorage-u (`doit_fitness_entries[_uid]`,
 * `doit_meal_entries`, `doit_nutrition_target`) da backup format ostane
 * backward kompatibilan. Stare localStorage vrednosti se pri prvom čitanju
 * automatski migriraju u IndexedDB i tek posle uspešnog upisa brišu.
 *
 * `utils/storage.ts` API ostaje nepromenjen (stare metode i dalje rade).
 */
import type { DailyNutritionTarget, FitnessEntry, MealEntry } from '../types';
import type { WeekPlan } from '../house/shoppingBridge';
import { kvDelete, kvGet, kvSet } from './idb';
import { STORAGE_KEYS } from './storage';

/** Ključ za fitnes unose: gost/globalni ili per-user (`..._<uid>`). */
export function fitnessDataKey(userId?: string | null): string {
  return userId ? `${STORAGE_KEYS.FITNESS_ENTRIES}_${userId}` : STORAGE_KEYS.FITNESS_ENTRIES;
}

export const MEAL_ENTRIES_KEY = STORAGE_KEYS.MEAL_ENTRIES;
export const NUTRITION_TARGET_KEY = STORAGE_KEYS.NUTRITION_TARGET;
export const WEEK_PLAN_KEY = STORAGE_KEYS.WEEK_PLAN;

/** Da li ključ pripada kolekcijama koje žive u IndexedDB (fitness/ishrana). */
export function isIdbDataKey(key: string): boolean {
  return (
    key === STORAGE_KEYS.FITNESS_ENTRIES ||
    key.startsWith(`${STORAGE_KEYS.FITNESS_ENTRIES}_`) ||
    key === MEAL_ENTRIES_KEY ||
    key === NUTRITION_TARGET_KEY ||
    key === WEEK_PLAN_KEY
  );
}

function readLegacyJson<T>(key: string): T | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function removeLegacyKey(key: string): void {
  try {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(key);
  } catch {
    // tiho
  }
}

/**
 * Pročitaj vrednost iz IDB-a; ako je nema, probaj legacy localStorage i
 * migriraj je (upis u IDB → tek onda brisanje localStorage kopije).
 */
async function readWithLegacyMigration<T>(
  key: string,
  isValid: (value: unknown) => value is T,
): Promise<T | null> {
  const stored = await kvGet<T>(key);
  if (isValid(stored)) return stored;

  const legacy = readLegacyJson<unknown>(key);
  if (isValid(legacy)) {
    const ok = await kvSet(key, legacy);
    if (ok) removeLegacyKey(key);
    return legacy;
  }
  if (legacy !== null) removeLegacyKey(key);
  return null;
}

export async function loadFitnessEntries(userId?: string | null): Promise<FitnessEntry[]> {
  const key = fitnessDataKey(userId);
  const entries = await readWithLegacyMigration<FitnessEntry[]>(key, Array.isArray);
  return entries ?? [];
}

export async function saveFitnessEntries(entries: FitnessEntry[], userId?: string | null): Promise<void> {
  const key = fitnessDataKey(userId);
  const ok = await kvSet(key, entries);
  if (ok) removeLegacyKey(key);
}

export async function deleteFitnessEntries(userId?: string | null): Promise<void> {
  const key = fitnessDataKey(userId);
  await kvDelete(key);
  removeLegacyKey(key);
}

export async function loadMealEntries(): Promise<MealEntry[]> {
  const entries = await readWithLegacyMigration<MealEntry[]>(MEAL_ENTRIES_KEY, Array.isArray);
  return entries ?? [];
}

export async function saveMealEntries(entries: MealEntry[]): Promise<void> {
  const ok = await kvSet(MEAL_ENTRIES_KEY, entries);
  if (ok) removeLegacyKey(MEAL_ENTRIES_KEY);
}

export async function loadNutritionTarget(): Promise<DailyNutritionTarget | null> {
  return readWithLegacyMigration<DailyNutritionTarget>(
    NUTRITION_TARGET_KEY,
    (value): value is DailyNutritionTarget =>
      !!value && typeof value === 'object' && !Array.isArray(value),
  );
}

export async function saveNutritionTarget(target: DailyNutritionTarget): Promise<void> {
  const ok = await kvSet(NUTRITION_TARGET_KEY, target);
  if (ok) removeLegacyKey(NUTRITION_TARGET_KEY);
}

export async function loadWeekPlan(): Promise<WeekPlan | null> {
  return readWithLegacyMigration<WeekPlan>(
    WEEK_PLAN_KEY,
    (value): value is WeekPlan => !!value && typeof value === 'object' && !Array.isArray(value),
  );
}

export async function saveWeekPlan(plan: WeekPlan): Promise<void> {
  const ok = await kvSet(WEEK_PLAN_KEY, plan);
  if (ok) removeLegacyKey(WEEK_PLAN_KEY);
}

/** Briše lokalne fitnes/ishranu (trenutni korisnik + gost) iz IDB-a i legacy localStorage-a. */
export async function clearLocalData(userId?: string | null): Promise<void> {
  await deleteFitnessEntries(userId);
  await deleteFitnessEntries(null);
  await kvDelete(MEAL_ENTRIES_KEY);
  await kvDelete(NUTRITION_TARGET_KEY);
  await kvDelete(WEEK_PLAN_KEY);
  removeLegacyKey(MEAL_ENTRIES_KEY);
  removeLegacyKey(NUTRITION_TARGET_KEY);
  removeLegacyKey(WEEK_PLAN_KEY);
}
