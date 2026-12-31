export const categories=['地图','场景插画','场景物件','人物素材','材质','音频','事件原图'];
export function categoryOf(a) {
  return a.audio?'音频':categories.includes(a.category)&&a.category!=='音频'?a.category:
    a.src.startsWith('./atlas/prints/')?'场景物件':'场景插画';
}

export function collectImages(p,uid) {
  if (!p.scenery) return;
  let assets=p.scenery.assets, index;
  function collect(row,category,name) {
    const src=row.image;
    if (!src?.startsWith('data:image/')) return;
    index??=new Map(Object.entries(assets).map(([key,a])=>[a.src,key]));
    if (!index.has(src)) {
      const id=uid('art');
      if (assets===p.scenery.assets) assets={...assets};
      assets[id]={name,src,category};
      index.set(src,id);
    }
    row.image=index.get(src);
  }
  for (const e of p.events) collect(e,'事件原图',e.title);
  for (const c of p.characters) collect(c,'人物素材',c.name);
  for (const l of p.places) {
    collect(l,'场景插画',l.name);
    for (const era of l.eras??[]) collect(era,'场景插画',l.name+' '+era.year);
  }
  if (assets!==p.scenery.assets) p.scenery={...p.scenery,assets};
}
