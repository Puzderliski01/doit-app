import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  MESECI,
  currentMonthKey,
  defaultReportMonth,
  expenseMonths,
  monthKeyOf,
  monthLabel,
  monthlyExpenseReport,
  reportMonths,
} from '../src/house/report.ts';
import type { HouseExpense, HouseSettlement, HouseState } from '../src/house/types.ts';

function baseState(over: Partial<HouseState> = {}): HouseState {
  return {
    house: { name: 'Test kuća', inviteCode: 'ABC123' },
    members: [
      { id: 'ana', name: 'Ana', emoji: '🦩', role: 'host' },
      { id: 'marko', name: 'Marko', emoji: '🐻', role: 'member' },
      { id: 'jelena', name: 'Jelena', emoji: '🐱', role: 'member' },
    ],
    currentUserId: 'marko',
    tasks: [],
    shifts: [],
    availability: [],
    list: [],
    shoppingTurnMemberId: 'marko',
    inShoppingBy: null,
    inShoppingAt: null,
    expenses: [],
    settlements: [],
    ...over,
  };
}

function expense(over: Partial<HouseExpense> = {}): HouseExpense {
  return {
    id: 'e1',
    description: 'Struja',
    amount: 3000,
    paidBy: 'ana',
    createdAt: '2026-12-10',
    ...over,
  };
}

function settlement(over: Partial<HouseSettlement> = {}): HouseSettlement {
  return {
    id: 's1',
    fromId: 'marko',
    toId: 'ana',
    amount: 1000,
    createdAt: '2026-12-15',
    ...over,
  };
}

describe('house/report — meseci i labele', () => {
  test('monthKeyOf izvlači yyyy-mm, neispravan unos daje prazno', () => {
    assert.equal(monthKeyOf('2026-12-27'), '2026-12');
    assert.equal(monthKeyOf('2026-01-01'), '2026-01');
    assert.equal(monthKeyOf('nije-datum'), '');
    assert.equal(monthKeyOf(''), '');
  });

  test('currentMonthKey i monthLabel', () => {
    assert.equal(currentMonthKey(new Date(2026, 11, 27)), '2026-12');
    assert.equal(currentMonthKey(new Date(2026, 0, 5)), '2026-01');
    assert.equal(monthLabel('2026-12'), 'decembar 2026.');
    assert.equal(monthLabel('2026-01'), 'januar 2026.');
    assert.equal(MESECI.length, 12);
    assert.equal(monthLabel('2026-99'), '2026-99');
  });

  test('expenseMonths vraća jedinstvene mesece od najnovijeg', () => {
    const s = baseState({
      expenses: [
        expense({ id: 'a', createdAt: '2026-11-03' }),
        expense({ id: 'b', createdAt: '2026-12-01' }),
        expense({ id: 'c', createdAt: '2026-12-20' }),
        expense({ id: 'd', createdAt: '2026-10-15' }),
      ],
    });
    assert.deepEqual(expenseMonths(s), ['2026-12', '2026-11', '2026-10']);
  });

  test('reportMonths uključuje tekući mesec; defaultReportMonth bira pametno', () => {
    const now = new Date(2026, 11, 27); // 2026-12
    const empty = baseState();
    assert.deepEqual(reportMonths(empty, now), ['2026-12']);
    assert.equal(defaultReportMonth(empty, now), '2026-12');

    const old = baseState({
      expenses: [expense({ createdAt: '2026-11-05' }), expense({ id: 'e2', createdAt: '2026-10-05' })],
    });
    assert.deepEqual(reportMonths(old, now), ['2026-12', '2026-11', '2026-10']);
    assert.equal(defaultReportMonth(old, now), '2026-11');

    const withCurrent = baseState({
      expenses: [expense({ createdAt: '2026-11-05' }), expense({ id: 'e2', createdAt: '2026-12-02' })],
    });
    assert.equal(defaultReportMonth(withCurrent, now), '2026-12');
  });
});

