import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { calculateNextDueDate, getRecurringLabel } from '../src/utils/recurring.ts';
import type { RecurringConfig } from '../src/types.ts';

describe('recurring — calculateNextDueDate', () => {
  // 2026-12-22 je utorak
  const base = '2026-12-22T10:30';

  test('daily → sledeći dan u isto vreme', () => {
    assert.equal(calculateNextDueDate(base, { type: 'daily' }), '2026-12-23T10:30');
  });

  test('weekly → +7 dana', () => {
    assert.equal(calculateNextDueDate(base, { type: 'weekly' }), '2026-12-29T10:30');
  });

  test('biweekly → +14 dana (prelazi godinu)', () => {
    assert.equal(calculateNextDueDate(base, { type: 'biweekly' }), '2027-01-05T10:30');
  });

  test('monthly → isti dan sledećeg meseca', () => {
    assert.equal(calculateNextDueDate(base, { type: 'monthly' }), '2027-01-22T10:30');
  });

  test('custom → +N dana, bez customDays tretira kao 1', () => {
    assert.equal(calculateNextDueDate(base, { type: 'custom', customDays: 3 }), '2026-12-25T10:30');
    assert.equal(calculateNextDueDate(base, { type: 'custom' }), '2026-12-23T10:30');
  });

  test('weekdays preskače vikend', () => {
    // 2026-12-25 je petak → sledeći radni dan je ponedeljak 2026-12-28
    assert.equal(calculateNextDueDate('2026-12-25T10:30', { type: 'weekdays' }), '2026-12-28T10:30');
    // sa utorka na sredu
    assert.equal(calculateNextDueDate(base, { type: 'weekdays' }), '2026-12-23T10:30');
  });

  test('none vraća originalni string', () => {
    assert.equal(calculateNextDueDate(base, { type: 'none' }), base);
  });

  test('nevalidan datum vraća važeći ISO string (sadašnjost)', () => {
    const out = calculateNextDueDate('nije-datum', { type: 'daily' });
    assert.equal(Number.isNaN(new Date(out).getTime()), false);
  });
});

describe('recurring — getRecurringLabel', () => {
  test('svi tipovi imaju label', () => {
    const cases: [RecurringConfig, string][] = [
      [{ type: 'daily' }, 'Repeats Daily'],
      [{ type: 'weekdays' }, 'Repeats Weekdays'],
      [{ type: 'weekly' }, 'Repeats Weekly'],
      [{ type: 'biweekly' }, 'Repeats Every 2 Weeks'],
      [{ type: 'monthly' }, 'Repeats Monthly'],
      [{ type: 'custom', customDays: 5 }, 'Repeats Every 5 Days'],
      [{ type: 'custom' }, 'Repeats Every 1 Days'],
      [{ type: 'none' }, ''],
    ];
    for (const [cfg, expected] of cases) {
      assert.equal(getRecurringLabel(cfg), expected);
    }
  });
});
