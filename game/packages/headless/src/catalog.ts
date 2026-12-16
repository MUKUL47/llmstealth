import type { AssetRegistry } from "@llmstealth/schema";

const COLUMNS = ["id", "label", "category", "palette", "components", "extends"] as const;

// One row per asset in id order; "-" marks an empty cell so columns stay countable.
export function formatCatalog(registry: AssetRegistry): string {
  const rows: string[][] = [[...COLUMNS]];
  for (const id of registry.ids()) {
    const a = registry.get(id)!;
    rows.push([
      a.id,
      a.label,
      a.category ?? "-",
      a.editor.palette?.group ?? "-",
      Object.keys(a.components).join(",") || "-",
      a.chain.length > 0 ? a.chain.join(" > ") : "-",
    ]);
  }
  const widths = COLUMNS.map((_, c) => Math.max(...rows.map((r) => r[c]!.length)));
  return rows.map((r) => r.map((cell, c) => cell.padEnd(widths[c]!)).join("  ").trimEnd()).join("\n");
}
