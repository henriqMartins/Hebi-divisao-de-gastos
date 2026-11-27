import { useEffect, useState } from 'react';

/*
 * Instalação na tela inicial.
 * - Chrome/Edge (Android e computador): o navegador dispara "beforeinstallprompt" uma vez por
 *   carregamento. Guardamos o evento para abrir a instalação de verdade pelo nosso botão.
 * - iPhone/iPad: não existe API para isso. Só dá para mostrar o passo a passo do Safari.
 * Este módulo é importado em main.tsx antes do React, para não perder o evento.
 */

interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let deferred: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((f) => f());

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferred = e as InstallPromptEvent;
  notify();
});
window.addEventListener('appinstalled', () => {
  deferred = null;
  notify();
});

export function isStandalone() {
  return window.matchMedia('(display-mode: standalone)').matches
    || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

// Aberto pela tela de início: comporta-se como app e não deixa dar zoom.
// No navegador comum o zoom continua liberado, por acessibilidade.
if (isStandalone()) {
  document.querySelector('meta[name="viewport"]')?.setAttribute('content',
    'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover');
  // O iPhone ignora user-scalable=no; isto bloqueia o gesto de pinça.
  const block = (e: Event) => e.preventDefault();
  document.addEventListener('gesturestart', block, { passive: false });
  document.addEventListener('gesturechange', block, { passive: false });
}

export const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent)
  || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

/** 'prompt': dá para instalar com um toque. 'ios': só com o passo a passo. null: nada a oferecer. */
export type InstallMode = 'prompt' | 'ios' | null;

export function useInstall() {
  const [, rerender] = useState(0);
  useEffect(() => {
    const f = () => rerender((n) => n + 1);
    listeners.add(f);
    return () => { listeners.delete(f); };
  }, []);

  const mode: InstallMode = isStandalone() ? null : deferred ? 'prompt' : isIOS ? 'ios' : null;

  async function install(): Promise<boolean> {
    const ev = deferred;
    if (!ev) return false;
    deferred = null; // o evento só pode ser usado uma vez
    notify();
    await ev.prompt();
    const { outcome } = await ev.userChoice;
    return outcome === 'accepted';
  }

  return { mode, install };
}
