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
