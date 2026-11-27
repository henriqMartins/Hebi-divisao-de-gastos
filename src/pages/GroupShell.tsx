import { useEffect, useState, type ReactNode } from 'react';
import { EditExpenseSheet } from '../components/EditExpenseSheet';
import { EntryCard } from '../components/EntryCard';
import { ExpenseSheet } from '../components/ExpenseSheet';
import { InstallCard } from '../components/InstallApp';
import { NettingCard } from '../components/NettingCard';
import { PaySheet } from '../components/PaySheet';
import { TabBar } from '../components/TabBar';
import { Avatar, Brand, Hero, MethodFilter, Sheet, useUI } from '../components/ui';
import { addMember } from '../lib/api';
import { allOwes, methodSplitNote, mutualPairs, openPct, owedOpen, owesOpen, sumPaid, sumRem } from '../lib/ledger';
import { money } from '../lib/money';
import { errMsg } from '../lib/supabase';
import { isPayMethod, methodIn, type Debt, type MethodFilter as Filter } from '../lib/types';
import { useGroupData, type GroupData } from '../lib/useGroupData';
import { load, store } from '../lib/useHash';

const readFilter = (gid: string): Filter => {
  const v = load<string>(`hebi:${gid}:filter`);
  return isPayMethod(v) ? v : 'all';
};
/** " em VA" quando há filtro, vazio em "Todos". */
const inFilter = (f: Filter) => (f === 'all' ? '' : ` ${methodIn(f)}`);
import { Config } from './Config';
import { Dashboard } from './Dashboard';

export function GroupShell({ gid, view, sub, userId }: { gid: string; view: string | undefined; sub: string | undefined; userId: string }) {
  const res = useGroupData(gid, userId);
  const [expOpen, setExpOpen] = useState(false);
  const [payDebt, setPayDebt] = useState<Debt | null>(null);
  const [editDebt, setEditDebt] = useState<Debt | null>(null);
  // Filtro por tipo de pagamento, lembrado por grupo neste aparelho.
  const [filter, setFilterState] = useState<Filter>(() => readFilter(gid));
  useEffect(() => setFilterState(readFilter(gid)), [gid]);
  const setFilter = (f: Filter) => { setFilterState(f); store(`hebi:${gid}:filter`, f); };

  if (res.loading) {
    return <main><Brand />{res.error ? <div className="note">{res.error}</div> : <p className="sub">Carregando…</p>}</main>;
  }
  const data = res as GroupData;
  if (!data.group || !data.me) {
    return <main><Brand /><div className="note">Você não faz parte deste grupo, ou ele não existe mais.</div><a className="back" href="#/groups" onClick={() => localStorage.removeItem('hebi:lastGroup')}>‹ Meus grupos</a></main>;
  }
  store('hebi:lastGroup', gid);

  // Filtra as dívidas uma vez só: totais, pessoas, acertos e gráficos passam a respeitar o tipo escolhido.
  // O filtro só aparece quando o grupo usa algo além de dinheiro (ou se já houver um filtro ligado).
  const shown: GroupData = filter === 'all' ? data : { ...data, debts: data.debts.filter((d) => d.pay_method === filter) };
  const bar = filter !== 'all' || data.debts.some((d) => d.pay_method !== 'dinheiro')
    ? <MethodFilter value={filter} onChange={setFilter} />
    : null;

  const active = view === 'painel' ? 'painel' : view === 'config' ? 'config' : 'home';
  let page;
  if (view === 'painel') page = <Dashboard data={shown} bar={bar} />;
  else if (view === 'config') page = <Config data={data} />;
  else if (view === 'p' && sub && data.members.some((m) => m.id === sub)) page = <Person data={shown} id={sub} onPay={setPayDebt} onEdit={setEditDebt} filter={filter} bar={bar} />;
  else page = <Home data={shown} filter={filter} bar={bar} />;

  return (
    <>
      {data.error && <div className="note" style={{ margin: '12px auto', maxWidth: 520 }}>Sem conexão com os dados agora. O que aparece pode estar desatualizado.</div>}
      {page}
      <TabBar gid={gid} active={active} showPlus={data.isAdmin && data.members.length > 1} onPlus={() => setExpOpen(true)} />
      {data.isAdmin && <ExpenseSheet open={expOpen} onClose={() => setExpOpen(false)} data={data} />}
      <PaySheet debt={payDebt} onClose={() => setPayDebt(null)} onDone={data.reload} />
      {data.isAdmin && <EditExpenseSheet debt={editDebt} onClose={() => setEditDebt(null)} data={data} />}
    </>
  );
}

function GroupHeader({ data }: { data: GroupData }) {
  return (
    <div className="top">
      <Brand sub={data.group!.name} />
      <a className="iconbtn" href={`#/g/${data.group!.id}/config`} aria-label="Ajustes do grupo">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></svg>
      </a>
    </div>
  );
}

