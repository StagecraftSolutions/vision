# Vision im Projekt von StageCraft

Vision läuft als Plugin in StageCraft ([plugin/README.md](../plugin/README.md)). Am Projekt gibt es den Reiter „Vision“, je Unterprojekt liegt dort
ein Plan. **Die Liste sagt, was und wie viel, der Plan sagt, wo.** Die allgemeine Seite ohne Anmeldung bleibt, wie sie ist.

![Reiter „Vision“ im Projekt von StageCraft](bilder/stagecraft-projekt.png)

![Plan am Unterprojekt: links nicht zugeordnetes Material, rechts die Abweichungen von der Materialliste](bilder/stagecraft-abgleich.png)

**Stand 1.1.2027:** geprüft in einer Testinstanz von StageCraft (main d122ff16, vorgesehen als v0.4.0) mit erfundenen Daten. **StageCraft v0.4.0 muss zuerst laufen**, mit einem älteren StageCraft fehlen dem Plugin Aufrufe. Die Aufrufe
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

- Ob Vision fragt oder selbst anpasst, gibt für neue Pläne die Einstellung der Organisation in StageCraft vor.

## Räume der Location
Unter „Venue“ stehen die Räume, die am Projekt oder Unterprojekt eingetragen sind. „Einsetzen“ bringt Maße, 3D-Modell, Flugpunkte und Traversen der Venue mit.

![Räume der Location links, der eingesetzte Saal mit 3D-Modell im Plan](bilder/stagecraft-raum.png)

- **An der Location speichern** (am offenen Raum) legt Maße, 3D-Modell und alles „Von der Venue vorhanden“ am Raum in StageCraft ab. Geplantes bleibt im Projekt.
- Ändert sich der Raum dort, steht er mit „neuer Stand“ in der Liste. Ein Klick holt ihn, die Lage im Plan und alles Geplante bleiben.
- Hat jemand den Raum inzwischen geändert, wird nichts gespeichert, und der neue Stand steht bereit.
- Ein hier gezeichneter Raum oder einer aus einer lokalen Location lässt sich einem Raum zuordnen, der in StageCraft noch ohne Maße liegt: „An der Location als … speichern“.
- Räume speichert Vision im Namen der Person. Dafür verbindet sie Vision einmal in StageCraft unter Einstellungen, Mein Konto, Verbundene Dienste.
- Aus Vision heraus dürfen 3D-Modelle höchstens 8 MB groß sein, an der Location in StageCraft 20 MB. Im Plan steht nur ein Verweis darauf (`src/core/location.ts`).

## Ansehen auf der Venue-Seite
![Ansicht eines Plans ohne Anmeldung](bilder/stagecraft-ansicht.webp)

Die Seite `/ui/view` zeigt einen Plan nur zum Ansehen: Ansichten, Live-Ansicht, Messen und Fliegen, ohne Materialliste, Dokumente und Speichern (`src/app/watch.ts`).
Das Plugin meldet sie als `viewer` im Manifest. Wer welchen Plan sieht, entscheidet StageCraft. **Die Venue-Seite dazu braucht StageCraft v0.6.0**, ein älterer Stand übergeht das Feld.

| Richtung | Nachricht |
|---|---|
| Vision an StageCraft | `{type:"stagecraft:ready"}`, dann je 3D-Modell eines Raums `{type:"stagecraft:model", id}` |
| StageCraft an Vision | `{type:"stagecraft:view", theme, title, data}` mit dem Plan, `{type:"stagecraft:model", id, data}` mit GLB oder `null` |

Vision nimmt Nachrichten nur vom einbettenden Fenster an und hat hier keine Sitzung. Einkauf, Bestand, Projektangaben, Dokumente und Hinweise lässt StageCraft
weg, Vision verwirft sie zusätzlich. Das Fenster braucht einen eigenen Ursprung, bei `sandbox` also `allow-same-origin`.

## Sets am Artikel
Am Artikel eines Sets, Cases oder Racks steht der Bereich „Vision“ mit „Aufbau anlegen“ oder „In Vision öffnen“. „Vollbild“ gibt dort mehr Platz.

