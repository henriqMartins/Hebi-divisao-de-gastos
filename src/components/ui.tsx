import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { PAY_METHODS, methodLabel, type MethodFilter as Filter, type PayMethod } from '../lib/types';

/* ---------- Folha (bottom sheet) baseada em <dialog> ---------- */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} onClose={onClose} onClick={(e) => e.target === ref.current && onClose()} aria-label={title}>
      {open && (
        <div className="sheet">
          <div className="grab" />
          <h2>{title}</h2>
          {children}
        </div>
      )}
    </dialog>
  );
}

/* ---------- Avisos e confirmação ---------- */
interface UI { toast: (msg: string) => void; ask: (text: string, ok?: string) => Promise<boolean> }
const Ctx = createContext<UI>({ toast: () => {}, ask: async () => false });
export const useUI = () => useContext(Ctx);

export function UIProvider({ children }: { children: ReactNode }) {
  const [msg, setMsg] = useState<string | null>(null);
  const [q, setQ] = useState<{ text: string; ok: string; resolve: (v: boolean) => void } | null>(null);
  const t = useRef<number | undefined>(undefined);

  const toast = useCallback((m: string) => {
    setMsg(m);
    window.clearTimeout(t.current);
    t.current = window.setTimeout(() => setMsg(null), 3500);
  }, []);
  const ask = useCallback((text: string, ok = 'Confirmar') => new Promise<boolean>((resolve) => setQ({ text, ok, resolve })), []);
  const answer = (v: boolean) => { q?.resolve(v); setQ(null); };

  return (
    <Ctx.Provider value={{ toast, ask }}>
      {children}
      <Sheet open={!!q} onClose={() => answer(false)} title="Confirmar">
        <p className="ask">{q?.text}</p>
        <div className="dlg-actions">
          <button type="button" className="ghost" onClick={() => answer(false)}>Cancelar</button>
          <button type="button" className="primary" onClick={() => answer(true)}>{q?.ok}</button>
        </div>
      </Sheet>
      <div className={`toast ${msg ? 'show' : ''}`} role="status" aria-live="polite">{msg}</div>
    </Ctx.Provider>
  );
}

/* ---------- Marca ---------- */
export function Logo({ size = 46 }: { size?: number }) {
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden="true" className="logo">
      <rect width="64" height="64" rx="16" fill="#17324A" />
      <circle cx="32" cy="32" r="22" fill="none" stroke="#E8B93A" strokeWidth="2.5" strokeDasharray="3 4" opacity=".55" />
      <path d="M32 8v48" stroke="#E8B93A" strokeWidth="4.5" strokeLinecap="round" />
      <path d="M42 19c-3-5-17-6-19 2-2 9 20 9 19 19-1 9-15 9-20 4" fill="none" stroke="#3FCB86" strokeWidth="7.5" strokeLinecap="round" />
      <circle cx="42.5" cy="18.5" r="5.2" fill="#3FCB86" />
      <circle cx="44" cy="17.3" r="1.4" fill="#17324A" />
      <path d="M47 20.5l3.6 2.4m0 0l2.4-.4m-2.4.4l.9 2.2" stroke="#E0703A" strokeWidth="1.4" strokeLinecap="round" fill="none" />
    </svg>
  );
}

export function Brand({ sub }: { sub?: string }) {
  return (
    <div className="brand">
      <Logo />
      <div>
        <h1>Hebi</h1>
        {sub && <p className="sub">{sub}</p>}
      </div>
    </div>
  );
}

export function Avatar({ name, color, size }: { name: string; color?: string; size?: 'sm' | 'lg' }) {
  return (
    <span className={`av ${size ?? ''}`} style={{ background: color ?? '#62747F' }} aria-hidden="true">
      {(name.trim()[0] ?? '?').toUpperCase()}
    </span>
  );
}

/* ---------- Tipo de pagamento ---------- */
/** Selo do tipo. Dinheiro é o padrão e só aparece quando `always`. */
export function MethodBadge({ method, always }: { method: PayMethod; always?: boolean }) {
  if (method === 'dinheiro' && !always) return null;
  return <span className={`badge m-${method}`}>{methodLabel(method)}</span>;
}

export function MethodFilter({ value, onChange }: { value: Filter; onChange: (v: Filter) => void }) {
  const opts: [Filter, string][] = [['all', 'Todos'], ...PAY_METHODS.map((m): [Filter, string] => [m.id, m.label])];
  return (
    <div className="seg mfilter" role="group" aria-label="Filtrar por tipo de pagamento">
      {opts.map(([k, t]) => (
        <button key={k} type="button" aria-pressed={value === k} onClick={() => onChange(k)}>{t}</button>
      ))}
    </div>
  );
}

export function Hero({ value, label, items, note }: { value: string; label: string; items: [string, string][]; note?: string }) {
  return (
    <section className="hero">
      <p className="label">{label}</p>
      <div className="num">{value}</div>
      {note && <p className="bymethod">{note}</p>}
      <div className="split">
        {items.map(([v, t]) => (
          <div key={t}><b>{v}</b><span>{t}</span></div>
        ))}
      </div>
    </section>
  );
}
