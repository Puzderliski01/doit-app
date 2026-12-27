import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  clearDay,
  currentDayIndex,
  dayPreviewLines,
  formatShoppingListName,
  makeCustomPlannedFood,
  nextShoppingListNames,
  normalizeWeekPlan,
  planFoodsForDay,
  planItemCount,
  planShoppingItems,
  removeFoodFromDay,
  shoppingBaseName,
  shoppingDaysLabel,
  shoppingListNamesForFoods,
  shoppingNamesForAIPlan,
  toggleFoodOnDay,
  type PlannedFood,
  type WeekPlan,
} from '../src/house/shoppingBridge.ts';
import type { ShoppingListItem } from '../src/house/types.ts';

const egg: PlannedFood = { id: 'f4', name: 'Egg (whole)' };
const oats: PlannedFood = { id: 'f6', name: 'Oatmeal' };
const spinach: PlannedFood = { id: 'custom:spanać', name: 'Spanać' };

function item(id: string, name: string, status: 'needed' | 'bought' = 'needed'): ShoppingListItem {
  return { id, name, status, addedBy: 'me', boughtBy: null, boughtAt: null };
}

describe('house/shoppingBridge — osnovni plan', () => {
  test('makeCustomPlannedFood čisti unos i odbija prazno', () => {
    assert.equal(makeCustomPlannedFood('   '), null);
    assert.deepEqual(makeCustomPlannedFood('  Spanać  '), { id: 'custom:spanać', name: 'Spanać' });
    assert.equal(makeCustomPlannedFood('x'.repeat(100))!.name.length, 60);
  });

  test('normalizeWeekPlan propušta samo ispravne dane i namirnice, dedupe po nazivu', () => {
    const raw = {
      0: [
        { id: 'f4', name: '  Egg (whole) ' },
        { id: 'dup', name: 'egg (whole)' }, // duplikat
        { id: 'bad', name: '   ' },
        'nije objekat',
        { name: 42 },
      ],
      2: [{ id: '', name: 'Oatmeal' }],
      5: [],
      7: [{ id: 'x', name: 'Van nedelje' }],
      '-1': [{ id: 'y', name: 'Van nedelje 2' }],
    };
    const plan = normalizeWeekPlan(raw);
    assert.deepEqual(Object.keys(plan).sort(), ['0', '2']);
    assert.deepEqual(plan[0], [{ id: 'f4', name: 'Egg (whole)' }]);
    assert.deepEqual(plan[2], [{ id: 'custom:oatmeal', name: 'Oatmeal' }]);
  });

  test('normalizeWeekPlan: đubre → prazan plan', () => {
    assert.deepEqual(normalizeWeekPlan(null), {});
    assert.deepEqual(normalizeWeekPlan([]), {});
    assert.deepEqual(normalizeWeekPlan('x'), {});
    assert.deepEqual(normalizeWeekPlan({ 0: 'nije niz' }), {});
  });

  test('toggleFoodOnDay dodaje i uklanja bez mutacije; prazan dan se briše', () => {
    const p0: WeekPlan = {};
    const p1 = toggleFoodOnDay(p0, 0, egg);
    assert.deepEqual(p0, {}); // original netaknut
    assert.deepEqual(planFoodsForDay(p1, 0), [egg]);

    const p2 = toggleFoodOnDay(p1, 0, oats);
    assert.deepEqual(planFoodsForDay(p2, 0).map((f) => f.name), ['Egg (whole)', 'Oatmeal']);

    // toggle po nazivu (case-insensitive) uklanja
    const p3 = toggleFoodOnDay(p2, 0, { id: 'drugi-id', name: 'egg (WHOLE)' });
    assert.deepEqual(planFoodsForDay(p3, 0).map((f) => f.name), ['Oatmeal']);

    const p4 = toggleFoodOnDay(p3, 0, oats);
    assert.deepEqual(p4, {});
    assert.equal('0' in p4, false);

    // neispravan dan ili prazan naziv → isti objekat
    assert.equal(toggleFoodOnDay(p1, 7, egg), p1);
    assert.equal(toggleFoodOnDay(p1, 0, { id: 'x', name: '   ' }), p1);
  });

  test('removeFoodFromDay i clearDay', () => {
    const plan: WeekPlan = { 0: [egg, oats], 1: [spinach] };
    const r1 = removeFoodFromDay(plan, 0, 'EGG (WHOLE)');
    assert.deepEqual(planFoodsForDay(r1, 0).map((f) => f.name), ['Oatmeal']);
    assert.equal(removeFoodFromDay(plan, 0, 'nema'), plan);
    assert.equal(removeFoodFromDay(plan, 3, 'nema'), plan);

    const r2 = clearDay(plan, 1);
    assert.equal('1' in r2, false);
    assert.equal(clearDay(plan, 4), plan);
  });

  test('planItemCount i planFoodsForDay za prazan plan', () => {
    const plan: WeekPlan = { 0: [egg, oats], 4: [spinach] };
    assert.equal(planItemCount(plan), 3);
    assert.equal(planItemCount({}), 0);
    assert.deepEqual(planFoodsForDay({}, 3), []);
  });
});

