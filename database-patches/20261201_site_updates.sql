begin;
create table public._site_update (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug)<=120),
  date date not null,
  title text not null check (length(trim(title)) between 1 and 200),
  summary text not null check (length(trim(summary)) between 1 and 1000),
  category text not null check (category in ('NEW_FEATURE','IMPROVEMENT','BUG_FIX','ANNOUNCEMENT')),
  content jsonb not null check (jsonb_typeof(content)='array' and jsonb_array_length(content) between 1 and 50),
  link jsonb,
  seo_title text,
  seo_description text,
  status text not null default 'DRAFT' check (status in ('DRAFT','PUBLISHED','ARCHIVED')),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid,
  updated_by uuid,
  revision integer not null default 1
);
alter table public._site_update enable row level security;
revoke all on public._site_update from public, anon, authenticated;
grant select, insert, update, delete on public._site_update to service_role;
create index site_update_public_idx on public._site_update (date desc, slug) where status='PUBLISHED';
create function public.site_update_stamp() returns trigger language plpgsql set search_path='' as $$
begin
  if tg_op='UPDATE' then
    if old.published_at is not null and (new.slug <> old.slug or extract(year from new.date) <> extract(year from old.date)) then
      raise exception 'Published URL cannot change';
    end if;
    new.published_at := old.published_at;
    new.revision := old.revision + 1;
  end if;
  if new.status='PUBLISHED' and new.published_at is null then new.published_at := now(); end if;
  new.updated_at := now();
  return new;
end; $$;
revoke all on function public.site_update_stamp() from public, anon, authenticated;
create trigger site_update_stamp before insert or update on public._site_update for each row execute function public.site_update_stamp();
commit;
-- Seed using the companion script generated from the existing site-updates.ts before switching public traffic.
