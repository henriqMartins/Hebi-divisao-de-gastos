import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const configured = Boolean(url && key);

// Com o .env vazio, o app mostra uma tela explicando o que configurar em vez de quebrar.
export const supabase = createClient(url || 'http://localhost', key || 'missing-key', {
  // PKCE devolve ?code= na URL, o que não briga com as rotas por hash (#/g/...).
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' },
});

/** Mensagem legível de um erro do Supabase/Postgres. */
export function errMsg(e: unknown): string {
  if (e && typeof e === 'object' && 'message' in e) return String((e as { message: unknown }).message);
  return 'Algo deu errado. Tente de novo.';
}
