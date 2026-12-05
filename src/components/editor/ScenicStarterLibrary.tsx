import { Box, ExternalLink, Plus, Search } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { SCENIC_STARTER_ASSETS, SCENIC_SOURCES, makeScenicGltf, filterScenicAssets, type ScenicAsset } from '@/data/scenicStarterAssets';
import { useSceneStore } from '@/store/useSceneStore';
import { toast } from 'sonner';

export default function ScenicStarterLibrary() {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const categories = [...new Set(SCENIC_STARTER_ASSETS.map(a => a.category))];
  const visible = filterScenicAssets(query, category);
  const insert = (asset: ScenicAsset) => {
    try {
      const blob = new Blob([JSON.stringify(makeScenicGltf(asset))], {type:'model/gltf+json'});
      const url = URL.createObjectURL(blob);
      useSceneStore.getState().addSiteModel({
        id: 'scenic-' + crypto.randomUUID(), name: asset.name, url,
        position:[0,0,0],rotation:[0,0,0],scale:1,visible:true,source:'FXK Scenic Starter',
      });
      toast.info('Modelo ilustrativo adicionado à cena; carregamento 3D ainda não confirmado.');
    } catch { toast.error('Não foi possível preparar o modelo cenográfico.'); }
  };
  return <div className="space-y-4">
    <div><h3 className="text-sm font-semibold">Coleção cenográfica inicial</h3><p className="text-xs text-muted-foreground">Modelos originais leves para visualização artística. Geometria ilustrativa, sem especificação técnica. Disponíveis sem download externo; inserção na sessão atual.</p></div>
    <div className="flex flex-wrap gap-2 items-center">
      <label className="flex items-center gap-2 flex-1 min-w-[160px] border border-border rounded-md px-2">
        <Search className="h-4 w-4 text-muted-foreground" />
        <input type="search" aria-label="Buscar modelos cenográficos" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Buscar modelos…" className="h-9 bg-transparent w-full text-xs outline-none" />
      </label>
      <select aria-label="Categoria cenográfica" value={category} onChange={e=>setCategory(e.target.value)} className="h-9 bg-card border border-border rounded-md px-2 text-xs">
        <option value="all">Todas as categorias</option>
        {categories.map(c=><option key={c} value={c}>{c}</option>)}
      </select>
      <span role="status" className="text-xs text-muted-foreground">{visible.length} de {SCENIC_STARTER_ASSETS.length}</span>
    </div>
    {visible.length === 0 && <div className="border border-border rounded-md p-4 text-center text-xs text-muted-foreground">Nenhum modelo encontrado. <Button size="sm" variant="ghost" onClick={()=>{setQuery('');setCategory('all');}}>Limpar filtros</Button></div>}
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
      {visible.map(asset=><div key={asset.id} className="flex items-center gap-2 border border-border rounded-md p-3">
        <Box className="w-6 h-6 text-muted-foreground shrink-0" />
        <div className="flex-1 min-w-0"><p className="text-xs font-medium">{asset.name}</p><p className="text-[10px] text-muted-foreground">{asset.category} · glTF local</p></div>
        <Button size="sm" variant="outline" onClick={()=>insert(asset)} aria-label={`Adicionar ${asset.name}`}><Plus className="w-4 h-4" /></Button>
      </div>)}
    </div>
    <h3 className="text-sm font-semibold">Fontes externas selecionadas</h3>
    <p className="text-xs text-muted-foreground">Links para pesquisa e download manual. Arquivos externos ainda não incluídos nem validados; confira a licença de cada modelo.</p>
    <div className="space-y-2">{SCENIC_SOURCES.map(source=><a key={source.url} href={source.url} target="_blank" rel="noopener noreferrer" className="block border border-border rounded-md p-3 hover:bg-muted/30">
      <div className="flex items-center gap-2"><span className="text-xs font-medium flex-1">{source.name}</span><ExternalLink className="w-3.5 h-3.5" /></div>
      <p className="text-[10px] text-muted-foreground">{source.provider} · {source.license}</p><p className="text-xs mt-1 text-muted-foreground">{source.description}</p>
    </a>)}</div>
  </div>;
}
