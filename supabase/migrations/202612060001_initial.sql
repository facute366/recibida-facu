begin;

create schema private;
revoke all on schema private from public;
create extension if not exists unaccent with schema extensions;

create table private.event_admin (
  singleton boolean primary key default true check (singleton),
  user_id uuid not null references auth.users(id) on delete cascade
);

create function public.is_event_admin() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from private.event_admin where user_id = auth.uid());
$$;

create function private.normalize_name(value text) returns text
language sql stable set search_path = ''
as $$
  select lower(extensions.unaccent(btrim(regexp_replace(normalize(value, NFC), '[[:space:]]+', ' ', 'g'))));
$$;

create table public.guests (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (char_length(full_name) between 3 and 100),
  normalized_name text not null unique,
  drinks_alcohol boolean not null default false,
  amount_paid integer not null default 0 check (amount_paid >= 0),
  confirmed_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.event_settings (
  id boolean primary key default true check (id),
  name text not null check (btrim(name) <> ''),
  event_date date not null,
  thesis_time time not null,
  party_time time not null,
  venue text,
  transfer_alias text,
  account_holder text,
  contribution integer check (contribution >= 0),
  updated_at timestamptz not null default now()
);

insert into public.event_settings
  (name, event_date, thesis_time, party_time, venue, transfer_alias, account_holder, contribution)
values
  ('Recibida Facu 2026', '2026-12-17', '16:00', '19:00', 'A confirmar',
   'facu.teggi.as', 'Pendiente de configuración', 25000);

create function private.prepare_guest() returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.full_name := btrim(regexp_replace(normalize(new.full_name, NFC), '[[:space:]]+', ' ', 'g'));
  if new.full_name !~ '^[[:alpha:]][[:alpha:] .''’\-]* [[:alpha:]][[:alpha:] .''’\-]*$' then
    raise check_violation using message = 'Se requiere nombre y apellido';
  end if;
  new.normalized_name := private.normalize_name(new.full_name);
  if tg_op = 'UPDATE' then
    new.updated_at := now();
  end if;
  return new;
end;
$$;

create function private.touch_settings() returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- These triggers must also work for authenticated writes to public tables.
alter function private.prepare_guest() security definer;

create trigger prepare_guest before insert or update on public.guests
for each row execute function private.prepare_guest();
create trigger touch_settings before update on public.event_settings
for each row execute function private.touch_settings();

alter table public.guests enable row level security;
alter table public.event_settings enable row level security;

revoke all on public.guests, public.event_settings from public, anon, authenticated, service_role;
grant select (id, full_name, drinks_alcohol, confirmed_at, updated_at) on public.guests to anon;
grant select, insert, update, delete on public.guests to authenticated;
grant select on public.event_settings to anon, authenticated;
grant update (name, event_date, thesis_time, party_time, venue, transfer_alias, account_holder, contribution)
  on public.event_settings to authenticated;

create policy guests_public_read on public.guests for select to anon using (true);
create policy guests_admin on public.guests for all to authenticated
  using ((select public.is_event_admin())) with check ((select public.is_event_admin()));
create policy settings_public_read on public.event_settings for select to anon, authenticated using (true);
create policy settings_admin_update on public.event_settings for update to authenticated
  using ((select public.is_event_admin())) with check ((select public.is_event_admin()));

create function private.payment_status(paid integer, participating boolean, due integer) returns text
language sql immutable set search_path = ''
as $$
  select case
    when not participating then 'not_participating'
    when due is null then 'contribution_pending'
    when paid >= due then 'paid'
    when paid > 0 then 'partial'
    else 'unpaid'
  end;
$$;

create function public.event_guests()
returns table (id uuid, full_name text, drinks_alcohol boolean, confirmed_at timestamptz, payment_status text)
language sql stable security definer set search_path = ''
as $$
  select g.id, g.full_name, g.drinks_alcohol, g.confirmed_at,
    private.payment_status(g.amount_paid, g.drinks_alcohol, s.contribution)
  from public.guests g cross join public.event_settings s;
$$;

create function public.event_fundraising()
returns table (collected bigint, expected bigint, outstanding bigint, percentage numeric)
language sql stable security definer set search_path = ''
as $$
  select totals.collected, totals.expected, totals.outstanding,
    round(100.0 * totals.collected / nullif(totals.expected, 0), 2)
  from public.event_settings s
  cross join lateral (
    select coalesce(sum(g.amount_paid), 0) as collected,
      count(*) filter (where g.drinks_alcohol) * s.contribution as expected,
      case when s.contribution is not null then coalesce(sum(
        greatest(s.contribution - g.amount_paid, 0)
      ) filter (where g.drinks_alcohol), 0) end as outstanding
    from public.guests g
  ) totals;
$$;

create table private.rsvp_rate_limits (
  fingerprint text primary key,
  window_start timestamptz not null,
  attempts integer not null
);
create index on private.rsvp_rate_limits (window_start);

create function public.confirm_guest(name_input text, wants_alcohol boolean, fingerprint_input text)
returns text language plpgsql volatile security definer set search_path = ''
as $$
declare
  window_time timestamptz := date_trunc('hour', statement_timestamp());
  count_attempts integer;
  new_guest_id uuid;
begin
  if fingerprint_input is null or fingerprint_input !~ '^[0-9a-f]{64}$' then
    raise invalid_parameter_value;
  end if;

  delete from private.rsvp_rate_limits where window_start < window_time - interval '1 hour';
  insert into private.rsvp_rate_limits as r (fingerprint, window_start, attempts)
    values (fingerprint_input, window_time, 1)
  on conflict (fingerprint) do update set
    attempts = case when r.window_start = excluded.window_start then r.attempts + 1 else 1 end,
    window_start = excluded.window_start
  where r.window_start < excluded.window_start or r.attempts < 10
  returning attempts into count_attempts;
  if not found then
    return 'rate_limited';
  end if;

  insert into public.guests (full_name, drinks_alcohol)
    values (name_input, wants_alcohol)
  on conflict (normalized_name) do nothing
  returning id into new_guest_id;
  if new_guest_id is null then
    return 'duplicate';
  end if;
  return 'confirmed';
end;
$$;

revoke all on function public.is_event_admin(), public.event_guests(), public.event_fundraising(),
  public.confirm_guest(text, boolean, text) from public, anon, authenticated, service_role;
grant execute on function public.is_event_admin() to authenticated;
grant execute on function public.event_guests(), public.event_fundraising() to anon, authenticated;
grant execute on function public.confirm_guest(text, boolean, text) to service_role;

alter publication supabase_realtime add table public.guests, public.event_settings;
commit;
