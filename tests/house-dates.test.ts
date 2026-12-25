import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  iso,
  parseISO,
  weekStart,
  addDays,
  occursOn,
  periodKey,
  rangeFor,
  assigneeOn,
  fmtDinars,
  repeatLabel,
  weekdayLabel,
} from '../src/house/dates.ts';
import type { HouseTask } from '../src/house/types.ts';

function makeTask(over: Partial<HouseTask> = {}): HouseTask {
  return {
    id: 'task-1',
    name: 'Smeće',
    repeat: 'weekly',
    weekday: 0, // ponedeljak
    time: null,
    rotation: ['a', 'b', 'c'],
    active: true,
    ...over,
  };
}

const neverUnavailable = () => false;

describe('house/dates — osnovni datumi', () => {
  test('iso formatira lokalni yyyy-mm-dd', () => {
    assert.equal(iso(new Date(2026, 11, 22)), '2026-12-22');
    assert.equal(iso(new Date(2026, 0, 5)), '2026-01-05');
  });

  test('parseISO vraća lokalni datum', () => {
    const d = parseISO('2026-12-22');
    assert.equal(d.getFullYear(), 2026);
    assert.equal(d.getMonth(), 11);
    assert.equal(d.getDate(), 22);
  });

  test('weekStart vraća ponedeljak te nedelje', () => {
    // 2026-12-22 je utorak, 2026-12-27 je nedelja, 2026-12-21 je ponedeljak
    assert.equal(iso(weekStart(parseISO('2026-12-22'))), '2026-12-21');
    assert.equal(iso(weekStart(parseISO('2026-12-27'))), '2026-12-21');
    assert.equal(iso(weekStart(parseISO('2026-12-21'))), '2026-12-21');
  });

  test('addDays prelazi mesec/godinu', () => {
    assert.equal(iso(addDays(new Date(2026, 11, 31), 1)), '2027-01-01');
    assert.equal(iso(addDays(new Date(2026, 11, 21), -7)), '2026-12-14');
  });
});

describe('house/dates — occursOn', () => {
  const monday = parseISO('2026-12-21');
  const tuesday = parseISO('2026-12-22');

  test('neaktivan zadatak se nikad ne javlja', () => {
    assert.equal(occursOn(makeTask({ active: false, repeat: 'daily' }), monday), false);
  });

  test('daily se javlja svakog dana', () => {
    const t = makeTask({ repeat: 'daily', weekday: null });
    assert.equal(occursOn(t, monday), true);
    assert.equal(occursOn(t, tuesday), true);
  });

  test('weekly se javlja samo zadanog dana', () => {
    const t = makeTask({ repeat: 'weekly', weekday: 0 });
    assert.equal(occursOn(t, monday), true);
    assert.equal(occursOn(t, tuesday), false);
  });

  test('biweekly naizmenično preskače nedelje', () => {
    const t = makeTask({ repeat: 'biweekly', weekday: 0 });
    // nedelja 2026-12-14 → parna (154) → javlja se; 2026-12-21 → neparna (155) → ne
    assert.equal(occursOn(t, parseISO('2026-12-14')), true);
    assert.equal(occursOn(t, parseISO('2026-12-21')), false);
    // sledeća nedelja je ponovo parna (156)
    assert.equal(occursOn(t, parseISO('2026-12-28')), true);
    assert.equal(occursOn(t, parseISO('2027-01-04')), false);
  });
});

describe('house/dates — periodKey i rangeFor', () => {
  test('daily: ključ je dan, opseg je taj dan', () => {
    const t = makeTask({ repeat: 'daily', weekday: null });
    const d = parseISO('2026-12-22');
    assert.equal(periodKey(t, d), '2026-12-22');
    const r = rangeFor(t, d);
    assert.equal(iso(r.from), '2026-12-22');
    assert.equal(iso(r.to), '2026-12-22');
  });

  test('weekly: ključ je ponedeljak, opseg pon–ned', () => {
    const t = makeTask({ repeat: 'weekly', weekday: 0 });
    const d = parseISO('2026-12-24'); // četvrtak
    assert.equal(periodKey(t, d), '2026-12-21');
    const r = rangeFor(t, d);
    assert.equal(iso(r.from), '2026-12-21');
    assert.equal(iso(r.to), '2026-12-27');
  });
});

describe('house/dates — assigneeOn (rotacija + pasus)', () => {
  test('weekly rotacija [a,b,c] po nedeljama redom', () => {
    const t = makeTask({ repeat: 'weekly', weekday: 0, rotation: ['a', 'b', 'c'] });
    // sedmica 155 (2026-12-21): 155 % 3 = 2 → c
    assert.equal(assigneeOn(t, parseISO('2026-12-21'), neverUnavailable), 'c');
    // 156 % 3 = 0 → a
    assert.equal(assigneeOn(t, parseISO('2026-12-28'), neverUnavailable), 'a');
    // 157 % 3 = 1 → b
    assert.equal(assigneeOn(t, parseISO('2027-01-04'), neverUnavailable), 'b');
  });

  test('daily rotacija [a,b] naizmenično po danima', () => {
    const t = makeTask({ repeat: 'daily', weekday: null, rotation: ['a', 'b'] });
    assert.equal(assigneeOn(t, parseISO('2026-12-22'), neverUnavailable), 'a');
    assert.equal(assigneeOn(t, parseISO('2026-12-23'), neverUnavailable), 'b');
  });

  test('pasus preskače nedostupnog člana i uzima sledećeg u rotaciji', () => {
    const t = makeTask({ repeat: 'weekly', weekday: 0, rotation: ['a', 'b', 'c'] });
    const monday = parseISO('2026-12-21');
    // baza je c → na pasusu → a
    assert.equal(assigneeOn(t, monday, (id) => id === 'c'), 'a');
    // c i a nedostupni → b
    assert.equal(assigneeOn(t, monday, (id) => id === 'c' || id === 'a'), 'b');
    // svi na pasusu → null
    assert.equal(assigneeOn(t, monday, () => true), null);
  });

  test('prazna rotacija vraća null', () => {
    const t = makeTask({ rotation: [] });
    assert.equal(assigneeOn(t, parseISO('2026-12-21'), neverUnavailable), null);
  });
});

describe('house/dates — formatiranje', () => {
  test('fmtDinars daje sr-Latn-RS format sa RSD', () => {
    const out = fmtDinars(1500);
    assert.match(out, /RSD$/);
    assert.match(out, /1[.\u00A0\u202F ]?500/);
  });

  test('repeatLabel i weekdayLabel', () => {
    assert.equal(repeatLabel('daily'), 'svaki dan');
    assert.equal(repeatLabel('weekly'), 'nedeljno');
    assert.equal(repeatLabel('biweekly'), 'dvonedeljno');
    assert.equal(weekdayLabel(makeTask({ repeat: 'daily', weekday: null })), null);
    assert.equal(weekdayLabel(makeTask({ repeat: 'weekly', weekday: 0 })), 'ponedeljak');
  });
});
