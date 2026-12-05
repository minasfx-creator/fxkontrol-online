/** Original lightweight decorative models. Illustrative geometry only:
 * not CAD, engineering drawings, rigging specifications or equipment models.
 */
type Part = { translation: [number,number,number]; scale: [number,number,number]; material: number };
export type ScenicAsset = { id: string; name: string; category: string; parts: Part[] };
const part = (x:number,y:number,z:number,w:number,h:number,d:number,material=0):Part => ({ translation:[x,y,z], scale:[w,h,d], material });
export const SCENIC_STARTER_ASSETS: ScenicAsset[] = [
  { id:'presentation-platform',name:'Palco cenográfico simples',category:'Palcos',parts:[part(0,.25,0,5,.5,3),part(0,1.6,-1.35,5,2.2,.16,1),part(0,1.6,-1.23,4.5,1.7,.08,2)] },
  { id:'video-backdrop',name:'Painel cenográfico de LED',category:'Cenografia',parts:[part(0,1.6,0,3,2.8,.2),...Array.from({length:12},(_,i)=>part((i%4-1.5)*.7, .7+Math.floor(i/4)*.8,.13,.67,.77,.05,2))] },
  { id:'decorative-portal',name:'Portal decorativo',category:'Cenografia',parts:[part(-1.4,1.4,0,.35,2.8,.35,1),part(1.4,1.4,0,.35,2.8,.35,1),part(0,2.8,0,3.15,.35,.35,1),part(0,2.8,.2,2.5,.16,.08,2)] },
  { id:'backdrop-curtain',name:'Cortina de fundo',category:'Cenografia',parts:Array.from({length:15},(_,i)=>part((i-7)*.24,1.4,i%2*.08,.25,2.8,.14,3)) },
  { id:'display-podium',name:'Pódio de apresentação',category:'Palcos',parts:[part(0,.1,0,2.4,.2,1.6),part(0,.35,0,1.6,.3,1.2,1),part(0,.7,0,.9,.4,.8,3)] },
  { id:'decorative-totem',name:'Totem visual',category:'Cenografia',parts:[part(0,.12,0,.9,.24,.65),part(0,1.25,0,.55,2,.3,1),part(0,1.25,.17,.46,1.8,.05,2)] },
];
export const SCENIC_SOURCES = [
  { name:'Live Music Venue and Festival Stage', provider:'3DAssets.dev', license:'CC0 declarado pelo fornecedor', url:'https://3dassets.dev/packs/live-music-venue-and-festival-stage', description:'Coleção de modelos GLB para cenografia de eventos; 55 arquivos anunciados.' },
  { name:'Concert Stage',provider:'tevy',license:'CC0 declarado pelo fornecedor',url:'https://tevy.dev/models/concert-stage',description:'Modelo visual de palco com três níveis de detalhe.' },
  { name:'Materiais e ambientes',provider:'Poly Haven',license:'CC0 para assets',url:'https://polyhaven.com',description:'Texturas, materiais PBR e ambientes HDRI para acabamento.' },
  { name:'Validação de importação glTF',provider:'Khronos / GitHub',license:'Ver licença individual',url:'https://github.com/KhronosGroup/glTF-Sample-Assets',description:'Acervo de referência técnica para testar materiais e importação.' },
] as const;
// Shared indexed cube with per-face normals, embedded buffer: no external textures or network.
export function makeScenicGltf(asset: ScenicAsset) {
  const faces = [
    [[0,0,1],[-.5,-.5,.5],[.5,-.5,.5],[.5,.5,.5],[-.5,.5,.5]],
    [[0,0,-1],[.5,-.5,-.5],[-.5,-.5,-.5],[-.5,.5,-.5],[.5,.5,-.5]],
    [[1,0,0],[.5,-.5,.5],[.5,-.5,-.5],[.5,.5,-.5],[.5,.5,.5]],
    [[-1,0,0],[-.5,-.5,-.5],[-.5,-.5,.5],[-.5,.5,.5],[-.5,.5,-.5]],
    [[0,1,0],[-.5,.5,.5],[.5,.5,.5],[.5,.5,-.5],[-.5,.5,-.5]],
    [[0,-1,0],[-.5,-.5,-.5],[.5,-.5,-.5],[.5,-.5,.5],[-.5,-.5,.5]],
  ];
  const buffer = new ArrayBuffer(648);
  const view = new DataView(buffer);
  let p=0,n=288,idx=576;
  for (let f=0;f<faces.length;f++) {
    const [normal,...vertices]=faces[f];
    for(const vertex of vertices) {
      for(const v of vertex){view.setFloat32(p,v,true);p+=4;}
      for(const v of normal){view.setFloat32(n,v,true);n+=4;}
    }
    for(const i of [0,1,2,0,2,3]){view.setUint16(idx,f*4+i,true);idx+=2;}
  }
  const bytes=String.fromCharCode(...new Uint8Array(buffer));
  const colors=[[.07,.085,.1,1],[.23,.28,.34,1],[.055,.23,.32,1],[.24,.045,.07,1]];
  return {
    asset:{version:'2.0',generator:'FXK Scenic Starter'},
    scene:0,scenes:[{nodes:asset.parts.map((_,i)=>i)}],
    nodes:asset.parts.map(({material,...transform})=>({...transform,mesh:material})),
    meshes:colors.map((_,i)=>({primitives:[{attributes:{POSITION:0,NORMAL:1},indices:2,material:i}]})),
    materials:colors.map((color,i)=>({pbrMetallicRoughness:{baseColorFactor:color,metallicFactor:i===1?.55:.05,roughnessFactor:.65},...(i===2?{emissiveFactor:[.04,.17,.22]}:{})})),
    buffers:[{byteLength:648,uri:'data:application/octet-stream;base64,'+btoa(bytes)}],
    bufferViews:[{buffer:0,byteOffset:0,byteLength:288,target:34962},{buffer:0,byteOffset:288,byteLength:288,target:34962},{buffer:0,byteOffset:576,byteLength:72,target:34963}],
    accessors:[{bufferView:0,componentType:5126,count:24,type:'VEC3',min:[-.5,-.5,-.5],max:[.5,.5,.5]},{bufferView:1,componentType:5126,count:24,type:'VEC3'},{bufferView:2,componentType:5123,count:36,type:'SCALAR'}],
  };
}

/** Catalog search is restricted to the descriptive, decorative asset metadata. */
export function filterScenicAssets(query: string, category: string): ScenicAsset[] {
  const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const q = normalize(query);
  return SCENIC_STARTER_ASSETS.filter(asset => (category === 'all' || asset.category === category) &&
    normalize(asset.name + ' ' + asset.category).includes(q));
}
