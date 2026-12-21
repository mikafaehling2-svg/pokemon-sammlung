-- Eigene Ordner in der Sammlung. Einmal im Supabase SQL Editor ausführen; kann gefahrlos erneut laufen.
-- Eine Karte (Sammlungseintrag) kann in mehreren Ordnern liegen. Freunde sehen Ordner, außer du schaltest es pro Ordner ab.

create table if not exists public.folders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  visible_to_friends boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists folders_user on public.folders (user_id);

create table if not exists public.folder_items (
  folder_id uuid not null references public.folders (id) on delete cascade,
  item_id uuid not null references public.collection_items (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  added_at timestamptz not null default now(),
  primary key (folder_id, item_id)
);
create index if not exists folder_items_user on public.folder_items (user_id);

alter table public.folders enable row level security;
alter table public.folder_items enable row level security;

drop policy if exists "ordner eigene" on public.folders;
create policy "ordner eigene" on public.folders for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Nur eigene Einträge in eigene Ordner legen
drop policy if exists "ordnerinhalt eigene" on public.folder_items;
create policy "ordnerinhalt eigene" on public.folder_items for all
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.folders f where f.id = folder_id and f.user_id = auth.uid())
    and exists (select 1 from public.collection_items c where c.id = item_id and c.user_id = auth.uid())
  );

grant select, insert, update, delete on public.folders, public.folder_items to authenticated;

-- Ordner eines Freundes: Name und Karten (ohne verborgene und verkaufte Karten)
create or replace function public.friend_folders(friend uuid)
returns table (id uuid, name text, cards text[])
language sql stable security definer set search_path = ''
as $$
  select f.id, f.name,
         coalesce(array_agg(c.card_id order by fi.added_at desc) filter (where c.id is not null), '{}')
  from public.folders f
  left join public.folder_items fi on fi.folder_id = f.id
  left join public.collection_items c on c.id = fi.item_id and not c.hidden_from_friends and c.status <> 'sold'
  where f.user_id = friend and f.visible_to_friends and public.is_friend(friend)
  group by f.id, f.name, f.created_at
  order by f.created_at;
$$;
revoke all on function public.friend_folders(uuid) from public, anon;
grant execute on function public.friend_folders(uuid) to authenticated;
