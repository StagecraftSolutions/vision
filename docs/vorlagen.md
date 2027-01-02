# Vorlagen

Unter „Dateien“ öffnet Vision die Bühne L (9 × 7 m, Podeste 8 × 6 m) und die Festivalbühne (12 × 10 m, Podeste 10 × 8 m) als eigenen Plan.
Die frühere Bühne M (7 × 5 m) steht nicht mehr zur Wahl. Ihre Datei bleibt, aus ihr entstehen Beispiele der Startseite.
Der [Delay-Tower aus Layher-Gerüst](geruest.md) ist ein eigenes Beispiel (`src/core/delay.ts`).
Dazu kommen kleine Beispiele aus `src/core/small.ts`: X206 auf Distanzstangen am Bass eine Traverse mit Lampen auf zwei Gabelliften und eine Bühne mit [Flammen, CO₂ und Nebel](effekte.md).
Beispiele zeigen nur, was Vision schon kann. Sie ersetzen keinen Standsicherheitsnachweis. Der Hinweis steht in jedem Plan unter `notes`.

- Das Dach kommt aus der Library (`data/templates/buehne_*.json`), alles andere baut `src/core/stage.ts`.
- Neu erzeugen: `node scripts/vorlagen.mjs <Library-Ordner>`. In der Library muss `public/api/v1` gebaut sein. Das Skript schreibt
  auch `src/core/bounds.ts`: Ausdehnung der Modelle, für die der Artikel keine vollständigen Maße hat.
- Lautsprecher, Flugrahmen und Schwenkbügel kommen aus der Library (`dbtechnologies_*`) und rasten an ihren Verbindungspunkten ein.
- Vision öffnet beim ersten Start die Bühne L als eigenen Plan. Eigene Pläne öffnen sich wie zuletzt, das frühere Startbeispiel
  wird nur abgelöst, wenn es unverändert ist, und bleibt in der Liste.
- Das Line-Array hängt an einer Steelflex-Rundschlinge mit 1 m, durch den Ausleger über beide Obergurte, mit Schäkel am DRK-208.
  Die Elemente hängen an ihren Punkten mit 1, 2, 3 und dann 4° Winkel, das Loch am Flugrahmen ist so gewählt, dass er fast waagerecht hängt.
- Neben der Bühne stehen als Demo VIO X206 (Schwenkbügel, TV-Zapfen, Manfrotto 087NWB) und VIO X205 (Boxenadapter, K&M 21436), abschaltbar unter `choices`, `stativ`.
- Lampen und Schäkel sind eigene, vereinfachte Formen (`src/core/gear.ts`). `info` sagt je Teil, ob die Maße vom Hersteller stammen
  oder angenommen sind.
- Fehlt ein Modell in der verbundenen Library, zeichnet Vision die Traverse selbst und alles andere als Kasten nach Maß.
- Band, Mikrofone, Absperrung und Publikum auf Bühne L und Festivalbühne, beides abschaltbar: [umgebung.md](umgebung.md).

## Festivalbühne

![Festivalbühne in der Live-Ansicht](bilder/festival.webp)

![Festivalbühne mit PA-Türmen und Bässen](bilder/festival-pa.webp)

- Dach aus denselben Teilen wie Bühne L, weiter und höher gesetzt (`festivalRoof` in `src/core/festival.ts`). Ein solches Dach ist nicht nachgewiesen.
- PA (`src/core/pa.ts`): je Seite ein eigener Turm aus HOFKON 290-4, daran Steelflex, Kettenzug, Flugrahmen Z5721 und 8 d&b KSL8 mit 1 bis 7° Winkel. Vor der Bühne
  6 SL-SUB, umschaltbar auf 8 V-GSUB (`choices`). Türme, Anzahl und Winkel sind ausgedacht. Ballast, Wind und Standsicherheit sind nicht gerechnet.
