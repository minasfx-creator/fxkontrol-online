/** Presentation-only workspace geometry and saved window identifiers. */
export type WorkspacePanel = 'library' | 'scene';
export type WorkspaceRect = { x: number; y: number; width: number; height: number };
export function isWorkspacePanel(value: unknown): value is WorkspacePanel {
  return value === 'library' || value === 'scene';
}
export function sanitizeWorkspacePanels(value: unknown): WorkspacePanel[] {
  return Array.isArray(value) ? [...new Set(value.filter(isWorkspacePanel))] : [];
}
export function readWorkspacePanels(): WorkspacePanel[] {
  try { return sanitizeWorkspacePanels(JSON.parse(localStorage.getItem('fxk-workspace-panels-v1') || '[]')); } catch { return []; }
}
export function fitWorkspaceRect(rect: WorkspaceRect, width: number, height: number): WorkspaceRect {
  const finite = (n: number, fallback: number) => Number.isFinite(n) ? n : fallback;
  const w = Math.max(0, finite(width, 0)), h = Math.max(0, finite(height, 0));
  const rw = Math.min(w, Math.max(Math.min(260, w), finite(rect.width, 360)));
  const rh = Math.min(h, Math.max(Math.min(180, h), finite(rect.height, 420)));
  return { width: rw, height: rh, x: Math.max(0, Math.min(w - rw, finite(rect.x, 0))), y: Math.max(0, Math.min(h - rh, finite(rect.y, 0))) };
}
