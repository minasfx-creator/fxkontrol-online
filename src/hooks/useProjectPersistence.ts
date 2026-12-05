import { useCallback, useEffect, useRef } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useProjectStore } from '@/store/useProjectStore';
import { useAuth } from '@/hooks/useAuth';
import { toast } from 'sonner';
import { useTimelineHistory } from '@/store/useTimelineHistory';
import { rowsToShow, showToRows } from '@/lib/persistence/showRows';
import { AUDIO_SIGNED_URL_SECONDS, audioStoragePath, audioToStore } from '@/lib/persistence/audioRef';
import { cueProgrammingToJson, cueProgrammingFromJson } from '@/lib/pyroEquipment';

/* eslint-disable @typescript-eslint/no-explicit-any -- the generated table types predate the extra columns */
type Table = 'positions' | 'timeline_items' | 'trajectories';
const CHUNK = 200;
/** Warnings about data the database cannot hold yet: once per session. */
const warnedOnce = new Set<string>();

/** Upserts rows; without an `extra` column, saves the core columns and says so. */
async function upsertRows(table: Table, rows: Array<Record<string, unknown>>): Promise<{ error: { message: string } | null; droppedExtra: boolean }> {
  if (rows.length === 0) return { error: null, droppedExtra: false };
  let { error } = await supabase.from(table).upsert(rows as any);
  let droppedExtra = false;
  if (isMissingExtraColumn(error) && rows.some(r => 'extra' in r)) {
    ({ error } = await supabase.from(table).upsert(rows.map(({ extra: _x, ...core }) => core) as any));
    droppedExtra = !error && rows.some(r => r.extra);
  }
  return { error, droppedExtra };
}

/** Deletes the project's rows whose id is not in `keep`. */
async function deleteStale(table: Table, projectId: string, keep: string[]): Promise<{ message: string } | null> {
  const { data, error } = await supabase.from(table).select('id').eq('project_id', projectId);
  if (error) return error;
  const keepSet = new Set(keep);
  const stale = (data ?? []).map((r: { id: string }) => r.id).filter(id => !keepSet.has(id));
  for (let i = 0; i < stale.length; i += CHUNK) {
    const { error: e } = await supabase.from(table).delete().in('id', stale.slice(i, i + CHUNK));
    if (e) return e;
  }
  return null;
}
/* eslint-enable @typescript-eslint/no-explicit-any */

/** True when the database has no `extra` column yet (migration not applied). */
function isMissingExtraColumn(error: { message?: string; code?: string } | null): boolean {
  if (!error) return false;
  return error.code === 'PGRST204' || error.code === '42703' || /\bextra\b/.test(error.message ?? '');
}

/**
 * Hook to save/load projects from the database.
 * Auto-saves every 30 seconds when there are changes.
 */
