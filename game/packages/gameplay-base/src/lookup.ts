import type { ComponentType, EntityId, Plugin, World } from "@llmstealth/core";
import { byId } from "@llmstealth/core";

export interface Tagged {
  tags: string[];
}
// Tags that change while the game runs, so they live in the hashed world. Tags that come from the asset never change
// and stay in the derived index only.
export const Tagged: ComponentType<Tagged> = {
  id: "tagged",
  defaults: () => ({ tags: [] }),
  schema: { tags: { kind: "list", of: { kind: "string" }, maxLength: 16 } },
};

export interface LookupSeed {
  index: ReadonlyMap<string, EntityId>;
  assetTags?: ReadonlyMap<EntityId, readonly string[]>;
}

// Derived data like Occupancy, so it is never hashed. Names come from the immutable map and asset tags from the asset,
// both fixed at spawn and rebuilt identically by spawning again; only `tagged` is live. `sync` is the incremental
// path, `rebuild` the reference it is tested against.
export class Lookup {
  private readonly ids = new Map<string, EntityId>();
  private readonly names = new Map<EntityId, string>();
  private readonly staticTags = new Map<EntityId, readonly string[]>();
  private readonly tracked = new Map<EntityId, string[]>();
  private readonly byTag = new Map<string, EntityId[]>();

  constructor(private readonly world: World, seed: LookupSeed) {
    for (const [name, e] of seed.index) {
      this.ids.set(name, e);
      this.names.set(e, name);
    }
    for (const [e, t] of seed.assetTags ?? []) this.staticTags.set(e, t);
  }

  byName(name: string): EntityId | undefined {
    const e = this.ids.get(name);
    return e !== undefined && this.world.isAlive(e) ? e : undefined;
  }

  nameOf(e: EntityId): string | undefined {
    return this.world.isAlive(e) ? this.names.get(e) : undefined;
  }

  // Ascending entity ids.
  withTag(tag: string): EntityId[] {
    return [...(this.byTag.get(tag) ?? [])];
  }

  tagsOf(e: EntityId): string[] {
    return [...(this.tracked.get(e) ?? [])];
  }

  // Returns how many entities changed tags or were dropped. Scanning beats event wiring: create, destroy and tag edits
  // all arrive through the world, and nothing can forget to notify.
  sync(): number {
    const world = this.world;
    const tagged = world.componentType(Tagged.id) as ComponentType<Tagged> | undefined;
    const candidates = new Set<EntityId>(this.staticTags.keys());
    if (tagged) for (const e of world.query(tagged as ComponentType<unknown>)) candidates.add(e);
    let changed = 0;
    for (const e of [...candidates].sort((a, b) => a - b)) {
      if (!world.isAlive(e)) continue;
      const next = [...new Set([...(this.staticTags.get(e) ?? []), ...(tagged ? (world.get(e, tagged)?.tags ?? []) : [])])].sort(byId);
      const old = this.tracked.get(e) ?? [];
      if (old.join("\n") === next.join("\n")) continue;
      this.setTags(e, old, next);
      changed++;
    }
    for (const e of [...this.tracked.keys()].sort((a, b) => a - b)) {
      if (world.isAlive(e) && candidates.has(e)) continue;
      this.setTags(e, this.tracked.get(e)!, []);
      changed++;
    }
    return changed;
  }

  rebuild(): void {
    this.tracked.clear();
    this.byTag.clear();
    this.sync();
  }

  snapshot(): string {
    return [...this.byTag.keys()].sort(byId).map((t) => `${t}: ${this.byTag.get(t)!.join(",")}`).join("\n");
  }

  private setTags(e: EntityId, old: string[], next: string[]): void {
    for (const t of old) {
      if (next.includes(t)) continue;
      const list = this.byTag.get(t)!.filter((x) => x !== e);
      if (list.length > 0) this.byTag.set(t, list);
      else this.byTag.delete(t);
    }
    for (const t of next) {
      if (old.includes(t)) continue;
      const list = this.byTag.get(t) ?? [];
      list.push(e);
      list.sort((a, b) => a - b);
      this.byTag.set(t, list);
    }
    if (next.length > 0) this.tracked.set(e, next);
    else this.tracked.delete(e);
  }
}

const bound = new WeakMap<World, Lookup>();

// Per-world resource kept outside World, like the occupancy grid. The host calls this once after spawnMap.
export function bindLookup(world: World, seed: LookupSeed): Lookup {
  const l = new Lookup(world, seed);
  l.rebuild();
  bound.set(world, l);
  return l;
}

export function lookupOf(world: World): Lookup | undefined {
  return bound.get(world);
}

// Not in the default content set yet: registering `tagged` adds a store to the hashed world and would move the golden
// hashes; the lesson that first uses per-entity tags adds it and re-baselines on purpose.
export const lookupPlugin: Plugin = {
  manifest: {
    id: "base.lookup",
    version: "0.1.0",
    kind: "gameplay",
    requires: { "base.core": "^0.1.0" },
    provides: { components: ["tagged"], systems: ["base.lookup-sync"] },
  },
  install: (ctx) => {
    ctx.registerComponent(Tagged as ComponentType<unknown>);
    ctx.registerSystem({ id: "base.lookup-sync", phase: "intent", run: (tick) => void lookupOf(tick.world)?.sync() });
  },
};
