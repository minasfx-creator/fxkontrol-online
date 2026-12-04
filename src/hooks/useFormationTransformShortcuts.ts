/**
 * useFormationTransformShortcuts — Keyboard shortcuts for the Rotation Dock.
 *
 * Bindings (no editing surface active):
 *  - Shift+0 → heading 0° (stage/backstage read)
 *  - Shift+1 → heading 180° (audience read)
 *  - Shift+2 → top-down (pitch 90°)
 *  - [ / ]         → kerning −/+ 0.02
 *  - Shift+[ / ]   → letter-spacing −/+ 1 px
 *  - Alt+[ / ]     → letter-spacing −/+ 5 px (coarse)
 *  - Ctrl/Cmd+Alt+0 → reset transform
 *
 * Space (Play/Pause) is already handled by useKeybindings.
 * All shortcuts are no-ops while typing in an input/textarea/contentEditable.
 */
import { useEffect } from 'react';
import { useFormationTransformStore } from '@/store/useFormationTransformStore';
import { haptics } from '@/lib/haptics';
import { toast } from 'sonner';

function isEditing() {
  const el = document.activeElement as HTMLElement | null;
  if (!el) return false;
  return el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function useFormationTransformShortcuts() {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (isEditing()) return;
      const s = useFormationTransformStore.getState();
      const ctrl = e.ctrlKey || e.metaKey;

      // Reset (Ctrl/Cmd+Alt+0)
      if (ctrl && e.altKey && (e.key === '0' || e.code === 'Digit0')) {
        e.preventDefault();
        s.reset();
        haptics.select();
        toast.info('Transform reset');
        return;
      }

      // Rotation presets (Shift+0/1/2). Use e.code to survive Shift-mapped glyphs.
      if (e.shiftKey && !ctrl && !e.altKey) {
        if (e.code === 'Digit0') {
          e.preventDefault();
          s.applyPreset('stage');
          haptics.tap();
          toast.info('Rotação: 0° (palco)');
          return;
        }
        if (e.code === 'Digit1') {
          e.preventDefault();
          s.applyPreset('audience');
          haptics.tap();
          toast.info('Rotação: 180° (audiência)');
          return;
        }
        if (e.code === 'Digit2') {
          e.preventDefault();
          s.applyPreset('top-down');
          haptics.tap();
          toast.info('Rotação: topo (pitch 90°)');
          return;
        }
      }

      // Bracket family — kerning / letter-spacing
      // e.code is stable across layouts: BracketLeft / BracketRight
      const isLeft = e.code === 'BracketLeft' || e.key === '[' || e.key === '{';
      const isRight = e.code === 'BracketRight' || e.key === ']' || e.key === '}';
      if (!isLeft && !isRight) return;
      if (ctrl) return; // don't fight browser shortcuts
      e.preventDefault();
      const dir = isRight ? +1 : -1;

      if (e.altKey) {
        const next = clamp(s.letterSpacing + dir * 5, -20, 60);
        s.setLetterSpacing(next);
        haptics.tap();
        toast.info(`Letter-spacing: ${next}px`);
      } else if (e.shiftKey) {
        const next = clamp(s.letterSpacing + dir * 1, -20, 60);
        s.setLetterSpacing(next);
        haptics.tap();
        toast.info(`Letter-spacing: ${next}px`);
      } else {
        const next = clamp(Number((s.kerning + dir * 0.02).toFixed(2)), 0.6, 1.8);
        s.setKerning(next);
        haptics.tap();
        toast.info(`Kerning: ${next.toFixed(2)}×`);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);
}
