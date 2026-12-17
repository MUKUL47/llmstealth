// The repo's map layout (see tools/maps/harbour-full-gen.mjs): the doc and each floor are spread over lines, every
// list item sits on one line, so a diff of a saved map shows one changed line per changed wall, zone or entity.
const EXPANDED_ITEMS = new Set(["floors"]);

function compact(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(compact).join(", ")}]`;
  if (v !== null && typeof v === "object")
    return `{${Object.entries(v)
      .filter(([, x]) => x !== undefined)
      .map(([k, x]) => `${JSON.stringify(k)}: ${compact(x)}`)
      .join(", ")}}`;
  return JSON.stringify(v);
}

function list(items: readonly unknown[], indent: string, expanded: boolean): string {
  if (items.length === 0) return "[]";
  const inner = indent + "  ";
  const body = items.map((it) => inner + (expanded && isObj(it) ? block(it, inner) : compact(it))).join(",\n");
  return `[\n${body}\n${indent}]`;
}

const isObj = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object" && !Array.isArray(v);

function block(o: Record<string, unknown>, indent: string): string {
  const inner = indent + "  ";
  const lines = Object.entries(o)
    .filter(([, v]) => v !== undefined)
    .map(([k, v]) => `${inner}${JSON.stringify(k)}: ${Array.isArray(v) ? list(v, inner, EXPANDED_ITEMS.has(k)) : compact(v)}`);
  return `{\n${lines.join(",\n")}\n${indent}}`;
}

export function formatMap(doc: unknown): string {
  return (isObj(doc) ? block(doc, "") : JSON.stringify(doc, null, 2)) + "\n";
}
