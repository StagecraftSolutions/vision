# Einrasten

Teile rasten an Verbindungspunkten ein. Die Punkte stehen im Library-Artikel, damit jedes Programm sie nutzen kann.
Koordinaten wie in `docs/bewegung.md` der Library: mm, x nach rechts, y nach oben, z nach vorn, Ursprung wie im Modell.

```json
"dock": [{ "id": "a", "system": "truss-<system>", "origin": [1500,0,0], "axis": [1,0,0], "up": [0,1,0], "turns": 4 }],
"rails": [{ "id": "gurt1", "system": "tube-50", "from": [-1500,-120,-120], "to": [1500,-120,-120] }]
```

| Feld | Bedeutung |
|---|---|
| `system` | Nur gleiche Systeme passen zusammen. Kennung wie in `data/meta/mount-systems.json` |
| `axis` | zeigt aus dem Teil heraus, Länge 1 |
| `up` | legt die Drehlage um `axis` fest, senkrecht dazu |
| `turns` | Zahl der gleichmäßig verteilten Drehlagen: Vierpunkt 4, Dreipunkt 1 |
| `gender` | `m` Stecker, `f` Buchse. Zwei Stecker passen nicht zusammen, ohne Angabe passt es zu beidem |
| `rails` | Rohre, an denen Klammern an beliebiger Stelle sitzen |

- Ursprung: Strecke in der Mitte, Länge entlang x. Ecke im Schnittpunkt der Rohrachsen. Podest wie bisher: Mitte, y 0 ist die Oberkante.
- Podeste brauchen noch keine eigenen Punkte. Vision setzt sie aus den Maßen: Ecken und alle 500 mm je Seite.

## Verhalten

- In einer orthografischen Ansicht zählt nur der Abstand im Bild. Die Tiefe übernimmt das Teil vom Gegenstück; liegen mehrere
  hintereinander, gewinnt das nächste. In 3D zählt ebenso der Abstand im Bild, siehe [bedienung.md](bedienung.md).
- Ein einzelnes Teil dreht sich passend, höchstens um gut 90°. Eine Gruppe behält ihre Drehung.
- Besetzte Punkte zählen nicht. Podeste rasten nie ineinander.
- Eine Klammer am Teil: Sie setzt sich auf das Rohr und dreht sich längs dazu, eine Lampe leuchtet danach weiter in dieselbe Richtung. Doppelschellen drehen sich zum Rohr und
  bevorzugen Stellen, an denen beide Schellen greifen.
- **Eckaussteifungen** haben je Ende einen Half Coupler auf einem Gelenk. Sie spannen sich zwischen zwei Rohre einer Ebene,
  die Winkel der Gelenke rechnet Vision (`item.joints`). Lagen mit gleichen Schenkeln haben Vorrang. Passt kein zweites Rohr,
  greift ein Ende allein.
- **Schlingen** (`hitches`, zum Beispiel Steelflex) haben mehrere Anschlagarten mit eigenen Rohren und Lastpunkten. Gewählt wird rechts,
  gespeichert in `item.hitch`. Was an der Schlinge hängt, geht beim Wechsel mit, ebenso beim Neigen eines Schwenkbügels.
- `motion` gilt für alle Teile, die nur schieben und drehen, auch mit Ketten (`strands`). Kugelgelenke und Schwanenhälse folgen.
- Fest verbinden und Achsen verstellen: [verbindungen.md](verbindungen.md)
- Lampen haben `clamp` für die eingebaute Klemme und `dock` für eine eigene, siehe [verbindungen.md](verbindungen.md). Sitzt am `dock` etwas, zählt `clamp` nicht.

Code: `src/core/snap.ts`, `src/core/joints.ts`, Prüfungen: `tests/core.test.ts`.
