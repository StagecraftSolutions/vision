# Vision als StageCraft-Plugin

Ein kleiner Dienst, der Vision über die Plugin-Schnittstelle an das eigene StageCraft anbindet (StageCraft:
`docs/13-plugins.md`). Die allgemeine Vision-Seite (Port 8760, ohne Anmeldung) bleibt davon unberührt.

**Stand:** Grundgerüst. In StageCraft erscheint der Menüpunkt „Vision“ und zeigt, ob die Verbindung steht.

## Betrieb

```bash
STAGECRAFT_URL=https://stagecraft.example.com docker compose --profile plugin up -d --build vision-plugin   # Port 8761
```

Nach außen kommt der Dienst über einen Reverse Proxy mit https. Dann `https://<adresse>/einrichten` öffnen und der
Anleitung dort folgen. Geheimnis und API-Token liegen im Volume, nicht im Repo. Speichern lässt sich dort nur ein
API-Token, den das eingetragene StageCraft für dieses Plugin ausgestellt hat.

Lokal ohne Docker: `STAGECRAFT_URL=http://localhost:5173 node plugin/server.mjs`, Tests: `node --test plugin/test.mjs`.