function Home({ data, filter, bar }: { data: GroupData; filter: Filter; bar: ReactNode }) {
  const { toast } = useUI();
  const [addOpen, setAddOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const open = sumRem(data.debts), paid = sumPaid(data.debts);
  const rows = data.members
    .map((m) => ({ m, o: sumRem(owesOpen(data.debts, m.id)), r: sumRem(owedOpen(data.debts, m.id)), pct: openPct(data.debts, m.id) }))
    .sort((a, b) => b.o - a.o || a.m.name.localeCompare(b.m.name));
  const pairs = mutualPairs(data.debts);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    try { await addMember(data.group!.id, newName); setNewName(''); setAddOpen(false); toast('Pessoa adicionada.'); await data.reload(); }
    catch (err) { toast(errMsg(err)); }
  }

  return (
    <main>
      <GroupHeader data={data} />
      {bar}
      <Hero value={money(open)} label={open ? `Em aberto${inFilter(filter)}` : `Ninguém deve nada${inFilter(filter)} agora`}
        note={methodSplitNote(data.debts)} items={[[money(paid), 'já pago'], [money(open + paid), 'lançado no total']]} />
      <InstallCard />
      {pairs.length > 0 && <><h2>Acertos possíveis</h2>{pairs.map((p) => <NettingCard key={p.key} pair={p} data={data} />)}</>}
      <h2>Pessoas</h2>
      <ul className="list">
        {rows.map(({ m, o, r, pct }) => (
          <li key={m.id}>
            <a href={`#/g/${data.group!.id}/p/${m.id}`}>
              <Avatar name={m.name} color={data.colors.get(m.id)} />
              <span className="mid">
                <span className="name">{m.name}{m.id === data.me!.id ? ' (você)' : ''}</span>
                {r > 0 && <small>a receber {money(r)}</small>}
                {pct !== null && <span className="prog" aria-hidden="true"><i style={{ width: `${pct}%` }} /></span>}
              </span>
              <span className="right">
                <span className={`amt ${o ? '' : 'zero'}`}>{o ? money(o) : 'Em dia'}</span>
                {pct !== null && <small>{pct}% pago</small>}
              </span>
            </a>
          </li>
        ))}
      </ul>
      {data.members.length < 2 && <div className="empty" style={{ marginTop: 10 }}>Adicione as pessoas com quem você divide contas para começar.</div>}
      {data.isAdmin && <div className="actions" style={{ marginTop: 12 }}><button onClick={() => setAddOpen(true)}>Adicionar pessoa</button></div>}
      <Sheet open={addOpen} onClose={() => setAddOpen(false)} title="Adicionar pessoa">
        <form onSubmit={add}>
          <p className="sub">Ela pode entrar depois pelo link de convite, nos ajustes do grupo.</p>
          <label className="f" htmlFor="pname">Nome</label>
          <input id="pname" className="t" maxLength={40} required value={newName} onChange={(e) => setNewName(e.target.value)} />
          <div className="dlg-actions">
            <button type="button" className="ghost" onClick={() => setAddOpen(false)}>Cancelar</button>
            <button className="primary">Adicionar</button>
          </div>
        </form>
      </Sheet>
    </main>
  );
}

function Person({ data, id, onPay, onEdit, filter, bar }: { data: GroupData; id: string; onPay: (d: Debt) => void; onEdit: (d: Debt) => void; filter: Filter; bar: ReactNode }) {
  const { toast } = useUI();
  const m = data.members.find((x) => x.id === id)!;
  const owes = owesOpen(data.debts, id).sort((a, b) => b.createdMs - a.createdMs);
  const owed = owedOpen(data.debts, id).sort((a, b) => b.createdMs - a.createdMs);
  const done = data.debts.filter((d) => (d.debtor_id === id || d.creditor_id === id) && d.isPaid).sort((a, b) => b.lastPaymentMs - a.lastPaymentMs);
  const o = sumRem(owes), r = sumRem(owed), pd = sumPaid(allOwes(data.debts, id));
  const pairs = mutualPairs(data.debts, id);

  return (
    <main>
      <a className="back" href={`#/g/${data.group!.id}`}>‹ Pessoas</a>
      <div className="pershead">
        <Avatar name={m.name} color={data.colors.get(m.id)} size="lg" />
        <div><h1>{m.name}</h1><p className="sub">{o ? `${owes.length} ${owes.length === 1 ? 'pendência' : 'pendências'} em aberto` : 'Nada a pagar'}</p></div>
      </div>
      {bar}
      <Hero value={money(o)} label={o ? `Deve agora${inFilter(filter)}` : `Nada em aberto${inFilter(filter)}`}
        note={methodSplitNote(owes)} items={[[money(r), 'a receber'], [money(pd), 'já pagou']]} />
      <div className="actions">
        <button className="ghost" onClick={async () => {
          try { await navigator.clipboard.writeText(window.location.href); toast('Link copiado.'); } catch { toast('Copie o endereço desta página.'); }
        }}>Copiar link desta página</button>
      </div>
      {pairs.length > 0 && <><h2>Acerto</h2>{pairs.map((p) => <NettingCard key={p.key} pair={p} data={data} />)}</>}
      <h2>{m.name} deve</h2>
      {owes.length ? owes.map((d) => <EntryCard key={d.id} d={d} data={data} onPay={onPay} onEdit={onEdit} />) : <div className="empty">Nenhuma pendência.</div>}
      {owed.length > 0 && <><h2>A receber</h2>{owed.map((d) => <EntryCard key={d.id} d={d} data={data} onPay={onPay} onEdit={onEdit} />)}</>}
      <h2>Quitados</h2>
      {done.length ? done.map((d) => <EntryCard key={d.id} d={d} data={data} onPay={onPay} onEdit={onEdit} fresh={Date.now() - d.lastPaymentMs < 4000} />) : <div className="empty">Quando algo for pago, fica registrado aqui.</div>}
    </main>
  );
}
