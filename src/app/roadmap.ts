// Der Weg von hier zum Ziel, sichtbar im Fenster „Fahrplan“. Ausführlich: docs/fahrplan.md
export type State = "da" | "jetzt" | "später";
export const ROADMAP: { title: string; state: State; items: [State, string][] }[] = [
  { title: "Bühne", state: "jetzt", items: [["da", "Raum mit 3D, Draufsicht, Front und Seite"], ["da", "Podeste setzen und einrasten"], ["da", "Pläne im lokalen Ordner"], ["da", "Teile aus der Library, Änderungen übernehmen"], ["da", "Füße nach der Regel 4-2-2-1 verteilen"], ["da", "Geländer einrasten"], ["da", "Vorlagen: komplette Bühne M und L"], ["jetzt", "Geländerbolzen, Treppen und Diagonalen berechnen"], ["später", "Abgleich mit der Materialliste in StageCraft"]] },
  { title: "Alles im Raum", state: "jetzt", items: [["da", "Traversen einrasten"], ["da", "Traversensysteme aus der Library, auch in Schwarz"], ["da", "Lautsprecher mit Flugrahmen und Bügel einrasten"], ["da", "Varianten umschalten, zum Beispiel Line-Array oder Topteile"], ["später", "Raum der Location als 3D-Modell laden"], ["später", "Geplante Racks als fertige Objekte"], ["später", "Maße, Raster und Pläne als PDF"]] },
  { title: "Lampen und Patch", state: "jetzt", items: [["da", "Lampen hängen, ausrichten, einfärben"], ["später", "Echte Lampen aus GDTF"], ["später", "Universum, Adresse und Patchliste"]] },
  { title: "Live", state: "später", items: [["später", "Lichtkegel nach DMX-Werten über Art-Net"], ["später", "Live-Ansicht neben dem Editor"]] },
];
