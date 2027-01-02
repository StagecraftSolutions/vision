# Laser

Showlaser stehen in der Teileauswahl unter Licht, Effekte, stehend und hängend. Zu sehen sind sie in der Live-Ansicht, im Plan zeigen kurze Linien das Muster.
Gebaut sind die Schritte 1 und 2 aus Issue #62. Maße, Gewicht und Ablenkwinkel (60°) sind angenommen, kein Modell ist nachgebaut.

![Laser auf der Festivalbühne](bilder/laser.webp)

## Bedienen

- Laser sind zuerst aus. Die Taste X oder der Knopf „Laser“ unter dem Bild schaltet alle ein und wieder aus, der Plan ändert sich dabei nicht.
- Rechts je Gerät oder für mehrere gemeinsam: Muster, Helligkeit, Breite, Höhe, Strahlen, Neigung, Drehung, Tempo, Farbe.
- Muster: Fächer, Einzelstrahl, Kegel, Gitter, Fläche, Welle, Tunnel. Farbe: eine, Verlauf oder wandernder Regenbogen.

## Im Plan

| Feld | Bedeutung |
|---|---|
| `part.laser` | `pivot` Drehpunkt des Gehäuses, `out` Abstand bis zum Austritt nach vorn (z), `angle` größter Ablenkwinkel von Rand zu Rand |
| `item.laser` | nur abweichende Werte: `show`, `wide`, `high`, `rays`, `turn`, `tilt`, `speed`, `dim`, `tint` |
| `item.color` | Farbe, Vorgabe Grün |

## So wird gerechnet

- `src/core/laser.ts` macht aus Muster und Zeit eine Liste von Strahlen. Ohne Browser nutzbar und getestet.
- `src/app/lasers.ts` zeichnet sie. Einzelne Strahlen haben eine Mindestbreite im Bild, Fläche, Welle und Tunnel stehen als dünnes Blatt im Nebel. Die Helligkeit ist geschätzt.
- Jeder Laser hat ein Feld in einer eigenen Tiefenkarte. Daraus liest jeder Strahl, wo er endet, dort leuchtet ein Punkt oder eine Linie. Das gilt für 16 Laser, weitere leuchten durch Hindernisse hindurch.
- Ohne Nebel sind nur die Auftreffpunkte zu sehen. Laser hellen die Umgebung nicht auf.

## Sicherheit

Vision prüft keine Lasersicherheit. Geplant ist:

- Publikumsbereich im Plan als Fläche mit Höhe. Strahlen, die hineinreichen, werden rot gezeigt.
- Sperrbereiche je Laser („Beam Block“), die auch die Live-Ansicht einhält.
- Keine Anzeige „sicher“. Fehlende Angaben gelten als offen, wie bei den Traglasten.
- Welche Vorschriften, Abstände und Höhen gelten, wird vor dem Bau dieser Prüfung an der Quelle nachgelesen. Hier stehen deshalb keine Werte.

## Noch nicht da

- Publikumsbereich mit Warnung und Sperrbereichen
- Echte Geräte aus der Library: Leistung, Ablenkwinkel, Divergenz mit Quelle
- Ansteuern über Art-Net wie die Lampen (#27, #28), ILDA-Dateien
- Flimmern bei zu vielen Punkten

Offen: Welche Laser sind im Einsatz (Modell, Leistung, Anzahl)?
