-- Bookkeep database. Paste this whole file into the Supabase SQL editor and press Run.
-- Running it a second time is harmless.

create table if not exists public.books (
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id          text not null check (id ~ '^[A-Za-z0-9_-]{1,40}$'),
  work_key    text not null default '',            -- Open Library's id for the book
  title       text not null check (length(title) <= 500),
  author      text not null default '' check (length(author) <= 500),
  cover       bigint,                              -- Open Library's cover number
  published   integer,
  publisher   text not null default '' check (length(publisher) <= 300),
  pages       integer,
  description text not null default '' check (length(description) <= 20000),
  status      text not null check (status in ('want', 'reading', 'read')),
  format      text not null check (format in ('physical', 'ebook', 'audiobook')),
  plan_year   integer,
  rating      integer not null default 0 check (rating between 0 and 5),
  page        integer not null default 0,
  added       text not null default '',
  started     text not null default '',
  finished    text not null default '',            -- a full date, or only a year
  thoughts    text not null default '' check (length(thoughts) <= 200000),
  entries     jsonb not null default '[]' check (jsonb_typeof(entries) = 'array' and pg_column_size(entries) < 5000000),
  primary key (user_id, id)
);

create table if not exists public.goals (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  year    integer not null check (year between 1900 and 3000),
  goal    integer not null check (goal between 1 and 1000),
  primary key (user_id, year)
);

-- Row level security: the database itself checks who is asking, on every request.
-- Someone who is signed in can reach their own rows and nobody else's.
alter table public.books enable row level security;
alter table public.goals enable row level security;

drop policy if exists "Readers manage their own books" on public.books;
create policy "Readers manage their own books" on public.books
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Readers manage their own goals" on public.goals;
create policy "Readers manage their own goals" on public.goals
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Signed-in readers may use the tables. Visitors who are not signed in get nothing.
revoke all on public.books, public.goals from anon, authenticated;
grant select, insert, update, delete on public.books, public.goals to authenticated;

-- Lets readers delete their own account. Their books and goals go with it.
create or replace function public.delete_my_account() returns void
language sql security definer set search_path = ''
as $$ delete from auth.users where id = (select auth.uid()) $$;
revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
