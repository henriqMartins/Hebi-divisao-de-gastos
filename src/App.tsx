import type { Session } from '@supabase/supabase-js';
import { useEffect, useState } from 'react';
import { Brand } from './components/ui';
import { configured, supabase } from './lib/supabase';
import { go, load, store, useHash } from './lib/useHash';
import { GroupShell } from './pages/GroupShell';
import { Groups } from './pages/Groups';
import { Join } from './pages/Join';
import { Login } from './pages/Login';

export function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const parts = useHash();

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  // Guarda a rota (ex.: um convite) para voltar a ela depois do login.
  useEffect(() => {
    if (session === null && parts.length) store('hebi:pending', '/' + parts.join('/'));
    if (session) {
      const pending = load<string>('hebi:pending');
      if (pending) { localStorage.removeItem('hebi:pending'); go(pending); }
      // Limpa o ?code= que o login por link deixa na URL.
      if (window.location.search.includes('code=')) history.replaceState(null, '', window.location.pathname + window.location.hash);
    }
  }, [session, parts]);

  if (!configured) {
    return (
      <main className="narrow">
        <Brand />
        <div className="note">Faltam as variáveis <b>VITE_SUPABASE_URL</b> e <b>VITE_SUPABASE_ANON_KEY</b>. Veja o README.</div>
      </main>
    );
  }
  if (session === undefined) return <main className="narrow"><Brand /><p className="sub">Carregando…</p></main>;
  if (!session) return <Login />;

  const [root, a, b, c] = parts;
  if (root === 'join' && a) return <Join code={a} />;
  if (root === 'g' && a) return <GroupShell key={a} gid={a} view={b} sub={c} userId={session.user.id} />;
  if (!root) {
    const last = load<string>('hebi:lastGroup');
    if (last) { go(`/g/${last}`); return null; }
  }
  return <Groups />;
}
