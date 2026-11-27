import { useState } from 'react';
import { addPayment, deleteDebt, voidLastPayment } from '../lib/api';
import { fmtDate, money } from '../lib/money';
import { errMsg } from '../lib/supabase';
import type { Debt } from '../lib/types';
import type { GroupData } from '../lib/useGroupData';
import { MethodBadge, useUI } from './ui';

export function EntryCard({ d, data, onPay, onEdit, fresh }: { d: Debt; data: GroupData; onPay: (d: Debt) => void; onEdit: (d: Debt) => void; fresh?: boolean }) {
  const { toast, ask } = useUI();
  const [busy, setBusy] = useState(false);
  const name = (id: string) => data.members.find((m) => m.id === id)?.name ?? 'Alguém';
  const pct = d.amount_cents ? Math.min(d.isPaid ? 100 : 99, Math.floor((d.paid / d.amount_cents) * 100)) : 0;
  const showList = d.payments.length > 1 || (!d.isPaid && d.payments.length > 0) || d.payments.some((p) => p.kind === 'compensacao');

  async function run(fn: () => Promise<unknown>, ok?: string) {
    setBusy(true);
    try { await fn(); if (ok) toast(ok); await data.reload(); }
    catch (e) { toast(errMsg(e)); }
    finally { setBusy(false); }
  }

  return (
    <div className={`entry ${d.isPaid ? 'paid' : ''}`}>
      <div className="row">
        <span className="desc">{d.description}<MethodBadge method={d.pay_method} /></span>
        <span className="val">{money(d.isPaid ? d.amount_cents : d.remaining)}</span>
      </div>
      <div className="meta">
        {name(d.debtor_id)} → {name(d.creditor_id)}.{' '}
        {d.isPaid ? `Quitado em ${fmtDate(d.lastPaymentMs)}, lançado em ${fmtDate(d.created_at)}` : `Lançado em ${fmtDate(d.created_at)}`}
        {d.share_count > 1 && d.expense ? `. Parte de ${money(d.expense.total_cents)} entre ${d.share_count}` : ''}
      </div>
      {!d.isPaid && d.paid > 0 && (
        <>
          <div className="pbar" aria-hidden="true"><i style={{ width: `${pct}%` }} /></div>
          <div className="rem">{money(d.paid)} pago de {money(d.amount_cents)} ({pct}%). Falta <b>{money(d.remaining)}</b>.</div>
        </>
      )}
      {showList && (
        <ul className="plist">
          {d.payments.map((p) => (
            <li key={p.id}><span>{fmtDate(p.created_at)}{p.kind === 'compensacao' ? ', compensado' : ''}</span><b>+ {money(p.amount_cents)}</b></li>
          ))}
        </ul>
      )}
      {data.isAdmin && (
        <div className="actions">
          {d.isPaid ? (
            <>
              <button className="ghost" disabled={busy} onClick={() => run(() => voidLastPayment(d.id), 'Último pagamento desfeito.')}>Desfazer último pagamento</button>
              <button className="ghost" disabled={busy} onClick={() => onEdit(d)}>Editar</button>
            </>
          ) : (
            <>
              <button className="pay" disabled={busy} onClick={() => run(() => addPayment(d.id, d.remaining), 'Pendência quitada.')}>Quitar</button>
              <button disabled={busy} onClick={() => onPay(d)}>Pagar parte</button>
              <button className="ghost" disabled={busy} onClick={() => onEdit(d)}>Editar</button>
              {d.paid > 0 ? (
                <button className="ghost" disabled={busy} onClick={() => run(() => voidLastPayment(d.id), 'Último pagamento desfeito.')}>Desfazer último</button>
              ) : (
                <button className="ghost" disabled={busy} onClick={async () => {
                  if (await ask('Apagar este lançamento? Use só para corrigir um erro. Para registrar pagamento, use “Quitar” ou “Pagar parte”.', 'Apagar')) run(() => deleteDebt(d.id), 'Lançamento apagado.');
                }}>Apagar</button>
              )}
            </>
          )}
        </div>
      )}
      {d.isPaid && <span className={`stamp ${fresh ? 'fresh' : ''}`}>PAGO</span>}
    </div>
  );
}
