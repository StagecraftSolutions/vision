# Vermittler für Art-Net und sACN

Nimmt DMX aus dem Netz an und reicht es an Vision im Browser weiter. Er empfängt nur und sendet nichts ins Lichtnetz. Keine Abhängigkeiten, Node ab Version 20.

```
node bridge.mjs
```

Danach in Vision „Patch“, „DMX-Eingang“, „Verbinden“.

| Angabe | Bedeutung | Ohne Angabe |
|---|---|---|
| `--port` | Anschluss für Vision | 9410 |
| `--host` | Adresse, auf der Vision ihn erreicht. `0.0.0.0` öffnet ihn für das ganze Netz | 127.0.0.1 |
| `--artnet-start` | Nummer, die Art-Net-Universum 0 in Vision bekommt | 1 |
| `--origin` | weitere Adresse von Vision, die sich verbinden darf, mehrfach möglich | localhost und vision.stagecraft.solutions |

- Läuft er auf einem anderen Rechner, braucht eine Vision-Seite über https eine verschlüsselte Adresse (`wss://`), zum Beispiel über einen Reverse-Proxy. Auf demselben Rechner geht es ohne. Safari lässt das womöglich nicht zu, dann Chrome, Edge oder Firefox nehmen.
- Art-Net nutzt UDP 6454, sACN UDP 5568. Läuft auf dem Rechner schon ein Programm, das Art-Net empfängt, kann der Anschluss belegt sein.

Beschreibung: [docs/dmx.md](../docs/dmx.md)
