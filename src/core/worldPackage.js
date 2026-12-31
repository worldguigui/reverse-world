import { zipSync, unzipSync, strToU8, strFromU8 } from 'fflate';
import { normalizeProject } from './project.js';
import {categoryOf} from './assets.js';
import {defaultIndex} from './defaultWorld.js';
import { library } from './prints.js';

const limit=256*1024*1024;
const typePattern=/^(?:image\/(?:png|jpeg|webp|gif)|audio\/(?:mpeg|wav|ogg|mp4|flac|webm))$/;
const encode=value=>strToU8(JSON.stringify(value));

export function decodeBytes(text) {
  return Uint8Array.from(atob(text),c=>c.charCodeAt(0));
}

export function dataSource(type,bytes) {
  let text='';
  for(let i=0;i<bytes.length;i+=24576)
    text+=btoa(String.fromCharCode(...bytes.subarray(i,i+24576)));
  return 'data:'+type+';base64,'+text;
}

// Store references as typed records so even user text resembling a path round-trips.
export async function packWorld(project, load=async src=>{
  const response=await fetch(src);
  if (!response.ok) throw Error('内置素材读取失败 '+src);
  return new Uint8Array(await response.arrayBuffer());
}) {
  const files=Object.create(null), refs=new Map();
  const manifest={format:'atlas-world',version:1,sites:[],media:[]};
  let size=0;
  function media(type,bytes) {
    size+=bytes.length;
    if (size>limit) throw Error('资源包展开后超过 256 MB');
    const index=manifest.media.length;
    const path='assets/'+index+'.'+type.split('/')[1];
    files[path]=[bytes,{level:0}];
    manifest.media.push({path,type});
    return {$media:index};
  }
  function split(key,value) {
    if (typeof value!=='string' || !value.startsWith('data:')) return value;
    if (refs.has(value)) return refs.get(value);
    const match=/^data:([^;]+);base64,/.exec(value);
    if (!match || !typePattern.test(match[1])) return value;
    const ref=media(match[1],decodeBytes(value.slice(match[0].length)));
    refs.set(value,ref);
    return ref;
  }
  const doc=JSON.parse(JSON.stringify(project,split));
  for (const [id,item] of Object.entries(library)) {
    const asset=doc.scenery.assets[id];
    if (asset?.src===item.src) {
      asset.category??='场景物件';
      asset.src=media('image/png',await load(item.src));
    }
  }
  for (const [key,site] of Object.entries(doc.scenery.sites)) {
    const path='scenes/'+manifest.sites.length+'.json';
    manifest.sites.push({key,path});
    files[path]=encode(site);
  }
  delete doc.scenery.sites;
  files['world.json']=encode(doc);
  files['manifest.json']=encode(manifest);
  for (const file of Object.values(files)) if (!Array.isArray(file)) size+=file.length;
  if (size>limit) throw Error('资源包展开后超过 256 MB');
  return zipSync(files,{level:4});
}

const directories={'地图':'maps','场景插画':'illustrations','场景物件':'objects',
  '人物素材':'characters','材质':'materials','音频':'audio','事件原图':'events'};

// Keep filenames independent of user-provided names and asset IDs. A changed
// portrait gets a new URL even when its asset ID stays the same.
export async function packDefaultWorld(project,load=async path=>{
  const res=await fetch(path);
  if (!res.ok) throw Error('内置素材读取失败 · '+path);
  return new Uint8Array(await res.arrayBuffer());
}) {
  const files=Object.create(null), paths=new Map();
  const doc=structuredClone({...project,rasterMaps:[],baseRasterId:null});
  let size=0;
  for (const [id,a] of Object.entries(doc.scenery.assets)) {
    const category=categoryOf(a);
    a.category=category;
    if (!paths.has(a.src)) {
      const match=/^data:([^;]+);base64,/.exec(a.src);
      const builtin=library[id]?.src===a.src;
      if (!builtin && !typePattern.test(match?.[1])) throw Error('不支持的素材 · '+a.name);
      const bytes=builtin?await load(a.src):decodeBytes(a.src.slice(match[0].length));
      // Insecure HTTP development hosts may lack SubtleCrypto.
      const token=crypto.subtle?new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)):crypto.getRandomValues(new Uint8Array(16));
      const hash=Array.from(token.slice(0,16),v=>v.toString(16).padStart(2,'0')).join('');
      const path='world-assets/'+directories[category]+'/'+hash+'.'+(builtin?'png':match[1].split('/')[1]);
      if (!files[path]) size+=bytes.length;
      if (size>limit) throw Error('默认资源包展开后超过 256 MB');
      files[path]=[bytes,{level:0}];
      paths.set(a.src,'./'+path);
    }
    a.src=paths.get(a.src);
  }
  files[defaultIndex]=strToU8(JSON.stringify(doc,null,2)+'\n');
  if (size+files[defaultIndex].length>limit) throw Error('默认资源包展开后超过 256 MB');
  return zipSync(files,{level:4});
}

export function unpackWorld(bytes) {
  let total=0;
  const names=new Set();
  const files=unzipSync(bytes,{filter(entry){
    if (!/^(manifest\.json|world\.json|scenes\/\d+\.json|assets\/\d+\.[a-z0-9]+)$/.test(entry.name)
        || names.has(entry.name)) throw Error('资源包文件名无效或重复');
    names.add(entry.name);
    total+=entry.originalSize;
    if (total>limit || names.size>10000) throw Error('资源包过大');
    return true;
  }});
  function get(path) {
    if (!Object.hasOwn(files,path)) throw Error('资源包缺少 '+path);
    return files[path];
  }
  const manifest=JSON.parse(strFromU8(get('manifest.json')));
  if (manifest.format!=='atlas-world'||manifest.version!==1) throw Error('不支持的世界资源包版本');
  const sources=manifest.media.map(({path,type})=>{
    if (!typePattern.test(type)) throw Error('不支持的媒体格式');
    return dataSource(type,get(path));
  });
  const read=path=>JSON.parse(strFromU8(get(path)),(_,v)=>{
    if (v && typeof v==='object' && Object.hasOwn(v,'$media')) {
      if (!Number.isInteger(v.$media) || !sources[v.$media]) throw Error('资源引用无效');
      return sources[v.$media];
    }
    return v;
  });
  const world=read('world.json');
  world.scenery.sites=Object.fromEntries(manifest.sites.map(({key,path})=>[key,read(path)]));
  return normalizeProject(world);
}
