# Anleitung: Marktdaten aktualisieren (public/data/markt.json)

Zwei geplante Aufgaben pflegen diese Datei. Format: siehe src/lib/markt.ts.

## Neuerscheinungen (alle 3 Tage)
1. Per Websuche die deutschen Pokémon-TCG-Termine der nächsten ~6 Monate prüfen
   (z. B. pokezentrum.de Release-Kalender, pokemon.com/de, Händlerankündigungen).
2. `releases` aktualisieren: nur deutsche Produkte (keine japanischen/chinesischen),
   deutscher Name, Datum JJJJ-MM-TT (oder JJJJ-MM, wenn nur der Monat bekannt ist),
   Typ (Erweiterung, Kollektion, Tin, Mini-Tin, Blister, Top-Trainer-Box, Display, …),
   kurze Notiz, `source` = Link der Quelle. Vergangene Termine älter als 14 Tage entfernen.
3. `releases_upd` auf das heutige Datum setzen.

## Angebote (täglich)
1. Aktuelle Bestpreise für deutsche versiegelte Produkte suchen: Displays,
   Top-Trainer-Boxen, Booster-Bundles, Kollektionen der aktuellen und letzten Sets.
   Quellen: öffentliche Preisvergleiche (z. B. boostercharts.com) und seriöse Shops
   (Händler mit Impressum und echten Bewertungen; keine eBay-/Kleinanzeigen-Privatangebote).
   Nur normale Seitenaufrufe, keine Sperren umgehen, nichts automatisiert massenhaft abrufen.
2. Je Produkt das günstigste lieferbare Angebot eintragen: `price` inkl. Versand, wenn
   angegeben; vorher den alten `price` nach `prev` schieben; `shop`, `url`
   (Produktseite des Shops, sonst die Vergleichsseite), `source`, `checked` = heute,
   `uvp` falls bekannt. Nicht mehr lieferbare Produkte entfernen.
3. `offers_upd` auf das heutige Datum setzen.

## Danach
- JSON muss gültig bleiben (`python3 -m json.tool public/data/markt.json`).
- Auf `main` committen und pushen; der Push löst das Deployment aus.
