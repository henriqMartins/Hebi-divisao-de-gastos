-- =====================================================================
-- Hebi — esquema do banco (Supabase / Postgres)
-- Rode este arquivo inteiro no SQL Editor do Supabase, uma vez.
-- Princípio do app: nada é apagado ao pagar. Pagamentos são registros;
-- "pago" é calculado (soma dos pagamentos válidos >= valor da dívida).
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- Tabelas ----------

create table public.groups (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 1 and 60),
  invite_code text not null unique default encode(gen_random_bytes(6), 'hex'),
  created_by  uuid not null references auth.users(id) default auth.uid(),
  created_at  timestamptz not null default now()
);

-- Uma pessoa dentro de um grupo. user_id fica nulo até ela entrar pelo convite.
create table public.members (
  id         uuid primary key default gen_random_uuid(),
  group_id   uuid not null references public.groups(id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 40),
  user_id    uuid references auth.users(id) on delete set null,
  role       text not null default 'member' check (role in ('admin', 'member')),
  created_at timestamptz not null default now(),
  unique (group_id, user_id)
);

-- O gasto original (ex.: "Pizza, R$ 120, Bianca pagou").
create table public.expenses (
  id          uuid primary key default gen_random_uuid(),
  group_id    uuid not null references public.groups(id) on delete cascade,
  description text not null check (char_length(description) between 1 and 80),
  total_cents bigint not null check (total_cents > 0),
  payer_id    uuid not null references public.members(id),
  created_by  uuid references auth.users(id) default auth.uid(),
  created_at  timestamptz not null default now()
);

-- Quem deve a quem, gerado a partir do gasto.
create table public.debts (
  id           uuid primary key default gen_random_uuid(),
  group_id     uuid not null references public.groups(id) on delete cascade,
  expense_id   uuid not null references public.expenses(id) on delete cascade,
  debtor_id    uuid not null references public.members(id),
  creditor_id  uuid not null references public.members(id),
  amount_cents bigint not null check (amount_cents > 0),
  share_count  int not null default 1,
  -- Como a dívida vai ser paga de volta. VA só compensa com VA, VR só com VR.
  pay_method   text not null default 'dinheiro' check (pay_method in ('dinheiro', 'va', 'vr')),
  created_at   timestamptz not null default now(),
  check (debtor_id <> creditor_id)
);
create index on public.debts (group_id);
create index on public.debts (debtor_id, creditor_id);
create index on public.debts (group_id, debtor_id, creditor_id, pay_method);

-- Cada pagamento (total, parcial ou compensação). Desfazer = anular (voided_at), nunca apagar.
create table public.payments (
  id           uuid primary key default gen_random_uuid(),
  group_id     uuid not null references public.groups(id) on delete cascade,
  debt_id      uuid not null references public.debts(id) on delete cascade,
  amount_cents bigint not null check (amount_cents > 0),
  kind         text not null default 'pagamento' check (kind in ('pagamento', 'compensacao')),
  created_by   uuid references auth.users(id) default auth.uid(),
  created_at   timestamptz not null default now(),
  voided_at    timestamptz,
  voided_by    uuid references auth.users(id)
);
create index on public.payments (debt_id);
create index on public.payments (group_id);

-- ---------- Funções de permissão ----------
-- security definer evita recursão das políticas ao consultar "members".

create or replace function public.is_member(g uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from members where group_id = g and user_id = auth.uid());
$$;

create or replace function public.is_admin(g uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from members where group_id = g and user_id = auth.uid() and role = 'admin');
$$;

-- ---------- Row Level Security ----------
-- Membros leem tudo do próprio grupo. Só admins escrevem.

alter table public.groups   enable row level security;
alter table public.members  enable row level security;
alter table public.expenses enable row level security;
alter table public.debts    enable row level security;
alter table public.payments enable row level security;

create policy "membros leem o grupo"   on public.groups for select using (public.is_member(id));
create policy "admins editam o grupo"  on public.groups for update using (public.is_admin(id)) with check (public.is_admin(id));

create policy "membros leem membros"   on public.members for select using (public.is_member(group_id));
create policy "admins criam membros"   on public.members for insert with check (public.is_admin(group_id));
create policy "admins editam membros"  on public.members for update using (public.is_admin(group_id)) with check (public.is_admin(group_id));
create policy "admins removem membros" on public.members for delete using (public.is_admin(group_id));

create policy "membros leem gastos"    on public.expenses for select using (public.is_member(group_id));
create policy "admins criam gastos"    on public.expenses for insert with check (public.is_admin(group_id));
create policy "admins editam gastos"   on public.expenses for update using (public.is_admin(group_id)) with check (public.is_admin(group_id));
create policy "admins apagam gastos"   on public.expenses for delete using (public.is_admin(group_id));

create policy "membros leem dívidas"   on public.debts for select using (public.is_member(group_id));
create policy "admins criam dívidas"   on public.debts for insert with check (public.is_admin(group_id));
create policy "admins editam dívidas"  on public.debts for update using (public.is_admin(group_id)) with check (public.is_admin(group_id));
create policy "admins apagam dívidas"  on public.debts for delete using (public.is_admin(group_id));

