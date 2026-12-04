import type { VvizImportOptions, VvizPayload } from "./types";
import { validateVvizPayload } from "./validateVvizPayload";

/**
 * Compatibility entry point. This archival reader never drops or rewrites
 * data. Explicit requests for legacy lossy processing fail closed.
 */
export function reduceVvizPayload(value: unknown, options: VvizImportOptions = {}): VvizPayload {
  if (options.signal?.aborted) throw new DOMException("Import aborted", "AbortError");
  if (options.maxPointCloudPoints !== undefined || options.maxTimelineCues !== undefined) {
    throw new Error("VVIZ: lossy reduction is not supported by the archive reader.");
  }
  validateVvizPayload(value);
  return value;
}
