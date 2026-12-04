import type { VvizPayload } from "./types";

/** Minimal JSON archive shape validation only; not validation for execution. */
export function validateVvizPayload(value: unknown): asserts value is VvizPayload {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("VVIZ: expected a JSON object.");
  }
  const proto = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) {
    throw new Error("VVIZ: expected a plain JSON object.");
  }
  const keys = ["project", "timeline", "cues", "assets", "metadata", "performances"];
  if (!keys.some(key => Object.prototype.hasOwnProperty.call(value, key))) {
    throw new Error("VVIZ: unrecognized archive structure.");
  }
}
