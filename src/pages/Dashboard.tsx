import { useState, type ReactNode } from 'react';
import { allOwes, owesOpen, sumRem } from '../lib/ledger';
import { money, moneyShort } from '../lib/money';
import type { GroupData } from '../lib/useGroupData';

type Mode = 'open' | 'paid' | 'all';

export function Dashboard({ data, bar }: { data: GroupData; bar?: ReactNode }) {
  const [mode, setMode] = useState<Mode>('open');
  const val = (d: GroupData['debts'][number]) => (mode === 'open' ? d.remaining : mode === 'paid' ? d.paid : d.amount_cents);
  const rows = data.members
    .map((m) => ({ m, v: allOwes(data.debts, m.id).reduce((t, d) => t + val(d), 0) }))
    .filter((x) => x.v > 0)
    .sort((a, b) => b.v - a.v);
  const total = rows.reduce((t, x) => t + x.v, 0);
  const label = { open: 'em aberto', paid: 'já pago', all: 'lançado' }[mode];

  // Donut: cada fatia é um círculo com stroke-dasharray do tamanho proporcional.
  const R = 70, C = 2 * Math.PI * R, gap = rows.length > 1 ? 3 : 0;
  let acc = 0;
  const arcs = rows.map((x) => {
    const len = (x.v / total) * C;
    const el = <circle key={x.m.id} className="seg-arc" cx="90" cy="90" r={R} fill="none" stroke={data.colors.get(x.m.id)} strokeWidth="26"
      strokeDasharray={`${Math.max(len - gap, 0.5)} ${C}`} strokeDashoffset={-acc} />;
    acc += len;
    return el;
  });

  // Recebido por mês (últimos 6), contando cada pagamento na data em que entrou.
  const now = new Date();
  const months = Array.from({ length: 6 }, (_, i) => { const d = new Date(now.getFullYear(), now.getMonth() - 5 + i, 1); return { y: d.getFullYear(), m: d.getMonth(), v: 0 }; });
  for (const d of data.debts) for (const p of d.payments) {
    const t = new Date(p.created_at);
    const mm = months.find((x) => x.y === t.getFullYear() && x.m === t.getMonth());
    if (mm) mm.v += p.amount_cents;
  }
  const maxM = Math.max(...months.map((m) => m.v), 1);

  const openDebts = data.debts.filter((d) => !d.isPaid);
  const top = data.members.map((m) => ({ m, v: sumRem(owesOpen(data.debts, m.id)) })).sort((a, b) => b.v - a.v)[0];
  const oldest = [...openDebts].sort((a, b) => a.createdMs - b.createdMs)[0];
  const days = oldest ? Math.floor((Date.now() - oldest.createdMs) / 86400000) : 0;

  return (
    <main>
      <h1>Painel</h1>
      <p className="sub">Como os valores se dividem entre as pessoas.</p>
      <div className="seg" role="group" aria-label="O que mostrar">
        {([['open', 'Em aberto'], ['paid', 'Pago'], ['all', 'Tudo']] as [Mode, string][]).map(([k, t]) => (
          <button key={k} aria-pressed={mode === k} onClick={() => setMode(k)}>{t}</button>
        ))}
      </div>
      {bar}
      <section className="card">
        {rows.length ? (
          <>
            <div className="donutwrap">
              <svg viewBox="0 0 180 180" role="img" aria-label={`Gráfico de pizza: ${rows.map((x) => `${x.m.name} ${money(x.v)}`).join(', ')}`}>
                <circle cx="90" cy="90" r={R} fill="none" stroke="var(--line)" strokeWidth="26" />
                {arcs}
              </svg>
              <div className="center"><b>{money(total)}</b><span>{label}</span></div>
            </div>
            <ul className="legend">
              {rows.map((x) => (
                <li key={x.m.id}>
                  <span className="dot" style={{ background: data.colors.get(x.m.id) }} />
                  <span className="n">{x.m.name}</span>
                  <span className="v">{money(x.v)}</span>
                  <span className="p">{Math.round((x.v / total) * 100)}%</span>
                </li>
              ))}
            </ul>
          </>
        ) : <p className="sub" style={{ textAlign: 'center', padding: '30px 0' }}>Nada {label} ainda.</p>}
      </section>
      <div className="tiles">
        <div className="tile"><b>{top && top.v ? top.m.name : 'Ninguém'}</b><span>{top && top.v ? `deve mais: ${money(top.v)}` : 'deve nada agora'}</span></div>
        <div className="tile"><b>{money(months[5].v)}</b><span>pago este mês</span></div>
        <div className="tile"><b>{openDebts.length}</b><span>{openDebts.length === 1 ? 'pendência aberta' : 'pendências abertas'}</span></div>
        <div className="tile"><b>{oldest ? (days === 0 ? 'Hoje' : `${days} ${days === 1 ? 'dia' : 'dias'}`) : '—'}</b><span>{oldest ? 'pendência mais antiga' : 'sem pendências'}</span></div>
      </div>
      <section className="card">
        <h2 style={{ marginTop: 0 }}>Pago por mês</h2>
        <div className="bars">
          {months.map((m) => (
            <div className="col" key={`${m.y}-${m.m}`}>
              <em>{m.v ? moneyShort(m.v) : ''}</em>
              <div className="bar" style={{ height: `${m.v ? Math.max((m.v / maxM) * 100, 4) : 2}%` }} />
              <span>{new Date(m.y, m.m, 1).toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '')}</span>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
