import { describe, expect, it } from "vitest";
import en from "../messages/en.json";
import te from "../messages/te.json";

function keys(obj: unknown, prefix = ""): string[] {
  if (typeof obj !== "object" || obj === null) return [prefix];
  return Object.entries(obj).flatMap(([k, v]) => keys(v, prefix ? `${prefix}.${k}` : k));
}
function leaves(obj: unknown, prefix = ""): [string, string][] {
  if (typeof obj === "string") return [[prefix, obj]];
  return Object.entries(obj as object).flatMap(([k, v]) => leaves(v, prefix ? `${prefix}.${k}` : k));
}
const placeholders = (s: string) => [...s.matchAll(/\{(\w+)[,}]/g)].map((m) => m[1]).filter((v, i, a) => a.indexOf(v) === i).sort();

describe("message files", () => {
  it("Telugu and English have exactly the same keys", () => {
    expect(keys(te).sort()).toEqual(keys(en).sort());
  });
  it("no Telugu string uses a placeholder the English one does not have", () => {
    const english = new Map(leaves(en));
    for (const [key, value] of leaves(te)) {
      const allowed = placeholders(english.get(key) ?? "");
      for (const name of placeholders(value)) expect(allowed, key).toContain(name);
    }
  });
  it("English strings contain no Telugu, so all Telugu lives in te.json", () => {
    for (const [key, value] of leaves(en)) expect(/[ఀ-౿]/.test(value), key).toBe(false);
  });
});
