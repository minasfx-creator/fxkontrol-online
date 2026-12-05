/** Basic file admission for decorative models; not a full glTF validator. */
export function isScenicFormat(format: string): boolean {
  return ['glb', 'gltf'].includes(format.toLowerCase().replace(/^\./, ''));
}
export async function inspectScenicFile(file: Blob, format: string): Promise<string | null> {
  if (!isScenicFormat(format)) return 'Selecione um modelo GLB ou glTF.';
  if (!file.size) return 'O arquivo está vazio.';
  const ext = format.toLowerCase().replace(/^\./, '');
  if (ext === 'glb') {
    if (file.size < 20) return 'Cabeçalho GLB incompleto.';
    const header = new DataView(await file.slice(0,20).arrayBuffer());
    if (header.getUint32(0,true)!==0x46546c67 || header.getUint32(4,true)!==2 || header.getUint32(8,true)!==file.size) return 'Arquivo GLB inválido ou versão incompatível.';
    if (header.getUint32(16,true)!==0x4e4f534a || header.getUint32(12,true)>file.size-20 || header.getUint32(12,true)===0) return 'Arquivo GLB sem bloco JSON válido.';
    return null;
  }
  try {
    const parsed = JSON.parse(await file.text());
    if (!parsed || parsed.asset?.version !== '2.0') return 'Selecione um arquivo glTF 2.0 válido.';
    const external = [...(Array.isArray(parsed.buffers) ? parsed.buffers : []), ...(Array.isArray(parsed.images) ? parsed.images : [])].some((resource: { uri?: string } | null) => typeof resource?.uri === 'string' && !resource.uri.startsWith('data:'));
    if (external) return 'Este glTF usa recursos externos. Exporte um GLB autocontido com as texturas incorporadas.';
    return null;
  } catch { return 'Não foi possível ler o JSON do glTF.'; }
}
