/**
 * DoIT — House modul: most ka Ishrani (Faza 2, tačka 3).
 *
 * Nedeljni plan ishrane (namirnice po danu, 0 = ponedeljak … 6 = nedelja)
 * automatski se prevodi u stavke kućne liste za kupovinu:
 *  - ista namirnica sa više dana se spaja u jednu stavku: "Jaja (pon, sre)";
 *  - stavke koje su već na listi kao `needed` se preskaču (bez duplikata);
 *  - `bought` stavke ne blokiraju ponovno dodavanje (nova nedelja = nova kupovina);
 *  - po danu se generiše pregled: "Za ponedeljak treba: Jaja, Spanać".
 *
 * Čista logika (bez React-a) — koristi je `MealPlanView` i `HouseProvider`.
 */
import type { ShoppingListItem } from './types';
import { DAN_KRATKO } from './dates';

export interface PlannedFood {
  id: string;
  name: string;
}

/** 0 = ponedeljak … 6 = nedelja (isti indeks kao `HouseTask.weekday`). */
export type WeekPlan = Partial<Record<number, PlannedFood[]>>;

export interface PlannedShoppingItem {
  /** čist naziv namirnice (bez dana) */
  name: string;
  /** dani (0..6) na kojima se namirnica planira, sortirano */
  days: number[];
  /** naziv za kućnu listu: "Jaja (pon, sre)" */
  listName: string;
}

export interface DayPreview {
  day: number;
  /** puno ime dana u akuzativu: "ponedeljak", "sredu", "nedelju" */
  label: string;
  names: string[];
}

export type ShoppingListEntry = Pick<ShoppingListItem, 'name' | 'status'>;

export const DAY_INDEXES = [0, 1, 2, 3, 4, 5, 6] as const;

/** Dani u akuzativu za "Za <dan> treba: ..." (DAN u dates.ts je nominativ). */
export const DAN_ZA_KUPOVINU = [
  'ponedeljak',
  'utorak',
  'sredu',
  'četvrtak',
  'petak',
  'subotu',
  'nedelju',
] as const;

const EMPTY_FOODS: PlannedFood[] = [];

function isWeekDay(day: number): boolean {
  return Number.isInteger(day) && day >= 0 && day <= 6;
}

/** Ključ za poređenje naziva: trim + lowercase. */
export function foodKey(name: string): string {
  return name.trim().toLowerCase();
}

/**
 * Skida sufiks dana koji je dodao most: "Jaja (pon, sre)" → "Jaja".
 * Skida samo zagrade sa danima (pon/uto/...), pa "Egg (whole)" ostaje netaknut.
 */
const DAY_SUFFIX_RE =
  /\s*\((?:pon|uto|sre|čet|pet|sub|ned)(?:,\s*(?:pon|uto|sre|čet|pet|sub|ned))*\)\s*$/;

export function shoppingBaseName(name: string): string {
  return name.replace(DAY_SUFFIX_RE, '').trim();
}

/** Ručno dodata namirnica u plan (npr. "Spanać") — null za prazan unos. */
export function makeCustomPlannedFood(name: string): PlannedFood | null {
  const clean = name.trim();
  if (!clean) return null;
  return { id: `custom:${foodKey(clean)}`, name: clean.slice(0, 60) };
}

/** Validira i čisti plan učitan iz storage-a (nepoznat oblik → prazan plan). */
export function normalizeWeekPlan(raw: unknown): WeekPlan {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const src = raw as Record<string, unknown>;
  const out: WeekPlan = {};
  for (const day of DAY_INDEXES) {
    const list = src[String(day)];
    if (!Array.isArray(list)) continue;
    const seen = new Set<string>();
    const foods: PlannedFood[] = [];
    for (const item of list) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as { id?: unknown; name?: unknown };
      if (typeof rec.name !== 'string') continue;
      const name = rec.name.trim();
      if (!name) continue;
      const key = foodKey(name);
      if (seen.has(key)) continue;
      seen.add(key);
      const id = typeof rec.id === 'string' && rec.id.trim() ? rec.id.trim() : `custom:${key}`;
      foods.push({ id, name });
    }
    if (foods.length > 0) out[day] = foods;
  }
  return out;
}

/** Namirnice planirane za dati dan (novi niz nije mutiran spolja). */
export function planFoodsForDay(plan: WeekPlan, day: number): PlannedFood[] {
  return plan[day] ?? EMPTY_FOODS;
}

/** Ukupan broj stavki u planu (svi dani). */
export function planItemCount(plan: WeekPlan): number {
  let count = 0;
  for (const day of DAY_INDEXES) {
    count += (plan[day] ?? []).length;
  }
  return count;
}

/** Dodaj/ukloni namirnicu za dati dan — vraća nov plan, original se ne menja. */
export function toggleFoodOnDay(plan: WeekPlan, day: number, food: PlannedFood): WeekPlan {
  const name = food.name.trim();
  if (!isWeekDay(day) || !name) return plan;
  const key = foodKey(name);
  const current = plan[day] ?? [];
  const exists = current.some((f) => foodKey(f.name) === key);
  const nextList = exists
    ? current.filter((f) => foodKey(f.name) !== key)
    : [...current, { id: food.id.trim() || `custom:${key}`, name }];
  const next: WeekPlan = { ...plan };
  if (nextList.length > 0) next[day] = nextList;
  else delete next[day];
  return next;
}

