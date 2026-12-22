-- Ausgaben (Reiter „Ausgaben“ in der Sammlung). Einmal im Supabase SQL Editor ausführen; kann gefahrlos erneut laufen.
-- Nur der Besitzer sieht seine Ausgaben, Freunde und Fremde nie.

create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null default 'sealed' check (kind in ('sealed', 'single', 'grading', 'shipping', 'accessory', 'other')),
  title text not null check (char_length(title) between 1 and 120),
  set_id text,
  amount numeric(10, 2) not null check (amount >= 0),
  spent_on date not null default current_date,
  shop text check (shop is null or char_length(shop) <= 80),
  note text check (note is null or char_length(note) <= 500),
  created_at timestamptz not null default now()
);
create index if not exists expenses_user on public.expenses (user_id, spent_on desc);

alter table public.expenses enable row level security;

drop policy if exists "ausgaben eigene" on public.expenses;
create policy "ausgaben eigene" on public.expenses for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

revoke all on public.expenses from anon;
grant select, insert, update, delete on public.expenses to authenticated;
