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
