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

export function references(p,world,id) {
  const uses=[];
  const add=(value,label)=>{if(value===id) uses.push(label);};
  for (const e of p.events) add(e.image,'事件 · '+e.title);
  for (const c of p.characters) add(c.image,'人物 · '+c.name);
  for (const l of p.places) {
    add(l.image,'地点 · '+l.name);
    for (const era of l.eras??[]) add(era.image,l.name+' · '+era.year);
  }
  for (const [key,label] of Object.entries({room:'背景',table:'桌面',portrait:'人物',deck:'唱片机',music:'音乐'}))
    add(world.main[key],'主场景 · '+label);
  const events=new Map(p.events.map(e=>[e.id,e.title]));
  for (const [key,site] of Object.entries(world.sites)) {
    const name=p.places.find(l=>'place:'+l.id===key)?.name??key;
    add(site.background,name+' · 背景');
    add(site.illustration,name+' · 地点插图');
    for (const l of site.layers) add(l.asset,name+' · 图层 · '+l.name);
    for (const [event,s] of Object.entries(site.shots)) {
      const title=name+' · '+(events.get(event)??event);
      add(s.illustration,title+' · 插图');
      add(s.sound,title+' · 音效');
    }
  }
  return uses;
}