![Set am Artikel: der Aufbau und rechts die Abweichung vom Inhalt des Sets](bilder/stagecraft-set.png)

- **Speichern** legt nur den Aufbau ab. Weicht er vom Inhalt ab, steht rechts, was sich ändern würde.
- **Übernehmen, Preis halten** oder **Preis neu berechnen** schreibt den Inhalt ins Set. Hat ihn jemand gleichzeitig geändert, wird nichts gespeichert.
- **Als neues Set anlegen** macht aus dem Aufbau einen eigenen Artikel mit Nummer und Name. Das alte Set bleibt.
- Im Projekt steht ein Set mit Aufbau unter „Nicht zugeordnet“ als „als Ganzes“ und lässt sich in einem Stück setzen. Positionen in bestehenden Projekten ändern sich nicht.

## Dokumente für die Crew
Unter „Pläne“ legt „Ins Projekt“ das offene Dokument als PDF zu den Dateien des Projekts. Mit dem Haken „Für die Crew freigeben“ finden Freelancer es in ihrer
Einladung nach der Zusage, über „Link für Crew“, im Crew-Plan und mit eigenem Zugang unter „Mein Kalender“.

- Noch einmal ablegen ersetzt den alten Stand desselben Dokuments (gleicher Name, gleiches Unterprojekt), der Link bleibt. Von selbst aktualisiert sich nichts: Nach Änderungen im Plan neu ablegen.
- Zurücknehmen geht im Projekt unter „Dateien“.
- Das braucht StageCraft ab v0.5.0. Ein älteres legt das PDF nur ab, Vision sagt das dann. Ein PDF darf etwa 17 MB groß sein.

## Regeln (`src/core/sync.ts`)
Je Artikel merkt sich der Plan unter `stock` vier Zahlen: `list` (Liste beim letzten Abgleich), `placed` (gesetzt), `aside` (nicht zugeordnet) und `over` (zu viel).
Gebraucht wird `placed - over + aside`. So lassen sich Änderungen auf beiden Seiten auseinanderhalten, und keine überschreibt die andere.

- Steigt die Liste, wächst `aside`. Sinkt sie, schrumpft erst `aside`, der Rest wird `over`.
- Ein gesetztes Teil nimmt zuerst aus `aside`, sonst steigt der Bedarf. `stock` liegt nicht im Rückgängig, gezählt wird immer neu.
- Vor jeder Übernahme liest Vision die Liste frisch. Ändert sie jemand im selben Augenblick, gewinnt die Menge aus Vision.
- Ein Set zählt über seinen Inhalt, auch wenn es als Ganzes gesetzt ist. Dessen Menge ändert nur StageCraft.
- Gezählt wird die gewählte Variante. Was zur Venue gehört, zählt nicht. Berechnetes wie Füße und Bolzen geht noch nicht in die Liste.
- Ein Teil findet seinen Artikel über die Library-ID. Teile ohne Artikel stehen in der rechten Spalte und bleiben außen vor.

## Sicherheit
Der API-Token bleibt auf dem Server des Plugins. Die Seite weist sich mit der Sitzung aus StageCraft aus, und es gelten deren Rechte: lesen mit
`project.read`, ändern mit `project.write`, trotz Engpass mit `project.confirm_with_shortage`, Sets mit `catalog.write`, Räume an der Location mit `contact.write`. `*` und `project.*` schließen diese ein. Das Plugin
schickt die Sitzung bei jeder Anfrage als `X-Stagecraft-Session` mit, damit auch StageCraft nur zulässt, was Plugin und Person beide dürfen. Ein einzeln verbotenes Recht gilt so auch in Vision. An den Browser gehen nur Namen, Mengen, Maße und freier Bestand, keine Preise und keine Kundendaten.

## Offen
- Pläne über 2 MB, meist durch eigene 3D-Dateien, nimmt StageCraft nicht an. Räume der Location zählen nicht dazu.
- Geplante Racks kommen noch nicht aus dem Projekt in den Plan.
