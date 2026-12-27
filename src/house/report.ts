/**
 * DoIT — House modul: mesečni izveštaj troškova (čista logika, bez React-a).
 *
 * "Ko je koliko platio" za izabrani mesec + deo svakog člana i razlika
 * (potražuje / duguje). Podela je ista kao u `pairwiseDebts` (store.tsx):
 * svaki trošak se deli jednako na broj članova, zaokruženo na ceo dinar;
 * ostatak zaokruživanja nosi onaj koji je platio (tako je zbir delova = iznos).
 */
import type { HouseExpense, HouseSettlement, HouseState } from './types';

export const MESECI = [
  'januar',
  'februar',
  'mart',
  'april',
  'maj',
  'jun',
  'jul',
  'avgust',
  'septembar',
  'oktobar',
  'novembar',
  'decembar',
] as const;

/** "2026-12-27" → "2026-12" (prazan string za neispravan unos) */
export function monthKeyOf(date: string): string {
  const m = /^(\d{4})-(\d{2})/.exec(date);
  return m ? `${m[1]}-${m[2]}` : '';
}

export function currentMonthKey(now: Date = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

/** "2026-12" → "decembar 2026." */
export function monthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m || m < 1 || m > 12) return monthKey;
  return `${MESECI[m - 1]} ${y}.`;
}

export interface MemberExpenseRow {
  memberId: string;
  name: string;
  emoji: string;
  /** koliko je ukupno platio u mesecu */
  paid: number;
  /** njegov deo troškova (neto: iznos - ono što mu drugi duguju po računima) */
  share: number;
  /** paid - share: > 0 potražuje, < 0 duguje */
  balance: number;
}

export interface MonthlyExpenseReport {
  monthKey: string;
  label: string;
  expenses: HouseExpense[];
  settlements: HouseSettlement[];
  total: number;
  settlementTotal: number;
  memberCount: number;
  rows: MemberExpenseRow[];
}

/** Meseci u kojima postoje troškovi, od najnovijeg ka najstarijem. */
export function expenseMonths(s: HouseState): string[] {
  const set = new Set<string>();
  for (const e of s.expenses) {
    const mk = monthKeyOf(e.createdAt);
    if (mk) set.add(mk);
  }
  return [...set].sort().reverse();
}

/** Opcije za izbor meseca u izveštaju: tekući mesec + svi meseci sa troškovima. */
export function reportMonths(s: HouseState, now: Date = new Date()): string[] {
  const set = new Set<string>([currentMonthKey(now), ...expenseMonths(s)]);
  return [...set].sort().reverse();
}

/** Podrazumevani mesec: tekući ako ima troškova, inače najnoviji sa troškovima. */
export function defaultReportMonth(s: HouseState, now: Date = new Date()): string {
  const cur = currentMonthKey(now);
  const months = expenseMonths(s);
  if (months.length === 0 || months.includes(cur)) return cur;
  return months[0];
}

export function monthlyExpenseReport(s: HouseState, monthKey: string): MonthlyExpenseReport {
  const expenses = s.expenses
    .filter((e) => monthKeyOf(e.createdAt) === monthKey)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const settlements = s.settlements
    .filter((st) => monthKeyOf(st.createdAt) === monthKey)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  const n = s.members.length;
  const paid = new Map<string, number>();
  const share = new Map<string, number>();
  for (const m of s.members) {
    paid.set(m.id, 0);
    share.set(m.id, 0);
  }

  let total = 0;
  for (const e of expenses) {
    total += e.amount;
    if (paid.has(e.paidBy)) paid.set(e.paidBy, (paid.get(e.paidBy) ?? 0) + e.amount);
    if (n === 0) continue;
    const perHead = Math.round(e.amount / n);
    const payerPart = e.amount - perHead * (n - 1);
    for (const m of s.members) {
      const part = m.id === e.paidBy ? payerPart : perHead;
      share.set(m.id, (share.get(m.id) ?? 0) + part);
    }
  }

  const rows: MemberExpenseRow[] = s.members.map((m) => {
    const p = paid.get(m.id) ?? 0;
    const sh = share.get(m.id) ?? 0;
    return {
      memberId: m.id,
      name: m.name,
      emoji: m.emoji,
      paid: p,
      share: sh,
      balance: p - sh,
    };
  });

  return {
    monthKey,
    label: monthLabel(monthKey),
    expenses,
    settlements,
    total,
    settlementTotal: settlements.reduce((a, st) => a + st.amount, 0),
    memberCount: n,
    rows,
  };
}
