/**
 * Whether the pointer is on (or dragging) the transform gizmo. Box selection
 * and tap-to-select read it so that grabbing a gizmo handle never starts a
 * selection rectangle or changes the selection.
 */
interface GizmoLike { axis: string | null; dragging: boolean }

let current: GizmoLike | null = null;

export function registerGizmo(g: GizmoLike): () => void {
  current = g;
  return () => { if (current === g) current = null; };
}

export function isGizmoHot(): boolean {
  return !!current && (current.dragging || current.axis !== null);
}

export function isGizmoDragging(): boolean {
  return !!current && current.dragging;
}
