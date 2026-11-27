import { money } from './money';
import { PAY_METHODS, methodIn, type Debt, type DebtRow, type Member, type PayMethod, type Payment } from './types';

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
      pay_method: r.pay_method ?? 'dinheiro',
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
  method: PayMethod;
  ab: Debt[]; // a deve para b
  ba: Debt[]; // b deve para a
  sumAB: number;
  sumBA: number;
}

/** Pares de pessoas que devem uma para a outra ao mesmo tempo, no mesmo tipo (candidatos a compensação).
 *  VA não compensa com dinheiro: o mesmo par pode aparecer uma vez por tipo. */
export function mutualPairs(ds: Debt[], onlyFor?: string): Pair[] {
  const map = new Map<string, Pair>();
  for (const d of ds) {
    if (d.isPaid) continue;
    const [a, b] = [d.debtor_id, d.creditor_id].sort();
    const key = `${a}|${b}|${d.pay_method}`;
    const pr = map.get(key) ?? { key, a, b, method: d.pay_method, ab: [], ba: [], sumAB: 0, sumBA: 0 };
    if (d.debtor_id === a) { pr.ab.push(d); pr.sumAB += d.remaining; }
    else { pr.ba.push(d); pr.sumBA += d.remaining; }
    map.set(key, pr);
  }
  return [...map.values()].filter((p) => p.sumAB > 0 && p.sumBA > 0 && (!onlyFor || p.a === onlyFor || p.b === onlyFor));
}

/** Quanto falta pagar em cada tipo (Dinheiro, VA, VR), só os tipos com valor. */
export function remByMethod(ds: Debt[]): { method: PayMethod; cents: number }[] {
  return PAY_METHODS
    .map(({ id }) => ({ method: id, cents: sumRem(ds.filter((d) => d.pay_method === id)) }))
    .filter((x) => x.cents > 0);
}

/** "R$ 80,00 em VA · R$ 40,00 em dinheiro". Vazio quando há um tipo só (nada a separar). */
export function methodSplitNote(ds: Debt[]): string | undefined {
  const parts = remByMethod(ds);
  return parts.length > 1 ? parts.map((p) => `${money(p.cents)} ${methodIn(p.method)}`).join(' · ') : undefined;
}

export function colorMap(members: Member[]): Map<string, string> {
  const sorted = [...members].sort((a, b) => a.created_at.localeCompare(b.created_at));
  return new Map(sorted.map((m, i) => [m.id, PALETTE[i % PALETTE.length]]));
}
