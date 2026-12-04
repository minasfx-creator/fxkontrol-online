import { useState, useCallback, useMemo } from 'react';
import { Download, FileDown, Search, X, ChevronDown, ChevronUp, Globe, MapPin, FileText, Upload, Zap, CheckCircle2, Wifi, Usb } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { useProjectStore } from '@/store/useProjectStore';
import { useFireOneHardware } from '@/hooks/useFireOneHardware';
import { FIRING_SYSTEMS, validateForSystem, type FiringSystem } from '@/lib/firingSystemExports';
import { buildFiringCues } from '@/lib/firingCues';
import type { UltraFireCueData } from '@/lib/fireoneProtocol';
import { downloadFile, exportFormationsToKML } from '@/lib/exportEngine';
import { downloadKMZ, downloadAnimatedKML } from '@/lib/kmzExporter';
import { exportSkyc, downloadSkycFile, exportShowCSV, exportVideoChoreoSkyc } from '@/lib/skycExporter';
import ICETDirectSendPanel from '@/components/editor/firing/ICETDirectSendPanel';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';


export default function FiringExportPanel({ onClose }: { onClose: () => void }) {
  const [search, setSearch] = useState('');
  const [expandedSystem, setExpandedSystem] = useState<string | null>(null);
  const [directSendOpen, setDirectSendOpen] = useState(false);

  const items = useProjectStore(s => s.timelineItems);
  const positions = useProjectStore(s => s.positions);
  const projectName = useProjectStore(s => s.projectName);
  const hardware = useFireOneHardware();

  const pyroCount = items.filter(i => {
    const e = useProjectStore.getState().timelineItems.find(t => t.id === i.id);
    return e;
  }).length;

  const filtered = FIRING_SYSTEMS.filter(s =>
    s.name.toLowerCase().includes(search.toLowerCase()) ||
    s.country.includes(search) ||
    s.format.toLowerCase().includes(search.toLowerCase())
  );

  // FireOne cues as the modules will hold them: wired addresses, 32 per module.
  const fireOneScript = useMemo(
    () => buildFiringCues(items, positions, { pinsPerSlat: 32, maxModulePin: 32 }),
    [items, positions],
  );
  const expandedCheck = useMemo(() => {
    const sys = FIRING_SYSTEMS.find(s => s.id === expandedSystem);
    return sys ? validateForSystem(sys, items, positions) : null;
  }, [expandedSystem, items, positions]);

  /** Download a script; a script with errors would misfire in the field, so it is not written. */
  const handleExport = useCallback((sys: FiringSystem, quiet = false): boolean => {
    const check = validateForSystem(sys, items, positions);
    if (check.errors > 0) {
      const first = check.issues.find(i => i.level === 'error');
      if (!quiet) toast.error(`${sys.name}: ${check.errors} erro(s) — script não exportado. ${first?.message ?? ''}`, { duration: 8000 });
      return false;
    }
    try {
      const content = sys.exportFn(items, positions);
      const filename = `${projectName.replace(/\s+/g, '_')}_${sys.id}.${sys.fileExt}`;
      downloadFile(content, filename, sys.mimeType);
      if (!quiet) toast.success(`${sys.name}: ${check.cues.length} cues exportados${check.warnings ? ` · ${check.warnings} aviso(s)` : ''}`);
      return true;
    } catch (err) {
      if (!quiet) toast.error(`Export failed: ${(err as Error).message}`);
      return false;
    }
  }, [items, positions, projectName]);

  const fireOneModules = useMemo(() => [...new Set(fireOneScript.cues.map(c => c.module))].sort((a, b) => a - b), [fireOneScript]);

  const grouped = {
    '🇺🇸 Americas': filtered.filter(s => ['🇺🇸', '🇧🇷', '🌐'].includes(s.country)),
    '🇪🇺 Europe': filtered.filter(s => ['🇩🇪', '🇬🇧', '🇪🇸', '🇮🇹', '🇫🇷', '🇳🇱'].includes(s.country)),
    '🇨🇳 Asia': filtered.filter(s => ['🇨🇳'].includes(s.country)),
  };

  return (
    <div className="h-full flex flex-col bg-surface-0 border-l border-border/50">
      <div className="p-3 border-b border-border/30 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <FileDown className="w-4 h-4 text-primary" />
          <span className="text-xs font-bold text-foreground uppercase tracking-wider">Firing Systems</span>
          {hardware.isConnected && (
            <Badge variant="outline" className="text-[7px] px-1.5 py-0 border-green-500/40 text-green-400">
              <Zap className="h-2 w-2 mr-0.5" /> HW
            </Badge>
          )}
        </div>
        <Button variant="ghost" size="icon" className="h-6 w-6" onClick={onClose}>
          <X className="w-3 h-3" />
        </Button>
      </div>

      {/* FireOne Hardware Upload */}
      {hardware.isConnected && (
        <div className="px-2 pt-2">
          <div className="bg-green-500/5 border border-green-500/20 rounded p-2 space-y-1.5">
            <div className="flex items-center gap-1.5">
              <Zap className="w-3 h-3 text-green-400" />
              <span className="text-[9px] font-bold text-green-400 uppercase tracking-wider">FireOne Hardware</span>
              <span className="text-[8px] text-muted-foreground ml-auto">
                {hardware.wirelessModuleCount > 0 && <><Wifi className="w-2.5 h-2.5 inline mr-0.5" />{hardware.wirelessModuleCount}</>}
                {hardware.wiredModuleCount > 0 && <><Usb className="w-2.5 h-2.5 inline mx-0.5" />{hardware.wiredModuleCount}</>}
              </span>
            </div>
            <Button
              size="sm" variant="outline"
              className="w-full h-7 text-[10px] border-green-500/30 text-green-400 hover:bg-green-500/10"
              onClick={() => {
                // The show's modules (wired addresses) against the modules that answered.
                const discoveredAddrs = new Set(Array.from(hardware.modules.keys()));
                const missing = fireOneModules.filter(m => !discoveredAddrs.has(m));
                if (fireOneScript.errors > 0) {
                  toast.error(fireOneScript.issues.find(i => i.level === 'error')?.message ?? 'Endereçamento com erros');
                } else if (missing.length > 0) {
                  toast.warning(`Módulos do show sem resposta no hardware: ${missing.join(', ')}`);
                } else {
                  toast.success(`Endereçamento verificado: ${fireOneModules.length} módulo(s) respondendo`);
                }
              }}
              disabled={fireOneScript.cues.length === 0}
            >
              <CheckCircle2 className="w-3 h-3 mr-1" />
              Verify Addressing
            </Button>
            <Button
              size="sm"
              className="w-full h-7 text-[10px] bg-green-600 hover:bg-green-700 text-white"
              onClick={async () => {
                // Download the script into the modules (UltraFire) and ask them to
                // verify it. Nothing fires here; the controller starts the show.
                if (fireOneScript.errors > 0) {
                  toast.error(fireOneScript.issues.find(i => i.level === 'error')?.message ?? 'Script com erros');
                  return;
                }
                const discoveredAddrs = new Set(Array.from(hardware.modules.keys()));
                const missing = fireOneModules.filter(m => !discoveredAddrs.has(m));
                if (missing.length > 0) {
                  toast.error(`Módulos do show sem resposta: ${missing.join(', ')} — nada foi enviado.`);
                  return;
                }
                const byModule = new Map<number, UltraFireCueData[]>();
                for (const c of fireOneScript.cues) {
                  const list = byModule.get(c.module) ?? [];
                  list.push({ igniterPos: c.modulePin, timecodeMs: Math.round(c.fireTime * 1000), durationMs: 500, priority: 0 });
                  byModule.set(c.module, list);
                }
                const code = 1000 + Math.floor(Math.random() * 9000);
                try {
                  hardware.enableUltraFire(String(code));
                  await hardware.downloadToModules(byModule, code);
                  toast.success(`Script enviado: ${fireOneScript.cues.length} cues → ${byModule.size} módulo(s). Confira a verificação de cada módulo (código ${code}) antes de armar.`, { duration: 8000 });
                } catch (err) {
                  toast.error(`Envio falhou: ${(err as Error).message}`);
                }
              }}
              disabled={fireOneScript.cues.length === 0 || hardware.ultraFireDownloading}
            >
              <Upload className="w-3 h-3 mr-1" />
              {hardware.ultraFireDownloading ? 'Enviando…' : `Enviar script aos módulos (${fireOneScript.cues.length} cues)`}
            </Button>
          </div>
        </div>
      )}

      <div className="p-2">
        <div className="relative">
          <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-3 h-3 text-muted-foreground" />
          <Input
            value={search} onChange={e => setSearch(e.target.value)}
            placeholder="Search system..."
            className="pl-7 h-7 text-xs bg-surface-1 border-border/30"
          />
        </div>
        <div className="mt-1 text-[9px] text-muted-foreground font-mono-code">
          {FIRING_SYSTEMS.length} systems • {items.length} cues loaded
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-2 pb-2 space-y-2">
        {Object.entries(grouped).map(([region, systems]) => {
          if (systems.length === 0) return null;
          return (
            <div key={region}>
              <div className="text-[9px] font-bold text-muted-foreground uppercase tracking-wider px-1 py-1">{region}</div>
              {systems.map(sys => (
                <div key={sys.id} className="mb-1">
                  <button
                    onClick={() => setExpandedSystem(expandedSystem === sys.id ? null : sys.id)}
                    className={cn(
                      "w-full flex items-center justify-between px-2 py-1.5 rounded text-left transition-colors",
                      expandedSystem === sys.id
                        ? "bg-primary/10 border border-primary/20"
                        : "bg-surface-1/50 hover:bg-surface-2/50 border border-transparent"
                    )}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-sm">{sys.country}</span>
                      <div className="min-w-0">
                        <div className="text-[10px] font-medium text-foreground truncate">{sys.name}</div>
                        <div className="text-[8px] text-muted-foreground">{sys.format} • {sys.pinsPerSlat}p/slat</div>
                      </div>
                    </div>
                    {expandedSystem === sys.id ? <ChevronUp className="w-3 h-3 text-muted-foreground" /> : <ChevronDown className="w-3 h-3 text-muted-foreground" />}
                  </button>
                  {expandedSystem === sys.id && (
                    <div className="mt-1 px-2 py-2 bg-surface-1/30 rounded border border-border/20">
                      <div className="text-[9px] text-muted-foreground mb-1">
                        Format: {sys.format} • Extension: .{sys.fileExt} • {sys.pinsPerSlat} saídas/módulo
                      </div>
                      <div className="text-[9px] text-muted-foreground mb-2">
                        {sys.timeColumn === 'fire'
                          ? 'Tempo do script = ignição (o mesmo instante do simulador).'
                          : 'Tempo do script = efeito no céu; o sistema dispara antes, pelo prefire de cada cue.'}
                      </div>
                      {expandedCheck && (
                        <div className={cn(
                          'mb-2 rounded border p-1.5 text-[9px] space-y-0.5',
                          expandedCheck.errors > 0 ? 'border-red-500/40 bg-red-500/5' : expandedCheck.warnings > 0 ? 'border-amber-500/40 bg-amber-500/5' : 'border-green-500/40 bg-green-500/5',
                        )} data-testid="firing-readiness">
                          <div className="font-bold">
                            {expandedCheck.errors > 0
                              ? `✖ ${expandedCheck.errors} erro(s) — corrija antes de exportar`
                              : `✔ ${expandedCheck.cues.length} cues prontos${expandedCheck.warnings ? ` · ${expandedCheck.warnings} aviso(s)` : ''}`}
                          </div>
                          {expandedCheck.issues.slice(0, 6).map((i, k) => (
                            <div key={k} className={i.level === 'error' ? 'text-red-400' : 'text-amber-400'}>• {i.message}</div>
                          ))}
                        </div>
                      )}
                      <Button
                        size="sm" className="w-full h-7 text-[10px]"
                        onClick={() => handleExport(sys)}
                        disabled={items.length === 0 || (expandedCheck?.errors ?? 0) > 0}
                      >
                        <Download className="w-3 h-3 mr-1" />
                        Export .{sys.fileExt}
                      </Button>
                      {sys.directSend && sys.directSender === 'icet' && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="w-full h-7 text-[10px] mt-1 border-status-sync/40 text-status-sync hover:bg-status-sync/10"
                          onClick={() => setDirectSendOpen(true)}
                          disabled={items.length === 0}
                        >
                          <Usb className="w-3 h-3 mr-1" />
                          Direct Send (USB ICET)
                        </Button>
                      )}
                    </div>
                  )}

                </div>
              ))}
            </div>
          );
        })}
      </div>

      {/* Google Earth & Drone Show Exports */}
      <div className="px-2 pb-2">
        <div className="text-[9px] font-bold text-muted-foreground uppercase tracking-wider px-1 py-1">🌍 Google Earth / Drone Show</div>
        
        <div className="space-y-1">
          <Button
            variant="outline" size="sm" className="w-full h-7 text-[10px] justify-start"
            onClick={async () => {
              try {
                const store = useProjectStore.getState();
                await downloadKMZ({
                  projectName: store.projectName,
                  positions: store.positions,
                  trajectories: store.trajectories,
                  formations: store.droneFormations,
                  duration: store.duration,
                  gpsOrigin: store.gpsOrigin,
                  cameraKeyframes: store.cameraKeyframes,
                  fps: 4,
                  includeTour: true,
                  includeTrails: true,
                });
                toast.success('KMZ exported with animated tracks!');
              } catch (err) {
                toast.error(`KMZ export failed: ${(err as Error).message}`);
              }
            }}
          >
            <Globe className="w-3 h-3 mr-1.5 text-emerald-500" />
            Export .kmz (Google Earth Animated)
          </Button>

          <Button
            variant="outline" size="sm" className="w-full h-7 text-[10px] justify-start"
            onClick={() => {
              try {
                const store = useProjectStore.getState();
                downloadAnimatedKML({
                  projectName: store.projectName,
                  positions: store.positions,
                  trajectories: store.trajectories,
                  formations: store.droneFormations,
                  duration: store.duration,
                  gpsOrigin: store.gpsOrigin,
                  cameraKeyframes: store.cameraKeyframes,
                  fps: 4,
                  includeTour: true,
                  includeTrails: true,
                });
                toast.success('Animated KML exported!');
              } catch (err) {
                toast.error(`KML export failed: ${(err as Error).message}`);
              }
            }}
          >
            <MapPin className="w-3 h-3 mr-1.5 text-blue-500" />
            Export .kml (Animated Tracks)
          </Button>

          <Button
            variant="outline" size="sm" className="w-full h-7 text-[10px] justify-start"
            onClick={() => {
              try {
                const store = useProjectStore.getState();
                const kml = exportFormationsToKML(
                  store.droneFormations, store.trajectories,
                  store.positions, store.gpsOrigin, store.projectName,
                );
                downloadFile(kml, `${store.projectName.replace(/\s+/g, '_')}_static.kml`, 'application/vnd.google-earth.kml+xml');
                toast.success('Static KML exported!');
              } catch (err) {
                toast.error(`KML export failed: ${(err as Error).message}`);
              }
            }}
          >
            <MapPin className="w-3 h-3 mr-1.5 text-muted-foreground" />
            Export .kml (Static Placemarks)
          </Button>

          <Button
            variant="outline" size="sm" className="w-full h-7 text-[10px] justify-start"
            onClick={() => {
              try {
                const store = useProjectStore.getState();
                const skyc = exportSkyc({
                  projectName: store.projectName,
                  positions: store.positions,
                  trajectories: store.trajectories,
                  formations: store.droneFormations,
                  duration: store.duration,
                  gpsOrigin: store.gpsOrigin,
                });
                downloadSkycFile(skyc);
                toast.success('SKYC exported!');
              } catch (err) {
                toast.error(`SKYC export failed: ${(err as Error).message}`);
              }
            }}
          >
            <FileText className="w-3 h-3 mr-1.5 text-orange-500" />
            Export .skyc (Skybrush)
          </Button>

          <Button
            variant="outline" size="sm" className="w-full h-7 text-[10px] justify-start"
            onClick={() => {
              try {
                const store = useProjectStore.getState();
                const skyc = exportSkyc({
                  projectName: store.projectName,
                  positions: store.positions,
                  trajectories: store.trajectories,
                  formations: store.droneFormations,
                  duration: store.duration,
                  gpsOrigin: store.gpsOrigin,
                });
                const csv = exportShowCSV(skyc);
                downloadFile(csv, `${store.projectName.replace(/\s+/g, '_')}_show.csv`, 'text/csv');
                toast.success('Show CSV exported!');
              } catch (err) {
                toast.error(`CSV export failed: ${(err as Error).message}`);
              }
            }}
          >
            <FileDown className="w-3 h-3 mr-1.5 text-cyan-500" />
            Export .csv (Skybrush Studio)
          </Button>

          <Button
            variant="outline" size="sm" className="w-full h-7 text-[10px] justify-start"
            onClick={() => {
              try {
                const store = useProjectStore.getState();
                // Check if videoChoreoResult exists in store
                const choreoResult = (store as any).videoChoreoResult;
                if (!choreoResult) {
                  toast.error('Nenhum resultado de Video Choreo disponível. Gere uma coreografia primeiro.');
                  return;
                }
                const skyc = exportVideoChoreoSkyc({
                  projectName: store.projectName,
                  gpsOrigin: store.gpsOrigin,
                  choreoResult,
                  depthLayers: (store as any).depthLayers,
                  notes: 'Video choreo export with regional colors & depth layers',
                });
                downloadSkycFile(skyc, `${store.projectName.replace(/\s+/g, '_')}_videochoreo.skyc`);
                toast.success('Video Choreo .skyc exportado com cores regionais e depth layers!');
              } catch (err) {
                toast.error(`Video Choreo SKYC export failed: ${(err as Error).message}`);
              }
            }}
          >
            <FileDown className="w-3 h-3 mr-1.5 text-violet-500" />
            Export .skyc (Video Choreo + Depth)
          </Button>
        </div>
      </div>

      <div className="p-2 border-t border-border/30">
        <Button
          variant="outline" size="sm" className="w-full h-7 text-[10px]"
          onClick={() => {
            const failed = FIRING_SYSTEMS.filter(sys => !handleExport(sys, true));
            if (failed.length === 0) toast.success(`${FIRING_SYSTEMS.length} scripts exportados`);
            else toast.error(`${FIRING_SYSTEMS.length - failed.length} exportados; com erros (não exportados): ${failed.map(f => f.name).join(', ')}`, { duration: 8000 });
          }}
          disabled={items.length === 0}
        >
          <Download className="w-3 h-3 mr-1" />
          Export All ({FIRING_SYSTEMS.length} systems)
        </Button>
      </div>

      <Dialog open={directSendOpen} onOpenChange={setDirectSendOpen}>
        <DialogContent className="max-w-xl p-0 bg-transparent border-0 shadow-none">
          <DialogTitle className="sr-only">RJ Equipamentos — ICET Direct Send</DialogTitle>
          <div className="h-[80vh]">
            <ICETDirectSendPanel onClose={() => setDirectSendOpen(false)} />
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
