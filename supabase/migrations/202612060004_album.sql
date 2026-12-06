begin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('recibida-album', 'recibida-album', false, 1048576, array['image/webp', 'image/jpeg']);

-- Broad policies from other buckets must not grant access to this private bucket.
create policy album_private_objects on storage.objects as restrictive for all to anon, authenticated
using (bucket_id <> 'recibida-album') with check (bucket_id <> 'recibida-album');

create table public.album_settings (
  id boolean primary key default true check (id),
  enabled boolean not null default true
);
insert into public.album_settings default values;
alter table public.album_settings enable row level security;
revoke all on public.album_settings from public, anon, authenticated, service_role;
grant select on public.album_settings to anon, authenticated, service_role;
grant update (enabled) on public.album_settings to service_role;
create policy album_settings_read on public.album_settings for select to anon, authenticated using (true);

create table public.album_photos (
  id uuid primary key,
  path text not null unique,
  thumbnail text not null unique,
  bytes integer not null check (bytes > 0 and bytes <= 700000),
  thumbnail_bytes integer not null check (thumbnail_bytes > 0 and thumbnail_bytes <= 100000),
  created_at timestamptz not null default now()
);
create index album_photos_latest on public.album_photos (created_at desc, id desc);
alter table public.album_photos enable row level security;
revoke all on public.album_photos from public, anon, authenticated, service_role;
grant select on public.album_photos to anon, authenticated, service_role;
grant delete on public.album_photos to service_role;
create policy album_photos_read on public.album_photos for select to anon, authenticated using (true);

create table private.album_uploads (
  id uuid primary key default gen_random_uuid(),
  expires_at timestamptz not null default (now() + interval '130 minutes'),
  claimed_at timestamptz
);
create index album_uploads_expires on private.album_uploads (expires_at);

create table private.album_rate (
  window_start timestamptz not null,
  fingerprint text not null,
  reserved integer not null,
  primary key (window_start, fingerprint)
);

create function private.album_storage()
returns table (album_bytes bigint, project_bytes bigint, reserved_bytes bigint, limit_bytes bigint)
language sql stable set search_path = ''
as $$
  select
    coalesce(sum((metadata->>'size')::bigint) filter (where bucket_id = 'recibida-album'), 0)::bigint,
    coalesce(sum((metadata->>'size')::bigint), 0)::bigint,
    (select count(*) * 1148576 from private.album_uploads where expires_at > now()),
    800000000::bigint
  from storage.objects;
$$;

create function public.album_storage_usage()
returns table (album_bytes bigint, project_bytes bigint, reserved_bytes bigint, limit_bytes bigint)
language sql stable security definer set search_path = ''
as $$ select * from private.album_storage(); $$;

create function public.reserve_album_uploads(quantity integer, source_hash text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  accepting boolean;
  storage_usage record;
  window_time timestamptz := date_trunc('hour', now());
  tickets jsonb;
begin
  if quantity is null or quantity not between 1 and 10 or source_hash is null or source_hash !~ '^[0-9a-f]{64}$' then
    raise invalid_parameter_value;
  end if;

  select enabled into accepting from public.album_settings where id for update;
  if not accepting then return jsonb_build_object('error', 'closed'); end if;

  delete from private.album_rate where window_start < window_time;
  if exists (
    select 1 from private.album_rate
    where window_start = window_time and (
      (fingerprint = source_hash and reserved + quantity > 60)
      or (fingerprint = 'global' and reserved + quantity > 250)
    )
  ) then
    return jsonb_build_object('error', 'rate');
  end if;

  select * into storage_usage from private.album_storage();
  if storage_usage.project_bytes + storage_usage.reserved_bytes + quantity * 1148576 > storage_usage.limit_bytes then
    return jsonb_build_object('error', 'capacity');
  end if;

  insert into private.album_rate as r (window_start, fingerprint, reserved)
    values (window_time, source_hash, quantity), (window_time, 'global', quantity)
    on conflict (window_start, fingerprint) do update set reserved = r.reserved + excluded.reserved;
  with slots as (
    insert into private.album_uploads (id)
      select gen_random_uuid() from generate_series(1, quantity)
      returning id
  )
  select jsonb_agg(id) into tickets from slots;
  return jsonb_build_object('ids', tickets);
end;
$$;

create function public.claim_album_upload(photo_id uuid)
returns text language plpgsql security definer set search_path = ''
as $$
begin
  if exists (select 1 from public.album_photos where id = photo_id) then return 'ready'; end if;
  if not (select enabled from public.album_settings where id) then return 'closed'; end if;

  update private.album_uploads set claimed_at = now()
  where id = photo_id and expires_at > now() + interval '10 minutes'
    and (claimed_at is null or claimed_at < now() - interval '2 minutes');
  if found then return 'claimed'; end if;
  return 'unavailable';
end;
$$;

create function public.publish_album_photo(photo_id uuid, full_bytes integer, small_bytes integer)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare accepting boolean;
begin
  select enabled into accepting from public.album_settings where id for share;
  if not accepting or not exists (
    select 1 from private.album_uploads where id = photo_id and claimed_at > now() - interval '2 minutes'
  ) then return false; end if;

  insert into public.album_photos (id, path, thumbnail, bytes, thumbnail_bytes)
  values (photo_id, photo_id::text || '.webp', photo_id::text || '-thumb.webp', full_bytes, small_bytes)
  on conflict (id) do nothing;
  return true;
end;
$$;

create function public.expired_album_uploads()
returns setof uuid language plpgsql security definer set search_path = ''
as $$
begin
  delete from private.album_uploads u where u.expires_at <= now()
    and exists (select 1 from public.album_photos p where p.id = u.id);
  return query select u.id from private.album_uploads u where u.expires_at <= now()
    order by u.expires_at limit 50;
end;
$$;

create function public.clear_album_uploads(photo_ids uuid[])
returns void language sql security definer set search_path = ''
as $$
  delete from private.album_uploads where id = any(photo_ids) and expires_at <= now();
$$;

revoke all on function public.album_storage_usage(), public.reserve_album_uploads(integer, text),
  public.claim_album_upload(uuid), public.publish_album_photo(uuid, integer, integer),
  public.expired_album_uploads(), public.clear_album_uploads(uuid[]) from public, anon, authenticated, service_role;
grant execute on function public.album_storage_usage(), public.reserve_album_uploads(integer, text),
  public.claim_album_upload(uuid), public.publish_album_photo(uuid, integer, integer),
  public.expired_album_uploads(), public.clear_album_uploads(uuid[]) to service_role;

alter publication supabase_realtime add table public.album_photos, public.album_settings;
commit;
