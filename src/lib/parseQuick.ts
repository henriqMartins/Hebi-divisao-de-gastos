import { norm, parseCents } from './money';
import type { Member, PayMethod } from './types';

const STOP = new Set(['com', 'e', 'para', 'pra', 'pro', 'entre', 'dividido', 'dividida', 'dividir', 'de', 'do', 'da',
  'r$', 'reais', 'real', 'todos', 'todo', 'mundo', 'galera', 'geral', 'pessoal', 'eu', 'mais', 'a', 'o', 'no', 'na',
  'pagou', 'paguei', 'quem', 'por', 'pelo', 'pela', 'pago']);
const reEsc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Tipo de pagamento. O conector antes ("em va", "no pix") sai junto, para não sobrar na descrição.
// "refeição" sozinha não vira VR: só "vr" ou "vale refeição".
const LINK = String.raw`(?:(?:em|no|na|pelo|pela|com|via)\s+)?`;
const METHOD_RES: [PayMethod, RegExp][] = [
  ['va', new RegExp(String.raw`(^|\s)${LINK}(va|vale[\s-]+alimenta[cç][aã]o)(?=\s|$)`, 'i')],
  ['vr', new RegExp(String.raw`(^|\s)${LINK}(vr|vale[\s-]+refei[cç][aã]o)(?=\s|$)`, 'i')],
  ['dinheiro', new RegExp(String.raw`(^|\s)${LINK}(dinheiro|pix|esp[eé]cie)(?=\s|$)`, 'i')],
];

export interface QuickResult { total: number | null; ids: string[]; desc: string; payer: string | null; method: PayMethod | null }

/** Interpreta frases como "pizza 90 bianca pagou com henrique", "mercado 150 todos" ou "almoço 40 vr eu e ana". */
export function parseQuick(input: string, members: Member[], meId: string | null): QuickResult {
  let method: PayMethod | null = null;
  let text = input;
  for (const [id, re] of METHOD_RES) {
    if (re.test(text)) { method ??= id; text = text.replace(re, '$1'); }
  }
  const t = norm(text);
  const m = text.match(/\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?/);
  const total = m ? parseCents(m[0]) : null;
  const first = (mb: Member) => norm(mb.name).split(/\s+/)[0];
  const hasWord = (w: string) => new RegExp(`(^|[^a-z0-9])${reEsc(w)}([^a-z0-9]|$)`).test(t);

  const all = /(^|\s)(todos|todo mundo|galera|geral|pessoal)(\s|$)/.test(t);
  const ids = all ? members.map((x) => x.id) : members.filter((x) => first(x) && hasWord(first(x))).map((x) => x.id);

  let payer = members.find((x) => first(x) && new RegExp(`${reEsc(first(x))}\\s+pagou|pago\\s+(por|pelo|pela)\\s+${reEsc(first(x))}`).test(t))?.id ?? null;
  if (!payer && meId && /(^|\s)(eu paguei|paguei)(\s|$)/.test(t)) payer = meId;
  if (meId && /(^|\s)(eu|comigo)(\s|$)/.test(t) && !ids.includes(meId) && !all) ids.push(meId);

  const nameWords = new Set(members.flatMap((x) => norm(x.name).split(/\s+/)));
  let desc = text
    .replace(m?.[0] ?? '\u0000', '')
    .split(/\s+/)
    .filter((w) => {
      const n = norm(w).replace(/[^a-z0-9$]/g, '');
      return n && !STOP.has(n) && !nameWords.has(n) && n !== 'comigo';
    })
    .join(' ')
    .trim();
  desc = desc ? desc[0].toUpperCase() + desc.slice(1) : '';
  return { total, ids, desc, payer, method };
}
