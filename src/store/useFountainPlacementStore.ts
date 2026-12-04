/**
 * What the next tap in "add fountain" mode creates: nozzle kind, max height
 * and rest lean. Lives outside the project so it is not saved with the show.
 */
import { create } from 'zustand';
import { NOZZLE_DEFAULT_HEIGHT, type NozzleSpec2 } from '@/lib/fountainShow';

interface FountainPlacementState {
  spec: NozzleSpec2;
  setSpec: (patch: Partial<NozzleSpec2>) => void;
}

export const useFountainPlacementStore = create<FountainPlacementState>((set) => ({
  spec: { kind: 'v', maxHeight: NOZZLE_DEFAULT_HEIGHT.v, lean: 0 },
  setSpec: (patch) => set(s => {
    const kindChanged = patch.kind && patch.kind !== s.spec.kind;
    return {
      spec: {
        ...s.spec,
        ...(kindChanged ? { maxHeight: NOZZLE_DEFAULT_HEIGHT[patch.kind!], lean: 0 } : {}),
        ...patch,
      },
    };
  }),
}));
