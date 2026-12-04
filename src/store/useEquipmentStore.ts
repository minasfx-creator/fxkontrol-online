/**
 * useEquipmentStore — the operator's real pyrotechnic products.
 *
 * Persistence: localStorage cache (instant boot / offline) + cloud table
 * `pyro_equipment` (RLS by user). Every change re-publishes the products
 * as runtime effects so library, timeline and 3D resolve `eq-…` ids.
 */
import { create } from 'zustand';
import { supabase } from '@/integrations/supabase/client';
import type { Effect } from '@/data/effectLibrary';
import { findEffectById, setRuntimeEffects } from '@/data/effectsLibraries/resolveEffect';
import { equipmentToEffect, type PyroEquipment } from '@/lib/pyroEquipment';

const LS_KEY = 'fxk.pyro-equipment.v1';
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const table = () => (supabase as any).from('pyro_equipment');

function load(): PyroEquipment[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const parsed = JSON.parse(localStorage.getItem(LS_KEY) || '[]');
    return Array.isArray(parsed) ? parsed.filter((e) => e && typeof e.id === 'string') : [];
  } catch {
    return [];
  }
}

function save(items: PyroEquipment[]) {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(items));
  } catch {
    /* quota / private mode */
  }
}

export function equipmentEffects(items: readonly PyroEquipment[]): Effect[] {
  return items.map((eq) => equipmentToEffect(eq, eq.baseEffectId ? findEffectById(eq.baseEffectId) : undefined));
}

function publish(items: PyroEquipment[]) {
  // Build with the previous runtime set cleared so a base id can never
  // resolve to another user product.
  setRuntimeEffects([]);
  setRuntimeEffects(equipmentEffects(items));
}

async function userId(): Promise<string | null> {
  try {
    const { data } = await supabase.auth.getUser();
    return data.user?.id ?? null;
  } catch {
    return null;
  }
}

export type SyncStatus = 'idle' | 'syncing' | 'saved' | 'offline' | 'error';

interface EquipmentState {
  items: PyroEquipment[];
  status: SyncStatus;
  lastError: string | null;
  upsert: (eq: PyroEquipment) => Promise<void>;
  remove: (id: string) => Promise<void>;
  syncFromCloud: () => Promise<void>;
}

const initial = load();
publish(initial);

export const useEquipmentStore = create<EquipmentState>((set, get) => ({
  items: initial,
  status: 'idle',
  lastError: null,

  upsert: async (eq) => {
    const next = [...get().items.filter((e) => e.id !== eq.id), { ...eq, updatedAt: Date.now() }]
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    save(next);
    publish(next);
    set({ items: next });
    const uid = await userId();
    if (!uid) { set({ status: 'offline' }); return; }
    set({ status: 'syncing' });
    const { error } = await table().upsert(
      { user_id: uid, equipment_id: eq.id, data: eq },
      { onConflict: 'user_id,equipment_id' },
    );
    set(error ? { status: 'error', lastError: error.message } : { status: 'saved', lastError: null });
  },

  remove: async (id) => {
    const next = get().items.filter((e) => e.id !== id);
    save(next);
    publish(next);
    set({ items: next });
    const uid = await userId();
    if (!uid) { set({ status: 'offline' }); return; }
    const { error } = await table().delete().eq('user_id', uid).eq('equipment_id', id);
    set(error ? { status: 'error', lastError: error.message } : { status: 'saved', lastError: null });
  },

  syncFromCloud: async () => {
    const uid = await userId();
    if (!uid) return;
    set({ status: 'syncing' });
    const { data, error } = await table().select('equipment_id, data').eq('user_id', uid);
    if (error) { set({ status: 'error', lastError: error.message }); return; }
    const cloud = new Map<string, PyroEquipment>();
    for (const row of (data ?? []) as Array<{ equipment_id: string; data: PyroEquipment }>) {
      if (row.data && typeof row.data.id === 'string') cloud.set(row.equipment_id, row.data);
    }
    const localOnly = get().items.filter((e) => !cloud.has(e.id));
    const merged = [...cloud.values(), ...localOnly].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    save(merged);
    publish(merged);
    set({ items: merged });
    if (localOnly.length > 0) {
      const { error: pushErr } = await table().upsert(
        localOnly.map((eq) => ({ user_id: uid, equipment_id: eq.id, data: eq })),
        { onConflict: 'user_id,equipment_id' },
      );
      if (pushErr) { set({ status: 'error', lastError: pushErr.message }); return; }
    }
    set({ status: 'saved', lastError: null });
  },
}));

if (typeof window !== 'undefined') {
  void useEquipmentStore.getState().syncFromCloud();
  try {
    supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_IN') void useEquipmentStore.getState().syncFromCloud();
    });
  } catch {
    /* client not ready */
  }
}
