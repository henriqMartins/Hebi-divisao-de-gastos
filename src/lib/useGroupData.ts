import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { loadGroup } from './api';
import { colorMap, enrichDebts } from './ledger';
import { errMsg, supabase } from './supabase';
import type { DebtRow, Group, Member, Payment } from './types';

/** Carrega o grupo e mantém atualizado ao vivo (Supabase Realtime). */
export function useGroupData(groupId: string, userId: string) {
  const [raw, setRaw] = useState<{ group: Group | null; members: Member[]; debts: DebtRow[]; payments: Payment[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);

  const reload = useCallback(async () => {
    try {
      setRaw(await loadGroup(groupId));
      setError(null);
    } catch (e) {
      setError(errMsg(e));
    }
  }, [groupId]);

  useEffect(() => {
    setRaw(null);
    reload();
    // Qualquer mudança no grupo (feita aqui ou em outro celular) dispara um recarregamento,
    // agrupado em 250 ms para não recarregar várias vezes numa operação com vários registros.
    const schedule = () => {
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(reload, 250);
    };
    const channel = supabase.channel(`group-${groupId}`);
    for (const table of ['members', 'expenses', 'debts', 'payments']) {
      channel.on('postgres_changes', { event: '*', schema: 'public', table, filter: `group_id=eq.${groupId}` }, schedule);
    }
    channel.subscribe();
    const onFocus = () => document.visibilityState === 'visible' && schedule();
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      window.clearTimeout(timer.current);
      supabase.removeChannel(channel);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, [groupId, reload]);

  return useMemo(() => {
    if (!raw) return { loading: true as const, error, reload };
    const debts = enrichDebts(raw.debts, raw.payments);
    const me = raw.members.find((m) => m.user_id === userId) ?? null;
    return {
      loading: false as const,
      error,
      reload,
      group: raw.group,
      members: raw.members,
      debts,
      me,
      isAdmin: me?.role === 'admin',
      colors: colorMap(raw.members),
    };
  }, [raw, error, reload, userId]);
}

export type GroupData = Extract<ReturnType<typeof useGroupData>, { loading: false }>;
