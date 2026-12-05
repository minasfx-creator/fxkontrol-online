/**
 * KeybindingCheatSheet — Modal showing all keyboard shortcuts
 * Triggered via '?' key or header icon.
 */
import { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { KEYBINDING_LIST } from '@/hooks/useKeybindings';
import { Keyboard } from 'lucide-react';

export default function KeybindingCheatSheet() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const handler = () => setOpen(v => !v);
    window.addEventListener('toggle-keybinding-cheatsheet', handler);
    return () => window.removeEventListener('toggle-keybinding-cheatsheet', handler);
  }, []);

  const categories = [...new Set(KEYBINDING_LIST.map(k => k.category))];

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="w-[calc(100%-2rem)] max-w-md max-h-[80dvh] overflow-y-auto p-0 gap-0" aria-describedby={undefined}>
        <DialogHeader className="border-b border-border/20 px-4 py-3">
          <DialogTitle className="flex items-center gap-2 text-sm">
            <Keyboard className="w-4 h-4 text-primary" />
            Atalhos de teclado
          </DialogTitle>
        </DialogHeader>
        {/* Content */}
        <div className="px-4 py-3 space-y-3">
          {categories.map(cat => (
            <div key={cat}>
              <h3 className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground/50 mb-2">{cat}</h3>
              <div className="space-y-1">
                {KEYBINDING_LIST.filter(k => k.category === cat).map(kb => (
                  <div key={kb.key} className="flex items-center justify-between py-1">
                    <span className="text-xs text-foreground/80">{kb.action}</span>
                    <kbd className="px-2 py-0.5 rounded-md bg-muted/40 border border-border/20 text-[10px] font-mono text-primary font-bold min-w-[40px] text-center">
                      {kb.key}
                    </kbd>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="border-t border-border/20 px-4 py-2 text-center text-[10px] text-muted-foreground">
          Esc para fechar
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Trigger button for the header bar */
export function KeybindingTrigger() {
  return (
    <button
      onClick={() => window.dispatchEvent(new CustomEvent('toggle-keybinding-cheatsheet'))}
      className="w-7 h-7 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted/20 transition-all"
      type="button" aria-label="Atalhos de teclado" title="Atalhos de Teclado (?)"
    >
      <Keyboard className="w-3.5 h-3.5" />
    </button>
  );
}