create policy "membros leem pagamentos"  on public.payments for select using (public.is_member(group_id));
create policy "admins criam pagamentos"  on public.payments for insert with check (public.is_admin(group_id));
create policy "admins anulam pagamentos" on public.payments for update using (public.is_admin(group_id)) with check (public.is_admin(group_id));
-- Sem política de delete em payments: o histórico não pode ser apagado.

-- ---------- Regras de negócio (RPC) ----------
-- Cada função roda numa transação só: ou tudo grava, ou nada grava.
-- Operações de dinheiro do mesmo grupo entram numa fila (advisory lock), então
-- dois celulares quitando ao mesmo tempo não conseguem pagar a mesma dívida duas vezes.

create or replace function public._lock_group(g uuid) returns void
language sql set search_path = public as $$
  select pg_advisory_xact_lock(hashtext(g::text));
$$;

create or replace function public.debt_remaining(p_debt uuid) returns bigint
language sql stable set search_path = public as $$
  select d.amount_cents - coalesce((select sum(p.amount_cents) from payments p
                                     where p.debt_id = d.id and p.voided_at is null), 0)
  from debts d where d.id = p_debt;
$$;

-- Cria o grupo e coloca quem criou como admin.
create or replace function public.create_group(p_name text, p_my_name text) returns uuid
language plpgsql security definer set search_path = public as $$
declare g uuid;
begin
  if auth.uid() is null then raise exception 'Faça login primeiro'; end if;
  insert into groups (name, created_by) values (trim(p_name), auth.uid()) returning id into g;
  insert into members (group_id, name, user_id, role) values (g, trim(p_my_name), auth.uid(), 'admin');
  return g;
end $$;

-- Lança um gasto dividido igualmente. A parte de quem pagou não vira dívida.
-- p_method: como as dívidas geradas vão ser pagas ('dinheiro', 'va', 'vr').
create or replace function public.create_expense(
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

-- Edita um gasto e as dívidas que ele gerou.
-- Valor: refaz a divisão entre as mesmas pessoas (mesma regra de centavos do create_expense).
--        Se o valor não mudou, as partes não são tocadas.
--        A parte de alguém nunca fica menor do que essa pessoa já pagou.
-- Tipo:  não muda se alguma dívida do gasto já entrou numa compensação (VA só compensa com VA).
create or replace function public.update_expense(
  p_expense uuid, p_description text, p_total bigint, p_method text
) returns void
language plpgsql security invoker set search_path = public as $$
declare
  g uuid; old_total bigint; n int; base bigint; rest bigint; i int := 0; amt bigint; paid bigint; r record;
begin
  select group_id, total_cents into g, old_total from expenses where id = p_expense;
  if g is null then raise exception 'Lançamento não encontrado'; end if;
  if not is_admin(g) then raise exception 'Só admins editam lançamentos'; end if;
  if char_length(trim(coalesce(p_description, ''))) not between 1 and 80 then raise exception 'Descrição inválida'; end if;
  if p_total is null or p_total <= 0 then raise exception 'Valor inválido'; end if;
  if p_method not in ('dinheiro', 'va', 'vr') then raise exception 'Tipo de pagamento inválido'; end if;

  perform _lock_group(g);

  select max(share_count) into n from debts where expense_id = p_expense;
  if n is null then raise exception 'Este lançamento não tem pendências'; end if;

  if exists (select 1 from debts d join payments p on p.debt_id = d.id
             where d.expense_id = p_expense and p.voided_at is null and p.kind = 'compensacao'
               and d.pay_method <> p_method) then
    raise exception 'Este lançamento já entrou numa compensação, então o tipo não pode mudar';
  end if;

  if p_total <> old_total then
    if p_total < n then raise exception 'O valor precisa ser de pelo menos 1 centavo por pessoa'; end if;
    base := p_total / n;
    rest := p_total - base * n;
    for r in select id from debts where expense_id = p_expense order by created_at, id loop
      i := i + 1;
      amt := base + case when i <= rest then 1 else 0 end;
      select coalesce(sum(amount_cents), 0) into paid from payments where debt_id = r.id and voided_at is null;
      if amt < paid then
        raise exception 'Alguém já pagou R$ % deste lançamento. A parte dessa pessoa não pode ficar menor que isso',
          replace(to_char(paid / 100.0, 'FM999999990.00'), '.', ',');
      end if;
      update debts set amount_cents = amt where id = r.id;
    end loop;
  end if;

  update debts set pay_method = p_method where expense_id = p_expense and pay_method <> p_method;
  update expenses set description = trim(p_description), total_cents = p_total where id = p_expense;
end $$;

-- Registra um pagamento (total ou parcial). Nunca passa do que falta.
create or replace function public.add_payment(p_debt uuid, p_amount bigint) returns bigint
language plpgsql security invoker set search_path = public as $$
declare g uuid; x bigint;
begin
  select group_id into g from debts where id = p_debt;
  if g is null then raise exception 'Pendência não encontrada'; end if;
  if not is_admin(g) then raise exception 'Só admins registram pagamentos'; end if;
  perform _lock_group(g);
  x := least(p_amount, debt_remaining(p_debt));
  if x <= 0 then raise exception 'Nada a pagar nesta pendência'; end if;
  insert into payments (group_id, debt_id, amount_cents, kind) values (g, p_debt, x, 'pagamento');
  return x;
end $$;

-- Desfaz o último pagamento válido (anula, não apaga).
create or replace function public.void_last_payment(p_debt uuid) returns void
language plpgsql security invoker set search_path = public as $$
declare g uuid; p uuid;
begin
  select group_id into g from debts where id = p_debt;
  if g is null or not is_admin(g) then raise exception 'Só admins desfazem pagamentos'; end if;
  perform _lock_group(g);
  select id into p from payments where debt_id = p_debt and voided_at is null
    order by created_at desc, id desc limit 1;
  if p is null then raise exception 'Não há pagamento para desfazer'; end if;
  update payments set voided_at = now(), voided_by = auth.uid() where id = p;
end $$;

-- Apaga uma pendência lançada por engano (só se não tiver nenhum pagamento).
create or replace function public.delete_debt(p_debt uuid) returns void
language plpgsql security invoker set search_path = public as $$
declare g uuid; e uuid;
begin
  select group_id, expense_id into g, e from debts where id = p_debt;
  if g is null or not is_admin(g) then raise exception 'Só admins apagam pendências'; end if;
  perform _lock_group(g);
  if exists (select 1 from payments where debt_id = p_debt) then
    raise exception 'Esta pendência já tem pagamentos e não pode ser apagada';
  end if;
  delete from debts where id = p_debt;
  delete from expenses where id = e and not exists (select 1 from debts where expense_id = e);
end $$;

-- Distribui um valor entre as dívidas de um sentido (devedor -> credor) e de um tipo, das mais antigas para as mais novas.
create or replace function public._apply_payments(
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

-- Compensação entre duas pessoas, dentro de um único tipo (VA só compensa com VA).
-- 'comp': abate o valor que se anula e deixa a diferença em aberto.
-- 'full': compensa e registra a diferença como paga (quita tudo dos dois lados naquele tipo).
create or replace function public.settle_pair(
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

-- ---------- Convites ----------

-- Mostra o grupo do convite e as pessoas que ainda não têm conta vinculada.
create or replace function public.get_invite(p_code text)
returns table (group_id uuid, group_name text, open_members jsonb, already_member boolean)
language sql stable security definer set search_path = public as $$
  select g.id, g.name,
         coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'name', m.name) order by m.created_at)
                   from members m where m.group_id = g.id and m.user_id is null), '[]'::jsonb),
         exists (select 1 from members m where m.group_id = g.id and m.user_id = auth.uid())
  from groups g where g.invite_code = p_code;
