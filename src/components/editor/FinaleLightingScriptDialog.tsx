/**
 * FinaleLightingScriptDialog — Import Finale 3D "script_luz" CSV format
 * (WKL-BEAM02 moving-head lighting scripts) into DMXCue[] in the ShowPlan.
 *
 * Usage: drop or select a CSV → parse → preview event count/fixtures → Import.
 */
import { useState, useRef, useCallback } from 'react';
import { Upload, FileSpreadsheet, X, Check, Lightbulb } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { parseFinaleLightingScript } from '@/core/showplan/importers/FinaleLightingScriptImporter';
import { showPlanManager } from '@/core/showplan/ShowPlanManager';

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}

export default function FinaleLightingScriptDialog({ open, onOpenChange }: Props) {
  const [isDragging, setIsDragging]   = useState(false);
  const [fileName, setFileName]       = useState<string | null>(null);
  const [parseResult, setParseResult] = useState<ReturnType<typeof parseFinaleLightingScript> | null>(null);
  const [imported, setImported]       = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleFile = useCallback((file: File) => {
    setImported(false);
    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = (e) => {
      const text = e.target?.result as string;
      try {
        const result = parseFinaleLightingScript(text);
        setParseResult(result);
      } catch (err) {
        toast.error(`Parse error: ${err}`);
        setParseResult(null);
      }
    };
    reader.readAsText(file, 'latin1'); // Finale 3D Brazilian CSV = Latin-1
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files[0];
    if (file) handleFile(file);
  }, [handleFile]);

  const handleImport = useCallback(() => {
    if (!parseResult || parseResult.cues.length === 0) return;
    showPlanManager.mergeDmxCues(parseResult.cues);
    setImported(true);
    toast.success(
      `Importados ${parseResult.cues.length} DMX cues — ${parseResult.eventCount} eventos, ${parseResult.fixtures.length} fixture(s)`,
      { duration: 5000 }
    );
  }, [parseResult]);

  const reset = () => {
    setFileName(null);
    setParseResult(null);
    setImported(false);
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { onOpenChange(v); if (!v) reset(); }}>
      <DialogContent className="max-w-lg bg-surface-1 border-border/20">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-sm font-semibold">
            <Lightbulb className="h-4 w-4 text-yellow-400" />
            Importar Script de Iluminação Finale
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            CSV Finale 3D — formato WKL-BEAM02 / ANON (RGBW com timestamp em ms)
          </DialogDescription>
        </DialogHeader>

        {/* Drop zone */}
        {!fileName && (
          <div
            className={cn(
              'border-2 border-dashed rounded-lg p-8 text-center transition-colors cursor-pointer',
              isDragging ? 'border-primary/60 bg-primary/5' : 'border-border/30 hover:border-border/60',
            )}
            onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            onClick={() => fileRef.current?.click()}
          >
            <Upload className="h-8 w-8 mx-auto mb-2 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">
              Arraste o CSV ou <span className="text-primary underline">clique para selecionar</span>
            </p>
            <p className="text-xs text-muted-foreground/60 mt-1">
              ex: script_luz_1_1.csv
            </p>
          </div>
        )}

        <input
          ref={fileRef}
          type="file"
          accept=".csv"
          className="hidden"
          onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); }}
        />

        {/* Preview */}
        {parseResult && (
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-xs">
              <FileSpreadsheet className="h-3.5 w-3.5 text-muted-foreground" />
              <span className="font-mono text-muted-foreground truncate">{fileName}</span>
              <button onClick={reset} className="ml-auto text-muted-foreground hover:text-foreground">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Stats badges */}
            <div className="flex flex-wrap gap-1.5">
              <Badge variant="outline" className="text-xs font-mono">
                {parseResult.cues.length} DMX cues
              </Badge>
              <Badge variant="outline" className="text-xs font-mono">
                {parseResult.eventCount} eventos
              </Badge>
              {parseResult.fixtures.map(f => (
                <Badge key={f} variant="secondary" className="text-xs font-mono">
                  {f}
                </Badge>
              ))}
            </div>

            {/* Errors */}
            {parseResult.errors.length > 0 && (
              <ScrollArea className="h-20 rounded border border-destructive/20 bg-destructive/5 p-2">
                {parseResult.errors.map((e, i) => (
                  <p key={i} className="text-xs text-destructive font-mono">{e}</p>
                ))}
              </ScrollArea>
            )}

            {/* Event preview (first 6) */}
            {parseResult.rawRows.length > 0 && (
              <ScrollArea className="h-32 rounded border border-border/20 bg-surface-0/50 p-2">
                <table className="w-full text-[10px] font-mono">
                  <thead>
                    <tr className="text-muted-foreground">
                      <th className="text-left pr-3">t (ms)</th>
                      <th className="text-left pr-3">Ev</th>
                      <th className="text-left pr-3">Fixture</th>
                      <th className="text-left pr-3">Ch</th>
                      <th className="text-left pr-3">Val</th>
                      <th className="text-left">Dur</th>
                    </tr>
                  </thead>
                  <tbody>
                    {parseResult.rawRows.slice(0, 12).map((r, i) => (
                      <tr key={i} className={r.value > 0 ? 'text-foreground' : 'text-muted-foreground/50'}>
                        <td className="pr-3">{r.timeMs}</td>
                        <td className="pr-3">{r.event}</td>
                        <td className="pr-3">{r.productId}</td>
                        <td className="pr-3">{r.channel}</td>
                        <td className="pr-3">{r.value}</td>
                        <td>{r.durationMs}ms</td>
                      </tr>
                    ))}
                    {parseResult.rawRows.length > 12 && (
                      <tr><td colSpan={6} className="text-muted-foreground/50 pt-1">
                        +{parseResult.rawRows.length - 12} linhas…
                      </td></tr>
                    )}
                  </tbody>
                </table>
              </ScrollArea>
            )}

            {/* Action buttons */}
            <div className="flex gap-2 pt-1">
              {imported ? (
                <div className="flex items-center gap-1.5 text-xs text-green-400">
                  <Check className="h-3.5 w-3.5" />
                  Importado com sucesso
                </div>
              ) : (
                <Button
                  size="sm"
                  className="text-xs"
                  onClick={handleImport}
                  disabled={parseResult.cues.length === 0}
                >
                  Importar {parseResult.cues.length} cues
                </Button>
              )}
              <Button size="sm" variant="ghost" className="text-xs ml-auto" onClick={reset}>
                Novo arquivo
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
