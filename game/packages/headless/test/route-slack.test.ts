import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";

// The route-slack guardrail runs one file per level (route-slack-<id>.test.ts, shared code in route-slack-cases.ts) so
// the levels play in parallel. This keeps every shipped level on that list.
const SHIPPED = ["harbour-4b", "harbour-4", "c1-l1", "c1-l2"];

describe("route slack coverage", () => {
  it("every shipped level has a route-slack test file", () => {
    expect(SHIPPED.filter((id) => !existsSync(new URL(`./route-slack-${id}.test.ts`, import.meta.url)))).toEqual([]);
  });
});
