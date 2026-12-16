import {
  applyDiff,
  checkComponentType,
  diffFromDefaults,
  isFlatKind,
  overrideKeys,
  validate,
  validateOverride,
  type ComponentType,
  type FieldSpec,
} from "../packages/core/src/index.ts";
import { describe, expect, it } from "vitest";

const anyType = (t: ComponentType<unknown>) => t as never;

// A value the field accepts, used to build otherwise-valid objects around one bad field.
export function goodValue(spec: FieldSpec): unknown {
  switch (spec.kind) {
    case "number":
      return Math.min(Math.max(spec.min ?? 0, 0), spec.max ?? Infinity);
    case "bool":
      return true;
    case "string":
      return spec.enum?.[0] ?? "x";
    case "entityRef":
      return 1;
    case "vec2":
      return { x: 0, y: 0 };
    case "list":
      return [];
  }
}

// Values the field must reject. Never relies on the default, so a field whose default happens to be invalid still shows up.
export function badValues(spec: FieldSpec): unknown[] {
  const wrongTypes: unknown[] = [null, {}, []];
  switch (spec.kind) {
    case "number": {
      const bad: unknown[] = ["1", true, NaN, Infinity, ...wrongTypes];
      if (spec.min !== undefined) bad.push(spec.min - 1);
      if (spec.max !== undefined) bad.push(spec.max + 1);
      if (spec.int) bad.push(0.5);
      return bad;
    }
    case "bool":
      return ["true", 1, 0, ...wrongTypes];
    case "string":
      return [5, true, ...wrongTypes, ...(spec.enum ? ["__not_in_enum__", ""] : [])].filter((v) => !(spec.enum && v === "" && spec.enum.includes("")));
    case "entityRef":
      return [0, -1, 1.5, "", true, ...wrongTypes];
    case "vec2":
      return ["x", 1, { x: 1 }, { x: 1, y: "a" }, { x: 1, y: NaN }, { x: 1, y: 2, z: 3 }, null, []];
    case "list": {
      const bad: unknown[] = ["x", 1, {}, null];
      for (const item of badValues(spec.of)) bad.push([item]);
      if (spec.maxLength !== undefined) bad.push(Array.from({ length: spec.maxLength + 1 }, () => goodValue(spec.of)));
      return bad;
    }
  }
}

function scramble(v: unknown): void {
  if (Array.isArray(v)) {
    v.push("__mutated__");
    v.forEach(scramble);
  } else if (typeof v === "object" && v !== null) {
    const o = v as Record<string, unknown>;
    for (const k of Object.keys(o)) {
      scramble(o[k]);
      if (typeof o[k] === "number") o[k] = (o[k] as number) + 12345;
    }
    o.__mutated__ = true;
  }
}

// Every check a component type must pass, whatever its fields. New components are covered by passing them in.
export function describeComponentKit(label: string, types: readonly ComponentType<unknown>[]): void {
  const byId = new Map(types.map((t) => [t.id, t]));
  const lookup = (id: string) => byId.get(id) as never;

  describe(label, () => {
    it("has unique component ids", () => {
      expect(byId.size).toBe(types.length);
    });

    describe.each(types.map((t) => [t.id, t] as const))("%s", (id, type) => {
      const fields = Object.entries(type.schema);

      it("is a valid component type whose defaults pass its schema", () => {
        expect(checkComponentType(type)).toEqual([]);
        expect(validate(lookup, id, type.defaults())).toEqual([]);
      });

      it("gives fresh defaults per call, nested lists and objects included", () => {
        const snapshot = structuredClone(type.defaults());
        const a = type.defaults();
        scramble(a);
        const b = type.defaults();
        expect(b).toEqual(snapshot);
        expect(a).not.toBe(b);
        const x = type.defaults() as Record<string, unknown>;
        const y = type.defaults() as Record<string, unknown>;
        for (const k of Object.keys(x)) if (typeof x[k] === "object" && x[k] !== null) expect(x[k]).not.toBe(y[k]);
      });

      it("round-trips through diffFromDefaults and applyDiff", () => {
        const d = type.defaults() as Record<string, unknown>;
        expect(diffFromDefaults(anyType(type), d)).toEqual({});
        expect(applyDiff(anyType(type), {})).toEqual({ ok: true, value: d });
        for (const [name, spec] of fields) {
          const changed = { ...d, [name]: goodValue(spec) };
          if (JSON.stringify(changed[name]) === JSON.stringify(d[name])) continue;
          const diff = diffFromDefaults(anyType(type), changed);
          expect(Object.keys(diff)).toEqual([name]);
          expect(applyDiff(anyType(type), diff)).toEqual({ ok: true, value: changed });
        }
      });

      it("rejects bad values for every field", () => {
        const d = type.defaults() as Record<string, unknown>;
        for (const [name, spec] of fields) {
          for (const bad of badValues(spec)) {
            expect(validate(lookup, id, { ...d, [name]: bad }), `${id}.${name} = ${JSON.stringify(bad)}`).not.toEqual([]);
            expect(applyDiff(anyType(type), { [name]: bad }).ok, `diff ${id}.${name} = ${JSON.stringify(bad)}`).toBe(false);
          }
          if (!spec.optional) {
            const { [name]: _gone, ...rest } = d;
            expect(validate(lookup, id, rest), `${id}.${name} missing`).not.toEqual([]);
          }
        }
      });

      it("rejects unknown fields and non-objects", () => {
        expect(validate(lookup, id, { ...(type.defaults() as object), nope: 1 })).toEqual([`${id}.nope: unknown field`]);
        expect(applyDiff(anyType(type), { nope: 1 }).ok).toBe(false);
        for (const v of [null, 1, "x", []]) expect(validate(lookup, id, v)).not.toEqual([]);
      });

      it("offers a map override for exactly its flat fields, and checks the value", () => {
        const keys = overrideKeys(lookup, [id]);
        const flat = fields.filter(([, s]) => isFlatKind(s.kind));
        expect([...keys].sort()).toEqual(flat.map(([n]) => `${id}.${n}`).sort());
        for (const [name, spec] of fields) {
          const key = `${id}.${name}`;
          if (!isFlatKind(spec.kind)) {
            expect(validateOverride(lookup, key, goodValue(spec)), key).not.toEqual([]);
            continue;
          }
          expect(validateOverride(lookup, key, goodValue(spec)), key).toEqual([]);
          for (const bad of badValues(spec)) expect(validateOverride(lookup, key, bad), `${key} = ${JSON.stringify(bad)}`).not.toEqual([]);
        }
        expect(validateOverride(lookup, `${id}.nope`, 1)).not.toEqual([]);
      });
    });
  });
}
