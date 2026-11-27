import { useEffect, useMemo, useState } from 'react';
import { updateExpense } from '../lib/api';
import { centsToInput, money, parseCents } from '../lib/money';
import { errMsg } from '../lib/supabase';
import { PAY_METHODS, methodIn, type Debt, type PayMethod } from '../lib/types';
import type { GroupData } from '../lib/useGroupData';
import { Sheet, useUI } from './ui';

/**
 * Edita o gasto de onde a pendência veio: descrição, valor total e tipo.
 * Vale para todas as pendências do mesmo gasto. As regras são as mesmas do banco (update_expense);
 * aqui elas só aparecem antes, para o botão não deixar salvar o que o banco recusaria.
 */
export function EditExpenseSheet({ debt, onClose, data }: { debt: Debt | null; onClose: () => void; data: GroupData }) {
  const { toast } = useUI();
  const [desc, setDesc] = useState('');
  const [total, setTotal] = useState('');
  const [method, setMethod] = useState<PayMethod>('dinheiro');
  const [busy, setBusy] = useState(false);

  const oldTotal = debt?.expense?.total_cents ?? debt?.amount_cents ?? 0;
  useEffect(() => {
    if (!debt) return;
    setDesc(debt.description);
    setTotal(centsToInput(oldTotal));
    setMethod(debt.pay_method);
  }, [debt, oldTotal]);

  // Pendências do mesmo gasto, na mesma ordem do banco (created_at, id), para os centavos caírem igual.
  const siblings = useMemo(
    () => (debt ? data.debts.filter((d) => d.expense_id === debt.expense_id)
      .sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id)) : []),
    [debt, data.debts],
  );
  const name = (id: string) => data.members.find((m) => m.id === id)?.name ?? 'Alguém';

  const n = debt?.share_count ?? 1;
  const cents = parseCents(total);
  const totalChanged = !!cents && cents !== oldTotal;
  const base = cents ? Math.floor(cents / n) : 0;
  const rest = cents ? cents - base * n : 0;
  const newAmounts = siblings.map((s, i) => (totalChanged ? base + (i < rest ? 1 : 0) : s.amount_cents));
  const tooSmall = totalChanged && !!cents && cents < n;
  const underPaid = siblings.find((s, i) => newAmounts[i] < s.paid);
  const reopens = totalChanged && siblings.some((s, i) => s.isPaid && newAmounts[i] > s.amount_cents);
  const methodLocked = siblings.some((s) => s.payments.some((p) => p.kind === 'compensacao'));

  const changed = !!debt && (desc.trim() !== debt.description || totalChanged || method !== debt.pay_method);
  const valid = !!desc.trim() && !!cents && !tooSmall && !underPaid;

  let info: React.ReactNode;
  if (!cents) info = 'Informe o valor.';
  else if (tooSmall) info = `O valor precisa ser de pelo menos 1 centavo por pessoa (${n} pessoas).`;
  else if (underPaid) info = <>{name(underPaid.debtor_id)} já pagou <b>{money(underPaid.paid)}</b>. A parte dessa pessoa não pode ficar menor que isso.</>;
  else if (totalChanged) {
    info = <>
      Passa a ser <b>{money(splitPart(cents, n))}</b> por pessoa (antes {money(splitPart(oldTotal, n))}).
      {reopens ? ' O que já estava quitado volta a ter saldo em aberto.' : ''}
    </>;
  } else info = `${money(splitPart(cents, n))} por pessoa, ${methodIn(method)}.`;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!debt || !cents || !valid || !changed) return;
    setBusy(true);
    try {
      await updateExpense(debt.expense_id, desc.trim(), cents, method);
      toast('Lançamento atualizado.');
      await data.reload();
      onClose();
    } catch (err) { toast(errMsg(err)); }
    finally { setBusy(false); }
  }

  return (
    <Sheet open={!!debt} onClose={onClose} title="Editar lançamento">
      {debt && (
        <form onSubmit={submit}>
          {siblings.length > 1 && (
            <p className="sub">A mudança vale para as {siblings.length} pendências deste gasto ({siblings.map((s) => name(s.debtor_id)).join(', ')}).</p>
          )}
          <label className="f" htmlFor="eDesc">Descrição</label>
          <input id="eDesc" className="t" maxLength={80} required value={desc} onChange={(e) => setDesc(e.target.value)} />
          <label className="f" htmlFor="eTotal">Valor total (R$)</label>
          <input id="eTotal" className="t" inputMode="decimal" placeholder="0,00" required value={total} onChange={(e) => setTotal(e.target.value)} />

          <label className="f">Como vai ser pago de volta</label>
          <div className="seg form" role="group" aria-label="Tipo de pagamento">
            {PAY_METHODS.map((m) => (
              <button type="button" key={m.id} aria-pressed={method === m.id} disabled={methodLocked && m.id !== debt.pay_method}
                onClick={() => setMethod(m.id)}>{m.label}</button>
            ))}
          </div>
          {methodLocked && <p className="splitline">Este lançamento já entrou numa compensação, então o tipo não pode mudar.</p>}
          <p className="splitline">{info}</p>

          <div className="dlg-actions">
            <button type="button" className="ghost" onClick={onClose}>Cancelar</button>
            <button type="submit" className="primary" disabled={busy || !valid || !changed}>Salvar</button>
          </div>
        </form>
      )}
    </Sheet>
  );
}

/** Parte "normal" de cada pessoa (sem o centavo extra da sobra). */
const splitPart = (total: number, n: number) => Math.floor(total / n);
