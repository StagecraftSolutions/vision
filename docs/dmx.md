# DMX-Eingang: Lampen folgen dem Lichtpult

Art-Net und sACN (E1.31) kommen über den [Vision-Vermittler](../bridge/README.md) in den Browser, denn der darf selbst kein UDP empfangen.
Das ist ein kleines Programm für macOS, Windows und Linux, das Vision im selben Fenster zum Laden anbietet.
In Vision: „DMX-Eingang“ unter „Pläne“, „Patch“ oder in der Live-Ansicht.

- Es folgt jede Lampe mit Adresse, deren Modus mit Kanalbelegung bekannt ist: aus der Library (`dmx.modes[].channels`, Library `docs/licht.md`) oder aus ihrer [GDTF-Datei](gdtf.md). Alle anderen bleiben wie im Plan, ihre Zahl steht im Fenster.
- Der Plan ändert sich nicht. Nach „Trennen“ gilt wieder, was dort eingestellt ist. Ein offenes Live-Bild folgt mit.
- Solange Werte kommen, zählt Pan und Tilt vom Pult statt des Zielpunkts.

## Was dargestellt wird (`src/core/dmx.ts`)
Pan, Tilt, Dimmer (8 bis 32 Bit), Shutter und Strobe, Zoom, Farbmischung (RGB, W, WW, CW, Amber, CMY), Farbtemperatur mit Kelvin-Angabe, Farbrad, zwei
Goboräder, Gobo- und Prismendrehung, Prisma, Frost, Iris.
Nicht dargestellt: Automatikprogramme, Farbvorgaben, Fokus, Drehen der Räder, einzelne Pixel (ihr Mittel zählt für den ganzen Kopf) und das Nebenlicht der MAC Aura.
Drehtempo und Strobe ohne Herstellerangabe sind angenommen.

Mit GDTF-Datei gelten deren Winkel, Radplätze, Blenden und umgeschaltete Kanäle (`ModeMaster`). Geräte mit mehreren Köpfen stellt Vision je Kopf ein.

## Universen
Art-Net zählt ab 0, Vision und sACN ab 1. Art-Net 0 ist deshalb Universum 1, das lässt sich auf der Seite des Vermittlers ändern. Senden bei sACN mehrere Quellen, gewinnt die höhere Priorität.

Geprüft ist das mit nachgebauten Paketen, noch nicht mit einem echten Pult.