export function useProjectPersistence() {
  const { user } = useAuth();
  const lastSavedRef = useRef<string>('');
  const lastSavedStateRef = useRef<{ items: unknown; positions: unknown; trajectories?: unknown; name: string; duration: number }>({ items: null, positions: null, name: '', duration: 0 });
  const autoSaveTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const saveProject = useCallback(async () => {
    if (!user) return false;

    const state = useProjectStore.getState();
    const {
      projectName, duration, timelineItems, positions,
      trajectories, droneFormations, cameraKeyframes,
      audioUrl, bpm, playbackSpeed, projectId,
    } = state;

    // A signed URL expires within hours: store the file reference instead.
    // A local blob cannot be stored; the project keeps its current audio.
    const storedAudio = audioToStore(audioUrl);
    const projectData = {
      name: projectName,
      duration,
      ...(storedAudio !== undefined ? { audio_url: storedAudio } : {}),
      bpm,
      playback_speed: playbackSpeed,
      user_id: user.id,
    };

    try {
      let id = projectId;

      if (id) {
        // Update existing
        const { error } = await supabase
          .from('projects')
          .update(projectData)
          .eq('id', id);
        if (error) throw error;
      } else {
        // Create new
        const { data, error } = await supabase
          .from('projects')
          .insert(projectData)
          .select('id')
          .single();
        if (error) throw error;
        id = data.id;
        useProjectStore.getState().setProjectId(id);
      }

      // Positions, cues and trajectories are upserted under stable UUIDs and
      // only rows that left the show are deleted, so a failed request never
      // wipes what was already in the cloud, and trajectories are not lost
      // to the positions' delete cascade.
      if (id) {
        const rows = await showToRows({ positions, timelineItems, trajectories }, id, cueProgrammingToJson);
        const lost: string[] = [];
        const fail = (what: string, error: { message: string }) => {
          console.warn(`${what} save error:`, error.message);
          toast.error(`${what} não foram salvos: ${error.message}`);
          return false;
        };

        const pos = await upsertRows('positions', rows.positions);
        if (pos.error) return fail('Posições', pos.error);
        if (pos.droppedExtra) lost.push('dados extras das posições (bicos de fonte, seção, geo)');

        const tl = await upsertRows('timeline_items', rows.timelineItems);
        if (tl.error) return fail('Cues', tl.error);
        if (tl.droppedExtra) lost.push('endereços de disparo e ajustes dos cues');

        const tr = await upsertRows('trajectories', rows.trajectories);
        if (tr.error) return fail('Trajetórias', tr.error);
        const trajIds = rows.trajectories.map(t => t.id);
        for (let i = 0; i < trajIds.length; i += CHUNK) {
          const { error } = await supabase.from('waypoints').delete().in('trajectory_id', trajIds.slice(i, i + CHUNK));
          if (error) return fail('Trajetórias', error);
        }
        for (let i = 0; i < rows.waypoints.length; i += CHUNK) {
          const { error } = await supabase.from('waypoints').insert(rows.waypoints.slice(i, i + CHUNK));
          if (error) return fail('Trajetórias', error);
        }

        // Rows that left the show. Cues first, then trajectories, then positions.
        for (const [table, keep] of [
          ['timeline_items', rows.timelineItems.map(r => r.id)],
          ['trajectories', trajIds],
          ['positions', rows.positions.map(r => r.id)],
        ] as const) {
          const error = await deleteStale(table, id, [...keep]);
          if (error) return fail('Projeto', error);
        }

        const fresh = lost.filter(l => !warnedOnce.has(l));
        if (fresh.length) {
          fresh.forEach(l => warnedOnce.add(l));
          toast.warning(`Salvo, mas sem ${fresh.join(' e ')}: falta aplicar no banco a coluna extra correspondente.`, { duration: 8000 });
        }
        if (rows.skippedTrajectories) {
          toast.warning(`${rows.skippedTrajectories} trajetória(s) sem posição não foram salvas.`);
        }
      }

      lastSavedRef.current = JSON.stringify({ projectName, duration, timelineItems: timelineItems.length, positions: positions.length });
      lastSavedStateRef.current = { items: timelineItems, positions, trajectories, name: projectName, duration };
      return true;
    } catch (err: unknown) {
      console.error('Save error:', err);
      return false;
    }
  }, [user]);

  const loadProject = useCallback(async (projectId: string) => {
    if (!user) return false;

    try {
      const { data: project, error } = await supabase
        .from('projects')
        .select('*')
        .eq('id', projectId)
        .single();

      if (error) throw error;

      // Read the whole show before touching the editor, so a failed load
      // leaves the open show as it was.
      const [posRes, tlRes, trajRes] = await Promise.all([
        supabase.from('positions').select('*').eq('project_id', projectId).order('sort_order'),
        supabase.from('timeline_items').select('*').eq('project_id', projectId),
        supabase.from('trajectories').select('*, waypoints(*)').eq('project_id', projectId),
      ]);
      const failed = posRes.error ?? tlRes.error ?? trajRes.error;
      if (failed) throw failed;

      // Audio: a fresh signed URL for the stored file.
      let audioUrl: string | null = project.audio_url ?? null;
      const audioPath = audioStoragePath(audioUrl);
      if (audioPath) {
        const { data: signed, error: signError } = await supabase.storage.from('audio').createSignedUrl(audioPath, AUDIO_SIGNED_URL_SECONDS);
        if (signError) {
          console.warn('Audio sign error:', signError.message);
          toast.warning('O áudio do projeto não pôde ser carregado.');
          audioUrl = null;
        } else {
          audioUrl = signed.signedUrl;
        }
      }

      const show = rowsToShow(posRes.data, tlRes.data, trajRes.data, cueProgrammingFromJson);
      // Replace (never merge into) the open show, and start a fresh history.
      useProjectStore.getState().replaceShow({
        projectId: project.id,
        projectName: project.name,
        duration: project.duration,
        audioUrl,
        bpm: project.bpm ?? null,
        playbackSpeed: project.playback_speed ?? 1,
        ...show,
      });
      useTimelineHistory.getState().clear();
      // What was just read is what the cloud holds: no immediate re-save.
      const loaded = useProjectStore.getState();
      lastSavedStateRef.current = { items: loaded.timelineItems, positions: loaded.positions, trajectories: loaded.trajectories, name: loaded.projectName, duration: loaded.duration };

      return true;
    } catch (err: unknown) {
      console.error('Load error:', err);
      toast.error('Erro ao carregar projeto');
      return false;
    }
  }, [user]);

  const listProjects = useCallback(async (reportFailure = false) => {
    if (!user) return [];
    const { data, error } = await supabase
      .from('projects')
      .select('id, name, updated_at, duration')
      .eq('user_id', user.id)
      .order('updated_at', { ascending: false });

    if (error) {
      console.error('List error:', error);
      if (reportFailure) throw error;
      return [];
    }
    return data || [];
  }, [user]);

  const deleteProject = useCallback(async (projectId: string) => {
    const { error } = await supabase.from('projects').delete().eq('id', projectId);
    if (error) {
      toast.error('Erro ao deletar projeto');
      return false;
    }
    return true;
  }, []);

  // Auto-save every 30s
  useEffect(() => {
    if (!user) return;

    autoSaveTimerRef.current = setInterval(async () => {
      const state = useProjectStore.getState();
      // Any edit replaces the arrays, so identity tells whether the show
      // changed (counts alone missed moved cues and new firing addresses).
      const changed = state.timelineItems !== lastSavedStateRef.current.items
        || state.positions !== lastSavedStateRef.current.positions
        || state.projectName !== lastSavedStateRef.current.name
        || state.duration !== lastSavedStateRef.current.duration
        || state.trajectories !== lastSavedStateRef.current.trajectories;

      if (changed && (state.timelineItems.length > 0 || state.positions.length > 0)) {
        const ok = await saveProject();
        if (ok) {
          // Silent auto-save
        }
      }
    }, 30000);

    return () => {
      if (autoSaveTimerRef.current) clearInterval(autoSaveTimerRef.current);
    };
  }, [user, saveProject]);

  return { saveProject, loadProject, listProjects, deleteProject };
}
