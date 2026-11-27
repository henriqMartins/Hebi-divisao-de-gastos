import { useState } from 'react';
import { useInstall } from '../lib/install';
import { load, store } from '../lib/useHash';
import { Sheet, useUI } from './ui';

const DISMISS_KEY = 'hebi:installDismissed';

/** Botão que instala o app (Android/computador) ou mostra o passo a passo (iPhone). */
export function InstallButton({ className = 'primary', label = 'Adicionar à tela de início' }: { className?: string; label?: string }) {
  const { mode, install } = useInstall();
  const { toast } = useUI();
  const [steps, setSteps] = useState(false);
  if (!mode) return null;

  return (
    <>
      <button type="button" className={className} onClick={async () => {
        if (mode === 'ios') { setSteps(true); return; }
        if (await install()) toast('Hebi adicionado à tela de início.');
      }}>{label}</button>
      <Sheet open={steps} onClose={() => setSteps(false)} title="Adicionar à tela de início">
        <ol className="steps">
          <li>Abra esta página no <b>Safari</b>.</li>
          <li>Toque em <b>Compartilhar</b> (o quadrado com a seta para cima).</li>
          <li>Role e toque em <b>Adicionar à Tela de Início</b>, depois em <b>Adicionar</b>.</li>
        </ol>
        <p className="sub">O app instalado não usa o login do Safari: ao abrir pela primeira vez, entre de novo com o código do e-mail.</p>
        <div className="dlg-actions"><button type="button" className="primary" onClick={() => setSteps(false)}>Entendi</button></div>
      </Sheet>
    </>
  );
}

/** Aviso fechável para a tela inicial do grupo. Some depois de instalado ou dispensado. */
export function InstallCard() {
  const { mode } = useInstall();
  const [hidden, setHidden] = useState(() => load<boolean>(DISMISS_KEY) === true);
  if (!mode || hidden) return null;

  return (
    <section className="card install">
      <h2 style={{ marginTop: 0 }}>Tenha o Hebi na tela de início</h2>
      <p className="sub">Abre como um app, em tela cheia, sem precisar do navegador.</p>
      <div className="actions">
        <InstallButton />
        <button type="button" className="ghost" onClick={() => { store(DISMISS_KEY, true); setHidden(true); }}>Agora não</button>
      </div>
    </section>
  );
}
