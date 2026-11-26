import { useEffect, useState } from 'react';
import { Brand, useUI } from '../components/ui';
import { createGroup, myGroups } from '../lib/api';
import { errMsg, supabase } from '../lib/supabase';
import type { Group } from '../lib/types';
import { go } from '../lib/useHash';

export function Groups() {
  const { toast } = useUI();
  const [groups, setGroups] = useState<Group[] | null>(null);
  const [name, setName] = useState('');
  const [myName, setMyName] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => { myGroups().then(setGroups).catch((e) => { toast(errMsg(e)); setGroups([]); }); }, [toast]);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try { const id = await createGroup(name, myName); go(`/g/${id}`); }
    catch (err) { toast(errMsg(err)); }
    finally { setBusy(false); }
  }

  return (
    <main className="narrow">
      <Brand sub="Seus grupos de contas" />
      {groups === null ? <p className="sub">Carregando…</p> : groups.length > 0 && (
        <ul className="list" style={{ marginTop: 18 }}>
          {groups.map((g) => (
            <li key={g.id}><a href={`#/g/${g.id}`}><span className="mid"><span className="name">{g.name}</span></span><span className="sub">Abrir ›</span></a></li>
          ))}
        </ul>
      )}
      <section className="card">
        <form onSubmit={create}>
          <h2 style={{ marginTop: 0 }}>{groups?.length ? 'Criar outro grupo' : 'Crie seu primeiro grupo'}</h2>
          <p className="sub">Um grupo junta as pessoas que dividem contas, como “Casa” ou “Viagem”.</p>
          <label className="f" htmlFor="gname">Nome do grupo</label>
          <input id="gname" className="t" maxLength={60} required value={name} onChange={(e) => setName(e.target.value)} />
          <label className="f" htmlFor="myname">Seu nome no grupo</label>
          <input id="myname" className="t" maxLength={40} required value={myName} onChange={(e) => setMyName(e.target.value)} />
          <div className="dlg-actions"><button className="primary" disabled={busy}>Criar grupo</button></div>
        </form>
      </section>
      <div className="actions" style={{ marginTop: 20 }}><button className="ghost" onClick={() => supabase.auth.signOut()}>Sair da conta</button></div>
    </main>
  );
}
