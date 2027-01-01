# Vision im Projekt von StageCraft

Vision läuft als Plugin in StageCraft ([plugin/README.md](../plugin/README.md)). Am Projekt gibt es den Reiter „Vision“, je Unterprojekt liegt dort
ein Plan. **Die Liste sagt, was und wie viel, der Plan sagt, wo.** Die allgemeine Seite ohne Anmeldung bleibt, wie sie ist.

![Plan am Unterprojekt: links nicht zugeordnetes Material, rechts die Abweichungen von der Materialliste](bilder/stagecraft-abgleich.png)

**Stand 1.1.2027:** gebaut und gegen ein nachgebautes StageCraft geprüft (`plugin/probe.mjs`), noch nicht gegen ein echtes. Die Aufrufe beschreibt
StageCraft in `docs/26-vision.md`.

## Bedienung
- **Nicht zugeordnet** (links): Material aus der Liste, das noch keinen Platz hat. Ein Klick setzt ein Stück. Kabel erscheinen nicht.
  Artikel mit Library-Gerät kommen mit dessen Modell, andere als Kasten nach den Maßen in StageCraft. Fehlen Maße, steht dort, welche.
- **Zurücklegen** nimmt ein Teil aus dem Plan, die Liste bleibt. **Löschen** senkt auch die Menge in der Liste.
- **Speichern** schreibt den Plan. Weicht die Liste danach ab, fragt Vision oder passt sie an, je nach „Materialliste anpassen“. Ist ein Angebot verschickt
  oder eine Rechnung festgeschrieben, fragt es immer.
- Neues landet in der Gruppe seiner Ebene: Bühne (auch Dach), Traversen, Licht, Ton, Video. Sonst gilt die Standardgruppe des Artikels.
- **Rot** sind Teile, die über den freien Bestand gehen oder deren Menge in der Liste gekürzt wurde. Gelöscht wird nichts von selbst.
- **Preis offen:** Neue Mengen zählen erst nach „Preise übernehmen“ in den Projektpreis.
- Hat jemand anderes den Plan gespeichert, wählt man, welche Fassung gilt. Ungespeichertes bleibt als Entwurf im Browser.

## Regeln (`src/core/sync.ts`)
Je Artikel merkt sich der Plan unter `stock` vier Zahlen: `list` (Liste beim letzten Abgleich), `placed` (gesetzt), `aside` (nicht zugeordnet) und `over` (zu viel).
Gebraucht wird `placed - over + aside`. So lassen sich Änderungen auf beiden Seiten auseinanderhalten, und keine überschreibt die andere.

- Steigt die Liste, wächst `aside`. Sinkt sie, schrumpft erst `aside`, der Rest wird `over`.
- Ein gesetztes Teil nimmt zuerst aus `aside`, sonst steigt der Bedarf. `stock` liegt nicht im Rückgängig, gezählt wird immer neu.
- Vor jeder Übernahme liest Vision die Liste frisch. Ändert sie jemand im selben Augenblick, gewinnt die Menge aus Vision.
- Ein Set selbst wird nicht gesetzt, sein Inhalt schon. Dessen Menge ändert nur StageCraft.
- Gezählt wird die gewählte Variante. Was zur Venue gehört, zählt nicht. Berechnetes wie Füße und Bolzen geht noch nicht in die Liste.
- Ein Teil findet seinen Artikel über die Library-ID. Teile ohne Artikel stehen in der rechten Spalte und bleiben außen vor.

## Sicherheit
Der API-Token bleibt auf dem Server des Plugins. Die Seite weist sich mit der Sitzung aus StageCraft aus, und es gelten deren Rechte: lesen mit
`project.read`, ändern mit `project.write`. An den Browser gehen nur Namen, Mengen, Maße und freier Bestand, keine Preise und keine Kundendaten.

## Offen
- Sets am Artikel bearbeiten (#47) und der Raum der Location (#22): dafür fehlen Aufrufe in StageCraft.
- Vollbild: StageCraft müsste es dem Rahmen erlauben (`allow="fullscreen"`).
- Pläne über 2 MB, meist durch eigene 3D-Dateien, nimmt StageCraft nicht an.
