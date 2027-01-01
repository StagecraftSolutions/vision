# Intro beim Laden

Bei jedem Laden eines Plans stehen die Umrisse aller Teile sofort an ihrem Platz. Sobald das Modell eines Teils da ist, fliegt es aus
dem Nebel dorthin. Lampen leuchten erst, wenn sie hängen.

- **Hält niemanden auf:** Klick, Mausrad oder Taste bringt alles in rund 0,15 Sekunden an seinen Platz, die Eingabe selbst wirkt sofort. Ist alles schon im Zwischenspeicher, dauert es beim Start der Seite rund 1,4 Sekunden, bei jedem weiteren Plan rund 0,7 Sekunden mit weniger Nebel. Nach 6 Sekunden Warten kommt statt des Modells der Kasten nach Maß.
- **Weniger Bewegung** (Systemeinstellung): kein Intro.
- Läuft nur in der 3D-Ansicht und nur, wenn ein anderer Plan geladen wird (`viewer.start(true)` aus `openPlan`). Öffnen und Schließen einer Baugruppe oder Komponente im Plan zählt nicht, ein Wechsel der Ansicht beendet es.

Ablauf und Zeiten stehen in `src/core/intro.ts`, die Zeichnung in `src/app/intro.ts`. Teile werden nur für den Augenblick des Zeichnens
verschoben und danach zurückgesetzt. Plan, Auswahl und Lasten rechnen deshalb immer mit der echten Lage.
