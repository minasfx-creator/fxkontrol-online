import { useState, useCallback, useRef } from 'react';
import { Search, Store, Box, Gamepad2, FolderOpen, Download, ExternalLink, Star, Package, Filter, Loader2, X, Upload, Grid3X3, List, Tag, Eye, EyeOff, Trash2, Move, RotateCw, Maximize2, FolderHeart, Clock } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Slider } from '@/components/ui/slider';
import { searchFab, search3DWarehouse, scanUEProjectFiles, type MarketplaceAsset, type MarketplaceSearchResult } from '@/lib/marketplaceApi';
import { useSceneStore, type SiteModel } from '@/store/useSceneStore';
import { supabase } from '@/integrations/supabase/client';
import { useMyLibrary, type LibraryAsset } from '@/hooks/useMyLibrary';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import ScenicStarterLibrary from './ScenicStarterLibrary';
import { inspectScenicFile, isScenicFormat } from '@/lib/viewport/scenicFileValidation';

interface AssetMarketplaceBrowserProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const SOURCE_CONFIG = {
  fab: {
    label: 'FAB',
    icon: Gamepad2,
    color: 'text-purple-400',
    bgColor: 'bg-purple-500/10',
    description: 'Epic Games Marketplace',
    defaultQuery: 'concert stage scenery',
  },
  '3dwarehouse': {
    label: '3D Warehouse',
    icon: Box,
    color: 'text-sky-400',
    bgColor: 'bg-sky-500/10',
    description: 'SketchUp 3D Models',
    defaultQuery: 'stage concert venue',
  },
  'ue-project': {
    label: 'UE Project',
    icon: FolderOpen,
    color: 'text-amber-400',
    bgColor: 'bg-amber-500/10',
    description: 'Local Unreal Engine Project',
    defaultQuery: '',
  },
} as const;

type SourceType = keyof typeof SOURCE_CONFIG;

