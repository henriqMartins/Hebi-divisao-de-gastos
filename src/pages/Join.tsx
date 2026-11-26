import { useEffect, useState } from 'react';
import { Brand, useUI } from '../components/ui';
import { getInvite, joinGroup, type Invite } from '../lib/api';
import { errMsg } from '../lib/supabase';
import { go } from '../lib/useHash';

export function Join({ code }: { code: string }) {
  const { toast } = useUI();
  const [inv, setInv] = useState<Invite | null | undefined>(undefined);
  const [pick, setPick] = useState<string | 'new' | null>(null);
  const [newName, setNewName] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    getInvite(code).then((i) => {
      if (i?.already_member) go(`/g/${i.group_id}`);
      setInv(i);
      if (i && !i.open_members.length) setPick('new');
    }).catch((e) => { toast(errMsg(e)); setInv(null); });
  }, [code, toast]);

  async function join(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const gid = await joinGroup(code, pick && pick !== 'new' ? pick : null, pick === 'new' ? newName : null);
      go(`/g/${gid}`);
    } catch (err) { toast(errMsg(err)); }
    finally { setBusy(false); }
  }

  if (inv === undefined) return <main className="narrow"><Brand /><p className="sub">Carregando convite…</p></main>;
  if (inv === null) return (
    <main className="narrow"><Brand />
      <div className="note">Este convite não existe ou foi trocado. Peça um link novo para quem te convidou.</div>
      <div className="actions"><a className="back" href="#/groups">Ir para meus grupos</a></div>
    </main>
  );

  return (
    <main className="narrow">
      <Brand sub={`Convite para o grupo “${inv.group_name}”`} />
      <section className="card">
        <form onSubmit={join}>
          <h2 style={{ marginTop: 0 }}>Quem é você no grupo?</h2>
          <div className="chips" role="radiogroup">
            {inv.open_members.map((m) => (
              <label className="chip all" key={m.id}><input type="radio" name="who" checked={pick === m.id} onChange={() => setPick(m.id)} />{m.name}</label>
            ))}
            <label className="chip all"><input type="radio" name="who" checked={pick === 'new'} onChange={() => setPick('new')} />Não estou na lista</label>
          </div>
          {pick === 'new' && (
            <>
              <label className="f" htmlFor="nn">Seu nome</label>
              <input id="nn" className="t" maxLength={40} required value={newName} onChange={(e) => setNewName(e.target.value)} />
            </>
          )}
          <div className="dlg-actions"><button className="primary" disabled={busy || !pick || (pick === 'new' && !newName.trim())}>Entrar no grupo</button></div>
        </form>
      </section>
    </main>
  );
}
