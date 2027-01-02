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
| `item.play.media` | eigener Inhalt: `id`, `kind` (`bild`, `video`, `kamera`, `fenster`, `ndi`), `name`. Gilt bei `show` = `eigen` |
| `item.play.map` | Ausschnitt des Quellbilds: links, oben, Breite, Höhe als Anteil des Bilds. Geht vor `fit`, darf überstehen (schwarz) |
| `item.play.fit` | `voll` (Vorgabe, beschnitten), `ganz` (mit schwarzem Rand), `strecken` |
| `item.color` | Farbe für das Bild, nicht für eigenen Inhalt |

![LED-Wand in der Live-Ansicht](bilder/led-wand.webp)

## Eigene Ansicht
Doppelklick auf die Wand, auch in der Live-Ansicht, oder „LED-Wand bearbeiten“ wählt die ganze Fläche und öffnet sie (`src/app/wallview.ts`, Rechnung in `src/core/wall.ts`). Auf der Startseite gibt es sie einzeln (`?start=led-wand`).

![LED-Wand bauen und Bildausschnitt wählen](bilder/led-wand-editor.webp)

Links und in der Mitte entsteht die Wand:
- Breite und Höhe in Schritten des kleinsten Moduls, bis 20 × 10 m. Breiter wird sie zu beiden Seiten, höher nach unten, ohne Flugrahmen nach oben.
- „Ganz füllen mit“ setzt alle Module neu. Was mit großen Modulen nicht aufgeht, füllen die kleinen.
- Einzeln setzen und wegnehmen, antippen oder streichen. Ein halb verdecktes großes Modul lässt ein kleines stehen. Die Module müssen an einer Kante zusammenhängen.
- Zur Wahl stehen Module aus der Library mit gleichem Anschluss und gleichem Punktabstand.
- Flugrahmen folgen der obersten Reihe, neue übernehmen die Schellen der vorhandenen. Ob darüber eine Traverse ist, prüft die Ansicht nicht.
- Unveränderte Module bleiben dieselben Teile. Rückgängig geht schrittweise, „Verwerfen“ stellt den Stand beim Öffnen her.

Rechts steht das Quellbild, darauf je Wand ihr Ausschnitt (Mapping):
- Rahmen ziehen verschiebt, Ecken ändern die Größe, mit „Nicht verzerren“ im Seitenverhältnis der Wand. Am Bildrand und an anderen Rahmen rastet er ein. Die Felder nehmen Bildpunkte der Quelle.
- „Dasselbe Bild auch auf“ gibt weiteren Wänden dieselbe Quelle. Ein Klick auf deren Rahmen wechselt zu dieser Wand.
- „Über alle Wände verteilen“ legt ein Bild über alle gleich ausgerichteten Wände, so wie sie im Raum hängen. Was in die Lücken fällt, ist nicht zu sehen.
- „1:1 Bildpunkte“ nimmt je Bildpunkt der Wand einen der Quelle.
- Ändert sich die Größe der Wand, bleibt das Bild stehen und die Wand zeigt mehr oder weniger davon.

## Eigener Inhalt
`src/app/feeds.ts` hält die Quellen, `src/app/screens.ts` zeichnet sie. Datei, Kamera und Fenster laufen ganz im Browser. Nur NDI braucht den Vermittler.

| Quelle | Woher | Nach dem Neuladen |
|---|---|---|
| Datei | Bild (JPG, PNG, WebP) oder Video (MP4 mit H.264, WebM), in Schleife und ohne Ton | bleibt im Browser (IndexedDB) |
| Kamera | Kamera oder Capture-Karte, die der Browser als Videoeingang sieht | „Wieder verbinden“ |
| Fenster | Fenster, Tab oder Bildschirm, zum Beispiel die Ausgabe eines Medienservers | „Wieder verbinden“, der Browser fragt jedes Mal |
| NDI | Quelle im Netz, über den Vermittler ([ndi.md](ndi.md)) | verbindet sich von selbst |

- Im Plan stehen nur Kennung, Art und Name. Auf einem anderen Gerät ist die Datei neu zu wählen; dieselbe Datei (Name und Größe) gilt dort für alle Pläne.
- Ohne eigenen Ausschnitt zeigt jede Wand das ganze Bild, eingepasst nach `fit`. Ausschnitte stehen unten.
- Die Farben des Bilds leuchten auf die Bühne. Ohne „Bewegung“ steht das Video.
- Zeigt kein Teil des Plans eine Kamera oder ein Fenster mehr, lässt Vision sie los. Das Live-Bild neben dem Plan leiht sich beides vom Editor.
- Im Rahmen von StageCraft sind Kamera und Fenster gesperrt, solange dessen `iframe` sie nicht mit `allow="camera; display-capture"` freigibt. Dateien gehen dort. Außerdem brauchen beide https oder localhost.

![Eigenes Video auf der LED-Wand](bilder/led-wand-video.webp)

Offen: Traglast des Flybars und wie viele Module untereinander hängen dürfen. Vision zeigt die Lasten deshalb als „nicht beurteilbar“.
Noch nicht da: gebogene Wände und gedrehte Ausschnitte, Steuerung per DMX, Strom- und Signalwege.
