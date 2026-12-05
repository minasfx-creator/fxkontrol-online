/**
 * useKeybindings — Professional keyboard shortcuts (Finale 3D standard)
 * Space: Play/Pause | W/E: Move/Rotate gizmo | Shift+R: alternate | Delete: Remove selected
 * Ctrl+C/V: Copy/Paste cues | ?: Cheat Sheet
 */
import { useEffect, useCallback } from 'react';
import { useProjectStore } from '@/store/useProjectStore';
import { useSceneStore } from '@/store/useSceneStore';
import { toast } from 'sonner';
import { claimKeyEvent, deleteSelection, togglePlayback } from '@/lib/editorKeyActions';

// Clipboard for copy/paste
let _clipboard: {
  effectId: string;
  position: { x: number; y: number; z: number };
  cueHeading?: number;
  cuePitch?: number;
  notes?: string;
}[] = [];

export function useKeybindings() {
  const handler = useCallback((e: KeyboardEvent) => {
    const target = e.target as HTMLElement;
    // Skip if typing in an input/textarea/select
    if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable) {
      return;
    }

    const ctrl = e.ctrlKey || e.metaKey;
    const shift = e.shiftKey;

    // ═══ Space: Play/Pause ═══
    if (e.code === 'Space' && !ctrl && !shift) {
      e.preventDefault();
      if (claimKeyEvent(e)) togglePlayback();
      return;
    }

    // ═══ W / E: gizmo move / rotate (not while flying the camera with WASD) ═══
    if (!ctrl && !e.altKey && !document.pointerLockElement) {
      const setMode = (m: 'translate' | 'rotate') => {
        e.preventDefault();
        useSceneStore.getState().updateEnvironment({ positionTransformMode: m });
        if (useProjectStore.getState().editorMode !== 'select') useProjectStore.getState().setEditorMode('select');
      };
      if (!shift && (e.key === 'w' || e.key === 'W')) { setMode('translate'); return; }
      if (!shift && (e.key === 'e' || e.key === 'E')) { setMode('rotate'); return; }
      // Shift+R: alternate move / rotate
      if (shift && (e.key === 'R' || e.key === 'r')) {
        const cur = useSceneStore.getState().environment.positionTransformMode;
        setMode(cur === 'rotate' ? 'translate' : 'rotate');
        return;
      }
    }

    // ═══ Delete / Backspace: Remove selected (cues first, then positions) ═══
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      if (claimKeyEvent(e)) deleteSelection();
      return;
    }

    // ═══ Ctrl+C: Copy selected cues ═══
    if (ctrl && e.key === 'c') {
      const state = useProjectStore.getState();
      const ids = state.selectedTimelineItemIds.length > 0
        ? state.selectedTimelineItemIds
        : state.selectedTimelineItemId ? [state.selectedTimelineItemId] : [];

      if (ids.length === 0) return;

      _clipboard = ids.map(id => {
        const item = state.timelineItems.find(i => i.id === id);
        if (!item) return null;
        return {
          effectId: item.effectId,
          position: { ...item.position },
          cueHeading: item.cueHeading,
          cuePitch: item.cuePitch,
          notes: item.notes,
        };
      }).filter(Boolean) as typeof _clipboard;

      toast.info(`${_clipboard.length} cue(s) copiadas`);
      return;
    }

    // ═══ Ctrl+V: Paste cues at current time ═══
    if (ctrl && e.key === 'v') {
      if (_clipboard.length === 0) return;
      e.preventDefault();
      const state = useProjectStore.getState();
      const baseTime = state.currentTime;

      _clipboard.forEach((item, i) => {
        state.addTimelineItem({
          id: `tl-paste-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 5)}`,
          effectId: item.effectId,
          startTime: baseTime + i * 0.1,
          trackIndex: 0,
          position: { ...item.position },
          cueHeading: item.cueHeading,
          cuePitch: item.cuePitch,
          notes: item.notes,
        });
      });

      toast.success(`${_clipboard.length} cue(s) coladas em t=${baseTime.toFixed(2)}s`);
      return;
    }

    // ═══ ? key: Open cheat sheet ═══
    if (e.key === '?' || (shift && e.key === '/')) {
      e.preventDefault();
      window.dispatchEvent(new CustomEvent('toggle-keybinding-cheatsheet'));
      return;
    }
  }, []);

  useEffect(() => {
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [handler]);
}

/** All keybindings for the cheat sheet */
export const KEYBINDING_LIST = [
  { key: 'Space', action: 'Play / Pause', category: 'Playback' },
  { key: 'F', action: 'Enquadrar seleção (ou todas as posições)', category: 'Viewport' },
  { key: 'Shift+F', action: 'Maximizar viewport', category: 'Viewport' },
  { key: 'Home', action: 'Enquadrar toda a cena', category: 'Viewport' },
  { key: 'Esc', action: 'Cancelar animação de câmera / sair de maximizado', category: 'Viewport' },
  { key: 'Arraste (esq.)', action: 'Seleção em área', category: 'Viewport' },
  { key: 'Shift+Arraste', action: 'Somar à seleção', category: 'Viewport' },
  { key: 'Clique', action: 'Selecionar posição', category: 'Viewport' },
  { key: 'Shift+Clique', action: 'Somar / tirar da seleção', category: 'Viewport' },
  { key: 'Botão direito', action: 'Orbitar câmera', category: 'Viewport' },
  { key: 'Meio / Shift+Dir.', action: 'Deslocar câmera (pan)', category: 'Viewport' },
  { key: 'Roda', action: 'Zoom no cursor', category: 'Viewport' },
  { key: 'Duplo clique', action: 'Foco no ponto', category: 'Viewport' },
  { key: 'V', action: 'Ferramenta de seleção', category: 'Transform' },
  { key: 'W', action: 'Gizmo: mover', category: 'Transform' },
  { key: 'E', action: 'Gizmo: girar', category: 'Transform' },
  { key: 'Shift+R', action: 'Alternar mover / girar', category: 'Transform' },
  { key: 'Ctrl (arrastando)', action: 'Precisão: ignora o snap', category: 'Transform' },
  { key: 'I', action: 'Inserir cue no playhead', category: 'Editing' },
  { key: 'Delete', action: 'Remover seleção', category: 'Editing' },
  { key: 'Ctrl+D', action: 'Duplicar cues (ou posições)', category: 'Editing' },
  { key: 'Enter', action: 'Editar posição selecionada', category: 'Editing' },
  { key: 'Ctrl+C', action: 'Copiar cues', category: 'Editing' },
  { key: 'Ctrl+V', action: 'Colar cues no playhead', category: 'Editing' },
  { key: 'Ctrl+Z', action: 'Desfazer', category: 'Editing' },
  { key: 'Ctrl+Shift+Z / Ctrl+Y', action: 'Refazer', category: 'Editing' },
  { key: '?', action: 'Mostrar atalhos', category: 'System' },
  { key: 'Shift+0', action: 'Rotação 0° (palco)', category: 'Formação' },
  { key: 'Shift+1', action: 'Rotação 180° (audiência)', category: 'Formação' },
  { key: 'Shift+2', action: 'Vista de topo (pitch 90°)', category: 'Formação' },
  { key: '[  /  ]', action: 'Kerning −/+ 0.02', category: 'Formação' },
  { key: 'Shift+[  /  ]', action: 'Letter-spacing −/+ 1px', category: 'Formação' },
  { key: 'Alt+[  /  ]', action: 'Letter-spacing −/+ 5px', category: 'Formação' },
  { key: 'Ctrl+Alt+0', action: 'Reset transform', category: 'Formação' },
];
