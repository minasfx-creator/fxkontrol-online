import { Box, ExternalLink, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SCENIC_STARTER_ASSETS, SCENIC_SOURCES, makeScenicGltf, type ScenicAsset } from '@/data/scenicStarterAssets';
import { useSceneStore } from '@/store/useSceneStore';
import { toast } from 'sonner';

export default function ScenicStarterLibrary() {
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
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
      {SCENIC_STARTER_ASSETS.map(asset=><div key={asset.id} className="flex items-center gap-2 border border-border rounded-md p-3">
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
