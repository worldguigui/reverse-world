import { normalizeProject } from '../core/project.js';
import { normalizeScenery } from '../core/scenery.js';

// A static publication is the extracted .world archive. Only same-origin,
// numbered package entries can be requested. No remote project is auto-saved.
export async function publishedBook(slug, request=fetch) {
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(slug)) throw Error('图志名称无效');
  const base='./books/'+slug+'/';
  async function json(path) {
    const response=await request(base+path);
    if (!response.ok) throw Error('无法读取图志 '+path);
    return response.json();
  }
  const manifest=await json('manifest.json');
  if (manifest.format!=='atlas-world'||manifest.version!==1) throw Error('不支持的图志版本');
  const doc=await json('world.json');
  const media=manifest.media.map(({path,type},index)=>{
    if (!/^(image\/(png|jpeg|webp|gif)|audio\/(mpeg|wav|ogg|mp4|flac|webm))$/.test(type)
        || path!=='assets/'+index+'.'+type.split('/')[1]) throw Error('图志素材路径无效');
    return {url:base+path,type};
  });
  const refs=new Map();
  for (const [id,asset] of Object.entries(doc.scenery.assets)) {
    if (!Number.isInteger(asset.src?.$media)) continue;
    const {url,type}=media[asset.src.$media];
    refs.set(id,url);
    asset.src='data:'+type+';base64,';
  }
  const source=JSON.parse(JSON.stringify(doc),(_,value)=>
    Number.isInteger(value?.$media) ? media[value.$media].url : value);
  const project=normalizeProject(source);
  const assets=project.scenery.assets;
  project.scenery.sites={};
  for (const [id,url] of refs) if (assets[id]) assets[id].src=url;
  const pending=new Map();
  const paths=new Map(manifest.sites.map(({key,path})=>{
    if (!/^scenes\/\d+\.json$/.test(path)) throw Error('图志场景路径无效');
    return [key,path];
  }));
  function loadSite(id) {
    if (!paths.has(id)) return null;
    if (!pending.has(id)) pending.set(id,json(paths.get(id)).then(site=>{
      const config=normalizeScenery({assets:doc.scenery.assets,sites:{[id]:site}});
      project.scenery.sites[id]=config.sites[id];
      paths.delete(id);
    }).finally(()=>pending.delete(id)));
    return pending.get(id);
  }
  return {project,loadSite};
}