describe('house/shoppingBridge — generisanje stavki liste', () => {
  test('spaja istu namirnicu kroz dane i sortira dane', () => {
    let plan: WeekPlan = {};
    plan = toggleFoodOnDay(plan, 4, egg);
    plan = toggleFoodOnDay(plan, 0, egg);
    plan = toggleFoodOnDay(plan, 0, oats);
    plan = toggleFoodOnDay(plan, 2, spinach);
    plan = toggleFoodOnDay(plan, 2, egg);

    const items = planShoppingItems(plan);
    assert.deepEqual(items, [
      { name: 'Egg (whole)', days: [0, 2, 4], listName: 'Egg (whole) (pon, sre, pet)' },
      { name: 'Oatmeal', days: [0], listName: 'Oatmeal (pon)' },
      { name: 'Spanać', days: [2], listName: 'Spanać (sre)' },
    ]);
  });

  test('shoppingDaysLabel / formatShoppingListName', () => {
    assert.equal(shoppingDaysLabel([6, 0, 2, 0]), 'pon, sre, ned');
    assert.equal(shoppingDaysLabel([]), '');
    assert.equal(formatShoppingListName('Jaja', [0, 3]), 'Jaja (pon, čet)');
    assert.equal(formatShoppingListName('Jaja', []), 'Jaja');
  });

  test('dayPreviewLines daje "Za ponedeljak treba: ..." po danima sa sadržajem', () => {
    const plan: WeekPlan = { 0: [egg, spinach], 6: [oats] };
    assert.deepEqual(dayPreviewLines(plan), [
      { day: 0, label: 'ponedeljak', names: ['Egg (whole)', 'Spanać'] },
      { day: 6, label: 'nedelju', names: ['Oatmeal'] },
    ]);
    assert.deepEqual(dayPreviewLines({}), []);
  });

  test('nextShoppingListNames preskače needed (i sa sufiksom dana) i vraća formatirane stavke', () => {
    const plan: WeekPlan = {
      0: [{ id: 'm', name: 'Mleko' }, spinach],
      2: [{ id: 'j', name: 'Jaja' }],
      4: [{ id: 'k', name: 'Kafa' }],
    };
    const existing: ShoppingListItem[] = [
      item('1', 'Mleko'), // exact
      item('2', 'Jaja (pon, sre)'), // već dodato iz ranijeg plana
      item('3', 'Kafa', 'bought'), // kupljeno → sme ponovo na listu
    ];
    assert.deepEqual(nextShoppingListNames(plan, existing), [
      'Spanać (pon)',
      'Kafa (pet)',
    ]);
  });

  test('nextShoppingListNames: prazan plan → ništa; sve već na listi → ništa', () => {
    assert.deepEqual(nextShoppingListNames({}, [item('1', 'Mleko')]), []);
    const plan: WeekPlan = { 0: [{ id: 'm', name: 'Mleko' }] };
    assert.deepEqual(nextShoppingListNames(plan, [item('1', 'mleko')]), []);
    assert.deepEqual(nextShoppingListNames(plan, []), ['Mleko (pon)']);
  });

  test('shoppingBaseName skida samo sufiks dana, ne pravu zagradu u nazivu', () => {
    assert.equal(shoppingBaseName('Jaja (pon, sre)'), 'Jaja');
    assert.equal(shoppingBaseName('Egg (whole)'), 'Egg (whole)');
    assert.equal(shoppingBaseName('Egg (whole) (pon, sre)'), 'Egg (whole)');
    assert.equal(shoppingBaseName('  Spanać  '), 'Spanać');
  });

  test('shoppingListNamesForFoods: dedupe po nazivu + preskakanje needed', () => {
    const existing: ShoppingListItem[] = [item('1', 'Mleko')];
    assert.deepEqual(
      shoppingListNamesForFoods(['Jaja', ' jaja ', 'Mleko', '', 'Spanać', 'Sira'], existing),
      ['Jaja', 'Spanać', 'Sira'],
    );
    assert.deepEqual(shoppingListNamesForFoods([], existing), []);
  });

  test('shoppingNamesForAIPlan spljošti sve obroke i preskače duplikate/needed', () => {
    const aiPlan = {
      meals: [
        { foods: [{ name: 'Jaja' }, { name: 'Ovsene pahuljice' }] },
        { foods: [{ name: 'jaja' }, { name: 'Spanać' }, { name: 'Mleko' }] },
      ],
    };
    assert.deepEqual(
      shoppingNamesForAIPlan(aiPlan, [item('1', 'Mleko')]),
      ['Jaja', 'Ovsene pahuljice', 'Spanać'],
    );
  });

  test('currentDayIndex: ponedeljak = 0, nedelja = 6', () => {
    assert.equal(currentDayIndex(new Date(2026, 11, 28, 10, 0)), 0); // ponedeljak
    assert.equal(currentDayIndex(new Date(2026, 11, 27, 10, 0)), 6); // nedelja
    assert.equal(currentDayIndex(new Date(2026, 11, 30, 10, 0)), 2); // sreda
  });
});
