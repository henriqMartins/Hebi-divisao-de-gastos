import { useState } from 'react';
import { settlePair } from '../lib/api';
import type { Pair } from '../lib/ledger';
import { money } from '../lib/money';
import { errMsg } from '../lib/supabase';
import type { GroupData } from '../lib/useGroupData';
import { Avatar, useUI } from './ui';

export function NettingCard({ pair, data }: { pair: Pair; data: GroupData }) {
  const { toast, ask } = useUI();
  const [busy, setBusy] = useState(false);
  const name = (id: string) => data.members.find((m) => m.id === id)?.name ?? 'Alguém';
  const { a, b, sumAB, sumBA } = pair;
  const mn = Math.min(sumAB, sumBA);
  const diff = Math.abs(sumAB - sumBA);
  const big = sumAB >= sumBA ? a : b;
  const small = big === a ? b : a;

  async function settle(mode: 'comp' | 'full') {
    if (mode === 'full' && diff > 0 &&
      !(await ask(`${name(big)} enviou ${money(diff)} para ${name(small)}? Todas as pendências entre os dois serão quitadas.`, 'Quitar e zerar'))) return;
    setBusy(true);
    try {
      await settlePair(data.group!.id, a, b, mode);
      toast(mode === 'full' ? 'Pendências quitadas.' : 'Valores compensados.');
      await data.reload();
    } catch (e) { toast(errMsg(e)); }
    finally { setBusy(false); }
  }

  return (
    <section className="net">
      <div className="netav">
        <Avatar name={name(a)} color={data.colors.get(a)} size="sm" /><span aria-hidden="true">⇄</span>
        <Avatar name={name(b)} color={data.colors.get(b)} size="sm" />
      </div>
      <div className="netrows"><span>{name(a)} deve {money(sumAB)}</span><span>{name(b)} deve {money(sumBA)}</span></div>
      <p>
        {diff === 0
          ? `${name(a)} e ${name(b)} devem ${money(mn)} um ao outro. As dívidas se anulam e dá para zerar as duas sem ninguém enviar dinheiro.`
          : <><b>{name(big)}</b> deve <b>{money(diff)}</b> acima da dívida com {name(small)} e pode enviar só esse valor para quitar.</>}
      </p>
      {data.isAdmin && (
        <div className="actions">
          <button className="pay" disabled={busy} onClick={() => settle('full')}>{diff === 0 ? 'Zerar as duas' : 'Quitar e zerar ambas'}</button>
          {diff > 0 && <button className="ghost" disabled={busy} onClick={() => settle('comp')}>Só compensar {money(mn)}</button>}
        </div>
      )}
    </section>
  );
}
