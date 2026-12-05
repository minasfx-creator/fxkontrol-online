import { describe,it,expect } from 'vitest';
import { SCENIC_STARTER_ASSETS, SCENIC_SOURCES, makeScenicGltf } from '../scenicStarterAssets';
describe('scenic visual starter assets',()=>{
  it('has six unique originals',()=>expect(new Set(SCENIC_STARTER_ASSETS.map(a=>a.id)).size).toBe(6));
  for(const asset of SCENIC_STARTER_ASSETS){
    it(asset.id+' has a self-contained glTF and valid node references',()=>{
      const gltf=makeScenicGltf(asset);
      expect(gltf.asset.version).toBe('2.0');
      expect(atob(gltf.buffers[0].uri.split(',')[1]).length).toBe(gltf.buffers[0].byteLength);
      expect(gltf.nodes.length).toBeGreaterThan(0);
      expect(gltf.nodes.every(node=>node.mesh>=0&&node.mesh<gltf.meshes.length&&node.scale.every(n=>Number.isFinite(n)&&n>0))).toBe(true);
      expect(gltf.bufferViews.every(v=>v.byteOffset+v.byteLength<=gltf.buffers[0].byteLength)).toBe(true);
    });
  }
  it('keeps external references separate from bundled models',()=>expect(SCENIC_SOURCES.every(s=>s.url.startsWith('https://')&&s.license.length>0)).toBe(true));
});
