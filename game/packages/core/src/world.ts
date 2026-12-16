import { byId } from "./order.js";
import { checkComponentType, type ComponentSchema } from "./component-schema.js";
import { Rng } from "./rng.js";

export type EntityId = number;

export interface ComponentType<T> {
  id: string;
  defaults: () => T;
  schema: ComponentSchema;
}

type Op = () => void;

export class World {
  readonly rng: Rng;
  tick = 0;
  private nextId = 1;
  private readonly alive = new Set<EntityId>();
  private readonly types = new Map<string, ComponentType<unknown>>();
  private readonly stores = new Map<string, Map<EntityId, unknown>>();
  private deferDepth = 0;
  private pending: Op[] = [];

  constructor(seed: number) {
    this.rng = new Rng(seed);
  }

  register<T>(type: ComponentType<T>): void {
    const bad = checkComponentType(type);
    if (bad.length > 0) throw new Error(`invalid component: ${bad.join("; ")}`);
    if (this.types.has(type.id)) throw new Error(`duplicate component id: ${type.id}`);
    this.types.set(type.id, type);
    this.stores.set(type.id, new Map());
  }

  componentType(id: string): ComponentType<unknown> | undefined {
    return this.types.get(id);
  }

  componentIds(): string[] {
    return [...this.types.keys()].sort(byId);
  }

  // The id is allocated at once so it is deterministic; components follow the defer rule.
  create(): EntityId {
    const id = this.nextId++;
    this.alive.add(id);
    return id;
  }

  // Part of the hash: two worlds that destroyed different entities would otherwise hand out different ids later.
  get nextEntityId(): number {
    return this.nextId;
  }

  isAlive(e: EntityId): boolean {
    return this.alive.has(e);
  }

  destroy(e: EntityId): void {
    this.apply(() => {
      this.alive.delete(e);
      for (const s of this.stores.values()) s.delete(e);
    });
  }

  add<T>(e: EntityId, type: ComponentType<T>, init?: Partial<T>): T {
    const store = this.store(type);
    const value = { ...type.defaults(), ...init } as T;
    this.apply(() => {
      if (this.alive.has(e)) store.set(e, value);
    });
    return value;
  }

  remove<T>(e: EntityId, type: ComponentType<T>): void {
    const store = this.store(type);
    this.apply(() => {
      store.delete(e);
    });
  }

  get<T>(e: EntityId, type: ComponentType<T>): T | undefined {
    return this.store(type).get(e) as T | undefined;
  }

  has<T>(e: EntityId, type: ComponentType<T>): boolean {
    return this.store(type).has(e);
  }

  // Returns a snapshot array, so structural changes made while looping are safe.
  query(...types: ComponentType<unknown>[]): EntityId[] {
    if (types.length === 0) return [];
    const stores = types.map((t) => this.store(t));
    let smallest = stores[0]!;
    for (const s of stores) if (s.size < smallest.size) smallest = s;
    const out: EntityId[] = [];
    for (const id of smallest.keys()) if (stores.every((s) => s.has(id))) out.push(id);
    return out.sort((a, b) => a - b);
  }

  beginPhase(): void {
    this.deferDepth++;
  }

  endPhase(): void {
    if (--this.deferDepth > 0) return;
    const ops = this.pending;
    this.pending = [];
    for (const op of ops) op();
  }

  entities(): EntityId[] {
    return [...this.alive].sort((a, b) => a - b);
  }

  dump(typeId: string): Array<[EntityId, unknown]> {
    const s = this.stores.get(typeId);
    if (!s) return [];
    return [...s.entries()].sort((a, b) => a[0] - b[0]);
  }

  private apply(op: Op): void {
    if (this.deferDepth > 0) this.pending.push(op);
    else op();
  }

  private store<T>(type: ComponentType<T>): Map<EntityId, unknown> {
    const s = this.stores.get(type.id);
    if (!s) throw new Error(`component not registered: ${type.id}`);
    return s;
  }
}
