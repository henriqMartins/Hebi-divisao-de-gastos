import { useState } from 'react';
import { Brand } from '../components/ui';
import { errMsg, supabase } from '../lib/supabase';

/*
 * Login sem senha. O e-mail traz um link E um código de 6 dígitos.
 * O código existe porque, no iPhone, o app instalado na tela inicial não compartilha
 * a sessão com o Safari: tocar no link abriria o Safari, e o app continuaria deslogado.
 * Digitando o código, o login acontece dentro do próprio app.
 */
export function Login() {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: window.location.origin + window.location.pathname },
    });
    setBusy(false);
    if (error) setError(errMsg(error)); else setSent(true);
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'email' });
    setBusy(false);
    if (error) setError('Código inválido ou expirado. Confira o e-mail mais recente.');
  }

  return (
    <main className="narrow">
      <Brand sub="Quem deve o quê, e o que já foi pago." />
      <section className="card">
        {sent ? (
          <form onSubmit={verify}>
            <h2 style={{ marginTop: 0 }}>Confira seu e-mail</h2>
            <p className="sub">Mandamos um código para <b>{email}</b>. Digite aqui, ou toque no link do e-mail se estiver no navegador.</p>
            <label className="f" htmlFor="code">Código</label>
            <input id="code" className="t code" inputMode="numeric" autoComplete="one-time-code" maxLength={10} required value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
            {error && <div className="note">{error}</div>}
            <div className="dlg-actions">
              <button type="button" className="ghost" onClick={() => { setSent(false); setCode(''); }}>Usar outro e-mail</button>
              <button className="primary" disabled={busy || code.length < 6}>Entrar</button>
            </div>
          </form>
        ) : (
          <form onSubmit={send}>
            <h2 style={{ marginTop: 0 }}>Entrar</h2>
            <p className="sub">Sem senha: você recebe um código por e-mail.</p>
            <label className="f" htmlFor="email">E-mail</label>
            <input id="email" className="t" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            {error && <div className="note">{error}</div>}
            <div className="dlg-actions"><button className="primary" disabled={busy}>Enviar código</button></div>
          </form>
        )}
      </section>
    </main>
  );
}
