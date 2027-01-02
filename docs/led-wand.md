# LED-Wand

Module mit Leuchtfläche kommen aus der Library (`screen`, dort `docs/led-wand.md`), zum Beispiel DMT Premiere Series PS3.9 Blue Line.
Sie rasten oben, unten und seitlich aneinander ein, oben am Flybar. Der Flybar hängt mit Half Couplern an der Traverse.

- Module in einer Ebene, Kante an Kante und mit gleicher Einstellung zeigen zusammen ein Bild (`walls` in `src/core/screen.ts`).
- Ein Modul wählen: Rechts stehen Größe, Bildpunkte, Gewicht, Bild, Helligkeit und Farbe der ganzen Wand. In der Live-Ansicht stehen die Wände links in der Liste.
- Bilder: Farbverlauf, Strahlen, Wellen, Testbild, Weiß, Aus. Das sind eigene Muster, dazu kommt eigener Inhalt (unten).
- Die Wand leuchtet die Bühne an, bis zu 16 Flächen je Ansicht (`src/app/screens.ts`). Die Helligkeit ist nach Augenmaß gesetzt, weil die Angabe des Herstellers fehlt.

| Feld | Bedeutung |
|---|---|
| `part.screen` | `origin`, `size` in mm, `px` Bildpunkte |
| `item.play` | nur abweichende Werte: `show` (Vorgabe `verlauf`), `dim` 0 bis 100 (Vorgabe 60) |
| `item.play.media` | eigener Inhalt: `id`, `kind` (`bild`, `video`, `kamera`, `fenster`), `name`. Gilt bei `show` = `eigen` |
| `item.play.fit` | `voll` (Vorgabe, beschnitten), `ganz` (mit schwarzem Rand), `strecken` |
| `item.color` | Farbe für das Bild, nicht für eigenen Inhalt |

![LED-Wand in der Live-Ansicht](bilder/led-wand.webp)

## Eigener Inhalt
`src/app/feeds.ts` hält die Quellen, `src/app/screens.ts` zeichnet sie. Alles läuft im Browser, nichts geht über das Netz, der Vermittler ist nicht nötig.

| Quelle | Woher | Nach dem Neuladen |
|---|---|---|
| Datei | Bild (JPG, PNG, WebP) oder Video (MP4 mit H.264, WebM), in Schleife und ohne Ton | bleibt im Browser (IndexedDB) |
| Kamera | Kamera oder Capture-Karte, die der Browser als Videoeingang sieht | „Wieder verbinden“ |
| Fenster | Fenster, Tab oder Bildschirm, zum Beispiel die Ausgabe eines Medienservers | „Wieder verbinden“, der Browser fragt jedes Mal |

- Im Plan stehen nur Kennung, Art und Name. Auf einem anderen Gerät ist die Datei neu zu wählen; dieselbe Datei (Name und Größe) gilt dort für alle Pläne.
- Jede Wand zeigt das ganze Bild. Mehrere gewählte Wände bekommen dieselbe Quelle, ein Bild über mehrere Wände hinweg geht noch nicht.
- Die Farben des Bilds leuchten auf die Bühne. Ohne „Bewegung“ steht das Video.
- Zeigt kein Teil des Plans eine Kamera oder ein Fenster mehr, lässt Vision sie los. Das Live-Bild neben dem Plan leiht sich beides vom Editor.
- Im Rahmen von StageCraft sind Kamera und Fenster gesperrt, solange dessen `iframe` sie nicht mit `allow="camera; display-capture"` freigibt. Dateien gehen dort. Außerdem brauchen beide https oder localhost.

![Eigenes Video auf der LED-Wand](bilder/led-wand-video.webp)

Offen: Traglast des Flybars und wie viele Module untereinander hängen dürfen. Vision zeigt die Lasten deshalb als „nicht beurteilbar“.
Noch nicht da: Wand aus Breite und Höhe erzeugen, Steuerung per DMX, NDI aus dem Netz, Strom- und Signalwege.
