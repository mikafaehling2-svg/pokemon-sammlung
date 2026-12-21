-- Datenbank der Pokémon-Sammlung.
-- Einmal komplett im Supabase SQL Editor ausführen. Das Skript kann gefahrlos erneut laufen.

-- ---------- Profile ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text unique check (username ~ '^[a-z0-9_]{3,24}$'),
  display_name text check (char_length(display_name) <= 40),
  is_public boolean not null default false,
  created_at timestamptz not null default now()
);

-- Profil automatisch beim ersten Login anlegen
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- Sammlung ----------
create table if not exists public.collection_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  card_id text not null,                 -- TCGdex-ID, z. B. "sv03.5-006"
  status text not null default 'own' check (status in ('own', 'sell', 'sold')),
  variant text not null default 'normal' check (variant in ('normal', 'holo', 'reverse', 'firstEdition', 'promo')),
  language text not null default 'de' check (char_length(language) <= 5),
  quantity integer not null default 1 check (quantity between 1 and 999),
  buy_price numeric(10, 2) check (buy_price >= 0),
  buy_date date,
  grade numeric(3, 1) check (grade between 1 and 10 and grade * 2 = round(grade * 2)),
  grade_kind text check (grade_kind in ('estimate', 'graded')),
  grader text check (char_length(grader) <= 30),
  nm_price numeric(10, 2) check (nm_price >= 0),  -- selbst eingetragener NM-Preis
  sold_price numeric(10, 2) check (sold_price >= 0),
  note text check (char_length(note) <= 500),
  is_public boolean not null default false,       -- im öffentlichen Profil zeigen
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Note und Art gehören zusammen; die Firma nur bei echtem Grading
  constraint grade_complete check ((grade is null) = (grade_kind is null)),
  constraint grader_only_when_graded check (grader is null or grade_kind = 'graded')
);
create index if not exists collection_items_user on public.collection_items (user_id);
create index if not exists collection_items_card on public.collection_items (card_id);

-- ---------- Wunschliste ----------
create table if not exists public.wishlist_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  card_id text not null,
  target_price numeric(10, 2) check (target_price >= 0),
  note text check (char_length(note) <= 500),
  is_public boolean not null default false,
  created_at timestamptz not null default now(),
  unique (user_id, card_id)
);

-- updated_at pflegen
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;
drop trigger if exists collection_items_touch on public.collection_items;
create trigger collection_items_touch before update on public.collection_items
  for each row execute function public.touch_updated_at();

-- ---------- Zugriffsregeln (Row Level Security) ----------
alter table public.profiles enable row level security;
alter table public.collection_items enable row level security;
alter table public.wishlist_items enable row level security;

drop policy if exists "profil lesen" on public.profiles;
create policy "profil lesen" on public.profiles for select
  using (id = auth.uid() or is_public);
drop policy if exists "profil ändern" on public.profiles;
create policy "profil ändern" on public.profiles for update
  using (id = auth.uid()) with check (id = auth.uid());

-- Eigene Karten: alles. Fremde Karten: nur lesen, wenn Karte und Profil öffentlich sind.
drop policy if exists "sammlung eigene" on public.collection_items;
create policy "sammlung eigene" on public.collection_items for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "sammlung öffentlich" on public.collection_items;
create policy "sammlung öffentlich" on public.collection_items for select
  using (is_public and exists (select 1 from public.profiles p where p.id = user_id and p.is_public));

drop policy if exists "wunsch eigene" on public.wishlist_items;
create policy "wunsch eigene" on public.wishlist_items for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "wunsch öffentlich" on public.wishlist_items;
create policy "wunsch öffentlich" on public.wishlist_items for select
  using (is_public and exists (select 1 from public.profiles p where p.id = user_id and p.is_public));

-- Gäste (nicht angemeldet) dürfen öffentliche Profile sehen, aber nichts schreiben.
grant select on public.profiles, public.collection_items, public.wishlist_items to anon;
grant select, insert, update, delete on public.collection_items, public.wishlist_items to authenticated;
grant select, update on public.profiles to authenticated;
-- Preisverlauf (Schritt 3). Einmal im Supabase SQL Editor ausführen; kann gefahrlos erneut laufen.
create table if not exists public.price_history (
  card_id text not null,
  day date not null,
  trend numeric(10, 2),
  low numeric(10, 2),
  trend_rev numeric(10, 2),
  low_rev numeric(10, 2),
  primary key (card_id, day)
);

-- Preise sind öffentlich lesbar; schreiben darf nur der tägliche Lauf (Secret Key).
alter table public.price_history enable row level security;
drop policy if exists "preise lesen" on public.price_history;
create policy "preise lesen" on public.price_history for select using (true);
grant select on public.price_history to anon, authenticated;
