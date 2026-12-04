import type { VvizImportOptions, VvizPayload, VvizImportPhase } from "./types";
import { reduceVvizPayload } from "./reduceVvizPayload";
import { validateVvizPayload } from "./validateVvizPayload";
import { normalizeVvizProject } from "./normalizeVvizProject";

const MAX_MB = 80;

/** Standalone archival reader. No application state, hardware, upload or export. */
export async function importVvizFile(file: File, options: VvizImportOptions = {}): Promise<VvizPayload> {
  const limit = options.maxFileMb ?? MAX_MB;
  const check = () => {
    if (options.signal?.aborted) throw new DOMException("Import aborted", "AbortError");
  };
  const phase = (name: VvizImportPhase, progress: number) => {
    check();
    options.onProgress?.({ phase: name, progress });
    check();
  };
  check();
  if (!Number.isFinite(limit) || limit <= 0 || limit > MAX_MB) {
    throw new Error("VVIZ: invalid archive size limit.");
  }
  if (!Number.isFinite(file.size) || file.size < 0 || file.size > limit * 1024 * 1024) {
    throw new Error("VVIZ: archive exceeds size limit.");
  }
  if (options.maxPointCloudPoints !== undefined || options.maxTimelineCues !== undefined) {
    throw new Error("VVIZ: lossy reduction is not supported by the archive reader.");
  }
  phase("reading", 0.1);
  const raw = await file.text();
  phase("parsing", 0.3);
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error("VVIZ: invalid JSON.");
  }
  phase("reducing", 0.5);
  const archive = reduceVvizPayload(parsed, options);
  phase("validating", 0.7);
  validateVvizPayload(archive);
  phase("normalizing", 0.85);
  const result = await normalizeVvizProject(archive, options);
  phase("done", 1);
  return result;
}
