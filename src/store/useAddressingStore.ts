import { create } from 'zustand';
import type { FireAddress, TimelineItem } from '@/types/projectTypes';
import { useProjectStore } from '@/store/useProjectStore';
import { useUndoStore } from '@/store/useUndoStore';

// ─── Module Specification ───────────────────────────────────────────

export interface ModuleSpec {
  id: string;
  name: string;            // e.g. "Cobra 18R2"
  slatCount: number;       // physical slats per module
  pinsPerSlat: number;     // pins per slat
  firingSystem: string;    // universe / firing system name
}

export const DEFAULT_MODULE_SPECS: ModuleSpec[] = [
  { id: 'cobra-18r2', name: 'Cobra 18R2', slatCount: 6, pinsPerSlat: 18, firingSystem: 'Default' },
  { id: 'cobra-18r3', name: 'Cobra 18R3', slatCount: 9, pinsPerSlat: 18, firingSystem: 'Default' },
  { id: 'fireone-32', name: 'FireOne 32ch', slatCount: 4, pinsPerSlat: 8, firingSystem: 'Default' },
  { id: 'fireone-i32q', name: 'FireOne IFMx-i32Q', slatCount: 1, pinsPerSlat: 32, firingSystem: 'Default' },
  { id: 'pyrodigital-32', name: 'PyroDigital 32', slatCount: 4, pinsPerSlat: 8, firingSystem: 'Default' },
  { id: 'galaxis-g2', name: 'Galaxis G2', slatCount: 5, pinsPerSlat: 20, firingSystem: 'Default' },
  { id: 'custom', name: 'Custom Module', slatCount: 5, pinsPerSlat: 20, firingSystem: 'Default' },
];

// ─── Address Assignment ─────────────────────────────────────────────

export interface Address {
  timelineItemId: string;
  module: number;
  slat: number;
  pin: number;
  locked: boolean;
  firingSystem: string;
  virtualSlat?: boolean;   // virtual slat (splitter box)
  splitterBoxId?: string;
  rackId?: string;         // rack-based addressing
}

export type AddressSortMode = 'time' | 'position' | 'module' | 'rack';

// ─── Splitter Box ───────────────────────────────────────────────────

export interface SplitterBox {
  id: string;
  name: string;
  parentModule: number;
  parentSlat: number;
  parentPin: number;
  virtualPinCount: number; // how many virtual pins this box provides
}

// ─── Firing System / Universe ───────────────────────────────────────

export interface FiringSystem {
  id: string;
  name: string;
  moduleSpec: string; // references ModuleSpec.id
}

// ─── Persistence: addresses live on the cues ─────────────────────────
//
// The address of a cue is stored on the timeline item (`fireAddress`), so it
// is saved, undone and exported with the show. This store keeps the list
// view the panels read and writes every change through to the project.

function toAddress(item: TimelineItem): Address | null {
  const a = item.fireAddress;
  if (!a) return null;
  return {
    timelineItemId: item.id,
    module: a.module,
    slat: a.slat,
    pin: a.pin,
    locked: !!a.locked,
    firingSystem: a.firingSystem ?? 'Default',
    virtualSlat: a.virtualSlat,
    splitterBoxId: a.splitterBoxId,
    rackId: a.rackId,
  };
}

function deriveAddresses(items: TimelineItem[]): Address[] {
  const out: Address[] = [];
  for (const it of items) {
    const a = toAddress(it);
    if (a) out.push(a);
  }
  return out;
}

function toFireAddress(a: Address, pinsPerSlat: number | undefined): FireAddress {
  return {
    module: a.module,
    slat: a.slat,
    pin: a.pin,
    pinsPerSlat,
    locked: a.locked || undefined,
    firingSystem: a.firingSystem,
    virtualSlat: a.virtualSlat,
    splitterBoxId: a.splitterBoxId,
    rackId: a.rackId,
  };
}

/** Write a set of address changes to the cues in one step (one undo). */
function writeAddresses(changes: Map<string, FireAddress | undefined>) {
  if (changes.size === 0) return;
  useUndoStore.getState().checkpoint();
  useProjectStore.setState(s => ({
    timelineItems: s.timelineItems.map(it => {
      if (!changes.has(it.id)) return it;
      const next = changes.get(it.id);
      if (!next) {
        if (!it.fireAddress) return it;
        const { fireAddress: _old, ...rest } = it;
        return rest;
      }
      return { ...it, fireAddress: next };
    }),
  }));
}

// ─── Store ──────────────────────────────────────────────────────────

interface AddressingState {
  addresses: Address[];
  moduleSpecs: ModuleSpec[];
  activeModuleSpecId: string;
  splitterBoxes: SplitterBox[];
  firingSystems: FiringSystem[];
  sortMode: AddressSortMode;

  // Module specs
  addModuleSpec: (spec: ModuleSpec) => void;
  updateModuleSpec: (id: string, updates: Partial<Omit<ModuleSpec, 'id'>>) => void;
  removeModuleSpec: (id: string) => void;
  setActiveModuleSpec: (id: string) => void;

  // Addresses
  setAddress: (addr: Address) => void;
  removeAddress: (timelineItemId: string) => void;
  clearAddresses: () => void;
  toggleLock: (timelineItemId: string) => void;
  autoAssign: (timelineItemIds: string[], startModule?: number) => void;

