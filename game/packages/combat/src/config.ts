// Tuning data for combat. Distances in units (256 per tile), times in ticks (20 per second), cosines in permille.
export interface NoiseSpec {
  // 0..100, how alarming it is (same scale as the noisy component's loudness).
  level: number;
  // Units it carries before walls and doors.
  radius: number;
}

export interface TakedownKind {
  holdTicks: number;
  noise: NoiseSpec;
}

export interface WeaponSpec {
  lethal: boolean;
  // Inventory item consumed per shot; a stack is the same id repeated.
  ammoItem: string;
  range: number;
  // Ticks from the command to the shot, counting the start tick.
  aimTicks: number;
  // Knock-out length for a non-lethal hit; 0 uses the target's own health.koTicks.
  koTicks: number;
  noise: NoiseSpec;
}

export interface CombatConfig {
  takedown: {
    reach: number;
    // Half-angle in front of the attacker the target must be in (500 = +-60 degrees).
    facingCos: number;
    // Half-angle of the cone behind the target the attacker must stand in (500 = +-60 degrees off its back).
    behindCos: number;
    // The wider back arc used while the target does not have the attacker in sight (0 = the whole back half). Critic
    // round 2 G3/G19: 0 of 4 prologue take-downs landed, a guard with its back near a wall left only a sliver.
    unseenCos: number;
    // Strikes from a hiding spot or a doorway (critic round 2 G20): facing is ignored, the hold is short.
    ambush: {
      subdueTicks: number;
      killTicks: number;
      // Doorway: the attacker stands this close to an open door's middle, the target this close to the same middle,
      // and the target does not face the attacker (outside its frontCos cone) or see it.
      doorUnits: number;
      doorTargetUnits: number;
      frontCos: number;
    };
    // Holds the target's mover still during the hold; its brain can still turn it, which breaks the hold.
    freezeTarget: boolean;
    // Owner F3b (2026-12-17): the target is held from the first tick, cannot turn or keep its routine, and only another
    // observer with the attacker in sight breaks the hold. Off: the old rule, where the target turning round breaks it.
    grab: boolean;
    subdue: TakedownKind;
    kill: TakedownKind;
  };
  // Keyed by inventory item id; the shooter needs the item and at least one ammoItem.
  weapons: Record<string, WeaponSpec>;
  drag: {
    reach: number;
    facingCos: number;
    pickupTicks: number;
    dropTicks: number;
    // Dropping into a container takes longer than dropping on the floor.
    hideTicks: number;
    // Speed cap of a carrier in units per tick, whatever its gait (walk is 36, crouch 10).
    speed: number;
    // A body dropped on the floor.
    dropNoise: NoiseSpec;
    // A body pushed into a locker or cabinet: metal, quieter than a drop but not silent (critic round 4 G4I-6).
    stowNoise: NoiseSpec;
  };
  // Used when a character has neither a mover nor a circle solid.
  characterRadius: number;
}

export const DEFAULT_COMBAT_CONFIG: CombatConfig = {
  takedown: {
    reach: 320,
    facingCos: 500,
    behindCos: 500,
    unseenCos: 0,
    ambush: { subdueTicks: 12, killTicks: 20, doorUnits: 224, doorTargetUnits: 384, frontCos: 500 },
    freezeTarget: true,
    grab: true,
    subdue: { holdTicks: 30, noise: { level: 20, radius: 384 } },
    kill: { holdTicks: 50, noise: { level: 30, radius: 512 } },
  },
  weapons: {
    pistol: { lethal: true, ammoItem: "ammo.pistol", range: 3072, aimTicks: 1, koTicks: 0, noise: { level: 100, radius: 3072 } },
    dart_gun: { lethal: false, ammoItem: "ammo.dart", range: 2048, aimTicks: 1, koTicks: 3600, noise: { level: 15, radius: 384 } },
  },
  drag: { reach: 320, facingCos: 500, pickupTicks: 10, dropTicks: 6, hideTicks: 30, speed: 12, dropNoise: { level: 25, radius: 512 }, stowNoise: { level: 20, radius: 384 } },
  characterRadius: 90,
};

