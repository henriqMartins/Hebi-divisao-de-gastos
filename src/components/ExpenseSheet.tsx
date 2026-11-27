import { useEffect, useMemo, useState } from 'react';
import { createExpense } from '../lib/api';
import { centsToInput, money, norm, parseCents, splitCents } from '../lib/money';
import { parseQuick } from '../lib/parseQuick';
import { errMsg } from '../lib/supabase';
import type { GroupData } from '../lib/useGroupData';
import { PAY_METHODS, isPayMethod, methodIn, methodLabel, type PayMethod } from '../lib/types';
import { load, store } from '../lib/useHash';
import { Avatar, Sheet, useUI } from './ui';

interface Recent { description: string; total: number; payer: string; ids: string[]; method: PayMethod }

export function ExpenseSheet({ open, onClose, data }: { open: boolean; onClose: () => void; data: GroupData }) {
  const { toast } = useUI();
  const members = useMemo(() => [...data.members].sort((a, b) => a.created_at.localeCompare(b.created_at)), [data.members]);
  const gid = data.group!.id;
  const [quick, setQuick] = useState('');
  const [desc, setDesc] = useState('');
  const [total, setTotal] = useState('');
  const [payer, setPayer] = useState<string>('');
  const [sel, setSel] = useState<string[]>([]);
  const [method, setMethod] = useState<PayMethod>('dinheiro');
  const [busy, setBusy] = useState(false);

  // Ao abrir: lembra o último "quem pagou", o último grupo de divisão e o último tipo usados neste aparelho.
  useEffect(() => {
    if (!open) return;
    const valid = (id: string) => members.some((m) => m.id === id);
    const lastPayer = load<string>(`hebi:${gid}:payer`);
    const lastSel = (load<string[]>(`hebi:${gid}:sel`) ?? []).filter(valid);
    const lastMethod = load<string>(`hebi:${gid}:method`);
    setQuick(''); setDesc(''); setTotal('');
    setMethod(isPayMethod(lastMethod) ? lastMethod : 'dinheiro');
    setPayer(lastPayer && valid(lastPayer) ? lastPayer : data.me?.id ?? members[0]?.id ?? '');
    setSel(lastSel.length ? lastSel : members.map((m) => m.id));
  }, [open, gid, members, data.me]);

  // Gastos recentes para repetir com um toque.
  const recent = useMemo<Recent[]>(() => {
    const byExp = new Map<string, Recent>();
    for (const d of [...data.debts].sort((a, b) => b.createdMs - a.createdMs)) {
      if (!d.expense) continue;
      const r = byExp.get(d.expense_id) ?? { description: d.description, total: d.expense.total_cents, payer: d.expense.payer_id, ids: [], method: d.pay_method };
      r.ids.push(d.debtor_id);
      if (d.share_count > r.ids.length && !r.ids.includes(r.payer)) r.ids.push(r.payer);
      byExp.set(d.expense_id, r);
    }
    const out: Recent[] = [];
    for (const r of byExp.values()) if (!out.some((o) => norm(o.description) === norm(r.description))) out.push(r);
    return out.slice(0, 6);
  }, [data.debts]);

  const cents = parseCents(total);
  const debtors = sel.filter((id) => id !== payer);
  const name = (id: string) => members.find((m) => m.id === id)?.name ?? '';
  const ordered = members.map((m) => m.id).filter((id) => sel.includes(id));

  let split: React.ReactNode;
  if (!payer) split = 'Escolha quem pagou.';
  else if (!sel.length) split = 'Escolha pelo menos uma pessoa.';
  else if (!debtors.length) split = `${name(payer)} não pode ser a única pessoa na divisão: ninguém ficaria devendo.`;
  else if (!cents) split = 'Informe o valor para ver a divisão.';
  else {
    const part = splitCents(cents, sel.length)[sel.length - 1];
    const names = debtors.map(name);
    const list = names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]}`;
    split = <><b>{money(part)}</b> por pessoa. {list} {debtors.length === 1 ? 'fica devendo' : 'ficam devendo'} a {name(payer)}{method !== 'dinheiro' && <>, a pagar <b>{methodIn(method)}</b></>}.{sel.includes(payer) ? ` A parte de ${name(payer)} não vira dívida.` : ''}</>;
  }

  function onQuick(text: string) {
    setQuick(text);
    const r = parseQuick(text, members, data.me?.id ?? null);
    if (r.desc) setDesc(r.desc);
    if (r.total) setTotal(centsToInput(r.total));
    if (r.payer) setPayer(r.payer);
    if (r.ids.length) setSel(r.ids);
    if (r.method) setMethod(r.method);
  }

  const toggle = (id: string) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const allOn = members.length > 0 && members.every((m) => sel.includes(m.id));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!desc.trim() || !cents || !payer || !debtors.length) return;
    setBusy(true);
    try {
      await createExpense(gid, desc.trim(), cents, payer, ordered, method);
      store(`hebi:${gid}:payer`, payer);
      store(`hebi:${gid}:sel`, ordered);
      store(`hebi:${gid}:method`, method);
      toast('Gasto lançado.');
      await data.reload();
      onClose();
    } catch (err) { toast(errMsg(err)); }
    finally { setBusy(false); }
  }

  return (
    <Sheet open={open} onClose={onClose} title="Novo gasto">
      <form onSubmit={submit}>
        <div className="quick">
          <label className="f" htmlFor="fQuick" style={{ marginTop: 0 }}>Escreva do seu jeito</label>
          <input id="fQuick" className="t" autoComplete="off" placeholder="pizza 90 bianca pagou" value={quick} onChange={(e) => onQuick(e.target.value)} />
          <p>Valor, descrição, quem pagou, pessoas e tipo (va, vr, pix) são preenchidos sozinhos. “todos” divide com todo mundo.</p>
        </div>
        {recent.length > 0 && (
          <>
            <label className="f">Repetir um gasto recente</label>
            <div className="recent">
              {recent.map((r, i) => (
                <button type="button" key={i} onClick={() => {
                  setDesc(r.description); setTotal(centsToInput(r.total));
                  if (members.some((m) => m.id === r.payer)) setPayer(r.payer);
                  setSel(r.ids.filter((id) => members.some((m) => m.id === id)));
                  setMethod(r.method);
                }}>{r.description} · {money(r.total)}{r.method !== 'dinheiro' ? ` · ${methodLabel(r.method)}` : ''}</button>
              ))}
            </div>
          </>
        )}
        <label className="f" htmlFor="fDesc">Descrição</label>
        <input id="fDesc" className="t" maxLength={80} required value={desc} onChange={(e) => setDesc(e.target.value)} />
        <label className="f" htmlFor="fTotal">Valor total (R$)</label>
        <input id="fTotal" className="t" inputMode="decimal" placeholder="0,00" required value={total} onChange={(e) => setTotal(e.target.value)} />

        <label className="f">Como vai ser pago de volta</label>
        <div className="seg form" role="group" aria-label="Tipo de pagamento">
          {PAY_METHODS.map((m) => (
            <button type="button" key={m.id} aria-pressed={method === m.id} onClick={() => setMethod(m.id)}>{m.label}</button>
          ))}
        </div>

        <label className="f">Quem pagou</label>
        <div className="chips" role="radiogroup" aria-label="Quem pagou">
          {members.map((m) => (
            <label className="chip" key={m.id}>
              <input type="radio" name="payer" checked={payer === m.id} onChange={() => setPayer(m.id)} />
              <Avatar name={m.name} color={data.colors.get(m.id)} size="sm" />{m.name}
            </label>
          ))}
        </div>

        <label className="f">Dividir entre</label>
        <div className="chips">
          <label className="chip all">
            <input type="checkbox" checked={allOn} onChange={(e) => setSel(e.target.checked ? members.map((m) => m.id) : [])} />Todos
          </label>
          {members.map((m) => (
            <label className="chip" key={m.id}>
              <input type="checkbox" checked={sel.includes(m.id)} onChange={() => toggle(m.id)} />
              <Avatar name={m.name} color={data.colors.get(m.id)} size="sm" />{m.name}
            </label>
          ))}
        </div>
        <p className="splitline">{split}</p>

        <div className="dlg-actions">
          <button type="button" className="ghost" onClick={onClose}>Cancelar</button>
          <button type="submit" className="primary" disabled={busy || !desc.trim() || !cents || !payer || !debtors.length}>Lançar gasto</button>
        </div>
      </form>
    </Sheet>
  );
}
