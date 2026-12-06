begin;
alter table public.album_settings alter column enabled set default false;
update public.album_settings set enabled = false where id and enabled;
commit;
