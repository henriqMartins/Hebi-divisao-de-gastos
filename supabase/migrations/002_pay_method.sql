-- =====================================================================
-- 002 — Tipo de pagamento nas dívidas (Dinheiro, VA, VR)
-- Para bancos criados antes desta mudança. O schema.sql já inclui tudo isto.
-- =====================================================================
begin;

-- 1) Coluna nova. As dívidas que já existem viram 'dinheiro'.
alter table public.debts
  add column pay_method text not null default 'dinheiro'
  check (pay_method in ('dinheiro', 'va', 'vr'));

create index on public.debts (group_id, debtor_id, creditor_id, pay_method);

-- 2) Remove as versões antigas. "create or replace" com um parâmetro a mais criaria
--    uma segunda versão da função, e o PostgREST recusaria a chamada por ambiguidade.
drop function if exists public.create_expense(uuid, text, bigint, uuid, uuid[]);
drop function if exists public.settle_pair(uuid, uuid, uuid, text);
drop function if exists public._apply_payments(uuid, uuid, uuid, bigint, text);

-- 3) Lançar gasto, agora com o tipo
create function public.create_expense(
  p_group uuid, p_description text, p_total bigint, p_payer uuid, p_participants uuid[],
  p_method text default 'dinheiro'
) returns uuid
language plpgsql security invoker set search_path = public as $$
declare
  n int := coalesce(array_length(p_participants, 1), 0);
  base bigint; rest bigint; e uuid; i int; created int := 0;
begin
  if not is_admin(p_group) then raise exception 'Só admins podem lançar gastos'; end if;
  if n = 0 then raise exception 'Escolha quem participa da divisão'; end if;
  if p_total <= 0 then raise exception 'Valor inválido'; end if;
  if p_method not in ('dinheiro', 'va', 'vr') then raise exception 'Tipo de pagamento inválido'; end if;
  if not exists (select 1 from members where id = p_payer and group_id = p_group) then raise exception 'Quem pagou não é do grupo'; end if;
  if (select count(*) from members where group_id = p_group and id = any(p_participants)) <> n then
    raise exception 'Participante fora do grupo';
  end if;

  base := p_total / n;
  rest := p_total - base * n;
  insert into expenses (group_id, description, total_cents, payer_id)
    values (p_group, trim(p_description), p_total, p_payer) returning id into e;

  for i in 1..n loop
    if p_participants[i] <> p_payer then
      insert into debts (group_id, expense_id, debtor_id, creditor_id, amount_cents, share_count, pay_method)
        values (p_group, e, p_participants[i], p_payer, base + case when i <= rest then 1 else 0 end, n, p_method);
      created := created + 1;
    end if;
  end loop;

  if created = 0 then raise exception 'Quem pagou não pode ser a única pessoa na divisão'; end if;
  return e;
end $$;

-- 4) Distribui o pagamento só entre as dívidas do mesmo tipo
create function public._apply_payments(
  p_group uuid, p_debtor uuid, p_creditor uuid, p_amount bigint, p_kind text, p_method text
) returns void
language plpgsql security invoker set search_path = public as $$
declare r record; x bigint; left_ bigint := p_amount;
begin
  for r in select id from debts
           where group_id = p_group and debtor_id = p_debtor and creditor_id = p_creditor
             and pay_method = p_method
           order by created_at, id loop
    exit when left_ <= 0;
    x := least(debt_remaining(r.id), left_);
    if x > 0 then
      insert into payments (group_id, debt_id, amount_cents, kind) values (p_group, r.id, x, p_kind);
      left_ := left_ - x;
    end if;
  end loop;
end $$;

-- 5) Compensação dentro de um único tipo (VA só compensa com VA)
create function public.settle_pair(
  p_group uuid, p_a uuid, p_b uuid, p_mode text, p_method text default 'dinheiro'
) returns void
language plpgsql security invoker set search_path = public as $$
declare sum_ab bigint; sum_ba bigint; mn bigint;
begin
  if not is_admin(p_group) then raise exception 'Só admins fazem acertos'; end if;
  if p_mode not in ('comp', 'full') then raise exception 'Modo inválido'; end if;
  if p_method not in ('dinheiro', 'va', 'vr') then raise exception 'Tipo de pagamento inválido'; end if;

  perform _lock_group(p_group);

  select coalesce(sum(debt_remaining(id)), 0) into sum_ab from debts
    where group_id = p_group and debtor_id = p_a and creditor_id = p_b and pay_method = p_method;
  select coalesce(sum(debt_remaining(id)), 0) into sum_ba from debts
    where group_id = p_group and debtor_id = p_b and creditor_id = p_a and pay_method = p_method;
  if sum_ab = 0 or sum_ba = 0 then raise exception 'Não há dívidas nos dois sentidos neste tipo'; end if;

  mn := least(sum_ab, sum_ba);
  perform _apply_payments(p_group, p_a, p_b, mn, 'compensacao', p_method);
  perform _apply_payments(p_group, p_b, p_a, mn, 'compensacao', p_method);

  if p_mode = 'full' and sum_ab <> sum_ba then
    if sum_ab > sum_ba then perform _apply_payments(p_group, p_a, p_b, sum_ab - sum_ba, 'pagamento', p_method);
    else                    perform _apply_payments(p_group, p_b, p_a, sum_ba - sum_ab, 'pagamento', p_method);
    end if;
  end if;
end $$;

-- 6) Permissões: função recriada perde as permissões e volta a ser executável por PUBLIC.
revoke execute on function public.create_expense, public._apply_payments, public.settle_pair from anon, public;
grant  execute on function public.create_expense, public._apply_payments, public.settle_pair to authenticated;

commit;

notify pgrst, 'reload schema';
