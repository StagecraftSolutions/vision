# Laser, Konzeptentwurf

Entwurf vom 31.12.2026, noch nichts davon ist gebaut. Fahrplan: [fahrplan.md](fahrplan.md), Issue #62.

## Ziel

Laser hängen wie Lampen im Plan und zeichnen in der Live-Ansicht scharfe Strahlen, Fächer und Flächen in den Nebel. Bedient werden sie wie die
anderen Effekte: Muster wählen, per Taste oder Knopf auslösen ([effekte.md](effekte.md)).

## Was man einstellen kann

| Bereich | Einstellung |
|---|---|
| Muster | Einzelstrahl, Fächer, Kegel, Fläche (Lichtdecke), Welle, Gitter, Punkte |
| Form | Breite und Höhe in Grad, Zahl der Strahlen, Drehung |
| Bewegung | Schwenken, Drehen, Wandern, Tempo |
| Farbe | eine Farbe, Verlauf über die Strahlen, wandernder Regenbogen |
| Auslösen | Dauerbetrieb oder Taste, Gruppen wie bei Flammen und CO₂ |

## Aufbau

Vorschlag für das Planformat, nach dem Vorbild von `beam` und `effect`:

- `part.laser`: Austritt (`origin`, `axis`), größter Ablenkwinkel, Leistung je Farbe, Strahldurchmesser, Divergenz, Scannertempo.
- `item.laser`: Muster und Einstellungen, nur abweichende Werte.
- `src/core/laser.ts` macht aus Muster und Zeit eine Liste von Strahlen (Richtung, Farbe, Helligkeit). Ohne Browser nutzbar und testbar.
- `src/app/laser.ts` zeichnet diese Liste in der Live-Ansicht.

## Darstellung

1. **Strahl im Nebel:** Ein Strahl ist millimeterdünn und verliert kaum an Helligkeit. Das Licht entlang des Blicks lässt sich je Strahl direkt berechnen, dafür braucht es kein Abtasten in Schritten. Der Nebel moduliert ihn mit demselben Rauschen wie die Lichtkegel.
2. **Fläche:** Ab etwa 60 Strahlen oder bei Lichtdecken wird statt einzelner Linien ein dünnes Blatt gezeichnet, in dem die Schwaden sichtbar sind.
3. **Hindernisse:** Jeder Laser bekommt wie eine Lampe ein Feld in der Schattenkarte. Daraus liest jeder Strahl, wo er endet.
4. **Auftreffpunkt:** heller Punkt mit Überstrahlung, bei Flächen eine Linie auf Boden, Traversen und Personen.
5. **Flimmern:** Echte Scanner zeichnen nacheinander. Bei zu vielen Punkten wird das Muster dunkler und flimmert, das zeigt Vision als Hinweis zum Muster.

Strahlen sind schmaler als ein Bildpunkt. Sie bekommen deshalb eine Mindestbreite im Bild, ihre Helligkeit sinkt entsprechend.

## Sicherheit

Laser können Augen dauerhaft schädigen. Vision kann beim Planen helfen, ersetzt aber keine Berechnung und keine Laserschutzbeauftragten.

- Publikumsbereich im Plan als Fläche mit Höhe. Strahlen, die hineinreichen, werden rot gezeigt.
- Sperrbereiche je Laser („Beam Block“), die auch die Live-Ansicht einhält.
- Keine Anzeige „sicher“. Fehlende Angaben gelten als offen, wie bei den Traglasten.
- Welche Vorschriften, Abstände und Höhen gelten, wird vor dem Bau dieser Prüfung an der Quelle nachgelesen. In diesem Entwurf stehen deshalb keine Werte.

## Schritte

1. **Strahlen:** ein Lasergerät als vereinfachte Form, Einzelstrahl, Fächer und Kegel, Farbe, Taste, Ende an Hindernissen.
2. **Bewegung und Flächen:** Wellen, Lichtdecke, Verlauf, mehrere Laser im Gleichlauf.
3. **Publikumsbereich** mit Warnung und Sperrbereichen.
4. **Echte Geräte** aus der Library: Leistung, Ablenkwinkel, Divergenz mit Quelle.
5. **Ansteuern** über Art-Net wie die Lampen (#27, #28). Später ILDA-Dateien mit fertigen Figuren laden.

Schritt 1 baut auf Vorhandenem auf: Auslöser und Tasten der Effekte, Schattenkarte und Nebel der Live-Ansicht.

## Offen

- Welche Laser sind im Einsatz (Modell, Leistung, Anzahl)?
- Reicht Previs mit Mustern, oder sollen echte Shows aus einer Lasersoftware laufen?
- Soll der Publikumsbereich schon mit Schritt 1 kommen? Empfehlung: ja, als einfache Fläche mit Warnung.
