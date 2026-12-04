import type { VvizImportOptions, VvizPayload } from "./types";
import { validateVvizPayload } from "./validateVvizPayload";

/** Compatibility entry point: preserve the original JSON without transformation. */
export async function normalizeVvizProject(value: VvizPayload, options: VvizImportOptions = {}): Promise<VvizPayload> {
  if (options.signal?.aborted) throw new DOMException("Import aborted", "AbortError");
  validateVvizPayload(value);
  return value;
}
