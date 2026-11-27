import { supabase } from './supabase';
import type { DebtRow, Group, Member, PayMethod, Payment } from './types';

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw error;
  return data as T;
}

export async function myGroups(): Promise<Group[]> {
  const { data, error } = await supabase.from('groups').select('*').order('created_at');
  if (error) throw error;
  return data as Group[];
}

export async function loadGroup(groupId: string) {
  const [g, m, d, p] = await Promise.all([
    supabase.from('groups').select('*').eq('id', groupId).maybeSingle(),
    supabase.from('members').select('*').eq('group_id', groupId).order('created_at'),
    supabase.from('debts').select('*, expense:expenses(description,total_cents,payer_id)').eq('group_id', groupId).order('created_at'),
    supabase.from('payments').select('id,debt_id,amount_cents,kind,created_at,voided_at').eq('group_id', groupId).is('voided_at', null),
  ]);
  for (const r of [g, m, d, p]) if (r.error) throw r.error;
  return {
    group: g.data as Group | null,
    members: m.data as Member[],
    debts: d.data as DebtRow[],
    payments: p.data as Payment[],
  };
}

export const createGroup = (name: string, myName: string) =>
  rpc<string>('create_group', { p_name: name, p_my_name: myName });

export async function addMember(groupId: string, name: string) {
  const { error } = await supabase.from('members').insert({ group_id: groupId, name: name.trim() });
  if (error) throw error;
}

export async function renameMember(id: string, name: string) {
  const { error } = await supabase.from('members').update({ name: name.trim() }).eq('id', id);
  if (error) throw error;
}

export async function setRole(id: string, role: 'admin' | 'member') {
  const { error } = await supabase.from('members').update({ role }).eq('id', id);
  if (error) throw error;
}

export const createExpense = (groupId: string, description: string, totalCents: number, payerId: string, participants: string[], method: PayMethod) =>
  rpc<string>('create_expense', { p_group: groupId, p_description: description, p_total: totalCents, p_payer: payerId, p_participants: participants, p_method: method });

export const updateExpense = (expenseId: string, description: string, totalCents: number, method: PayMethod) =>
  rpc<void>('update_expense', { p_expense: expenseId, p_description: description, p_total: totalCents, p_method: method });

export const addPayment =(debtId: string, cents: number) => rpc<number>('add_payment', { p_debt: debtId, p_amount: cents });
export const voidLastPayment = (debtId: string) => rpc<void>('void_last_payment', { p_debt: debtId });
export const deleteDebt = (debtId: string) => rpc<void>('delete_debt', { p_debt: debtId });
export const settlePair = (groupId: string, a: string, b: string, mode: 'comp' | 'full', method: PayMethod) =>
  rpc<void>('settle_pair', { p_group: groupId, p_a: a, p_b: b, p_mode: mode, p_method: method });

export interface Invite { group_id: string; group_name: string; open_members: { id: string; name: string }[]; already_member: boolean }
export async function getInvite(code: string): Promise<Invite | null> {
  const rows = await rpc<Invite[]>('get_invite', { p_code: code });
  return rows?.[0] ?? null;
}
export const joinGroup = (code: string, memberId: string | null, newName: string | null) =>
  rpc<string>('join_group', { p_code: code, p_member: memberId, p_new_name: newName });
export const rotateInvite = (groupId: string) => rpc<string>('rotate_invite', { p_group: groupId });
