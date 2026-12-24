-- Shared shelves. Run after schema.sql. Running it a second time is harmless.

create table if not exists public.shares (
  -- 122 random bits, made here and never by the browser, so a link can't be guessed or chosen.
  token        text primary key default replace(gen_random_uuid()::text, '-', ''),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  scope        text not null check (scope in ('year', 'all')),
  year         integer not null default 0,
  name         text not null check (char_length(btrim(name)) between 1 and 60),   -- the name visitors see
  show_ratings boolean not null default false,
  created_at   timestamptz not null default now(),
  unique (user_id, scope, year),
  check ((scope = 'all' and year = 0) or (scope = 'year' and year between 1900 and 3000))
);

-- Added later, so older links keep their notes hidden until their owner says otherwise.
alter table public.shares add column if not exists show_notes boolean not null default false;

alter table public.shares enable row level security;
drop policy if exists "Readers manage their own links" on public.shares;
create policy "Readers manage their own links" on public.shares
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Owners can make, rename and stop links. The code and the owner can't be set or changed by anyone.
revoke all on public.shares from anon, authenticated;
grant select, delete on public.shares to authenticated;
grant insert (scope, year, name, show_ratings, show_notes), update (name, show_ratings, show_notes) on public.shares to authenticated;

-- The only door for visitors. Give it a code and it returns that one shelf, or nothing.
-- It lists exactly what may be seen: finished books only, never emails, start dates, or anything
-- still being read or planned. Notes and journal entries leave only if the owner allowed it.
create or replace function public.shared_shelf(share_token text) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'name', s.name, 'scope', s.scope, 'year', s.year,
    'books', coalesce((
      select jsonb_agg(jsonb_build_object(
        'key', b.work_key, 'title', b.title, 'author', b.author, 'cover', b.cover, 'year', b.published,
        'finished', left(b.finished, case s.scope when 'year' then 7 else 4 end),
        'rating', case when s.show_ratings then b.rating else 0 end,
        'thoughts', case when s.show_notes then b.thoughts else '' end,
        'entries', case when s.show_notes then coalesce((
          select jsonb_agg(jsonb_build_object('kind', e.v -> 'kind', 'text', e.v -> 'text', 'page', e.v -> 'page', 'date', e.v -> 'date') order by e.n)
          from jsonb_array_elements(b.entries) with ordinality as e(v, n) where jsonb_typeof(e.v) = 'object'), '[]'::jsonb) else '[]'::jsonb end) order by b.finished, b.id)
      from public.books b
      where b.user_id = s.user_id and b.status = 'read'
        and (s.scope = 'all' or left(b.finished, 4) = s.year::text)), '[]'::jsonb))
  from public.shares s
  where s.token = share_token
$$;
revoke execute on function public.shared_shelf(text) from public;
grant execute on function public.shared_shelf(text) to anon, authenticated;
