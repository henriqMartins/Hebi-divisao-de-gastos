export function TabBar({ gid, active, onPlus, showPlus }: { gid: string; active: 'home' | 'painel' | 'config'; onPlus: () => void; showPlus: boolean }) {
  return (
    <nav className="tabbar">
      <div className="in">
        <a className="tab" href={`#/g/${gid}`} aria-current={active === 'home' ? 'page' : undefined}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5" /><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18.5 14.8c1.6.8 2.7 2.5 3 5.2" /></svg>
          Pessoas
        </a>
        {showPlus ? (
          <button className="plus" aria-label="Novo gasto" onClick={onPlus}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
          </button>
        ) : <span />}
        <a className="tab" href={`#/g/${gid}/painel`} aria-current={active === 'painel' ? 'page' : undefined}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3a9 9 0 1 0 9 9h-9z" /><path d="M15 3.5A9 9 0 0 1 20.5 9H15z" /></svg>
          Painel
        </a>
      </div>
    </nav>
  );
}
