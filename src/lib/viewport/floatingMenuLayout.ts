export type MenuPoint = { x: number; y: number };
export type MenuSize = { width: number; height: number };

export function boundMenuPosition(point: MenuPoint, viewport: MenuSize, menu: MenuSize, margin = 8): MenuPoint {
  const finite = (n: number, fallback = 0) => Number.isFinite(n) ? n : fallback;
  const axis = (value: number, available: number, size: number) => {
    const upper = Math.max(0, finite(available) - Math.max(0, finite(size)));
    const inset = Math.min(Math.max(0, finite(margin)), upper / 2);
    return Math.max(inset, Math.min(upper - inset, finite(value, inset)));
  };
  return { x: axis(point.x, viewport.width, menu.width), y: axis(point.y, viewport.height, menu.height) };
}

/** Dock to the nearest edge only on release, leaving free movement during drag. */
export function snapMenuPosition(point: MenuPoint, viewport: MenuSize, menu: MenuSize, threshold = 24): MenuPoint {
  const bounded = boundMenuPosition(point, viewport, menu);
  const start = boundMenuPosition({ x: 0, y: 0 }, viewport, menu);
  const end = boundMenuPosition({ x: viewport.width, y: viewport.height }, viewport, menu);
  const snap = (v: number, a: number, b: number) => {
    const da = Math.abs(v - a), db = Math.abs(v - b);
    return Math.min(da, db) <= threshold ? (da <= db ? a : b) : v;
  };
  return { x: snap(bounded.x, start.x, end.x), y: snap(bounded.y, start.y, end.y) };
}

/** Fit a floating UI panel inside a viewport with reserved footer space. */
export function boundMobilePanel(point: MenuPoint, viewport: MenuSize, menu: MenuSize, bottomOffset = 0): MenuPoint {
  const footer = Number.isFinite(bottomOffset) ? Math.max(0, bottomOffset) : 0;
  return boundMenuPosition(point, { width: viewport.width, height: Math.max(0, viewport.height - footer) }, menu, 0);
}
