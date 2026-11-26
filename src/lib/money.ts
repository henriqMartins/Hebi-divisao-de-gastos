const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

/** Centavos → "R$ 12,50". Trabalhar em centavos (inteiros) evita erros de arredondamento. */
export const money = (cents: number) => brl.format((cents || 0) / 100);

export const moneyShort = (cents: number) => money(cents).replace(/,00$/, '');

/** "12,50", "R$ 1.200,30", "12.5" → centavos. Retorna null se inválido. */
export function parseCents(input: string): number | null {
  const s = String(input).trim().replace(/\s|R\$/gi, '');
  if (!s) return null;
  const n = Number(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : null;
}

export const centsToInput = (cents: number) => (cents / 100).toFixed(2).replace('.', ',');

/** Divide igualmente; os centavos que sobram vão para os primeiros. Mesma regra do banco. */
export function splitCents(total: number, n: number): number[] {
  const base = Math.floor(total / n);
  const rest = total - base * n;
  return Array.from({ length: n }, (_, i) => base + (i < rest ? 1 : 0));
}

export const fmtDate = (iso: string | number | null | undefined) =>
  iso ? new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' }) : '';

export const norm = (s: string) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
