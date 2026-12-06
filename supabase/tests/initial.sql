begin;

-- Run against a clean database after the migration.
do $$
begin
  if not exists (
    select 1 from public.event_settings where name = 'Recibida Teja 2026'
      and event_date = '2026-12-17' and thesis_time = '16:00' and party_time = '19:00'
      and transfer_alias = 'facu.teggi.as' and contribution = 25000
      and venue = 'A confirmar' and account_holder = 'Pendiente de configuración'
  ) then
    raise exception 'Initial configuration does not match the event';
  end if;
end;
$$;

set local role service_role;
do $$
declare
  fingerprint text := repeat('a', 64);
begin
  assert public.confirm_guest('  José   Pérez ', true, fingerprint) = 'confirmed';
  assert public.confirm_guest('jose perez', false, fingerprint) = 'duplicate';
  assert public.confirm_guest('Ana Ramos', true, fingerprint) = 'confirmed';
  assert public.confirm_guest('Eva López', false, fingerprint) = 'confirmed';
  for attempt in 5..10 loop
    assert public.confirm_guest('jose perez', false, fingerprint) = 'duplicate';
  end loop;
  assert public.confirm_guest('Luis Díaz', false, fingerprint) = 'rate_limited';
end;
$$;
reset role;

insert into auth.users (id) values ('00000000-0000-4000-8000-000000000001');
insert into private.event_admin (user_id) values ('00000000-0000-4000-8000-000000000001');

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', true);
do $$
begin
  assert not public.is_event_admin();
  update public.guests set amount_paid = 1;
  assert not found;
  update public.event_settings set contribution = 1;
  assert not found;
end;
$$;

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);
do $$
begin
  assert public.is_event_admin();
  update public.guests set amount_paid = 30000 where full_name = 'José Pérez';
  assert found;
  update public.guests set amount_paid = 10000 where full_name = 'Ana Ramos';
  update public.guests set amount_paid = 2000 where full_name = 'Eva López';
end;
$$;
reset role;

set local role anon;
do $$
begin
  assert (select count(id) from public.guests) = 3;
  assert not has_column_privilege('public.guests', 'amount_paid', 'select');
  assert not has_table_privilege('public.guests', 'insert');
  assert not has_column_privilege('public.event_settings', 'contribution', 'update');
  assert not has_function_privilege('public.confirm_guest(text,boolean,text)', 'execute');
  assert (select payment_status from public.event_guests() where full_name = 'José Pérez') = 'paid';
  assert (select payment_status from public.event_guests() where full_name = 'Ana Ramos') = 'partial';
  assert (select payment_status from public.event_guests() where full_name = 'Eva López') = 'not_participating';
  assert (select (collected, expected, outstanding, percentage) =
    (42000::bigint, 50000::bigint, 15000::bigint, 84::numeric) from public.event_fundraising());
end;
$$;
reset role;

set local role authenticated;
do $$
begin
  update public.event_settings set contribution = 35000;
  assert found;
  assert (select (collected, expected, outstanding, percentage) =
    (42000::bigint, 70000::bigint, 30000::bigint, 60::numeric) from public.event_fundraising());
  assert (select payment_status from public.event_guests() where full_name = 'José Pérez') = 'partial';
  update public.event_settings set contribution = null;
  assert (select collected = 42000 and expected is null and outstanding is null and percentage is null
    from public.event_fundraising());
  assert (select payment_status from public.event_guests() where full_name = 'José Pérez') = 'contribution_pending';
  update public.event_settings set contribution = 0;
  assert (select collected = 42000 and expected = 0 and outstanding = 0 and percentage is null
    from public.event_fundraising());
  assert (select payment_status from public.event_guests() where full_name = 'José Pérez') = 'paid';
end;
$$;
reset role;

rollback;
