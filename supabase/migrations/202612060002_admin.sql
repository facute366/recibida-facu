begin;

create function private.remaining_contribution(paid integer, participating boolean, due integer)
returns integer language sql immutable set search_path = ''
as $$
  select case when not participating then 0 when due is null then null else greatest(due - paid, 0) end;
$$;

create or replace function public.event_fundraising()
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
        private.remaining_contribution(g.amount_paid, g.drinks_alcohol, s.contribution)
      ), 0) end as outstanding
    from public.guests g
  ) totals;
$$;

create function public.admin_event_guests()
returns table (
  id uuid, full_name text, drinks_alcohol boolean, amount_paid integer,
  outstanding integer, payment_status text, updated_at timestamptz
)
language sql stable security definer set search_path = ''
as $$
  select g.id, g.full_name, g.drinks_alcohol, g.amount_paid,
    private.remaining_contribution(g.amount_paid, g.drinks_alcohol, s.contribution),
    private.payment_status(g.amount_paid, g.drinks_alcohol, s.contribution), g.updated_at
  from public.guests g cross join public.event_settings s
  where (select public.is_event_admin());
$$;

create function public.admin_mark_guest_paid(guest_id uuid, guest_version timestamptz) returns boolean
language plpgsql set search_path = ''
as $$
declare
  due integer;
begin
  if not public.is_event_admin() then
    raise insufficient_privilege;
  end if;

  -- A share lock on the settings row makes this action use one committed contribution.
  select contribution into due from public.event_settings where id for share;
  if due is null then
    return false;
  end if;

  update public.guests
  set amount_paid = greatest(amount_paid, due)
  where id = guest_id and updated_at = guest_version and drinks_alcohol;
  return found;
end;
$$;

revoke all on function public.admin_event_guests(), public.admin_mark_guest_paid(uuid, timestamptz)
from public, anon, authenticated, service_role;
grant execute on function public.admin_event_guests(), public.admin_mark_guest_paid(uuid, timestamptz)
to authenticated;

commit;
