/** Isolated UI demonstration. Pure state only; no I/O or hardware identifiers. */
export type VirtualDevice = { id: number; illuminated: boolean };
export type VirtualEvent = { sequence: number; device: number; illuminated: boolean };
export type VirtualLab = { devices: VirtualDevice[]; events: VirtualEvent[]; sequence: number };
export function createVirtualLab(): VirtualLab {
  return { devices: Array.from({ length: 8 }, (_, i) => ({ id: i + 1, illuminated: false })), events: [], sequence: 0 };
}
export function toggleVirtualLight(lab: VirtualLab, id: number): VirtualLab {
  const device = lab.devices.find(d => d.id === id);
  if (!device) return lab;
  const illuminated = !device.illuminated;
  const sequence = lab.sequence + 1;
  return {
    devices: lab.devices.map(d => d.id === id ? { ...d, illuminated } : d),
    events: [{ sequence, device: id, illuminated }, ...lab.events].slice(0, 50),
    sequence,
  };
}
