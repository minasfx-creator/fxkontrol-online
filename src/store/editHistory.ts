/**
 * A dependency-free door into the editor's undo history, for stores that the
 * history itself imports (the scene store): they call `recordEdit` before a
 * change, and useTimelineHistory plugs the real recorder in when it loads.
 */
type Recorder = (label: string, coalesceKey?: string) => void;

let recorder: Recorder | null = null;

export function setEditRecorder(next: Recorder | null): void {
  recorder = next;
}

/**
 * Record an undo step BEFORE mutating. Changes with the same `coalesceKey`
 * that follow each other quickly (a slider drag, typing a number, a gizmo
 * drag) become one step.
 */
export function recordEdit(label: string, coalesceKey?: string): void {
  recorder?.(label, coalesceKey);
}
