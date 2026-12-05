import { describe, it, expect } from 'vitest';
import { inspectScenicFile, isScenicFormat } from '../scenicFileValidation';
describe('scenic file admission', () => {
  it('accepts only glTF formats', () => {
    expect(isScenicFormat('GLB')).toBe(true);
    expect(isScenicFormat('.gltf')).toBe(true);
    expect(isScenicFormat('fbx')).toBe(false);
  });
  it('rejects empty and malformed JSON', async () => {
    expect(await inspectScenicFile(new Blob([]),'glb')).not.toBeNull();
    expect(await inspectScenicFile(new Blob(['not json']),'gltf')).not.toBeNull();
  });
  it('accepts self-contained glTF header and rejects external references', async () => {
    const model = {asset:{version:'2.0'},buffers:[{uri:'data:application/octet-stream;base64,AA=='}]};
    expect(await inspectScenicFile(new Blob([JSON.stringify(model)]),'gltf')).toBeNull();
    expect(await inspectScenicFile(new Blob([JSON.stringify({...model,images:[{uri:'texture.png'}]})]),'gltf')).not.toBeNull();
  });
  it('reads glTF through FileReader when modern Blob APIs are absent', async () => {
    const blob = new Blob([JSON.stringify({asset:{version:'2.0'}})]);
    Object.defineProperty(blob, 'text', {value:undefined});
    expect(await inspectScenicFile(blob, 'gltf')).toBeNull();
  });
  it('checks GLB magic, declared length and JSON chunk type', async () => {
    const bytes=new ArrayBuffer(24), view=new DataView(bytes);
    [0x46546c67,2,24,4,0x4e4f534a].forEach((v,i)=>view.setUint32(i*4,v,true));
    expect(await inspectScenicFile(new Blob([bytes]),'glb')).toBeNull();
    view.setUint32(8,25,true);
    expect(await inspectScenicFile(new Blob([bytes]),'glb')).not.toBeNull();
  });
});