$$;

-- Entra no grupo: assume uma pessoa já cadastrada (p_member) ou cria uma nova (p_new_name).
create or replace function public.join_group(p_code text, p_member uuid default null, p_new_name text default null)
returns uuid
language plpgsql security definer set search_path = public as $$
declare g uuid;
begin
  if auth.uid() is null then raise exception 'Faça login primeiro'; end if;
  select id into g from groups where invite_code = p_code;
  if g is null then raise exception 'Convite inválido'; end if;
  if exists (select 1 from members where group_id = g and user_id = auth.uid()) then return g; end if;

  if p_member is not null then
    update members set user_id = auth.uid() where id = p_member and group_id = g and user_id is null;
    if not found then raise exception 'Essa pessoa já foi vinculada a outra conta'; end if;
  elsif coalesce(trim(p_new_name), '') <> '' then
    insert into members (group_id, name, user_id, role) values (g, trim(p_new_name), auth.uid(), 'member');
  else
    raise exception 'Escolha quem você é no grupo';
  end if;
  return g;
end $$;

-- Gera um novo código de convite (o link anterior para de funcionar).
create or replace function public.rotate_invite(p_group uuid) returns text
language plpgsql security invoker set search_path = public as $$
declare c text := encode(gen_random_bytes(6), 'hex');
begin
  if not is_admin(p_group) then raise exception 'Só admins geram convites'; end if;
  update groups set invite_code = c where id = p_group;
  return c;
end $$;

-- ---------- Permissões de execução ----------
revoke execute on all functions in schema public from anon, public;
grant execute on function public.create_group, public.create_expense, public.update_expense, public.add_payment,
  public.void_last_payment, public.delete_debt, public.settle_pair, public._apply_payments, public._lock_group,
  public.get_invite, public.join_group, public.rotate_invite, public.debt_remaining,
  public.is_member, public.is_admin to authenticated;

-- ---------- Permissões de tabela ----------
-- Projetos novos do Supabase não expõem tabelas do schema public automaticamente.
-- O acesso real continua filtrado pelas políticas de RLS acima.
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.groups, public.members, public.expenses,
  public.debts, public.payments to authenticated;

-- ---------- Realtime (atualização ao vivo entre celulares) ----------
alter publication supabase_realtime add table public.members, public.expenses, public.debts, public.payments;
