export type Gait = "crouch" | "sneak" | "walk" | "run";

// How a bot plays, as data: the soak runner and tests pick styles by id, and a new style is a new entry here.
export interface BotStyle {
  id: string;
  // Gait with a guard known within nearTiles, and gait when none is.
  gait: Gait;
  calmGait: Gait;
  nearTiles: number;
  // Backs off into a hiding container (cabinet) when a guard closes in.
  hides: boolean;
  // Gait while backing out of a cone.
  retreatGait: Gait;
  // Extra A* cost per tile (on top of 10 per orthogonal step) at full light, and for a tile a known guard watches.
  lightCost: number;
  coneCost: number;
  // Widens the cone and reach the bot assumes for a guard, so a careful bot keeps a margin.
  coneMarginCos: number;
  reachMarginUnits: number;
  // Stand still while the next tiles are watched and the current one is not; 0 never waits.
  maxWaitTicks: number;
  lookAheadTiles: number;
  // Highest visible guard meter (of 1,000,000) that makes the bot back off; 0 never backs off.
  backOffMeter: number;
  // Seconds a remembered guard keeps counting, in ticks.
  memoryTicks: number;
  // How far the bot can see a guard with a clear line, in tiles (roughly the screen).
  viewTiles: number;
  replanTicks: number;
}

export const STYLES: Readonly<Record<string, BotStyle>> = {
  ghost: {
    id: "ghost",
    gait: "crouch",
    calmGait: "walk",
    nearTiles: 8,
    hides: true,
    retreatGait: "walk",
    lightCost: 30,
    coneCost: 400,
    coneMarginCos: 150,
    reachMarginUnits: 256,
    maxWaitTicks: 400,
    lookAheadTiles: 2,
    backOffMeter: 150000,
    memoryTicks: 200,
    viewTiles: 12,
    replanTicks: 20,
  },
  normal: {
    id: "normal",
    gait: "walk",
    calmGait: "walk",
    nearTiles: 0,
    hides: false,
    retreatGait: "walk",
    lightCost: 0,
    coneCost: 80,
    coneMarginCos: 0,
    reachMarginUnits: 0,
    maxWaitTicks: 0,
    lookAheadTiles: 1,
    backOffMeter: 0,
    memoryTicks: 60,
    viewTiles: 10,
    replanTicks: 30,
  },
  reckless: {
    id: "reckless",
    gait: "run",
    calmGait: "run",
    nearTiles: 0,
    hides: false,
    retreatGait: "run",
    lightCost: 0,
    coneCost: 0,
    coneMarginCos: 0,
    reachMarginUnits: 0,
    maxWaitTicks: 0,
    lookAheadTiles: 0,
    backOffMeter: 0,
    memoryTicks: 0,
    viewTiles: 10,
    replanTicks: 60,
  },
};

export const STYLE_IDS = Object.keys(STYLES);
