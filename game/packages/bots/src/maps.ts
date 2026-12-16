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
  "harbour-full": { id: "harbour-full", file: "harbour-full.json", objective: "exec-file", maxTicks: 12000 },
};
