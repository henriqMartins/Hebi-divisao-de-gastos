import { useEffect, useState } from 'react';

/** Rotas por hash (#/g/123/painel): funcionam em qualquer hospedagem estática sem configuração extra. */
export function useHash(): string[] {
  const read = () => window.location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  const [parts, setParts] = useState(read);
  useEffect(() => {
    const on = () => { setParts(read()); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return parts;
}

export const go = (path: string) => { window.location.hash = path.startsWith('/') ? path : `/${path}`; };

export function store<T>(key: string, value: T) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* sem armazenamento */ } }
export function load<T>(key: string): T | null { try { return JSON.parse(localStorage.getItem(key) ?? 'null') as T; } catch { return null; } }
