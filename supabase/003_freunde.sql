-- Benutzernamen, Freunde und Tausch-Treffer. Einmal im Supabase SQL Editor ausführen; kann gefahrlos erneut laufen.

-- ---------- Profile: Bild, Suche ----------
alter table public.profiles add column if not exists avatar_url text;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name, avatar_url)
  values (new.id,
          coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)),
          new.raw_user_meta_data ->> 'avatar_url')
  on conflict (id) do nothing;
  return new;
end;
$$;

-- Profile für bereits angemeldete Nutzer nachtragen
insert into public.profiles (id, display_name, avatar_url)
select u.id, coalesce(u.raw_user_meta_data ->> 'full_name', split_part(u.email, '@', 1)), u.raw_user_meta_data ->> 'avatar_url'
from auth.users u
on conflict (id) do nothing;

-- Angemeldete Nutzer dürfen Profile finden (nur Benutzername, Anzeigename, Bild – keine E-Mail).
drop policy if exists "profil lesen" on public.profiles;
create policy "profil lesen" on public.profiles for select
  using (id = auth.uid() or is_public or auth.role() = 'authenticated');
drop policy if exists "profil anlegen" on public.profiles;
create policy "profil anlegen" on public.profiles for insert
  with check (id = auth.uid());
grant insert on public.profiles to authenticated;

-- Benutzernamen ohne Rücksicht auf Groß-/Kleinschreibung eindeutig
create unique index if not exists profiles_username_lower on public.profiles (lower(username));

-- ---------- Karten vor Freunden verbergen ----------
alter table public.collection_items add column if not exists hidden_from_friends boolean not null default false;
alter table public.wishlist_items add column if not exists hidden_from_friends boolean not null default false;

-- ---------- Freundschaften ----------
create table if not exists public.friendships (
  id uuid primary key default gen_random_uuid(),
  requester uuid not null default auth.uid() references auth.users (id) on delete cascade,
  addressee uuid not null references auth.users (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  check (requester <> addressee)
);
create unique index if not exists friendships_pair on public.friendships (least(requester, addressee), greatest(requester, addressee));

alter table public.friendships enable row level security;
drop policy if exists "freundschaft lesen" on public.friendships;
create policy "freundschaft lesen" on public.friendships for select
  using (auth.uid() in (requester, addressee));
drop policy if exists "anfrage senden" on public.friendships;
create policy "anfrage senden" on public.friendships for insert
  with check (requester = auth.uid() and status = 'pending');
drop policy if exists "anfrage annehmen" on public.friendships;
create policy "anfrage annehmen" on public.friendships for update
  using (addressee = auth.uid()) with check (addressee = auth.uid() and status = 'accepted');
drop policy if exists "freundschaft beenden" on public.friendships;
create policy "freundschaft beenden" on public.friendships for delete
  using (auth.uid() in (requester, addressee));
grant select, insert, update, delete on public.friendships to authenticated;

create or replace function public.is_friend(other uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.friendships f
    where f.status = 'accepted'
      and ((f.requester = auth.uid() and f.addressee = other) or (f.addressee = auth.uid() and f.requester = other))
  );
$$;

-- Sammlung eines Freundes – ohne Kaufpreise, Notizen und verborgene Karten
create or replace function public.friend_collection(friend uuid)
returns table (card_id text, status text, variant text, language text, quantity integer, grade numeric, grade_kind text, grader text)
language sql stable security definer set search_path = ''
as $$
  select c.card_id, c.status, c.variant, c.language, c.quantity, c.grade, c.grade_kind, c.grader
  from public.collection_items c
  where c.user_id = friend and public.is_friend(friend) and not c.hidden_from_friends and c.status <> 'sold'
  order by c.created_at desc;
$$;

create or replace function public.friend_wishlist(friend uuid)
returns table (card_id text)
language sql stable security definer set search_path = ''
as $$
  select w.card_id from public.wishlist_items w
  where w.user_id = friend and public.is_friend(friend) and not w.hidden_from_friends
  order by w.created_at desc;
$$;

-- Tausch-Treffer: Freund verkauft, was ich suche (they_sell) – und umgekehrt (i_sell)
create or replace function public.trade_matches()
returns table (friend uuid, card_id text, direction text)
language sql stable security definer set search_path = ''
as $$
  with friends as (
    select case when f.requester = auth.uid() then f.addressee else f.requester end as id
    from public.friendships f
    where f.status = 'accepted' and auth.uid() in (f.requester, f.addressee)
  )
  select distinct fr.id, c.card_id, 'they_sell'
  from friends fr
  join public.collection_items c on c.user_id = fr.id and c.status = 'sell' and not c.hidden_from_friends
  join public.wishlist_items w on w.user_id = auth.uid() and w.card_id = c.card_id
  union
  select distinct fr.id, c.card_id, 'i_sell'
  from friends fr
  join public.wishlist_items w on w.user_id = fr.id and not w.hidden_from_friends
  join public.collection_items c on c.user_id = auth.uid() and c.status = 'sell' and c.card_id = w.card_id;
$$;

revoke execute on function public.friend_collection(uuid), public.friend_wishlist(uuid), public.trade_matches(), public.is_friend(uuid) from anon, public;
grant execute on function public.friend_collection(uuid), public.friend_wishlist(uuid), public.trade_matches(), public.is_friend(uuid) to authenticated;
