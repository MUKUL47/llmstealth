import { describe, expect, it } from "vitest";
import { compareVersions, isValidRange, parseVersion, satisfies } from "../src/semver.ts";

describe("semver", () => {
  it("parses and orders versions with prereleases", () => {
    expect(parseVersion("1.2.3-rc.1+b5")).toEqual({ major: 1, minor: 2, patch: 3, pre: ["rc", "1"] });
    expect(() => parseVersion("1.2")).toThrow(/invalid version/);
    expect(() => parseVersion("01.2.3")).toThrow();
    const order = ["1.0.0-alpha", "1.0.0-alpha.1", "1.0.0-alpha.beta", "1.0.0-beta", "1.0.0-beta.2", "1.0.0-beta.11", "1.0.0-rc.1", "1.0.0"];
    for (let i = 1; i < order.length; i++) {
      expect(compareVersions(parseVersion(order[i - 1]!), parseVersion(order[i]!))).toBe(-1);
    }
  });

  const cases: Array<[string, string, boolean]> = [
    ["1.2.3", "1.2.3", true],
    ["1.2.4", "1.2.3", false],
    ["1.2.3", "=1.2.3", true],
    ["9.9.9", "*", true],
    ["0.0.0", "", true],
    ["3.1.0", "x", true],
    ["1.2.0", "^1.2.0", true],
    ["1.9.9", "^1.2.0", true],
    ["2.0.0", "^1.2.0", false],
    ["1.1.9", "^1.2.0", false],
    ["0.2.5", "^0.2.3", true],
    ["0.3.0", "^0.2.3", false],
    ["0.0.3", "^0.0.3", true],
    ["0.0.4", "^0.0.3", false],
    ["1.9.0", "^1", true],
    ["0.0.9", "^0.0", true],
    ["0.1.0", "^0.0", false],
    ["1.2.9", "~1.2.3", true],
    ["1.3.0", "~1.2.3", false],
    ["1.2.2", "~1.2.3", false],
    ["1.9.0", "~1", true],
    ["2.0.0", "~1", false],
    ["1.2.3", ">=1.2.3", true],
    ["1.2.2", ">=1.2.3", false],
    ["1.2.4", ">1.2.3", true],
    ["1.2.3", ">1.2.3", false],
    ["1.2.3", "<1.2.3", false],
    ["1.2.2", "<=1.2.3", true],
    ["1.4.0", ">=1.2.3 <1.5.0", true],
    ["1.5.0", ">=1.2.3 <1.5.0", false],
    ["1.5.0", ">= 1.2.3 < 1.5.0", false],
    ["1.4.0", ">= 1.2.3 < 1.5.0", true],
    ["1.7.0", "1.x", true],
    ["2.0.0", "1.x", false],
    ["1.2.8", "1.2.x", true],
    ["1.3.0", "1.2.*", false],
    ["1.2.9", "1.2", true],
    ["1.3.0", ">1.2", true],
    ["1.2.9", ">1.2", false],
    ["1.2.9", "<=1.2", true],
    ["1.3.0", "<=1.2", false],
    ["1.2.9", "<1.3", true],
    ["2.5.0", "1.x || 2.x", true],
    ["3.0.0", "1.x || 2.x", false],
    ["1.5.0-rc.1", "^1.2.0", false],
    ["1.5.0-rc.1", ">=1.5.0-rc.0", true],
    ["1.5.1-rc.1", ">=1.5.0-rc.0", false],
    ["1.5.0", ">=1.5.0-rc.0", true],
  ];
  it.each(cases)("%s satisfies %s -> %s", (version, range, expected) => {
    expect(satisfies(version, range)).toBe(expected);
  });

  it("rejects invalid ranges", () => {
    for (const r of ["^", "1.2.3.4", "abc", ">=foo", "^1.2.q"]) expect(isValidRange(r)).toBe(false);
    expect(isValidRange("^1.2.0")).toBe(true);
  });
});
