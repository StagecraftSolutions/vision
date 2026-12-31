# Vorlagen

Unter „Pläne“ öffnet Vision die Bühnen M (7 × 5 m, Podeste 6 × 4 m) und L (9 × 7 m, Podeste 8 × 6 m) als eigenen Plan.
Sie ersetzen keinen Standsicherheitsnachweis. Der Hinweis steht in jedem Plan unter `notes`.

- Das Dach kommt aus der Library (`data/templates/buehne_*.json`), alles andere baut `src/core/stage.ts`.
- Neu erzeugen: `node scripts/vorlagen.mjs <Library-Ordner>`. In der Library muss `public/api/v1` gebaut sein. Das Skript schreibt
  auch `src/core/bounds.ts`: Ausdehnung der Modelle, für die der Artikel keine vollständigen Maße hat.
- Lampen und Lautsprecher sind eigene, vereinfachte Formen (`src/core/gear.ts`). `info` sagt je Teil, ob die Maße vom Hersteller stammen
  oder angenommen sind.
- Fehlt ein Modell in der verbundenen Library, zeichnet Vision die Traverse selbst und alles andere als Kasten nach Maß.

## Zusätze im Planformat

| Feld | Bedeutung |
|---|---|
| `choices` | umschaltbare Varianten: `id`, `name`, `options`, `active` |
| `item.option` | `{ choice, value }`: Das Objekt zählt nur in dieser Variante, auch in Materialliste und Einrasten |
| `item.finish` | `schwarz` für Traversen |
| `item.aim`, `item.color` | Zielpunkt einer Lampe im Raum und Lichtfarbe |
| `notes` | Hinweise und Annahmen, immer sichtbar |
| `part.box` | Ausdehnung um den Ursprung, wenn sie nicht aus `size` folgt |
