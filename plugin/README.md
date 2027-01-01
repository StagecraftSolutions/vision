# Vision als StageCraft-Plugin

Ein kleiner Dienst, der Vision über die Plugin-Schnittstelle an das eigene StageCraft anbindet (StageCraft:
`docs/13-plugins.md`). Die allgemeine Vision-Seite (Port 8760, ohne Anmeldung) bleibt davon unberührt.

Im Projekt erscheint der Reiter „Vision“ mit dem Planer, abgeglichen mit dem Material: [docs/stagecraft.md](../docs/stagecraft.md). Der Menüpunkt „Vision“
zeigt, ob die Verbindung steht. Am Artikel eines Sets öffnet der Bereich „Vision“ dessen Aufbau. Nötig ist StageCraft ab v0.4.0. Wer das Plugin schon eingerichtet hat, muss es in StageCraft „Aktualisieren“ und den neuen Rechten zustimmen. Wer Räume an der Location speichern will,
verbindet Vision zusätzlich einmal für sich unter Einstellungen, Mein Konto, Verbundene Dienste.

Ausprobieren ohne StageCraft, mit erfundenen Daten: `npm run build && node plugin/probe.mjs`, dann http://localhost:8762.

## Betrieb

```bash
STAGECRAFT_URL=https://stagecraft.example.com docker compose --profile plugin up -d --build vision-plugin   # Port 8761
```

Nach außen kommt der Dienst über einen Reverse Proxy mit https. Dann `https://<adresse>/einrichten` öffnen und der
Anleitung dort folgen. Geheimnis und API-Token liegen im Volume, nicht im Repo. Speichern lässt sich dort nur ein
API-Token, den das eingetragene StageCraft für dieses Plugin ausgestellt hat.

Lokal ohne Docker: `STAGECRAFT_URL=http://localhost:5173 node plugin/server.mjs`, Tests: `node --test plugin/test.mjs`.
