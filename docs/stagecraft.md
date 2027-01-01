# Vision im Projekt von StageCraft

Vision läuft als Plugin in StageCraft ([plugin/README.md](../plugin/README.md)). Am Projekt gibt es den Reiter „Vision“, je Unterprojekt liegt dort
ein Plan. **Die Liste sagt, was und wie viel, der Plan sagt, wo.** Die allgemeine Seite ohne Anmeldung bleibt, wie sie ist.

![Reiter „Vision“ im Projekt von StageCraft](bilder/stagecraft-projekt.png)

![Plan am Unterprojekt: links nicht zugeordnetes Material, rechts die Abweichungen von der Materialliste](bilder/stagecraft-abgleich.png)

**Stand 1.1.2027:** geprüft in einer Testinstanz von StageCraft (main dd462d52) mit erfundenen Daten, dort noch nicht freigegeben. Die Aufrufe
beschreibt StageCraft in `docs/26-vision.md`. Für automatische Tests gibt es ein nachgebautes StageCraft (`plugin/probe.mjs`).

## Bedienung
- **Nicht zugeordnet** (links): Material aus der Liste, das noch keinen Platz hat. Ein Klick setzt ein Stück. Kabel erscheinen nicht.
  Artikel mit Library-Gerät kommen mit dessen Modell, andere als Kasten nach den Maßen in StageCraft. Fehlen Maße, steht dort, welche.
- **Zurücklegen** nimmt ein Teil aus dem Plan, die Liste bleibt. **Löschen** senkt auch die Menge in der Liste.
- **Speichern** schreibt den Plan. Weicht die Liste danach ab, fragt Vision oder passt sie an, je nach „Materialliste anpassen“. Ist ein Angebot verschickt
  oder eine Rechnung festgeschrieben, fragt es immer.
- Neues landet in der Gruppe seiner Ebene: Bühne (auch Dach), Traversen, Licht, Ton, Video. Sonst gilt die Standardgruppe des Artikels.
- **Rot** sind Teile, die über den freien Bestand gehen oder deren Menge in der Liste gekürzt wurde. Gelöscht wird nichts von selbst.
- **Engpass:** Nimmt StageCraft die Mengen deshalb nicht an, zeigt Vision, was fehlt. „Trotzdem übernehmen“ sieht nur, wer das in StageCraft darf.
- **Vollbild** öffnet Vision über den ganzen Bildschirm. Auf dem iPhone gibt es den Knopf nicht.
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
`project.read`, ändern mit `project.write`, trotz Engpass mit `project.confirm_with_shortage`. `*` und `project.*` schließen diese ein. Das Plugin
schickt die Sitzung bei jeder Anfrage als `X-Stagecraft-Session` mit, damit auch StageCraft nur zulässt, was Plugin und Person beide dürfen. An den Browser gehen nur Namen, Mengen, Maße und freier Bestand, keine Preise und keine Kundendaten.

## Offen
- Sets am Artikel bearbeiten (#47) und der Raum der Location (#22): dafür fehlen Aufrufe in StageCraft.
- StageCraft wertet den Kopf mit der Sitzung noch nicht aus. Bis dahin gelten einzeln verbotene Rechte in Vision nicht, und gespeichert hat „Plugin: Vision“.
- Fällt eine Position ganz weg, zeigt nur StageCraft den offenen Preis, in `vision-material` fehlt sie.
- Pläne über 2 MB, meist durch eigene 3D-Dateien, nimmt StageCraft nicht an.
