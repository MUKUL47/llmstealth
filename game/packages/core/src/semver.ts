export interface Version {
  major: number;
  minor: number;
  patch: number;
  pre: string[];
}

export class SemverError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SemverError";
  }
}

const NUM = "(0|[1-9]\\d*)";
const VERSION_RE = new RegExp(`^${NUM}\\.${NUM}\\.${NUM}(?:-([0-9A-Za-z.-]+))?(?:\\+[0-9A-Za-z.-]+)?$`);

export function parseVersion(text: string): Version {
  const m = VERSION_RE.exec(text);
  if (!m) throw new SemverError(`invalid version "${text}" (expected MAJOR.MINOR.PATCH)`);
  return { major: Number(m[1]), minor: Number(m[2]), patch: Number(m[3]), pre: m[4] ? m[4].split(".") : [] };
}

export function isValidVersion(text: string): boolean {
  return VERSION_RE.test(text);
}

function comparePre(a: string[], b: string[]): number {
  // A release outranks any of its prereleases.
  if (a.length === 0) return b.length === 0 ? 0 : 1;
  if (b.length === 0) return -1;
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = a[i];
    const y = b[i];
    if (x === undefined) return -1;
    if (y === undefined) return 1;
    if (x === y) continue;
    const xn = /^\d+$/.test(x);
    const yn = /^\d+$/.test(y);
    if (xn && yn) return Number(x) < Number(y) ? -1 : 1;
    if (xn) return -1;
    if (yn) return 1;
    return x < y ? -1 : 1;
  }
  return 0;
}

export function compareVersions(a: Version, b: Version): number {
  if (a.major !== b.major) return a.major < b.major ? -1 : 1;
  if (a.minor !== b.minor) return a.minor < b.minor ? -1 : 1;
  if (a.patch !== b.patch) return a.patch < b.patch ? -1 : 1;
  return comparePre(a.pre, b.pre);
}

type Op = "<" | "<=" | ">" | ">=" | "=";
interface Comparator {
  op: Op;
  v: Version;
}
// Comparators inside a set are ANDed; sets are ORed ("||").
type RangeSets = Comparator[][];

interface Partial {
  major: number | null;
  minor: number | null;
  patch: number | null;
  pre: string[];
}

const WILD = /^[xX*]$/;

function parsePartial(text: string, range: string): Partial {
  const m = /^v?(\d+|[xX*])(?:\.(\d+|[xX*]))?(?:\.(\d+|[xX*]))?(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(text);
  if (!m) throw new SemverError(`invalid range "${range}": cannot read "${text}"`);
  const num = (s: string | undefined): number | null => (s === undefined || WILD.test(s) ? null : Number(s));
  const major = num(m[1]);
  const minor = major === null ? null : num(m[2]);
  const patch = minor === null ? null : num(m[3]);
  return { major, minor, patch, pre: m[4] && patch !== null ? m[4].split(".") : [] };
}

const v = (major: number, minor: number, patch: number, pre: string[] = []): Version => ({ major, minor, patch, pre });
const ZERO = v(0, 0, 0);

function lowerOf(p: Partial): Version {
  return v(p.major ?? 0, p.minor ?? 0, p.patch ?? 0, p.pre);
}

// Exclusive upper bound of everything the partial covers: 1.2.x -> 1.3.0, 1.x -> 2.0.0.
function nextOf(p: Partial): Version | null {
  if (p.major === null) return null;
  if (p.minor === null) return v(p.major + 1, 0, 0);
  if (p.patch === null) return v(p.major, p.minor + 1, 0);
  return null;
}

function bounded(lo: Version, hi: Version | null): Comparator[] {
  return hi ? [{ op: ">=", v: lo }, { op: "<", v: hi }] : [{ op: ">=", v: lo }];
}

function caret(p: Partial): Comparator[] {
  if (p.major === null) return [{ op: ">=", v: ZERO }];
  const lo = lowerOf(p);
  let hi: Version;
  if (p.major > 0 || p.minor === null) hi = v(p.major + 1, 0, 0);
  else if (p.minor > 0 || p.patch === null) hi = v(0, p.minor + 1, 0);
  else hi = v(0, 0, (p.patch ?? 0) + 1);
  return bounded(lo, hi);
}

function tilde(p: Partial): Comparator[] {
  if (p.major === null) return [{ op: ">=", v: ZERO }];
  const lo = lowerOf(p);
  const hi = p.minor === null ? v(p.major + 1, 0, 0) : v(p.major, p.minor + 1, 0);
  return bounded(lo, hi);
}

function parseTerm(token: string, range: string): Comparator[] {
  const m = /^(\^|~|>=|<=|>|<|=)?(.*)$/.exec(token);
  const op = m?.[1] ?? "";
  const p = parsePartial(m?.[2] ?? "", range);
  const exact = p.major !== null && p.minor !== null && p.patch !== null;
  switch (op) {
    case "^":
      return caret(p);
    case "~":
      return tilde(p);
    case "":
    case "=":
      return exact ? [{ op: "=", v: lowerOf(p) }] : bounded(lowerOf(p), nextOf(p));
    case ">=":
      return [{ op: ">=", v: lowerOf(p) }];
    case "<":
      return [{ op: "<", v: lowerOf(p) }];
    case ">": {
      const next = nextOf(p);
      return next ? [{ op: ">=", v: next }] : p.major === null ? [{ op: "<", v: ZERO }] : [{ op: ">", v: lowerOf(p) }];
    }
    default: {
      const next = nextOf(p);
      return next ? [{ op: "<", v: next }] : p.major === null ? [{ op: ">=", v: ZERO }] : [{ op: "<=", v: lowerOf(p) }];
    }
  }
}

function parseRange(range: string): RangeSets {
  if (typeof range !== "string") throw new SemverError("range must be a string");
  const sets: RangeSets = [];
  for (const part of range.split("||")) {
    const text = part.trim().replace(/(>=|<=|>|<|=|\^|~)\s+/g, "$1");
    if (text === "") {
      sets.push([{ op: ">=", v: ZERO }]);
      continue;
    }
    const set: Comparator[] = [];
    for (const token of text.split(/\s+/)) set.push(...parseTerm(token, range));
    sets.push(set);
  }
  return sets;
}

export function isValidRange(range: string): boolean {
  try {
    parseRange(range);
    return true;
  } catch {
    return false;
  }
}

function test(c: Comparator, ver: Version): boolean {
  const d = compareVersions(ver, c.v);
  switch (c.op) {
    case "<":
      return d < 0;
    case "<=":
      return d <= 0;
    case ">":
      return d > 0;
    case ">=":
      return d >= 0;
    default:
      return d === 0;
  }
}

// Like npm: a prerelease only matches a set that names a prerelease of the same major.minor.patch.
export function satisfies(version: string, range: string): boolean {
  const ver = parseVersion(version);
  for (const set of parseRange(range)) {
    if (!set.every((c) => test(c, ver))) continue;
    if (ver.pre.length > 0) {
      const ok = set.some((c) => c.v.pre.length > 0 && c.v.major === ver.major && c.v.minor === ver.minor && c.v.patch === ver.patch);
      if (!ok) continue;
    }
    return true;
  }
  return false;
}
