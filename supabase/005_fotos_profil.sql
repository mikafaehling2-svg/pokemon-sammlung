-- Schritt 4: eigene Fotos und öffentliches Profil.
-- Einmal im Supabase SQL Editor ausführen; kann gefahrlos erneut laufen.

-- ---------- Eigene Fotos ----------
alter table public.collection_items add column if not exists photo_path text check (char_length(photo_path) <= 200);

-- Speicher-Ordner „fotos“: Bilder sind über ihren (zufälligen) Link lesbar,
-- hochladen/ändern/löschen darf jeder nur im eigenen Unterordner <user-id>/…
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos', 'fotos', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = 5242880, allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

drop policy if exists "fotos hochladen" on storage.objects;
create policy "fotos hochladen" on storage.objects for insert to authenticated
  with check (bucket_id = 'fotos' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "fotos ändern" on storage.objects;
create policy "fotos ändern" on storage.objects for update to authenticated
  using (bucket_id = 'fotos' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "fotos löschen" on storage.objects;
create policy "fotos löschen" on storage.objects for delete to authenticated
  using (bucket_id = 'fotos' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "fotos eigene lesen" on storage.objects;
create policy "fotos eigene lesen" on storage.objects for select to authenticated
  using (bucket_id = 'fotos' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------- Öffentliches Profil ----------
-- Bisher durften Gäste öffentliche Einträge direkt lesen – samt Kaufpreis und Notiz.
-- Das wird abgeschaltet; stattdessen liefert public_profile() nur unbedenkliche Felder.
drop policy if exists "sammlung öffentlich" on public.collection_items;
drop policy if exists "wunsch öffentlich" on public.wishlist_items;
revoke select on public.collection_items, public.wishlist_items from anon;

create or replace function public.public_profile(p_username text)
returns json
language sql stable security definer set search_path = ''
as $$
  select json_build_object(
    'username', p.username,
    'display_name', p.display_name,
    'avatar_url', p.avatar_url,
    'items', coalesce((
      select json_agg(json_build_object(
        'card_id', c.card_id, 'status', c.status, 'variant', c.variant, 'language', c.language,
        'quantity', c.quantity, 'grade', c.grade, 'grade_kind', c.grade_kind, 'grader', c.grader,
        'photo_path', c.photo_path) order by c.created_at desc)
      from public.collection_items c
      where c.user_id = p.id and c.is_public and c.status <> 'sold'), '[]'::json),
    'wish', coalesce((
      select json_agg(w.card_id order by w.created_at desc)
      from public.wishlist_items w
      where w.user_id = p.id and w.is_public), '[]'::json)
  )
  from public.profiles p
  where p.username = lower(p_username) and p.is_public;
$$;
revoke all on function public.public_profile(text) from public;
grant execute on function public.public_profile(text) to anon, authenticated;

-- Freunde sehen auch die eigenen Fotos (Rückgabe ändert sich, daher neu anlegen)
drop function if exists public.friend_collection(uuid);
create function public.friend_collection(friend uuid)
returns table (card_id text, status text, variant text, language text, quantity integer, grade numeric, grade_kind text, grader text, photo_path text)
language sql stable security definer set search_path = ''
as $$
  select c.card_id, c.status, c.variant, c.language, c.quantity, c.grade, c.grade_kind, c.grader, c.photo_path
  from public.collection_items c
  where c.user_id = friend and public.is_friend(friend) and not c.hidden_from_friends and c.status <> 'sold'
  order by c.created_at desc;
$$;
revoke all on function public.friend_collection(uuid) from public, anon;
grant execute on function public.friend_collection(uuid) to authenticated;
