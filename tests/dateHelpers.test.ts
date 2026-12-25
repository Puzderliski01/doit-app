import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseDate,
  isValidDate,
  isOverdue,
  isDueToday,
  formatDeadlineRelative,
  formatDateTime,
  formatISODateInput,
} from '../src/utils/dateHelpers.ts';

describe('dateHelpers', () => {
  test('parseDate i isValidDate', () => {
    assert.equal(isValidDate(parseDate('2026-12-22T10:00')), true);
    assert.equal(isValidDate(new Date('nije-datum')), false);
  });

  test('formatISODateInput formatira yyyy-mm-ddTHH:mm lokalno', () => {
    assert.equal(formatISODateInput(new Date(2026, 2, 5, 9, 7)), '2026-03-05T09:07');
    assert.equal(formatISODateInput(new Date(2026, 11, 22, 23, 59)), '2026-12-22T23:59');
  });

  test('isOverdue', () => {
    assert.equal(isOverdue('2000-01-01T00:00', false), true);
    assert.equal(isOverdue('2000-01-01T00:00', true), false);
    assert.equal(isOverdue('2999-01-01T00:00', false), false);
    assert.equal(isOverdue('', false), false);
  });

  test('isDueToday', () => {
    assert.equal(isDueToday(formatISODateInput(new Date())), true);
    assert.equal(isDueToday('2000-01-01T00:00'), false);
    assert.equal(isDueToday(''), false);
  });

  test('formatDeadlineRelative — completed i bez roka', () => {
    assert.deepEqual(formatDeadlineRelative('', true), { text: 'Completed', status: 'completed' });
    assert.deepEqual(formatDeadlineRelative('', false), { text: 'No deadline', status: 'upcoming' });
  });

  test('formatDeadlineRelative — overdue', () => {
    const threeHoursAgo = new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString();
    const res = formatDeadlineRelative(threeHoursAgo, false);
    assert.equal(res.status, 'overdue');
    assert.match(res.text, /Overdue by \d+h/);

    const threeDaysAgo = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString();
    const resDays = formatDeadlineRelative(threeDaysAgo, false);
    assert.equal(resDays.status, 'overdue');
    assert.match(resDays.text, /Overdue by \d+d/);
  });

  test('formatDeadlineRelative — uskoro (manje od 1h)', () => {
    const in20Min = new Date(Date.now() + 20 * 60 * 1000).toISOString();
    const res = formatDeadlineRelative(in20Min, false);
    assert.equal(res.status, 'today');
    assert.match(res.text, /Due in \d+m/);
  });

  test('formatDateTime prazan/nevalidan vraća prazno', () => {
    assert.equal(formatDateTime(''), '');
    assert.equal(formatDateTime('nije-datum'), '');
    assert.ok(formatDateTime('2026-12-22T10:00').length > 0);
  });
});
