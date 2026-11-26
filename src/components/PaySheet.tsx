import { useEffect, useState } from 'react';
import { addPayment } from '../lib/api';
import { money, parseCents } from '../lib/money';
import { errMsg } from '../lib/supabase';
import type { Debt } from '../lib/types';
import { Sheet, useUI } from './ui';

export function PaySheet({ debt, onClose, onDone }: { debt: Debt | null; onClose: () => void; onDone: () => void }) {
  const { toast } = useUI();
  const [pct, setPct] = useState<number | null>(50);
  const [unit, setUnit] = useState<'brl' | 'pct'>('brl');
  const [val, setVal] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (debt) { setPct(50); setUnit('brl'); setVal(''); } }, [debt]);

  const rem = debt?.remaining ?? 0;
  // A porcentagem é sobre o que FALTA, não sobre o total original.
  let cents = 0;
  if (pct) cents = Math.round((rem * pct) / 100);
  else if (val.trim()) {
    if (unit === 'pct') { const n = Number(val.replace(',', '.')); cents = Number.isFinite(n) && n > 0 ? Math.round((rem * Math.min(n, 100)) / 100) : 0; }
    else cents = Math.min(parseCents(val) ?? 0, rem);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!debt || !cents) return;
    setBusy(true);
    try { await addPayment(debt.id, cents); toast(cents >= rem ? 'Pendência quitada.' : 'Pagamento registrado.'); onDone(); onClose(); }
    catch (err) { toast(errMsg(err)); }
    finally { setBusy(false); }
  }

  return (
    <Sheet open={!!debt} onClose={onClose} title="Registrar pagamento">
      {debt && (
        <form onSubmit={submit}>
          <p className="sub">{debt.description}: falta {money(rem)} de {money(debt.amount_cents)}.</p>
          <label className="f">Quanto do que falta</label>
          <div className="pctrow">
            {[25, 50, 75, 100].map((p) => (
              <button type="button" key={p} aria-pressed={pct === p} onClick={() => { setPct(p); setVal(''); }}>{p === 100 ? 'Tudo' : `${p}%`}</button>
            ))}
          </div>
          <label className="f" htmlFor="payVal">Ou outro valor</label>
          <div className="unit">
            <input id="payVal" className="t" inputMode="decimal" placeholder={unit === 'pct' ? 'Ex.: 30' : '0,00'} value={val}
              onChange={(e) => { setVal(e.target.value); setPct(null); }} />
            <div className="seg" role="group" aria-label="Unidade">
              <button type="button" aria-pressed={unit === 'brl'} onClick={() => setUnit('brl')}>R$</button>
              <button type="button" aria-pressed={unit === 'pct'} onClick={() => setUnit('pct')}>%</button>
            </div>
          </div>
          <div className="paysum">
            {cents ? (
              <><b>{money(cents)}</b>{cents >= rem ? 'Quita esta pendência.' : `Depois disso, falta ${money(rem - cents)} (${Math.floor(((debt.paid + cents) / debt.amount_cents) * 100)}% do total pago).`}</>
            ) : 'Escolha uma porcentagem ou digite um valor.'}
          </div>
          <div className="dlg-actions">
            <button type="button" className="ghost" onClick={onClose}>Cancelar</button>
            <button type="submit" className="primary" disabled={!cents || busy}>Registrar</button>
          </div>
        </form>
      )}
    </Sheet>
  );
}
