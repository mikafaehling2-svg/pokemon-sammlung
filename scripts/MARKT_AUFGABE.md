# Anleitung: Marktdaten aktualisieren (public/data/markt.json)

Zwei geplante Aufgaben pflegen diese Datei. Format: siehe src/lib/markt.ts (Typen Release, Product, ShopOffer).

## Neuerscheinungen (alle 3 Tage)
1. Per Websuche die deutschen Pokémon-TCG-Termine der nächsten ~6 Monate prüfen
   (z. B. pokezentrum.de Release-Kalender, pokemon.com/de, Händlerankündigungen).
2. `releases` aktualisieren: nur deutsche Produkte (keine japanischen/chinesischen),
   deutscher Name, Datum JJJJ-MM-TT (oder JJJJ-MM, wenn nur der Monat bekannt ist),
   Typ (Erweiterung, Kollektion, Tin, Mini-Tin, Blister, Top-Trainer-Box, Display, …),
   kurze Notiz, `source` = Link der Quelle. Vergangene Termine älter als 14 Tage entfernen.
3. `releases_upd` auf das heutige Datum setzen.

## Angebote (täglich)
Ziel: je Produkt **mehrere Shops** zeigen, nicht nur einen Bestpreis.
1. Produkte: deutsche Displays, Top-Trainer-Boxen, Booster-Bundles, Booster und Kollektionen
   der aktuellen Mega-Entwicklung-Sets (und Neuerscheinungen, sobald lieferbar).
2. Quellen, in dieser Reihenfolge:
   - boostercharts.com: Startseite für die Produktliste, dann je Produktseite
     (boostercharts.com/pokemon-…) **alle** Shops mit Lagerbestand übernehmen.
     Shop-Link = der Angebots-Button der Seite (boostercharts.com/go/<shop>-<produkt>).
   - Pokémon Center (offizielle Preise) als `uvp` mit `uvp_src`, z. B. über aktuelle
     Artikel von mydealz.de/monsterdealz.de oder pokemoncenter.com.
   - Weitere seriöse Händler (Amazon, MediaMarkt, Müller, Smyths, Kaufland-Händler mit
     guten Bewertungen) per Websuche, wenn dort ein aktueller, lieferbarer Preis steht;
     dann als zusätzliches Angebot mit `source` = Quelle.
   - Aktive mydealz-Deals (nicht abgelaufen!) als Angebot mit `source: "mydealz"`.
   Keine eBay-/Kleinanzeigen-Privatangebote, keine Sperren umgehen, nur normale Seitenaufrufe.
3. Je Produkt in `products`: `offers` = alle lieferbaren Angebote, sortiert nach Preis,
   `ship` = "inkl" wenn Versand im Preis steckt, sonst "zzgl"; `checked` = Prüfdatum.
   Vorher den alten Bestpreis (günstigstes "inkl"-Angebot) nach `prev_best` schreiben.
   Produkte ohne lieferbares Angebot entfernen.
4. `offers_upd` auf heute setzen, `offer_sources` aktuell halten.

## Danach
- JSON muss gültig bleiben (`python3 -m json.tool public/data/markt.json`).
- Vorher `git pull`, dann auf `main` committen und pushen; der Push löst das Deployment aus.
