import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/**
 * Static guard for owner-scope bypasses the mongoose plugin cannot block at runtime:
 * per-call `middleware: false`, raw `.collection` access, bulk ops and cross-collection aggregate stages.
 */
const FORBIDDEN = ["middleware:", ".collection", "bulkSave", "bulkWrite", "$lookup", "$unionWith", "$graphLookup"];

const ALLOWLIST = new Set([
  // The plugin itself names bulkWrite, $lookup, $unionWith and $graphLookup in order to block them.
  "src/lib/owner-scope.ts",
]);

const root = fileURLToPath(new URL("..", import.meta.url));

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    if (e.isDirectory()) return sourceFiles(p);
    return /\.(ts|tsx|js|jsx|mjs|cjs)$/.test(e.name) ? [p] : [];
  });
}

describe("no owner-scope bypass in src/", () => {
  it("contains none of the forbidden tokens outside the allowlist", () => {
    const files = sourceFiles(join(root, "src"));
    expect(files.length).toBeGreaterThan(0);
    const offenders: string[] = [];
    for (const file of files) {
      const rel = relative(root, file).replaceAll("\\", "/");
      if (ALLOWLIST.has(rel)) continue;
      const text = readFileSync(file, "utf8");
      for (const token of FORBIDDEN) if (text.includes(token)) offenders.push(`${rel}: ${token}`);
    }
    expect(offenders).toEqual([]);
  });

  it("walks the allowlisted plugin file, which does contain the tokens (scanner sanity check)", () => {
    const files = sourceFiles(join(root, "src")).map((f) => relative(root, f).replaceAll("\\", "/"));
    expect(files).toContain("src/lib/owner-scope.ts");
    const text = readFileSync(join(root, "src/lib/owner-scope.ts"), "utf8");
    expect(FORBIDDEN.filter((t) => text.includes(t))).toEqual(["bulkWrite", "$lookup", "$unionWith", "$graphLookup"]);
  });
});
