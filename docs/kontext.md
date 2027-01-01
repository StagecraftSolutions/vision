# Kontext zum Bauen

Stand 30.12.2026. Zuerst lesen, dann das Issue. „Vorschlag“ heißt: noch nicht entschieden.
Gebaut ist ein erster durchgehender Stand: Podeste, Traversen und Lampen setzen, einrasten und speichern.
Was da ist und was folgt, steht in [fahrplan.md](fahrplan.md), das Einrasten in [andocken.md](andocken.md), Auswählen und
Bewegen in [bedienung.md](bedienung.md).

## Ziel
Bühnenplaner und Visualisierung in einem Werkzeug. Einzeln im Browser nutzbar (wie die Rack-Manufaktur) und fest in
StageCraft eingebaut (abschaltbares Modul), gemeinsam mit der Library. Später Previs mit Art-Net, Live-Ansicht und
Editor, ähnlich wie Capture, möglichst Open Source und im Browser.

Vorbilder für die Bedienung, nicht für das Aussehen: Capture (Traversen in orthografischen Ansichten einrasten, Live-Bild
neben dem Plan), Fusion 360 (genaue Maße, bewegliche Verbindungen), Vectorworks (Ebenen, Pläne zum Ausgeben).

## Bausteine
Komponente, Baugruppe, Design und Raum, dazu die geprüften CAD-Projekte: [bausteine.md](bausteine.md).

## Aufbau (Vorschlag)
- TypeScript und three.js. Kern (Viewer, Editor, Abgleich) als Paket, das die eigenständige App und StageCraft mit
  fester Version einbinden. Kein Submodul. Für StageCraft ist Vision als Plugin angedacht, siehe [bausteine.md](bausteine.md).
- `src/core/` ist dieser Kern (Datenformat, Einrasten, Teile) und bleibt frei von Browserfunktionen. `src/app/` ist die
  eigenständige App mit Zeichenfläche, Ablage und Oberfläche.
- Neue Nutzer beginnen auf der Startseite, siehe [startseite.md](startseite.md).
- Beim Laden läuft ein kurzes Intro, siehe [intro.md](intro.md).
- Zugriff auf StageCraft nur über dessen API. Einzelbetrieb merkt Änderungen im Browser und speichert
  in einen wählbaren lokalen Ordner, je Plan eine Datei: [speichern.md](speichern.md).

## Aussehen
Vision sieht aus wie StageCraft. Farben, Schrift und Ecken kommen von dort (`apps/web/src/tokens.css`) und stehen als
erzeugter Block `LOOK` in `src/style.css` (`node scripts/look.mjs sync ../Vision` in StageCraft); hier nicht von Hand
ändern. `node scripts/look.mjs` meldet neue eigene Farben, Schriften, Größen und Ecken, auch im CI. Die Zeichenfläche bleibt
in beiden Themen dunkel, ihre Farben heißen `--vis-*`. Regeln: `docs/06-frontend-design.md` in StageCraft.

## Neue Funktion, neues Bild
Wer eine Funktion baut, die man sieht, ergänzt in derselben Runde die Doku auf stagecraft.solutions: Eintrag in `docs/vision/neu.md` und Text auf der
passenden Seite (Repo `StageCraft-Doku`), dazu neue Bilder mit `scripts/vision-bilder.mjs` aus dem Repo `Website`. Ein eigenes Werkzeug bekommt auch
eine Kachel auf der Webseite. Online geht beides erst, wenn die passende Vision-Version läuft.

## Sync
Die Liste sagt, was und wie viel, der Plan sagt, wo. Jedes Unterprojekt kann einen Plan bekommen.

| Änderung | Folge |
|---|---|
| Teil im Plan hinzufügen | Menge steigt, fehlende Position wird angelegt |
| Teil im Plan löschen | Menge sinkt |
| Teil im Plan zurücklegen | Liste bleibt, Teil ist „nicht zugeordnet“ |
| Menge in der Liste erhöhen | neue Teile sind „nicht zugeordnet“ |
| Menge in der Liste senken | zuerst fallen nicht zugeordnete weg, sonst „zu viel“ markieren; nichts still löschen |
| Artikel durch Alternative ersetzen | Position bleibt, Modell wird getauscht |

- Neues Material aus dem Plan landet in Gruppen nach Ebene (Bühne, Traversen, Licht, Ton, Video).
- Verbrauchsmaterial und Dienstleistungen erscheinen nicht im Plan, Kabel nicht als einzelne Objekte.

Gebaut ist das als Plugin, Regeln und Bedienung: [stagecraft.md](stagecraft.md).

## Kabelwege
Vision deckt neben dem Bühnenplaner auch Kabelwege ab. Vorschlag: Wege im Plan zeichnen, Längen daraus berechnen und die
passenden Kabel über den Sync in die Materialliste übernehmen.

Festgelegt:
- Einstellbar, ob bei Änderungen automatisch angepasst oder erst gewarnt wird.
- Preise ändern sich nie von selbst, erst über „Preise aktualisieren“ bzw. „Preise übernehmen“.
- Festgeschriebene Rechnungen sind zu berücksichtigen (Vorschlag: sie bleiben unverändert, und es wird immer gewarnt).

## Anknüpfungspunkte
- **StageCraft:** React/TypeScript vorn, Rust (axum, PostgreSQL) hinten. Materialgruppen und Positionen
  (`equipment_group`, `equipment_line`) kennen schon „nicht im Preis“ (`in_price`), nutzbar für „Preis offen“.
  Module sind abschaltbar (`modules.rs`, `docs/13-plugins.md`). Artikel sind mit Library-Geräten verknüpfbar
  (`article.library_id`). Maße am Artikel in cm. Räume haben Fläche und Bühne als Text, keinen Grundriss.
- **[Library](https://github.com/StagecraftSolutions/Library):** Artikel unter `data/articles/`, Maße in mm
  (`dimensions`), 3D-Modelle über `media.model`, Formen in `data/meta/models3d.json`, Format in `docs/data-format.md`.
  API: `https://library.stagecraft.solutions/api/v1/`. Bühnenteile liegen auf `main`, Traversen sind in Arbeit.
  Der Plan merkt sich je Teil den verwendeten Stand. Ändert sich der Artikel, fragt Vision, bevor es ihn übernimmt.
- **[Rack-Manufaktur](https://github.com/StagecraftSolutions/Rackmanufactur):** eine Datei `public/index.html`,
  three.js, lädt alle Produktdaten aus der Library.
  Rackgeräte ohne eigenes 3D-Modell stehen als Gehäuse nach Maß mit ihrer Frontansicht im Plan. Den Zeichencode dafür
  (`public/assets/rackview.js` und `.css`, für Gehäuse und Einbauteile `case3d.js` und `parts3d.js`, für Anschlüsse und Bedienteile `rack3d.js`) unverändert aus `public/assets/` der Library kopieren, nicht hier ändern.
- **GDTF:** Die Anbindung an GDTF-Share entsteht in StageCraft; hier nicht neu bauen. Vision liest Dateien, die jemand öffnet,
  und schreibt eigene ([gdtf.md](gdtf.md)). Keine fremden GDTF-Dateien ins Repo, kommerzielle Nutzung der Inhalte von GDTF-Share braucht eine Lizenz.
- **Art-Net:** Ein Browser empfängt kein UDP; ein kleines Programm im selben Netz reicht die Daten weiter.

Keine Kunden-, Bestands- oder Zugangsdaten in dieses öffentliche Repo.
