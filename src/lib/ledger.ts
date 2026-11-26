import type { Debt, DebtRow, Member, Payment } from './types';

export const PALETTE = ['#E0703A', '#2F8F7E', '#6A5FD0', '#D1477C', '#2C83C6', '#C59A1C', '#6E9B2E', '#A055B8', '#C4473D', '#3B9BB0'];

export function enrichDebts(rows: DebtRow[], payments: Payment[]): Debt[] {
  const byDebt = new Map<string, Payment[]>();
  for (const p of payments) {
    if (p.voided_at) continue;
    const list = byDebt.get(p.debt_id) ?? [];
    list.push(p);
    byDebt.set(p.debt_id, list);
  }
  return rows.map((r) => {
    const pays = (byDebt.get(r.id) ?? []).sort((a, b) => a.created_at.localeCompare(b.created_at));
    const paid = Math.min(r.amount_cents, pays.reduce((t, p) => t + p.amount_cents, 0));
    const remaining = Math.max(r.amount_cents - paid, 0);
    return {
      ...r,
      description: r.expense?.description ?? 'Gasto',
      payments: pays,
      paid,
      remaining,
      isPaid: remaining === 0,
      createdMs: Date.parse(r.created_at),
      lastPaymentMs: pays.length ? Date.parse(pays[pays.length - 1].created_at) : 0,
    };
  });
}

export const sumRem = (ds: Debt[]) => ds.reduce((t, d) => t + d.remaining, 0);
export const sumPaid = (ds: Debt[]) => ds.reduce((t, d) => t + d.paid, 0);
export const owesOpen = (ds: Debt[], id: string) => ds.filter((d) => d.debtor_id === id && !d.isPaid);
export const owedOpen = (ds: Debt[], id: string) => ds.filter((d) => d.creditor_id === id && !d.isPaid);
export const allOwes = (ds: Debt[], id: string) => ds.filter((d) => d.debtor_id === id);

/** % pago considerando só as pendências ainda abertas. Nunca mostra 100% com algo pendente. */
export function openPct(ds: Debt[], id: string): number | null {
  const open = owesOpen(ds, id);
  const total = open.reduce((t, d) => t + d.amount_cents, 0);
  return total ? Math.min(99, Math.floor((sumPaid(open) / total) * 100)) : null;
}

export interface Pair {
  key: string;
  a: string;
  b: string;
  ab: Debt[]; // a deve para b
  ba: Debt[]; // b deve para a
  sumAB: number;
  sumBA: number;
}

/** Pares de pessoas que devem uma para a outra ao mesmo tempo (candidatos a compensação). */
export function mutualPairs(ds: Debt[], onlyFor?: string): Pair[] {
  const map = new Map<string, Pair>();
  for (const d of ds) {
    if (d.isPaid) continue;
    const [a, b] = [d.debtor_id, d.creditor_id].sort();
    const key = `${a}|${b}`;
    const pr = map.get(key) ?? { key, a, b, ab: [], ba: [], sumAB: 0, sumBA: 0 };
    if (d.debtor_id === a) { pr.ab.push(d); pr.sumAB += d.remaining; }
    else { pr.ba.push(d); pr.sumBA += d.remaining; }
    map.set(key, pr);
  }
  return [...map.values()].filter((p) => p.sumAB > 0 && p.sumBA > 0 && (!onlyFor || p.a === onlyFor || p.b === onlyFor));
}

export function colorMap(members: Member[]): Map<string, string> {
  const sorted = [...members].sort((a, b) => a.created_at.localeCompare(b.created_at));
  return new Map(sorted.map((m, i) => [m.id, PALETTE[i % PALETTE.length]]));
}
