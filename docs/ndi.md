# NDI auf der LED-Wand

Video aus dem Netz, zum Beispiel aus Resolume, OBS oder vMix, ohne Capture-Karte. Der Browser kann NDI nicht selbst empfangen, das macht der Vermittler
([bridge/README.md](../bridge/README.md)). Nur Empfang, ohne Ton.

![NDI-Quelle auf der LED-Wand](bilder/led-wand-ndi.webp)

## Einrichten
1. Auf dem Rechner mit dem Vermittler die kostenlosen NDI Tools von [ndi.video](https://ndi.video/tools/) installieren. Unter Linux reicht die Laufzeit (`libndi.so.6`).
2. Vermittler ab v0.29.0 starten.
3. In Vision die LED-Wand anklicken, unter „Eigener Inhalt“ auf „NDI“ und die Quelle wählen.

Bildausschnitt, Einpassung, Anhalten und mehrere Wände gehen wie bei jedem anderen Inhalt ([led-wand.md](led-wand.md)). Im Plan steht nur der Name der Quelle. Beim Öffnen sucht Vision sie wieder,
nach einem Abbruch versucht es die Verbindung alle 3 Sekunden neu und lässt das letzte Bild stehen.

## Technik
| Teil | Aufgabe |
|---|---|
| `bridge/ndi.mjs` | lädt die Laufzeit über `node:ffi` (Node ab 26.1), sucht Quellen, empfängt jede einmal |
| `src/app/ndi.ts` | Liste der Quellen, Bilder über `VideoFrame` auf eine Zeichenfläche |
| `bridge/probe-ndi.c` | nachgebaute Laufzeit, mit der `probe.mjs` das fertige Programm auf jedem System prüft |

WebSocket `/ndi` am Vermittler, mit derselben Prüfung der Herkunft wie DMX:
- Vermittler: Text `{ sources, why }`, sobald sich etwas ändert. `why` ist leer, `laufzeit` (nicht installiert), `alt` (Node zu alt) oder ein Satz.
- Vision: `{ "open": "RECHNER (Quelle)" }` und je Bild `{ "next": true }`. So kommt nie mehr an, als der Browser zeichnet.
- Bild: 12 Bytes Kopf (Breite, Höhe, Art), dann I420, bei Quellen mit Transparenz BGRA. Unkomprimiert, bei 1080p etwa 3 MB je Bild, deshalb gehört der Vermittler auf denselben Rechner.

Die Laufzeit lädt erst, wenn jemand in Vision auf „NDI“ drückt oder ein Plan eine Quelle zeigt.

## Lizenz
Vision liefert nichts von NDI mit. Wer es nutzt, installiert es selbst von ndi.video und stimmt dort der Lizenz zu. Wo NDI gewählt wird und in der Beschreibung stehen der Link und der Satz:
NDI® is a registered trademark of Vizrt NDI AB, <https://ndi.video/>

Nicht geprüft: mit echter NDI-Laufzeit und echten Quellen, Bilder über 1080p, zwei Rechner im Netz.
