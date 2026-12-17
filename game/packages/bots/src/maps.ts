// What a bot must do on each known map. The maps carry no mission yet, so the objective is chosen here: the one
// document behind a locked door, which makes the bot fetch a keycard first.
export interface MapPreset {
  id: string;
  file: string;
  objective?: string;
  maxTicks: number;
}

export const MAP_PRESETS: Readonly<Record<string, MapPreset>> = {
  "harbour-4": { id: "harbour-4", file: "harbour-4.json", objective: "stub-book", maxTicks: 6000 },
  // The prologue map since critic round 2 (the web level id stays harbour-4).
  "harbour-4b": { id: "harbour-4b", file: "harbour-4b.json", objective: "stub-book", maxTicks: 6000 },
  "harbour-full": { id: "harbour-full", file: "harbour-full.json", objective: "exec-file", maxTicks: 12000 },
};