describe('house/report — mesečni izveštaj troškova', () => {
  test('filtrira po mesecu, sabira ukupno i računa ko je koliko platio', () => {
    const s = baseState({
      expenses: [
        expense({ id: 'e1', description: 'Struja', amount: 3000, paidBy: 'ana', createdAt: '2026-12-10' }),
        expense({ id: 'e2', description: 'Internet', amount: 2400, paidBy: 'marko', createdAt: '2026-12-05' }),
        expense({ id: 'e3', description: 'Novembar', amount: 9999, paidBy: 'jelena', createdAt: '2026-11-28' }),
      ],
    });
    const r = monthlyExpenseReport(s, '2026-12');
    assert.equal(r.monthKey, '2026-12');
    assert.equal(r.label, 'decembar 2026.');
    assert.equal(r.total, 5400);
    assert.equal(r.expenses.length, 2);
    // sortirano hronološki
    assert.deepEqual(r.expenses.map((e) => e.id), ['e2', 'e1']);

    const byId = new Map(r.rows.map((row) => [row.memberId, row]));
    // 3000/3 = 1000, 2400/3 = 800 → deo svakog: 1800
    assert.equal(byId.get('ana')!.paid, 3000);
    assert.equal(byId.get('ana')!.share, 1800);
    assert.equal(byId.get('ana')!.balance, 1200);
    assert.equal(byId.get('marko')!.paid, 2400);
    assert.equal(byId.get('marko')!.share, 1800);
    assert.equal(byId.get('marko')!.balance, 600);
    assert.equal(byId.get('jelena')!.paid, 0);
    assert.equal(byId.get('jelena')!.share, 1800);
    assert.equal(byId.get('jelena')!.balance, -1800);
  });

  test('zaokruživanje: 100/3 → platio 100, deo 34, ostali po 33; zbir salda 0', () => {
    const s = baseState({ expenses: [expense({ amount: 100, paidBy: 'ana' })] });
    const r = monthlyExpenseReport(s, '2026-12');
    const byId = new Map(r.rows.map((row) => [row.memberId, row]));
    assert.equal(byId.get('ana')!.share, 34);
    assert.equal(byId.get('ana')!.balance, 66);
    assert.equal(byId.get('marko')!.share, 33);
    assert.equal(byId.get('marko')!.balance, -33);
    assert.equal(byId.get('jelena')!.share, 33);
    assert.equal(byId.get('jelena')!.balance, -33);
    assert.equal(r.rows.reduce((a, row) => a + row.balance, 0), 0);
    assert.equal(r.rows.reduce((a, row) => a + row.share, 0), r.total);
  });

  test('kuća sa jednim članom: deo = pun iznos, saldo 0', () => {
    const s = baseState({
      members: [{ id: 'ana', name: 'Ana', emoji: '🦩', role: 'host' }],
      expenses: [expense({ amount: 1500, paidBy: 'ana' })],
    });
    const r = monthlyExpenseReport(s, '2026-12');
    assert.equal(r.rows.length, 1);
    assert.equal(r.rows[0].paid, 1500);
    assert.equal(r.rows[0].share, 1500);
    assert.equal(r.rows[0].balance, 0);
  });

  test('mesec bez troškova: nule za sve članove', () => {
    const s = baseState({ expenses: [expense({ createdAt: '2026-11-10' })] });
    const r = monthlyExpenseReport(s, '2026-12');
    assert.equal(r.total, 0);
    assert.equal(r.expenses.length, 0);
    assert.equal(r.rows.length, 3);
    assert.ok(r.rows.every((row) => row.paid === 0 && row.share === 0 && row.balance === 0));
  });

  test('raskusuravanja se filtriraju po mesecu i sabiraju odvojeno', () => {
    const s = baseState({
      expenses: [expense({ createdAt: '2026-12-10' })],
      settlements: [
        settlement({ id: 's1', amount: 1000, createdAt: '2026-12-15' }),
        settlement({ id: 's2', amount: 500, createdAt: '2026-12-20' }),
        settlement({ id: 's3', amount: 700, createdAt: '2026-11-30' }),
      ],
    });
    const r = monthlyExpenseReport(s, '2026-12');
    assert.equal(r.settlements.length, 2);
    assert.deepEqual(r.settlements.map((st) => st.id), ['s1', 's2']);
    assert.equal(r.settlementTotal, 1500);
    // saldo ostaje po troškovima (raskusuravanja su odvojena sekcija)
    const ana = r.rows.find((row) => row.memberId === 'ana')!;
    assert.equal(ana.balance, 2000);
  });
});
