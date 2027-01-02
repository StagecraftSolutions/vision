# Mit der FPV-Fernbedienung fliegen

„Fliegen“ in der Leiste unten (3D und Live-Ansicht) setzt dich als FPV-Drohne vor die Bühne, im Raum mit 3D-Modell auf dessen Boden. Die Halle ist dabei
undurchsichtig. Der Plan ändert sich nicht, Escape oder „Beenden“ führt an den Platz davor zurück. Am Handy gibt es den Knopf nicht.

## Fernbedienung anschließen
- Per USB anschließen, bei Nachfrage „Joystick“ oder „HID“ wählen. Der Browser zeigt sie erst, wenn ein Knüppel ganz bewegt oder ein Knopf gedrückt wurde.
- Beim ersten Mal fragt Vision nacheinander nach Gas, Drehen, Vor und Seitlich und auf Wunsch nach einem Knopf oder Schalter für den Neustart. Das gilt je Gerät
  und bleibt im Browser (`vision.fly.pads`). „Fernbedienung“ in der Leiste zeigt die Knüppel und richtet neu ein.
- Gamepads gehen ohne Einrichten: links Gas und Drehen, rechts vor und seitlich. Ohne alles: W A S D und Pfeile.
- Los geht es erst, wenn das Gas einmal unten war, damit die Drohne nicht wegspringt.

## Flugarten
| Taste | Art | Verhalten |
|---|---|---|
| 1 | Ruhig | hält Höhe und Platz, Gas in der Mitte schwebt, Kamera waagerecht |
| 2 | Stabil | richtet sich waagerecht aus, das Gas steuert man selbst |
| 3 | Acro | Knüppel geben die Drehgeschwindigkeit vor, wie im FPV-Simulator |

R setzt zurück an den Start, L schaltet das Licht der Live-Ansicht dazu. Unter „Flug“ stehen Kameraneigung, Bildwinkel, Höchsttempo, Gasstellung zum Schweben,
Drehtempo und „Anstoßen“ (aus: durch Wände fliegen). Die Werte merkt sich der Browser (`vision.fly`), nicht der Plan.

## So wird gerechnet
- `src/core/flight.ts`: Belegung, Einrichten und Flugverhalten in festen Schritten von 1/240 s, daher bei jeder Bildrate gleich. Schub bis zum Vierfachen des Gewichts,
  Luftwiderstand passend zum Höchsttempo. Es ist ein angenähertes Modell, kein bestimmtes Fluggerät.
- `src/core/hull.ts`: Anstoßen als Kugel mit 15 cm Halbmesser an allen sichtbaren Netzen, je Netz ein Baum aus Hüllquadern. Räume ohne 3D-Modell haben nur einen Boden, keine Wände.
- `src/app/fly.ts`: Gerät lesen, Leiste, Einrichten. `Viewer.fly` gibt die Kamera ab und holt sie zurück.

## Grenzen
- Mit nachgestellter Fernbedienung im Browser geprüft, nicht mit einem echten Gerät. Am ehesten klappt es in Chrome und Edge.
- Live-Licht rechnet viel und braucht eine schnelle Grafikkarte. Das normale 3D-Bild ist flüssiger.
- Motorgeräusch, Akku, Wind und Abstürze gibt es nicht.