/** Ukloni namirnicu sa dana (po nazivu, case-insensitive). */
export function removeFoodFromDay(plan: WeekPlan, day: number, name: string): WeekPlan {
  if (!isWeekDay(day)) return plan;
  const current = plan[day];
  if (!current) return plan;
  const key = foodKey(name);
  const nextList = current.filter((f) => foodKey(f.name) !== key);
  if (nextList.length === current.length) return plan;
  const next: WeekPlan = { ...plan };
  if (nextList.length > 0) next[day] = nextList;
  else delete next[day];
  return next;
}

/** Skini ceo dan iz plana. */
export function clearDay(plan: WeekPlan, day: number): WeekPlan {
  if (!plan[day]) return plan;
  const next: WeekPlan = { ...plan };
  delete next[day];
  return next;
}

/** "pon, sre" — kratki dani bez duplikata, sortirani po indeksu. */
export function shoppingDaysLabel(days: readonly number[]): string {
  const unique = [...new Set(days.filter(isWeekDay))].sort((a, b) => a - b);
  return unique.map((d) => DAN_KRATKO[d]).join(', ');
}

/** Naziv stavke za kućnu listu: "Jaja (pon, sre)". */
export function formatShoppingListName(name: string, days: readonly number[]): string {
  const clean = name.trim();
  const label = shoppingDaysLabel(days);
  return label ? `${clean} (${label})` : clean;
}

/**
 * Sve namirnice iz plana, spojene po nazivu (case-insensitive) sa danima.
 * Redosled: prvi dan pojavljivanja, pa redosled unutar dana.
 */
export function planShoppingItems(plan: WeekPlan): PlannedShoppingItem[] {
  const byKey = new Map<string, { name: string; days: number[] }>();
  for (const day of DAY_INDEXES) {
    for (const food of plan[day] ?? []) {
      const name = food.name.trim();
      if (!name) continue;
      const key = foodKey(name);
      let entry = byKey.get(key);
      if (!entry) {
        entry = { name, days: [] };
        byKey.set(key, entry);
      }
      if (!entry.days.includes(day)) entry.days.push(day);
    }
  }
  return [...byKey.values()].map((e) => ({
    name: e.name,
    days: e.days,
    listName: formatShoppingListName(e.name, e.days),
  }));
}

/** Pregled "Za ponedeljak treba: ..." po danima (samo dani sa namirnicama). */
export function dayPreviewLines(plan: WeekPlan): DayPreview[] {
  const out: DayPreview[] = [];
  for (const day of DAY_INDEXES) {
    const names = (plan[day] ?? []).map((f) => f.name.trim()).filter(Boolean);
    if (names.length > 0) out.push({ day, label: DAN_ZA_KUPOVINU[day], names });
  }
  return out;
}

function existingNeededKeys(existing: readonly ShoppingListEntry[]): Set<string> {
  const keys = new Set<string>();
  for (const item of existing) {
    if (item.status !== 'needed') continue;
    keys.add(foodKey(shoppingBaseName(item.name)));
  }
  return keys;
}

/**
 * Nazivi stavki koje treba dodati u kućnu listu iz nedeljnog plana:
 * spaja iste namirnice kroz dane, preskače ono što je već `needed`.
 */
export function nextShoppingListNames(
  plan: WeekPlan,
  existing: readonly ShoppingListEntry[] = [],
): string[] {
  const needed = existingNeededKeys(existing);
  const out: string[] = [];
  for (const item of planShoppingItems(plan)) {
    if (needed.has(foodKey(item.name))) continue;
    out.push(item.listName);
  }
  return out;
}

/**
 * Nazivi stavki za listu iz proizvoljnog spiska namirnica (npr. AI plan):
 * dedupe po nazivu, preskače prazne i ono što je već `needed` na listi.
 */
export function shoppingListNamesForFoods(
  foodNames: readonly string[],
  existing: readonly ShoppingListEntry[] = [],
): string[] {
  const needed = existingNeededKeys(existing);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of foodNames) {
    const name = raw.trim();
    if (!name) continue;
    const key = foodKey(name);
    if (seen.has(key) || needed.has(key)) continue;
    seen.add(key);
    out.push(name);
  }
  return out;
}

/** Sastojci iz AI plana (GeneratedMealPlan oblik) → stavke za kućnu listu. */
export function shoppingNamesForAIPlan(
  plan: { meals: ReadonlyArray<{ foods: ReadonlyArray<{ name: string }> }> },
  existing: readonly ShoppingListEntry[] = [],
): string[] {
  const names: string[] = [];
  for (const meal of plan.meals) {
    for (const food of meal.foods) names.push(food.name);
  }
  return shoppingListNamesForFoods(names, existing);
}

/** Indeks današnjeg dana u nedelji (0 = ponedeljak … 6 = nedelja). */
export function currentDayIndex(now: Date = new Date()): number {
  return (now.getDay() + 6) % 7;
}
