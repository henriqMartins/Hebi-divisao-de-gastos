import { useState } from 'react';
import { InstallButton } from '../components/InstallApp';
import { Avatar, Sheet, useUI } from '../components/ui';
import { renameMember, rotateInvite, setRole } from '../lib/api';
import { errMsg, supabase } from '../lib/supabase';
import type { GroupData } from '../lib/useGroupData';

export function Config({ data }: { data: GroupData }) {
  const { toast, ask } = useUI();
  const [busy, setBusy] = useState(false);
  const [renaming, setRenaming] = useState<{ id: string; value: string } | null>(null);
  const g = data.group!;
  const link = `${window.location.origin}${window.location.pathname}#/join/${g.invite_code}`;

  async function run(fn: () => Promise<unknown>, ok: string) {
    setBusy(true);
    try { await fn(); toast(ok); await data.reload(); } catch (e) { toast(errMsg(e)); } finally { setBusy(false); }
  }

  return (
    <main>
      <a className="back" href={`#/g/${g.id}`}>‹ Pessoas</a>
      <h1>Ajustes</h1>
      <p className="sub">{g.name}</p>

      {data.isAdmin && (
        <section className="card">
          <h2 style={{ marginTop: 0 }}>Convidar pessoas</h2>
          <p className="sub">Quem abrir este link e entrar com o e-mail escolhe quem é na lista e passa a ver as contas do grupo.</p>
          <input className="t" readOnly value={link} onFocus={(e) => e.target.select()} style={{ marginTop: 12 }} />
          <div className="actions">
            <button className="primary" onClick={async () => {
              if (navigator.share) { try { await navigator.share({ title: 'Hebi', text: `Entre no grupo “${g.name}” no Hebi`, url: link }); return; } catch { /* cancelado */ } }
              try { await navigator.clipboard.writeText(link); toast('Link copiado.'); } catch { toast('Copie o link acima.'); }
            }}>Compartilhar convite</button>
            <button className="ghost" disabled={busy} onClick={async () => {
              if (await ask('Gerar um link novo? O link atual para de funcionar.', 'Gerar link novo')) run(() => rotateInvite(g.id), 'Novo link gerado.');
            }}>Gerar link novo</button>
          </div>
        </section>
      )}

      <h2>Pessoas</h2>
      <ul className="list">
        {data.members.map((m) => (
          <li key={m.id}>
            <div className="lirow">
              <Avatar name={m.name} color={data.colors.get(m.id)} />
              <span className="mid">
                <span className="name">{m.name}{m.id === data.me!.id ? ' (você)' : ''}</span>
                <small>{m.user_id ? (m.role === 'admin' ? 'Admin: lança e quita' : 'Só acompanha') : 'Ainda não entrou pelo convite'}</small>
              </span>
              {data.isAdmin && (
                <span className="right">
                  <button className="ghost" disabled={busy} onClick={() => setRenaming({ id: m.id, value: m.name })}>Renomear</button>
                  {m.user_id && m.id !== data.me!.id && (
                    <button className="ghost" disabled={busy} onClick={async () => {
                      const to = m.role === 'admin' ? 'member' : 'admin';
                      if (await ask(to === 'admin' ? `Permitir que ${m.name} lance gastos e registre pagamentos?` : `${m.name} passa a só acompanhar as contas?`, 'Confirmar'))
                        run(() => setRole(m.id, to), 'Permissão alterada.');
                    }}>{m.role === 'admin' ? 'Tirar admin' : 'Tornar admin'}</button>
                  )}
                </span>
              )}
            </div>
          </li>
        ))}
      </ul>
      <Sheet open={!!renaming} onClose={() => setRenaming(null)} title="Renomear">
        <form onSubmit={(e) => {
          e.preventDefault();
          const r = renaming; if (!r?.value.trim()) return;
          setRenaming(null);
          run(() => renameMember(r.id, r.value), 'Nome alterado.');
        }}>
          <label className="f" htmlFor="rn">Nome</label>
          <input id="rn" className="t" maxLength={40} required value={renaming?.value ?? ''}
            onChange={(e) => setRenaming((s) => (s ? { ...s, value: e.target.value } : s))} />
          <div className="dlg-actions">
            <button type="button" className="ghost" onClick={() => setRenaming(null)}>Cancelar</button>
            <button className="primary">Salvar</button>
          </div>
        </form>
      </Sheet>

      <div className="actions" style={{ marginTop: 24 }}>
        <InstallButton className="ghost" label="Instalar app" />
        <a className="back" href="#/groups">Trocar de grupo</a>
        <button className="ghost" onClick={() => supabase.auth.signOut()}>Sair da conta</button>
      </div>
    </main>
  );
}