export default function AssetMarketplaceBrowser({ open, onOpenChange }: AssetMarketplaceBrowserProps) {
  const [activeSource, setActiveSource] = useState<SourceType | 'mylibrary' | 'scene-assets'>('scene-assets');
  const [query, setQuery] = useState('concert stage scenery');
  const [results, setResults] = useState<MarketplaceSearchResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [librarySearch, setLibrarySearch] = useState('');
  const dirInputRef = useRef<HTMLInputElement>(null);
  const requestVersion = useRef(0);
  const localUploadBusy = useRef(false);
  const [importingLocal, setImportingLocal] = useState(false);
  const siteModels = useSceneStore((s) => s.siteModels);
  const { assets: libraryAssets, loading: libraryLoading, saveToLibrary, deleteFromLibrary, downloadAsset, fetchAssets } = useMyLibrary();

  const handleSearch = useCallback(async (source?: SourceType) => {
    const src = source || activeSource;
    if (src === 'ue-project' || src === 'scene-assets' || src === 'mylibrary' || !query.trim()) return;
    const version = ++requestVersion.current;
    setResults(null);
    setLoading(true);
    try {
      const result = src === 'fab'
        ? await searchFab({ query, page: 1, pageSize: 20 })
        : await search3DWarehouse({ query, page: 1, pageSize: 20 });
      if (version === requestVersion.current) setResults(result);
    } catch {
      if (version === requestVersion.current) toast.error('Erro ao buscar assets');
    } finally {
      if (version === requestVersion.current) setLoading(false);
    }
  }, [activeSource, query]);

  const handleTabChange = (tab: string) => {
    const src = tab as SourceType | 'mylibrary' | 'scene-assets';
    requestVersion.current++;
    setLoading(false);
    setResults(null);
    setActiveSource(src);
    if (src === 'mylibrary') {
      fetchAssets();
      return;
    }
    if (src === 'scene-assets') return;
    const cfg = SOURCE_CONFIG[src as SourceType];
    if (cfg.defaultQuery) {
      setQuery(cfg.defaultQuery);
    }
    setResults(null);
  };

  const handleUEProjectUpload = useCallback(async (files: FileList) => {
    const version = ++requestVersion.current;
    setResults(null);
    setLoading(true);
    try {
      const result = await scanUEProjectFiles(files);
      if (version === requestVersion.current) {
        setResults(result);
        toast.success(`${result.totalCount} assets encontrados no projeto UE`);
      }
    } catch {
      if (version === requestVersion.current) toast.error('Erro ao escanear projeto');
    } finally {
      if (version === requestVersion.current) setLoading(false);
    }
  }, []);

  const handleImportAsset = useCallback(async (asset: MarketplaceAsset) => {
    if (asset.source === '3dwarehouse') {
      const rawId = asset.id.replace('3dw-', '');
      
      const isRealId = rawId.length > 20 || /^[0-9a-f]{8}-/.test(rawId);
      
      if (!isRealId) {
        toast.info(`"${asset.title}" é um resultado offline. Abra o 3D Warehouse para baixar.`, {
          action: {
            label: 'Abrir 3D Warehouse',
            onClick: () => window.open('https://3dwarehouse.sketchup.com', '_blank'),
          },
        });
        return;
      }

      const toastId = toast.loading(`Downloading "${asset.title}"...`);
      try {
        const { data, error } = await supabase.functions.invoke('warehouse-download', {
          body: { modelId: rawId, format: 'gltf' },
        });

        if (error) throw error;

        let blob: Blob;
        if (data instanceof Blob) {
          blob = data;
        } else if (data instanceof ArrayBuffer) {
          blob = new Blob([data], { type: 'model/gltf-binary' });
        } else {
          throw new Error(data?.error || 'Download failed');
        }

        const blobUrl = URL.createObjectURL(blob);
        const newModel: SiteModel = {
          id: `site-${Date.now()}`,
          name: asset.title,
          url: blobUrl,
          position: [0, 0, 0],
          rotation: [0, 0, 0],
          scale: 1,
          visible: true,
          source: '3dwarehouse',
        };

        useSceneStore.getState().addSiteModel(newModel);
        toast.success(`"${asset.title}" importado para o viewport`, { id: toastId });

        // Auto-save to library
        saveToLibrary(blob, {
          name: asset.title,
          source: '3dwarehouse',
          file_format: 'glb',
          thumbnail_base64: asset.thumbnail || undefined,
        });
      } catch (err: any) {
        toast.error(`Falha ao baixar: ${err.message || 'Erro desconhecido'}`, { id: toastId });
      }
    } else {
      toast.info(`"${asset.title}" ainda não foi importado. Baixe um GLB/glTF compatível na fonte.`, {
        description: `Fonte: ${SOURCE_CONFIG[asset.source].label} · ${asset.fileFormats.join(', ')}`,
      });
    }
  }, [saveToLibrary]);

  const handleLocalGLBUpload = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || localUploadBusy.current) return;
    localUploadBusy.current = true;
    setImportingLocal(true);
    let pendingUrl: string | null = null;
    try {
      const ext = file.name.split('.').pop()?.toLowerCase() || '';
      const problem = await inspectScenicFile(file, ext);
      if (problem) { toast.error(problem); return; }
      const name = file.name.replace(/\.(glb|gltf)$/i, '');
      pendingUrl = URL.createObjectURL(file);
      useSceneStore.getState().addSiteModel({
        id: 'site-' + crypto.randomUUID(), name, url: pendingUrl,
        position: [0, 0, 0], rotation: [0, 0, 0], scale: 1, visible: true, source: 'local',
      });
      pendingUrl = null;
      toast.info('Arquivo aceito para carregamento 3D; renderização ainda não confirmada.');
      await saveToLibrary(file, { name, source: 'local', file_format: ext });
    } catch {
      toast.error('Não foi possível preparar o arquivo 3D.');
    } finally {
      if (pendingUrl) URL.revokeObjectURL(pendingUrl);
      localUploadBusy.current = false;
      setImportingLocal(false);
    }
  }, [saveToLibrary]);

  const handleImportFromLibrary = useCallback(async (asset: LibraryAsset) => {
    if (!isScenicFormat(asset.file_format)) { toast.info('Este arquivo não é um modelo GLB/glTF para o viewport.'); return; }
    const toastId = toast.loading(`Carregando "${asset.name}"...`);
    let url: string | null;
    try { url = await downloadAsset(asset); } catch { url = null; }
    if (!url) { toast.error('Falha ao carregar', { id: toastId }); return; }

    const newModel: SiteModel = {
      id: `site-${Date.now()}`,
      name: asset.name,
      url,
      position: [0, 0, 0],
      rotation: [0, 0, 0],
      scale: 1,
      visible: true,
      source: `library (${asset.source})`,
    };
    useSceneStore.getState().addSiteModel(newModel);
    toast.info(`"${asset.name}" enviado ao carregador 3D`, { id: toastId });
  }, [downloadAsset]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[900px] h-[80vh] flex flex-col border-border/20 bg-card p-0 gap-0">
        {/* Header */}
        <div className="px-6 pt-5 pb-3 border-b border-border/10">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2.5 text-foreground font-display tracking-wide">
              <Store className="h-5 w-5 text-primary" />
              Asset Marketplace
            </DialogTitle>
            <DialogDescription className="text-muted-foreground text-xs">
              Modelos cenográficos, coleção inicial e fontes externas de assets
            </DialogDescription>
          </DialogHeader>
          <div className="flex gap-2 mt-2">
            <input type="file" accept=".glb,.gltf" className="hidden" id="glb-upload-input" disabled={importingLocal} onChange={handleLocalGLBUpload} />
            <Button variant="outline" size="sm" className="h-7 text-[10px] rounded-lg gap-1.5" disabled={importingLocal} onClick={() => document.getElementById('glb-upload-input')?.click()}>
              <Upload className="h-3 w-3" /> {importingLocal ? "Preparando arquivo…" : "Importar GLB/glTF"}
            </Button>
            {siteModels.length > 0 && (
              <Badge variant="secondary" className="text-[9px]">{siteModels.length} modelo(s) no viewport</Badge>
            )}
          </div>
        </div>

        {/* Tabs */}
        <Tabs value={activeSource} onValueChange={handleTabChange} className="flex-1 flex flex-col min-h-0">
          <div className="px-6 pt-3 pb-2 border-b border-border/10">
            <TabsList className="h-auto flex flex-wrap justify-start bg-surface-0/50 rounded-md p-0.5 gap-0.5">
              <TabsTrigger value="scene-assets" className="h-8 text-[11px] gap-1.5"><Box className="h-3.5 w-3.5" /> Cenografia</TabsTrigger>
              {(Object.entries(SOURCE_CONFIG) as [SourceType, typeof SOURCE_CONFIG[SourceType]][]).map(([key, cfg]) => {
                const Icon = cfg.icon;
                return (
                  <TabsTrigger
                    key={key}
                    value={key}
                    className="h-8 rounded-lg text-[11px] font-semibold px-3 gap-1.5 data-[state=active]:bg-primary/15 data-[state=active]:text-primary data-[state=active]:shadow-none"
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {cfg.label}
                  </TabsTrigger>
                );
              })}
              <TabsTrigger
                value="mylibrary"
                className="h-8 rounded-lg text-[11px] font-semibold px-3 gap-1.5 data-[state=active]:bg-primary/15 data-[state=active]:text-primary data-[state=active]:shadow-none"
              >
                <FolderHeart className="h-3.5 w-3.5" />
                My Library
                {libraryAssets.length > 0 && (
                  <Badge variant="secondary" className="text-[8px] h-4 px-1 ml-1">{libraryAssets.length}</Badge>
                )}
              </TabsTrigger>
            </TabsList>
          </div>

          {/* Search Bar */}
          {activeSource !== 'mylibrary' && activeSource !== 'scene-assets' && <div className="px-6 py-3 border-b border-border/10">
            {activeSource !== 'ue-project' ? (
              <div className="flex gap-2">
                <div className="flex-1 relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground/40" />
                  <input
                    value={query}
                    onChange={e => setQuery(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && handleSearch()}
                    placeholder={`Buscar em ${SOURCE_CONFIG[activeSource].label}...`}
                    className="w-full h-9 pl-9 pr-3 rounded-xl text-sm bg-surface-0 border border-border/30 text-foreground placeholder:text-muted-foreground/40 focus:border-primary/50 focus:ring-1 focus:ring-primary/20 outline-none transition-all"
                  />
                </div>
                <Button
                  size="sm"
                  className="h-9 px-4 rounded-xl text-xs font-semibold"
                  onClick={() => handleSearch()}
                  disabled={loading}
                >
                  {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
                  <span className="ml-1.5">Buscar</span>
                </Button>
                <div className="flex rounded-xl border border-border/20 overflow-hidden">
                  <button
                    onClick={() => setViewMode('grid')}
                    className={cn("px-2.5 py-1.5 transition-all", viewMode === 'grid' ? "bg-primary/10 text-primary" : "text-muted-foreground/40 hover:text-foreground")}
                  >
                    <Grid3X3 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => setViewMode('list')}
                    className={cn("px-2.5 py-1.5 transition-all", viewMode === 'list' ? "bg-primary/10 text-primary" : "text-muted-foreground/40 hover:text-foreground")}
                  >
                    <List className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex gap-2 items-center">
                <input
                  ref={dirInputRef}
                  type="file"
                  multiple
                  accept=".uasset,.umap"
                  className="hidden"
                  // @ts-ignore - webkitdirectory is non-standard
                  webkitdirectory=""
                  onChange={e => e.target.files && handleUEProjectUpload(e.target.files)}
                />
                <Button
                  variant="outline"
                  size="sm"
                  className="h-9 px-4 rounded-xl text-xs gap-2"
                  onClick={() => dirInputRef.current?.click()}
                  disabled={loading}
                >
                  <FolderOpen className="h-3.5 w-3.5" />
                  Abrir Pasta do Projeto UE
                </Button>
                <input
                  type="file"
                  multiple
                  accept=".uasset,.umap"
                  className="hidden"
                  id="ue-file-select"
                  onChange={e => e.target.files && handleUEProjectUpload(e.target.files)}
                />
                <Button
                  variant="outline"
                  size="sm"
                  className="h-9 px-4 rounded-xl text-xs gap-2"
                  onClick={() => document.getElementById('ue-file-select')?.click()}
                  disabled={loading}
                >
                  <Upload className="h-3.5 w-3.5" />
                  Selecionar Arquivos
                </Button>
                {loading && <Loader2 className="h-4 w-4 text-primary animate-spin" />}
              </div>
            )}
          </div>}

          {/* My Library search */}
          {activeSource === 'mylibrary' && (
            <div className="px-6 py-3 border-b border-border/10">
              <div className="flex-1 relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground/40" />
                <input
                  value={librarySearch}
                  onChange={e => setLibrarySearch(e.target.value)}
                  placeholder="Buscar na biblioteca..."
                  className="w-full h-9 pl-9 pr-3 rounded-xl text-sm bg-surface-0 border border-border/30 text-foreground placeholder:text-muted-foreground/40 focus:border-primary/50 focus:ring-1 focus:ring-primary/20 outline-none transition-all"
                />
              </div>
            </div>
          )}

          {/* Results */}
          <ScrollArea className="flex-1 min-h-0">
            <div className="p-6">
              <TabsContent value="scene-assets" className="mt-0"><ScenicStarterLibrary /></TabsContent>
              <TabsContent value="fab" className="mt-0">
                <ResultsView results={results} viewMode={viewMode} loading={loading} onImport={handleImportAsset} source="fab" />
              </TabsContent>
              <TabsContent value="3dwarehouse" className="mt-0">
                <ResultsView results={results} viewMode={viewMode} loading={loading} onImport={handleImportAsset} source="3dwarehouse" />
              </TabsContent>
              <TabsContent value="ue-project" className="mt-0">
                <ResultsView results={results} viewMode={viewMode} loading={loading} onImport={handleImportAsset} source="ue-project" />
              </TabsContent>
              <TabsContent value="mylibrary" className="mt-0">
                <MyLibraryView
                  assets={libraryAssets}
                  loading={libraryLoading}
                  search={librarySearch}
                  onImport={handleImportFromLibrary}
                  onDelete={deleteFromLibrary}
                />
              </TabsContent>
            </div>
          </ScrollArea>
        </Tabs>

        {/* Imported Site Models Panel */}
        {siteModels.length > 0 && (
          <div className="border-t border-border/10 px-6 py-3 max-h-[200px] overflow-y-auto">
            <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-2">Modelos Importados no Viewport</p>
            <div className="space-y-2">
              {siteModels.map(model => (
                <SiteModelControl key={model.id} model={model} />
              ))}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function MyLibraryView({
  assets,
  loading,
  search,
  onImport,
  onDelete,
}: {
  assets: LibraryAsset[];
  loading: boolean;
  search: string;
  onImport: (asset: LibraryAsset) => void;
  onDelete: (id: string) => void;
}) {
  const [tagFilter, setTagFilter] = useState<string | null>(null);

  const TAG_FILTERS = [
    { label: 'All', value: null },
    { label: '3D Models', value: '3d-model' },
    { label: 'UE5 Assets', value: 'ue5-uasset' },
    { label: 'DMX/Patch', value: 'dmx' },
    { label: 'Shows', value: 'show' },
    { label: 'Catalogs', value: 'catalog' },
    { label: 'Formations', value: 'formation' },
    { label: 'Fixtures', value: 'fixture' },
  ];

  const filtered = assets.filter(a => {
    if (search.trim() && !a.name.toLowerCase().includes(search.toLowerCase()) && !a.source.toLowerCase().includes(search.toLowerCase())) return false;
    if (tagFilter) {
      const tags = a.tags || [];
      const source = a.source || '';
      if (!tags.some(t => t.includes(tagFilter)) && !source.includes(tagFilter)) return false;
    }
    return true;
  });

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-16 gap-3">
        <Loader2 className="h-8 w-8 text-primary animate-spin" />
        <p className="text-sm text-muted-foreground">Carregando biblioteca...</p>
      </div>
    );
  }

  if (assets.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 gap-4 text-center">
        <div className="w-16 h-16 rounded-2xl flex items-center justify-center bg-primary/10">
          <FolderHeart className="h-8 w-8 text-primary/60" />
        </div>
        <div>
          <p className="text-sm font-medium text-foreground/80">Sua biblioteca está vazia</p>
          <p className="text-xs text-muted-foreground mt-1">Importe assets de qualquer importador — eles serão salvos aqui automaticamente</p>
        </div>
      </div>
    );
  }

  if (filtered.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 gap-3">
        <Package className="h-8 w-8 text-muted-foreground/30" />
        <p className="text-sm text-muted-foreground">Nenhum asset encontrado para "{search}"</p>
      </div>
    );
  }

  const SOURCE_COLORS: Record<string, string> = {
    local: 'bg-emerald-500/10 text-emerald-400',
    '3dwarehouse': 'bg-sky-500/10 text-sky-400',
    fab: 'bg-purple-500/10 text-purple-400',
    twinmotion: 'bg-amber-500/10 text-amber-400',
  };

  return (
    <div className="space-y-3">
      {/* Tag filter chips */}
      <div className="flex flex-wrap gap-1.5">
        {TAG_FILTERS.map(tf => (
          <button
            key={tf.label}
            onClick={() => setTagFilter(tf.value)}
            className={cn(
              "px-2.5 py-1 rounded-lg text-[10px] font-semibold transition-all border",
              tagFilter === tf.value
                ? "bg-primary/15 text-primary border-primary/30"
                : "bg-surface-0/50 text-muted-foreground border-border/20 hover:border-primary/20"
            )}
          >
            {tf.label}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
        {filtered.map(asset => (
          <div
            key={asset.id}
            className="group rounded-2xl border border-border/15 overflow-hidden transition-all hover:border-primary/25 hover:shadow-[0_0_20px_hsl(var(--primary)/0.08)]"
            style={{ background: 'hsl(var(--surface-1) / 0.4)' }}
          >
            <div className="h-28 flex items-center justify-center bg-surface-0/60 relative">
              {asset.thumbnail_base64 ? (
                <img src={asset.thumbnail_base64} alt={asset.name} className="w-full h-full object-cover" />
              ) : (
                <Box className="h-10 w-10 text-muted-foreground/20" />
              )}
              <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity flex gap-1">
                <button
                  onClick={(e) => { e.stopPropagation(); onDelete(asset.id); }}
                  className="w-6 h-6 rounded-lg bg-destructive/80 text-destructive-foreground flex items-center justify-center hover:bg-destructive transition-colors"
                  title="Remover"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            </div>
            <div className="p-3">
              <p className="text-[12px] font-semibold text-foreground/90 truncate">{asset.name}</p>
              <div className="flex items-center gap-2 mt-1.5">
                <Badge className={cn("text-[8px] h-4 px-1.5 border-0", SOURCE_COLORS[asset.source] || 'bg-muted text-muted-foreground')}>
                  {asset.source}
                </Badge>
                <span className="text-[9px] text-muted-foreground/40 uppercase">.{asset.file_format}</span>
                {asset.file_size > 0 && (
                  <span className="text-[9px] text-muted-foreground/30">{(asset.file_size / 1024 / 1024).toFixed(1)}MB</span>
                )}
              </div>
              {asset.tags && asset.tags.length > 0 && (
                <div className="flex flex-wrap gap-1 mt-1">
                  {asset.tags.slice(0, 3).map(tag => (
                    <Badge key={tag} variant="outline" className="text-[7px] px-1 py-0">{tag}</Badge>
                  ))}
                </div>
              )}
              <div className="flex items-center gap-1.5 mt-1">
                <Clock className="h-3 w-3 text-muted-foreground/30" />
                <span className="text-[9px] text-muted-foreground/40">{new Date(asset.created_at).toLocaleDateString()}</span>
              </div>
              <Button
                size="sm"
                className="w-full mt-2.5 h-7 text-[10px] rounded-lg font-semibold"
                onClick={() => onImport(asset)}
              >
                <Download className="h-3 w-3 mr-1" />
                Importar para Viewport
              </Button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
function ResultsView({
  results,
  viewMode,
  loading,
  onImport,
  source,
}: {
  results: MarketplaceSearchResult | null;
  viewMode: 'grid' | 'list';
  loading: boolean;
  onImport: (asset: MarketplaceAsset) => void;
  source: SourceType;
}) {
  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-16 gap-3">
        <Loader2 className="h-8 w-8 text-primary animate-spin" />
        <p className="text-sm text-muted-foreground">Buscando assets...</p>
      </div>
    );
  }

  if (!results) {
    const cfg = SOURCE_CONFIG[source];
    const Icon = cfg.icon;
    return (
      <div className="flex flex-col items-center justify-center py-16 gap-4 text-center">
        <div className={cn("w-16 h-16 rounded-2xl flex items-center justify-center", cfg.bgColor)}>
          <Icon className={cn("h-8 w-8", cfg.color)} />
        </div>
        <div>
          <p className="text-sm font-medium text-foreground/80">{cfg.label}</p>
          <p className="text-xs text-muted-foreground mt-1">{cfg.description}</p>
          {source !== 'ue-project' && (
            <p className="text-[10px] text-muted-foreground/60 mt-2">Use a barra de busca acima para encontrar assets</p>
          )}
        </div>
      </div>
    );
  }

  if (results.assets.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 gap-3">
        <Package className="h-8 w-8 text-muted-foreground/30" />
        <p className="text-sm text-muted-foreground">Nenhum asset encontrado para "{results.query}"</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-xs text-muted-foreground">
          {results.totalCount} resultados para <span className="text-foreground font-medium">"{results.query}"</span>
        </span>
      </div>

      {viewMode === 'grid' ? (
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
          {results.assets.map(asset => (
            <AssetCardGrid key={asset.id} asset={asset} onImport={onImport} />
          ))}
        </div>
      ) : (
        <div className="space-y-2">
          {results.assets.map(asset => (
            <AssetCardList key={asset.id} asset={asset} onImport={onImport} />
          ))}
        </div>
      )}
    </div>
  );
}

function AssetCardGrid({ asset, onImport }: { asset: MarketplaceAsset; onImport: (a: MarketplaceAsset) => void }) {
  const cfg = SOURCE_CONFIG[asset.source];
  const SourceIcon = cfg.icon;

  return (
    <div className="rounded-xl border border-border/20 bg-surface-0/40 overflow-hidden group hover:border-primary/30 transition-all">
      {/* Thumbnail placeholder */}
      <div className="aspect-video bg-surface-0 flex items-center justify-center relative">
        <div className={cn("w-10 h-10 rounded-xl flex items-center justify-center", cfg.bgColor)}>
          <SourceIcon className={cn("h-5 w-5", cfg.color)} />
        </div>
        {asset.price && (
          <Badge
            className={cn(
              "absolute top-2 right-2 text-[8px] border-0 font-bold",
              asset.price === 'Free' ? "bg-success/20 text-success" : "bg-warning/20 text-warning"
            )}
          >
            {asset.price}
          </Badge>
        )}
      </div>
      <div className="p-3 space-y-2">
        <p className="text-xs font-semibold text-foreground leading-tight line-clamp-2">{asset.title}</p>
        <p className="text-[10px] text-muted-foreground line-clamp-2">{asset.description}</p>
        <div className="flex flex-wrap gap-1">
          {asset.fileFormats.slice(0, 3).map(fmt => (
            <Badge key={fmt} variant="outline" className="text-[7px] px-1.5 py-0">{fmt}</Badge>
          ))}
        </div>
        <div className="flex items-center justify-between pt-1">
          <div className="flex items-center gap-2 text-[9px] text-muted-foreground/60">
            {asset.downloads !== undefined && <span>↓{asset.downloads.toLocaleString()}</span>}
            {asset.rating !== undefined && asset.rating > 0 && (
              <span className="flex items-center gap-0.5">
                <Star className="h-2.5 w-2.5 fill-warning text-warning" />
                {asset.rating}
              </span>
            )}
          </div>
          <Button
            size="sm"
            variant="ghost"
            className="h-6 px-2 text-[9px] rounded-lg bg-primary/10 text-primary hover:bg-primary/20"
            onClick={() => onImport(asset)}
          >
            <Download className="h-3 w-3 mr-1" />
            Import
          </Button>
        </div>
      </div>
    </div>
  );
}

function AssetCardList({ asset, onImport }: { asset: MarketplaceAsset; onImport: (a: MarketplaceAsset) => void }) {
  const cfg = SOURCE_CONFIG[asset.source];
  const SourceIcon = cfg.icon;

  return (
    <div className="flex items-center gap-3 rounded-xl border border-border/20 bg-surface-0/40 p-3 hover:border-primary/30 transition-all group">
      <div className={cn("w-10 h-10 rounded-xl flex items-center justify-center shrink-0", cfg.bgColor)}>
        <SourceIcon className={cn("h-5 w-5", cfg.color)} />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <p className="text-xs font-semibold text-foreground truncate">{asset.title}</p>
          {asset.price && (
            <Badge
              className={cn(
                "text-[7px] border-0 shrink-0",
                asset.price === 'Free' ? "bg-success/15 text-success" : "bg-warning/15 text-warning"
              )}
            >
              {asset.price}
            </Badge>
          )}
        </div>
        <p className="text-[10px] text-muted-foreground truncate">{asset.description}</p>
        <div className="flex items-center gap-2 mt-1">
          <span className="text-[9px] text-muted-foreground/50">{asset.author}</span>
          <span className="text-border/30">·</span>
          {asset.fileFormats.slice(0, 3).map(fmt => (
            <Badge key={fmt} variant="outline" className="text-[7px] px-1.5 py-0">{fmt}</Badge>
          ))}
          {asset.fileSize && <span className="text-[9px] text-muted-foreground/50">{asset.fileSize}</span>}
        </div>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        {asset.downloadUrl && (
          <Button
            size="sm"
            variant="ghost"
            className="h-7 w-7 p-0 rounded-lg"
            onClick={() => window.open(asset.downloadUrl, '_blank')}
            title="Abrir no navegador"
          >
            <ExternalLink className="h-3.5 w-3.5" />
          </Button>
        )}
        <Button
          size="sm"
          className="h-7 px-3 text-[10px] rounded-lg font-semibold"
          onClick={() => onImport(asset)}
        >
          <Download className="h-3 w-3 mr-1" />
          Import
        </Button>
      </div>
    </div>
  );
}

function SiteModelControl({ model }: { model: SiteModel }) {
  const updateSiteModel = useSceneStore(s => s.updateSiteModel);
  const removeSiteModel = useSceneStore(s => s.removeSiteModel);

  return (
    <div className="flex items-center gap-2 rounded-lg border border-border/20 bg-surface-0/40 p-2">
      <div className="flex-1 min-w-0">
        <p className="text-[10px] font-semibold text-foreground truncate">{model.name}</p>
        <div className="flex items-center gap-3 mt-1.5">
          <div className="flex items-center gap-1 flex-1">
            <Move className="h-2.5 w-2.5 text-muted-foreground/50 shrink-0" />
            {(['X', 'Y', 'Z'] as const).map((axis, i) => (
              <input
                key={axis}
                type="number"
                value={model.position[i]}
                onChange={e => {
                  const pos = [...model.position] as [number, number, number];
                  pos[i] = Number(e.target.value) || 0;
                  updateSiteModel(model.id, { position: pos });
                }}
                className="w-12 h-5 text-[8px] text-center bg-surface-0 border border-border/20 rounded text-foreground"
                title={axis}
              />
            ))}
          </div>
          <div className="flex items-center gap-1">
            <RotateCw className="h-2.5 w-2.5 text-muted-foreground/50 shrink-0" />
            <input
              type="number"
              value={model.rotation[1]}
              onChange={e => updateSiteModel(model.id, { rotation: [0, Number(e.target.value) || 0, 0] })}
              className="w-10 h-5 text-[8px] text-center bg-surface-0 border border-border/20 rounded text-foreground"
              title="Rotation Y°"
            />
          </div>
          <div className="flex items-center gap-1">
            <Maximize2 className="h-2.5 w-2.5 text-muted-foreground/50 shrink-0" />
            <Slider
              value={[model.scale]}
              min={0.01}
              max={10}
              step={0.01}
              onValueChange={([v]) => updateSiteModel(model.id, { scale: v })}
              className="w-16"
            />
            <span className="text-[8px] text-muted-foreground/60 w-6 text-right">{model.scale.toFixed(1)}×</span>
          </div>
        </div>
      </div>
      <div className="flex flex-col gap-1 shrink-0">
        <Button
          size="sm"
          variant="ghost"
          className="h-5 w-5 p-0 rounded"
          onClick={() => updateSiteModel(model.id, { visible: !model.visible })}
          title={model.visible ? 'Ocultar' : 'Mostrar'}
        >
          {model.visible ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3 text-muted-foreground/40" />}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-5 w-5 p-0 rounded text-destructive hover:text-destructive"
          onClick={() => removeSiteModel(model.id)}
          title="Remover"
        >
          <Trash2 className="h-3 w-3" />
        </Button>
      </div>
    </div>
  );
}
