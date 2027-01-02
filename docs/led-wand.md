# LED-Wand

Module mit Leuchtfläche kommen aus der Library (`screen`, dort `docs/led-wand.md`), zum Beispiel DMT Premiere Series PS3.9 Blue Line.
Sie rasten oben, unten und seitlich aneinander ein, oben am Flybar. Der Flybar hängt mit Half Couplern an der Traverse.

- Module in einer Ebene, Kante an Kante und mit gleicher Einstellung zeigen zusammen ein Bild (`walls` in `src/core/screen.ts`).
- Ein Modul wählen: Rechts stehen Größe, Bildpunkte, Gewicht, Bild, Helligkeit und Farbe der ganzen Wand. In der Live-Ansicht stehen die Wände links in der Liste.
- Bilder: Farbverlauf, Strahlen, Wellen, Testbild, Weiß, Aus. Es sind eigene Muster, eigene Videos gehen noch nicht.
- Die Wand leuchtet die Bühne an, bis zu 16 Flächen je Ansicht (`src/app/screens.ts`). Die Helligkeit ist nach Augenmaß gesetzt, weil die Angabe des Herstellers fehlt.

| Feld | Bedeutung |
|---|---|
| `part.screen` | `origin`, `size` in mm, `px` Bildpunkte |
| `item.play` | nur abweichende Werte: `show` (Vorgabe `verlauf`), `dim` 0 bis 100 (Vorgabe 60) |
| `item.color` | Farbe für das Bild |

![LED-Wand in der Live-Ansicht](bilder/led-wand.webp)

Offen: Traglast des Flybars und wie viele Module untereinander hängen dürfen. Vision zeigt die Lasten deshalb als „nicht beurteilbar“.
Noch nicht da: Wand aus Breite und Höhe erzeugen, Steuerung per DMX oder Medienserver, Strom- und Signalwege.
