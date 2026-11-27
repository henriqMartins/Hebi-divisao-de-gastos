-- =====================================================================
-- 003 — Editar lançamento (descrição, valor e tipo de pagamento)
-- Para bancos criados antes desta mudança. O schema.sql já inclui tudo isto.
-- =====================================================================
begin;

-- Admins passam a poder atualizar gastos e dívidas (a função abaixo roda com a permissão de quem chama).
create policy "admins editam gastos"   on public.expenses for update using (public.is_admin(group_id)) with check (public.is_admin(group_id));
create policy "admins editam dívidas"  on public.debts    for update using (public.is_admin(group_id)) with check (public.is_admin(group_id));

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

revoke execute on function public.update_expense from anon, public;
grant  execute on function public.update_expense to authenticated;

commit;

notify pgrst, 'reload schema';
