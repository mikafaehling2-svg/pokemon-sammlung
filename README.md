# Pokémon-Sammlung

Installierbare Web-App (PWA) zum Erfassen der eigenen Pokémon-Karten, mit Kartenkatalog aller Sets seit 1999, großen Kartenbildern und Cardmarket-Preisen.

Live: https://mikafaehling2-svg.github.io/pokemon-sammlung/

## Entwicklung

```bash
npm install
npm run dev
```

## Kartenkatalog neu bauen

```bash
python3 -I scripts/build_catalog.py public/data
```

Quellen: [TCGdex](https://tcgdex.dev) (Karten, deutsche Namen, Bilder, Cardmarket-Preise) und
[Pokémon TCG Data](https://github.com/PokemonTCG/pokemon-tcg-data) (Hi-Res-Bilder für Karten ohne TCGdex-Bild).
`public/data/report.json` listet Karten, für die keine Quelle ein Bild hat.

Die App steht in keiner Verbindung zu Nintendo, The Pokémon Company oder Cardmarket.
