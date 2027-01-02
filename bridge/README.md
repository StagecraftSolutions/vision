# Vision-Vermittler

Ein Browser darf selbst nicht ins Netzwerk schauen. Der Vermittler läuft auf demselben Rechner und reicht Vision weiter, was dort ankommt:
DMX vom Lichtpult über Art-Net und sACN ([docs/dmx.md](../docs/dmx.md)), MVR-Dateien über MVR-xchange ([docs/mvr.md](../docs/mvr.md))
und Video über NDI® für LED-Wände ([docs/ndi.md](../docs/ndi.md)). Für NDI sind die kostenlosen NDI Tools von [ndi.video](https://ndi.video/tools/) nötig, sie liegen nicht bei.
Ins Lichtnetz sendet er nichts.

## Installieren

| System | Datei | Beim ersten Start |
|---|---|---|
| Mac mit Apple-Chip | [Vision-Vermittler-mac-apple.zip](https://github.com/StagecraftSolutions/vision/releases/latest/download/Vision-Vermittler-mac-apple.zip) | Öffnen, in den Ordner „Programme“ ziehen, starten. macOS blockiert das Programm zuerst: Systemeinstellungen, „Datenschutz & Sicherheit“, „Dennoch öffnen“. Zugriff auf das lokale Netzwerk erlauben |
| Mac mit Intel-Prozessor | [Vision-Vermittler-mac-intel.zip](https://github.com/StagecraftSolutions/vision/releases/latest/download/Vision-Vermittler-mac-intel.zip) | ebenso |
| Windows (x64) | [Vision-Vermittler-windows.exe](https://github.com/StagecraftSolutions/vision/releases/latest/download/Vision-Vermittler-windows.exe) | „Weitere Informationen“, „Trotzdem ausführen“. Firewall: Zugriff im privaten Netzwerk erlauben |
| Linux x64 | [Vision-Vermittler-linux-x64.tar.gz](https://github.com/StagecraftSolutions/vision/releases/latest/download/Vision-Vermittler-linux-x64.tar.gz) | Entpacken, `./vision-vermittler` |
| Linux ARM 64 Bit | [Vision-Vermittler-linux-arm64.tar.gz](https://github.com/StagecraftSolutions/vision/releases/latest/download/Vision-Vermittler-linux-arm64.tar.gz) | ebenso |

Die Warnungen kommen, weil die Programme nicht mit einem bezahlten Entwicklerkonto von Apple oder einem Zertifikat für Windows unterschrieben sind.

Das Programm hat kein eigenes Fenster. Es öffnet seine Seite http://127.0.0.1:9410 im Browser: was gerade ankommt, Einstellungen, „Vermittler beenden“. Ein zweiter Start zeigt nur die
Seite wieder, eine neuere Version löst die laufende ab. Danach in Vision „DMX-Eingang“, „Verbinden“ oder „Dateien“, „MVR im Netzwerk“.

## Einstellungen auf der Seite

- **Mit der Anmeldung am Rechner starten.** Gilt nur für das eigene Benutzerkonto und braucht keine Administratorrechte. Auf dem Mac muss das Programm dafür in „Programme“ liegen.
- **Art-Net-Universum 0** ist in Vision Universum 1 oder 0.
- **Weitere Adressen von Vision.** Erlaubt sind `vision.stagecraft.solutions` und Seiten auf demselben Rechner. Versucht es eine andere, etwa Vision im eigenen StageCraft, fragt die Seite nach.

Gespeichert wird in `einstellungen.json` unter `~/Library/Application Support/Vision-Vermittler`, `%APPDATA%\Vision-Vermittler` oder `~/.config/vision-vermittler`.
Die Seite öffnet nur auf demselben Rechner, und andere Webseiten können nichts daran ändern.

## Wenn etwas nicht ankommt

- Art-Net nutzt UDP 6454, sACN UDP 5568. Empfängt auf dem Rechner schon ein anderes Programm Art-Net, kann der Anschluss belegt sein. Das steht dann auf der Seite.
- MVR: Gesucht wird über mDNS (UDP 5353, 224.0.0.251), erst wenn das Fenster in Vision offen ist. Für andere Stationen öffnet der Vermittler einen freien TCP-Anschluss, solange man in einer Gruppe ist.
- NDI: Steht auf der Seite „nicht installiert“, fehlen die NDI Tools. Findet er keine Quelle, sendet im selben Netz niemand, oder eine Firewall sperrt es.
- Safari lässt die Verbindung womöglich nicht zu, dann Chrome, Edge oder Firefox nehmen. Chrome fragt beim ersten Mal womöglich nach dem Zugriff auf das lokale Netz.

## Im Terminal

`vision-vermittler` nimmt diese Angaben, unter Windows gibt es dabei keine Ausgabe. Aus dem Quelltext geht dasselbe mit `node bridge/main.mjs`, nur der Empfang ohne Seite mit `node bridge/bridge.mjs` (Node ab Version 22, für NDI ab 26.1).

| Angabe | Bedeutung | Ohne Angabe |
|---|---|---|
| `--still` | öffnet die Seite nicht | öffnet sie |
| `--port` | Anschluss für Vision | 9410 |
| `--host` | Adresse, auf der Vision ihn erreicht. `0.0.0.0` öffnet ihn für das ganze Netz | 127.0.0.1 |
| `--artnet-start` | Nummer, die Art-Net-Universum 0 in Vision bekommt | wie eingestellt |
| `--origin` | weitere Adresse von Vision für diesen Start, mehrfach möglich | wie eingestellt |

Läuft er auf einem anderen Rechner, braucht eine Vision-Seite über https eine verschlüsselte Adresse (`wss://`), zum Beispiel über einen Reverse-Proxy.

## Bauen

`node bridge/build.mjs 0.21.0` (Node ab Version 25.5) baut für das eigene System nach `dist-vermittler/`, `node bridge/probe.mjs <Programm> 0.21.0` probiert das Ergebnis aus. Beides macht GitHub für alle
Systeme bei jeder Änderung und bei jeder Freigabe (`.github/workflows/vermittler.yml`) und hängt die Dateien an das Release. Im Programm steckt Node, daher die Größe.

NDI® is a registered trademark of Vizrt NDI AB, <https://ndi.video/>
