# Entwurf, Datei und Beispiele

Regeln in `src/core/filing.ts`, Ablage in `src/app/store.ts`, Bedienung in `src/app/main.ts` (`save`, `saveFile`, `template`, `offerDraft`).

## Entwurf und Datei
- Jede Änderung liegt nach einer halben Sekunde als **Entwurf** im Browser (IndexedDB) und übersteht das Neuladen.
- In eine **Datei** schreibt erst „Speichern“ (Knopf, Strg+S, ⌘S). Bis dahin steht daneben „Nicht gespeicherte Änderungen“.
  Rückgängig bis zum gespeicherten Stand nimmt den Hinweis wieder weg (Prüfsumme `stamp`).
- „Fertig“ im Editor einer Baugruppe oder Komponente schreibt sie ebenfalls, wenn ein Ordner verbunden ist.

| Browser | Wohin „Speichern“ schreibt |
|---|---|
| Ordner gewählt (Chrome, Edge) | Datei im Ordner. Ist er nach dem Neustart nicht verbunden, fragt der Browser beim Speichern nach |
| Chrome, Edge ohne Ordner | beim ersten Mal Ort wählen, danach in dieselbe Datei |
| Handy ohne Ordnerwahl | Teilen-Menü, dort „In Dateien sichern“. Abbrechen lässt den Entwurf stehen |
| sonst | Download |

Ob ein Download wirklich abgelegt wurde, erfährt die Seite nicht. Der Plan bleibt deshalb zusätzlich im Browser.

## Ordner
| Unterordner | Inhalt |
|---|---|
| `Projekte` | Designs. Eigene Unterordner, zum Beispiel je Kunde, werden mitgelesen |
| `Locations` | Räume mit 3D-Modell, Flugpunkten und vorhandenen Traversen, auf gleicher Ebene wie `Projekte`, damit sie projekt- und kundenübergreifend nutzbar sind ([bausteine.md](bausteine.md#locations)) |
| `Komponenten`, `Baugruppen` | eigene Komponenten und Kombinationen, ebenso mit Unterordnern |
| `Räume` | früherer Name für `Locations`. Wird gelesen, wenn er da ist, Neues kommt nach `Locations` |

Was in `Locations` liegt, ist eine Location. Das Kennzeichen steht auch in der Datei (`Plan.venue`), deshalb gibt es Locations auch ohne Ordner.
Eine früher als Design gespeicherte Venue wird eine, wenn man ihre Datei nach `Locations` verschiebt oder darin „Als Location speichern“ wählt.

Pläne von früher direkt im gewählten Ordner werden weiter gefunden und bleiben beim Speichern, wo sie sind. Verschiebt man sie im Dateimanager
nach `Projekte`, findet Vision sie dort. Liegt derselbe Plan mehrfach im Ordner, zählt die neueste Fassung.
Projekte der Rack-Manufaktur kommen über „Rack-Manufaktur einlesen“ herein, auch ein ganzer Projektordner ([rack-manufaktur.md](rack-manufaktur.md)).

## Zwei Fassungen
Beim Einlesen gewinnt eine geänderte Datei nur, wenn hier nichts Ungespeichertes liegt (`compare`). Sonst bleibt der Entwurf, und
„Speichern“ fragt, welche Fassung gilt. „Datei öffnen“ legt in diesem Fall eine Kopie an.

## Neue Fassungen der Teile
Ein Plan behält den Stand seiner Teile. Weicht die Library davon ab, fragt nach jedem Öffnen und Wiederherstellen die Leiste über der
Zeichenfläche (`src/app/notice.ts`): alle, einzelne oder nicht jetzt. Übernehmen ist ein Schritt für Rückgängig. Was offen bleibt,
steht weiter links im Design, beim nächsten Öffnen fragt Vision wieder. Kommt während der Arbeit eine neue Fassung dazu, erscheint
die Leiste erneut. Eigene Komponenten und Baugruppen melden sich nur links.

## Beispiele
- Ein Beispiel kommt bei jedem Öffnen frisch aus `public/vorlagen/`. Ohne eigene Änderungen entsteht kein Eintrag in der Liste.
- Ist die Library neuer als das Beispiel (`updated`, gesetzt von `scripts/vorlagen.mjs`), übernimmt es deren Teile von selbst.
- Mit eigenen Änderungen wird es ein Entwurf mit Kennzeichen `example`. Der nächste Start zeigt wieder das aktuelle Beispiel und
  fragt: wiederherstellen, als neuen Plan anlegen oder verwerfen. Ohne Antwort bleibt der Entwurf unter „Dateien“.
- „Speichern“ macht daraus einen eigenen Plan. Neue Beispiele in `TEMPLATES` eintragen.
- Kopien der Beispiele aus früheren Fassungen werden am Namen erkannt (`classify`), aber nur ohne eigene Datei. Gelöscht wird nichts.
