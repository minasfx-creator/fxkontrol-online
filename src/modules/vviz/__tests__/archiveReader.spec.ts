import { describe, it, expect } from "vitest";
import { importVvizFile } from "../importVvizFile";
import { reduceVvizPayload } from "../reduceVvizPayload";
import { validateVvizPayload } from "../validateVvizPayload";

function file(content: string, size = content.length) {
  return { size, text: async () => content } as File;
}

describe("VVIZ archival inspection", () => {
  it("preserves nested fields and reports monotonic progress", async () => {
    const source = { metadata: { title: "visual archive" }, assets: [{ thumbnail: "preview", custom: [1, 2] }], unknown: { a: true } };
    const progress: number[] = [];
    const result = await importVvizFile(file(JSON.stringify(source)), { onProgress: p => progress.push(p.progress) });
    expect(result).toEqual(source);
    expect(progress).toEqual([0.1, 0.3, 0.5, 0.7, 0.85, 1]);
    expect(reduceVvizPayload(source)).toBe(source);
  });
  it("rejects malformed archives and invalid limits", async () => {
    for (const value of [null, [], {}, 7]) expect(() => validateVvizPayload(value)).toThrow();
    await expect(importVvizFile(file("{"))).rejects.toThrow("invalid JSON");
    await expect(importVvizFile(file("{}"), { maxFileMb: NaN })).rejects.toThrow("size limit");
    await expect(importVvizFile(file("{}", 2 * 1024 * 1024), { maxFileMb: 1 })).rejects.toThrow("exceeds");
    expect(() => reduceVvizPayload({ assets: [] }, { maxPointCloudPoints: 1 })).toThrow("lossy");
  });
  it("honors cancellation before reading and during progress", async () => {
    const abort = new AbortController();
    abort.abort();
    await expect(importVvizFile(file("{}"), { signal: abort.signal })).rejects.toMatchObject({ name: "AbortError" });
    const during = new AbortController();
    await expect(importVvizFile(file('{"assets":[]}'), { signal: during.signal, onProgress: p => { if (p.phase === "normalizing") during.abort(); } })).rejects.toMatchObject({ name: "AbortError" });
  });
});
