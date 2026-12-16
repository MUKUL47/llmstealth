import { describe, expect, it } from "vitest";
import { EventCatalog, checkEventDecl } from "../src/events.ts";
import { STIMULUS_DECL } from "../src/stimulus.ts";
import { validateManifest } from "../src/plugin.ts";

describe("event declarations", () => {
  it("rejects bad declarations and duplicates", () => {
    expect(checkEventDecl({ name: "Bad-Name", version: 0, category: "x", description: "", payload: { a: { type: "enum" }, b: { type: "float" } } })).toEqual([
      'event.name: must be snake_case, got "Bad-Name"',
      "event.version: must be an integer >= 1, got number",
      "event.category: must be one of action, rule, sense, npc, combat, mission, stimulus, ui, debug, got \"x\"",
      "event.description: must be a non-empty string",
      "event.payload.a.values: enum needs a non-empty list of strings",
      'event.payload.b.type: must be one of int, entity, string, bool, enum, entities, strings, got "float"',
    ]);
    const r = EventCatalog.build([STIMULUS_DECL, STIMULUS_DECL]);
    expect(r).toEqual({ ok: false, errors: ['events[1]: event "stimulus" is declared twice'] });
  });

  it("checks the shared stimulus shape, optional fields included", () => {
    const r = EventCatalog.build([STIMULUS_DECL]);
    if (!r.ok) throw new Error(r.errors.join());
    const coin = { kind: "coin_land", x: 640, y: 384, floor: 0, soundRadius: 1024, sightCue: "object", priority: 4, category: "distraction", source: 9 };
    expect(r.catalog.check("stimulus", coin)).toEqual([]);
    expect(r.catalog.check("stimulus", { ...coin, actor: 1, resetAction: "pickup", repeat: 1 })).toEqual([]);
    expect(r.catalog.check("stimulus", { ...coin, sightCue: "smoke", x: 1.5, category: undefined })).toEqual([
      "stimulus.x: must be an integer, got number",
      'stimulus.sightCue: must be one of none, object, light, motion, got "smoke"',
      "stimulus.category: missing",
    ]);
  });

  it("manifests may declare emits and listens, and old manifests still load", () => {
    expect(validateManifest({ id: "a.b", version: "1.0.0" }).ok).toBe(true);
    expect(validateManifest({ id: "a.b", version: "1.0.0", emits: ["spot"], listens: ["noise"] }).ok).toBe(true);
    expect(validateManifest({ id: "a.b", version: "1.0.0", emits: ["Spot", "spot", "spot"], listens: "noise" })).toEqual({
      ok: false,
      errors: ['manifest.emits[0]: must be a snake_case event name, got "Spot"', 'manifest.emits[2]: duplicate event "spot"', "manifest.listens: must be an array of event names"],
    });
  });
});
