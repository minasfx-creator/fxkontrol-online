import { useState, useEffect, useCallback, useRef } from 'react';
import { FolderOpen, Trash2, Clock, FileJson, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { useProjectPersistence } from '@/hooks/useProjectPersistence';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

interface ProjectRow {
  id: string;
  name: string;
  updated_at: string;
  duration: number;
}

export default function ProjectBrowser({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const { listProjects, loadProject, deleteProject } = useProjectPersistence();
  const [projects, setProjects] = useState<ProjectRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const request = useRef(0);
  const busy = useRef(false);

  const refresh = useCallback(async () => {
    const token = ++request.current;
    setLoading(true);
    setError(false);
    try {
      const data = await listProjects(true);
      if (request.current === token) setProjects(data);
    } catch {
      if (request.current === token) setError(true);
    } finally {
      if (request.current === token) setLoading(false);
    }
  }, [listProjects]);

  useEffect(() => {
    if (open) void refresh();
    return () => { request.current++; };
  }, [open, refresh]);

  const handleLoad = async (id: string) => {
    if (busy.current || loading) return;
    busy.current = true;
    setLoadingId(id);
    try {
      const ok = await loadProject(id);
      if (ok) {
        toast.success('Projeto carregado!');
        onOpenChange(false);
      }
    } catch {
      toast.error('Não foi possível abrir o projeto.');
    } finally {
      busy.current = false;
      setLoadingId(null);
    }
  };

  const handleDelete = async (id: string, name: string) => {
    if (busy.current || loading || !confirm(`Deletar "${name}"?`)) return;
    busy.current = true;
    setLoadingId(id);
    try {
      const ok = await deleteProject(id);
      if (ok) {
        toast.success('Projeto deletado');
        await refresh();
      }
    } catch {
      toast.error('Não foi possível excluir o projeto.');
    } finally {
      busy.current = false;
      setLoadingId(null);
    }
  };

  const formatDate = (iso: string) => {
    const d = new Date(iso);
    if (!Number.isFinite(d.getTime())) return 'Data indisponível';
    return d.toLocaleDateString('pt-BR') + ' ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md bg-card border-border">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-sm">
            <FolderOpen className="h-4 w-4 text-primary" />
            Meus Projetos
          </DialogTitle>
          <DialogDescription className="text-[11px] text-muted-foreground">
            Abra um projeto salvo anteriormente.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-1 max-h-80 overflow-y-auto">
          {loading ? (
            <div role="status" aria-label="Carregando projetos" className="flex items-center justify-center py-8">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          ) : error ? (
            <div role="alert" className="text-center py-6 space-y-2">
              <p className="text-xs text-muted-foreground">Não foi possível consultar os projetos.</p>
              <Button type="button" variant="outline" size="sm" disabled={loadingId !== null} onClick={() => void refresh()}>Tentar novamente</Button>
            </div>
          ) : projects.length === 0 ? (
            <div className="text-center py-8">
              <FileJson className="h-8 w-8 text-muted-foreground/30 mx-auto mb-2" />
              <p className="text-xs text-muted-foreground">Nenhum projeto salvo</p>
              <p className="text-[10px] text-muted-foreground/60">Use Ctrl+S para salvar o projeto atual</p>
            </div>
          ) : (
            projects.map((p) => (
              <div
                key={p.id}
                className={cn(
                  "flex items-center gap-2 px-3 py-2 rounded-sm transition-colors border",
                  loadingId === p.id
                    ? "border-primary/40 bg-primary/5"
                    : "border-transparent hover:bg-surface-3"
                )}
              >
                <button type="button" disabled={loadingId !== null} onClick={() => void handleLoad(p.id)} className="flex-1 min-w-0 text-left disabled:opacity-60" aria-label={`Abrir projeto ${p.name}`}>
                  <span className="block text-xs font-medium text-foreground truncate">{p.name}</span>
                  <span className="flex items-center gap-2 text-[9px] text-muted-foreground font-mono-code">
                    <Clock className="h-2.5 w-2.5" />
                    <span>{formatDate(p.updated_at)}</span>
                    <span>·</span>
                    <span>{p.duration}s</span>
                  </span>
                </button>
                {loadingId === p.id ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                ) : (
                  <button
                    type="button"
                    disabled={loadingId !== null}
                    aria-label={`Excluir projeto ${p.name}`}
                    className="min-w-9 min-h-9 flex items-center justify-center text-muted-foreground hover:text-destructive disabled:opacity-40"
                    onClick={() => void handleDelete(p.id, p.name)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