- Alle Lampen mit Gerätedaten in der Library: ZENIT W600 SMD und W300, AURO SPOT Z300, AZOR S2, MAC Aura, PIX Strobe, Blinder UNO PRO, ARRI 650 Plus.
- [LED-Wand](led-wand.md) 6 × 3 m an einem eigenen Tor, dazu zwei Bahnen 1 × 3,5 m an der hinteren Dachtraverse, umschaltbar auf 4 × 2,5 m oder keine (`choices`, `led`). Das Tor ist nötig, weil
  die Wand für die 12 m der Dachtraverse nach der Herstellertabelle zu schwer wäre.
- Vier Flammenwerfer vor der Bühne, vier CO₂-Jets, zwei Nebelkanonen, siehe [effekte.md](effekte.md).
- Zwei [Delay-Tower aus Layher-Gerüst](geruest.md) im Publikum, je 6 d&b KSL8 am Kettenzug, abschaltbar (`choices`, `delay`). Abstand, Höhe und Winkel sind ausgedacht.
- Vier [Laser](laser.md) hinten auf der Bühne: außen grüne Fächer, innen blaue Wellen. Ein Test prüft nur, dass die Strahlen nach oben steigen.

## Podeste und Geländer

Quelle: Aufbauanleitung und Katalog 2019 von Nivtec.

- **Füße, Regel 4-2-2-1** (`src/core/feet.ts`): Aufbau beginnt hinten rechts. Das erste Podest bekommt 4 Füße, die rechte Spalte je 2
  vorn, die hintere Reihe je 2 links, alle anderen 1 vorn links. „Hinten“ und „rechts“ meint die Seiten mit Feder.
- **Bolzen:** In das Gewinde des Fußes kommt der Geländerbolzen mit Teller, darauf steckt der Pfosten. Pfosten und Öffnungen liegen 75 mm ab
  Podestkante, deshalb passt ein Geländer 185 auf 2 m.
- **Adapter Ø 48,3 mm:** ersetzt den Fuß, wo nach der Regel keiner steht.
- **Geländerverbinder 150 mm, verstärkt:** einer je Stoß in der Flucht.
- **Eckverbinder:** Voreinstellung einer je hinterer Ecke, umschaltbar auf zwei (`choices`, `ecke`). Die Anleitung verlangt zwei. Der hintere Pfosten des Seitengeländers steht neben dem Eckpfosten und hat keinen Bolzen.

Geländer rasten in Vision an den Öffnungen ein (`oeffnung-nivtec`). Füße, Bolzen, Adapter und Verbinder rechnet Vision nach diesen Regeln
(`src/core/deckparts.ts`) und führt sie in Material und Stückliste als „berechnet“. Was schon von Hand gesetzt ist, zählt mit. Eine eigene
Zahl im Mengenfeld gilt statt der berechneten (`counts` im Plan), ein leeres Feld stellt sie zurück. Geländer, Treppen und Verkleidung setzt die Person,
ob und ab welcher Höhe ein Geländer nötig ist, entscheidet Vision nicht.

## Zusätze im Planformat

| Feld | Bedeutung |
|---|---|
| `choices` | umschaltbare Varianten: `id`, `name`, `options`, `active` |
| `item.option` | `{ choice, value }`: Das Objekt zählt nur in dieser Variante, auch in Materialliste und Einrasten |
| `item.joints`, `item.hitch` | Stellung beweglicher Teile und Anschlagart, siehe [andocken.md](andocken.md) |
| `item.links` | feste Verbindungen, siehe [verbindungen.md](verbindungen.md) |
| `item.finish` | `schwarz` für Traversen, Aussteifungen und Geländer |
| `item.aim`, `item.color` | Zielpunkt einer Lampe im Raum und Lichtfarbe |
| `item.light`, `look` | Einstellung der Lampe und Bild der Live-Ansicht, siehe [licht.md](licht.md) |
| `item.shot`, `part.effect` | Effektgeräte, siehe [effekte.md](effekte.md) |
| `item.play`, `part.screen` | LED-Wand, siehe [led-wand.md](led-wand.md) |
| `item.laser`, `part.laser` | Laser, siehe [laser.md](laser.md) |
| `notes` | Hinweise und Annahmen, immer sichtbar |
| `part.box` | Ausdehnung um den Ursprung, wenn sie nicht aus `size` folgt |