  // Splitter boxes
  addSplitterBox: (box: SplitterBox) => void;
  removeSplitterBox: (id: string) => void;

  // Firing systems
  addFiringSystem: (fs: FiringSystem) => void;
  removeFiringSystem: (id: string) => void;

  // Sort
  setSortMode: (mode: AddressSortMode) => void;
}

export const useAddressingStore = create<AddressingState>((set, get) => {
  const pinsPerSlatOf = (firingSystem?: string): number | undefined => {
    const st = get();
    const fs = st.firingSystems.find(f => f.name === firingSystem);
    const spec = st.moduleSpecs.find(m => m.id === (fs?.moduleSpec ?? st.activeModuleSpecId))
      ?? st.moduleSpecs.find(m => m.id === st.activeModuleSpecId);
    return spec?.pinsPerSlat;
  };

  return {
  addresses: deriveAddresses(useProjectStore.getState().timelineItems),
  moduleSpecs: [...DEFAULT_MODULE_SPECS],
  activeModuleSpecId: 'cobra-18r2',
  splitterBoxes: [],
  firingSystems: [{ id: 'default', name: 'Default', moduleSpec: 'cobra-18r2' }],
  sortMode: 'time',

  // Module specs
  addModuleSpec: (spec) => set(s => ({ moduleSpecs: [...s.moduleSpecs, spec] })),
  updateModuleSpec: (id, updates) => set(s => ({
    moduleSpecs: s.moduleSpecs.map(m => m.id === id ? { ...m, ...updates } : m),
  })),
  removeModuleSpec: (id) => set(s => ({
    moduleSpecs: s.moduleSpecs.filter(m => m.id !== id),
    activeModuleSpecId: s.activeModuleSpecId === id ? (s.moduleSpecs[0]?.id || '') : s.activeModuleSpecId,
  })),
  setActiveModuleSpec: (id) => set({ activeModuleSpecId: id }),

  // Addresses — written to the cues; `addresses` follows the project.
  setAddress: (addr) => {
    writeAddresses(new Map([[addr.timelineItemId, toFireAddress(addr, pinsPerSlatOf(addr.firingSystem))]]));
  },
  removeAddress: (timelineItemId) => {
    writeAddresses(new Map([[timelineItemId, undefined]]));
  },
  clearAddresses: () => {
    // keep locked ones
    writeAddresses(new Map(get().addresses.filter(a => !a.locked).map(a => [a.timelineItemId, undefined])));
  },
  toggleLock: (timelineItemId) => {
    const a = get().addresses.find(x => x.timelineItemId === timelineItemId);
    if (!a) return;
    writeAddresses(new Map([[timelineItemId, toFireAddress({ ...a, locked: !a.locked }, pinsPerSlatOf(a.firingSystem))]]));
  },

  autoAssign: (timelineItemIds, startModule = 1) => {
    const state = get();
    const spec = state.moduleSpecs.find(m => m.id === state.activeModuleSpecId);
    if (!spec) return;

    const locked = state.addresses.filter(a => a.locked);
    const lockedSet = new Set(locked.map(a => a.timelineItemId));
    const occupiedSlots = new Set(
      locked.map(a => `${a.module}-${a.slat}-${a.pin}`)
    );

    const toAssign = timelineItemIds.filter(id => !lockedSet.has(id));
    const changes = new Map<string, FireAddress | undefined>();
    // Unlocked addresses of cues not in this run are cleared, as before.
    for (const a of state.addresses) if (!a.locked) changes.set(a.timelineItemId, undefined);

    let mod = startModule;
    let slat = 1;
    let pin = 1;

    const nextSlot = () => {
      while (occupiedSlots.has(`${mod}-${slat}-${pin}`)) {
        pin++;
        if (pin > spec.pinsPerSlat) { pin = 1; slat++; }
        if (slat > spec.slatCount) { slat = 1; mod++; }
      }
    };

    for (const itemId of toAssign) {
      nextSlot();
      changes.set(itemId, {
        module: mod,
        slat,
        pin,
        pinsPerSlat: spec.pinsPerSlat,
        firingSystem: spec.firingSystem,
      });
      occupiedSlots.add(`${mod}-${slat}-${pin}`);
      pin++;
      if (pin > spec.pinsPerSlat) { pin = 1; slat++; }
      if (slat > spec.slatCount) { slat = 1; mod++; }
    }

    writeAddresses(changes);
  },

  // Splitter boxes
  addSplitterBox: (box) => set(s => ({ splitterBoxes: [...s.splitterBoxes, box] })),
  removeSplitterBox: (id) => set(s => ({ splitterBoxes: s.splitterBoxes.filter(b => b.id !== id) })),

  // Firing systems
  addFiringSystem: (fs) => set(s => ({ firingSystems: [...s.firingSystems, fs] })),
  removeFiringSystem: (id) => set(s => ({ firingSystems: s.firingSystems.filter(f => f.id !== id) })),

  // Sort
  setSortMode: (mode) => set({ sortMode: mode }),
  };
});

// Follow the project: loading a show, undo/redo and edits to the cues all
// update the address list.
useProjectStore.subscribe((s, prev) => {
  if (s.timelineItems !== prev.timelineItems) {
    useAddressingStore.setState({ addresses: deriveAddresses(s.timelineItems) });
  }
});
