import {normalizeProject} from './project.js';

export const defaultIndex='data/sample-world.json';

// Only the website's own index may refer to external files. User project
// imports still go through the self-contained project format.
export async function readDefaultWorld(doc,readBytes) {
  const paths=new Map();
  const loaded=new Map();
  const assets=doc.scenery?.assets??{};
  await Promise.all(Object.entries(assets).map(async ([id,a])=>{
    if (!a.src.startsWith('./world-assets/')) return;
    const match=/^\.\/world-assets\/[a-z]+\/[a-f0-9]+\.(png|jpeg|webp|gif|mpeg|wav|ogg|mp4|flac|webm)$/.exec(a.src);
    if (!match) throw Error('默认素材路径无效 · '+id);
    const ext=match[1];
    const type=(['png','jpeg','webp','gif'].includes(ext)?'image/':'audio/')+ext;
    if (readBytes) {
      if (!loaded.has(a.src)) loaded.set(a.src,readBytes(a.src).then(async bytes=>{
        const {dataSource}=await import('./worldPackage.js');
        return dataSource(type,bytes);
      }));
      a.src=await loaded.get(a.src);
    } else {
      paths.set(id,a.src);
      a.src='data:'+type+';base64,';
    }
  }));
  const project=normalizeProject(doc);
  for (const [id,path] of paths) project.scenery.assets[id].src=path;
  return project;
}

export async function loadDefaultWorld(edit=false) {
  const res=await fetch('./'+defaultIndex,{cache:'no-cache'});
  if (!res.ok) throw Error('示例数据读取失败（HTTP '+res.status+'）');
  return readDefaultWorld(await res.json(),edit?async path=>{
    const response=await fetch(path);
    if (!response.ok || response.headers.get('content-type')?.includes('text/html'))
      throw Error('默认素材读取失败 · '+path);
    return new Uint8Array(await response.arrayBuffer());
  }:null);
}
