import { PluginManager, type ComponentType } from "@llmstealth/core";
import { describe, expect, it } from "vitest";
import { describeComponentKit } from "../../../test-utils/component-kit.ts";
import { readFileSync } from "node:fs";
import { knownPlugins } from "../src/index.ts";

const types: ComponentType<unknown>[] = [];
const ids = new Set<string>();
const pm = new PluginManager({
  registerComponent: (t) => {
    types.push(t as ComponentType<unknown>);
    ids.add(t.id);
  },
  hasComponent: (id) => ids.has(id),
  registerSystem() {},
});
const detection = JSON.parse(readFileSync(new URL("../../../../content/design/detection.json", import.meta.url), "utf8"));
const r = pm.install(Object.values(knownPlugins({ detection })));
if (!r.ok) throw new Error(r.errors.join("\n"));

describe("component kit setup", () => {
  it("finds the components of every known plugin", () => {
    expect(types.length).toBeGreaterThan(10);
    expect(ids.has("transform") && ids.has("solid") && ids.has("health") && ids.has("lockable")).toBe(true);
    expect(ids.has("observer") && ids.has("brain")).toBe(true);
  });
});

describeComponentKit("every registered component", types);