type DeepPartial<T> = { [K in keyof T]?: T[K] extends object ? DeepPartial<T[K]> : T[K] };
export type CombatOverride = DeepPartial<Omit<CombatConfig, "weapons">> & { weapons?: Record<string, WeaponSpec> };

export function mergeCombatConfig(over: CombatOverride = {}): CombatConfig {
  const d = DEFAULT_COMBAT_CONFIG;
  const t = over.takedown ?? {};
  return {
    takedown: {
      ...d.takedown,
      ...t,
      ambush: { ...d.takedown.ambush, ...t.ambush },
      subdue: { ...d.takedown.subdue, ...t.subdue, noise: { ...d.takedown.subdue.noise, ...t.subdue?.noise } },
      kill: { ...d.takedown.kill, ...t.kill, noise: { ...d.takedown.kill.noise, ...t.kill?.noise } },
    },
    // A weapons override replaces the whole table, so a level can take the loud gun away.
    weapons: over.weapons ?? d.weapons,
    drag: { ...d.drag, ...over.drag, dropNoise: { ...d.drag.dropNoise, ...over.drag?.dropNoise }, stowNoise: { ...d.drag.stowNoise, ...over.drag?.stowNoise } },
    characterRadius: over.characterRadius ?? d.characterRadius,
  };
}

const isInt = (n: unknown, min: number, max = 1 << 30) => typeof n === "number" && Number.isInteger(n) && n >= min && n <= max;

export function checkCombatConfig(c: CombatConfig): string[] {
  const errors: string[] = [];
  const need = (path: string, v: unknown, min: number, max?: number) => {
    if (!isInt(v, min, max)) errors.push(`${path}: must be an integer ${min}..${max ?? "max"}`);
  };
  const noise = (path: string, n: NoiseSpec) => {
    need(`${path}.level`, n.level, 0, 100);
    need(`${path}.radius`, n.radius, 0, 4096);
  };
  need("takedown.reach", c.takedown.reach, 1);
  need("takedown.facingCos", c.takedown.facingCos, -1000, 1000);
  need("takedown.behindCos", c.takedown.behindCos, -1000, 1000);
  need("takedown.unseenCos", c.takedown.unseenCos, -1000, 1000);
  need("takedown.ambush.subdueTicks", c.takedown.ambush.subdueTicks, 1);
  need("takedown.ambush.killTicks", c.takedown.ambush.killTicks, 1);
  need("takedown.ambush.doorUnits", c.takedown.ambush.doorUnits, 0, 4096);
  need("takedown.ambush.doorTargetUnits", c.takedown.ambush.doorTargetUnits, 0, 4096);
  need("takedown.ambush.frontCos", c.takedown.ambush.frontCos, -1000, 1000);
  for (const k of ["subdue", "kill"] as const) {
    need(`takedown.${k}.holdTicks`, c.takedown[k].holdTicks, 1);
    noise(`takedown.${k}.noise`, c.takedown[k].noise);
  }
  for (const [id, w] of Object.entries(c.weapons)) {
    if (typeof w.ammoItem !== "string" || w.ammoItem === "") errors.push(`weapons.${id}.ammoItem: must be a non-empty string`);
    need(`weapons.${id}.range`, w.range, 1);
    need(`weapons.${id}.aimTicks`, w.aimTicks, 1);
    need(`weapons.${id}.koTicks`, w.koTicks, 0, 20 * 600);
    noise(`weapons.${id}.noise`, w.noise);
  }
  need("drag.reach", c.drag.reach, 1);
  need("drag.facingCos", c.drag.facingCos, -1000, 1000);
  need("drag.pickupTicks", c.drag.pickupTicks, 1);
  need("drag.dropTicks", c.drag.dropTicks, 1);
  need("drag.hideTicks", c.drag.hideTicks, 1);
  need("drag.speed", c.drag.speed, 0, 4096);
  noise("drag.dropNoise", c.drag.dropNoise);
  noise("drag.stowNoise", c.drag.stowNoise);
  need("characterRadius", c.characterRadius, 1, 4096);
  return errors;
}
