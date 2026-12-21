-- Chat, „Wer hat die Karte?“ und eigene Grading-Preise.
-- Einmal im Supabase SQL Editor ausführen; kann gefahrlos erneut laufen.

-- ---------- Eigene Verkaufspreise je Note ----------
alter table public.collection_items add column if not exists grade_prices jsonb not null default '{}'::jsonb;

-- ---------- Nachrichten ----------
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  sender uuid not null default auth.uid() references auth.users (id) on delete cascade,
  recipient uuid not null references auth.users (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  card_id text,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  check (sender <> recipient)
);
create index if not exists messages_pair on public.messages (least(sender, recipient), greatest(sender, recipient), created_at);
create index if not exists messages_unread on public.messages (recipient) where read_at is null;

alter table public.messages enable row level security;
drop policy if exists "nachricht lesen" on public.messages;
create policy "nachricht lesen" on public.messages for select
  using (auth.uid() in (sender, recipient));
drop policy if exists "als gelesen markieren" on public.messages;
create policy "als gelesen markieren" on public.messages for update
  using (recipient = auth.uid()) with check (recipient = auth.uid());
drop policy if exists "eigene nachricht löschen" on public.messages;
create policy "eigene nachricht löschen" on public.messages for delete
  using (sender = auth.uid());
revoke update on public.messages from authenticated;
grant select, insert, delete on public.messages to authenticated;
grant update (read_at) on public.messages to authenticated;

-- ---------- Blockieren ----------
create table if not exists public.blocks (
  blocker uuid not null default auth.uid() references auth.users (id) on delete cascade,
  blocked uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker, blocked)
);
alter table public.blocks enable row level security;
drop policy if exists "eigene sperren" on public.blocks;
create policy "eigene sperren" on public.blocks for all
  using (blocker = auth.uid()) with check (blocker = auth.uid());
grant select, insert, delete on public.blocks to authenticated;

-- Senden (braucht die Tabelle blocks: Gesperrte können nicht schreiben)
drop policy if exists "nachricht senden" on public.messages;
create policy "nachricht senden" on public.messages for insert
  with check (sender = auth.uid() and recipient <> auth.uid() and not exists (
    select 1 from public.blocks b where b.blocker = recipient and b.blocked = auth.uid()));

-- Live-Updates für den Chat
do $$
begin
  alter publication supabase_realtime add table public.messages;
exception when duplicate_object then null;
end $$;

-- ---------- Wer hat die Karte? ----------
-- Fremde: nur Karten „zu verkaufen“. Freunde: alles außer verkauft/verborgen. Nie Kaufpreise oder Notizen.
create or replace function public.card_owners(p_card text)
returns table (user_id uuid, username text, display_name text, avatar_url text, variant text, quantity int,
               grade numeric, grade_kind text, grader text, for_sale boolean, friend boolean)
language sql stable security definer set search_path = ''
as $$
  select c.user_id, p.username, p.display_name, p.avatar_url, c.variant, c.quantity,
         c.grade, c.grade_kind, c.grader, c.status = 'sell', public.is_friend(c.user_id)
  from public.collection_items c
  join public.profiles p on p.id = c.user_id
  where c.card_id = p_card
    and c.user_id <> auth.uid()
    and p.username is not null
    and (c.status = 'sell' or (public.is_friend(c.user_id) and c.status <> 'sold' and not c.hidden_from_friends))
    and not exists (select 1 from public.blocks b where b.blocker = c.user_id and b.blocked = auth.uid())
  order by (c.status = 'sell') desc, p.username;
$$;
revoke all on function public.card_owners(text) from public, anon;
grant execute on function public.card_owners(text) to authenticated;
