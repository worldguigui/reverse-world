// Defaults for the six Thames scenes. Boat positions are book coordinates.
export const londonShots = {
  ev_jurk20bt: {boat:-1.94,pan:-1,zoom:.96},
  ev_jurkirrd: {boat:-1.34,pan:-.51,zoom:1.035},
  ev_66rblaz: {boat:-0.49,pan:.12,zoom:1.01},
  ev_66r7gbz: {boat:0.42,pan:.69,zoom:1.04},
  ev_66raee9: {boat:1.02,pan:1,zoom:.98,weather:'storm'},
  ev_4ofg1m8w: {boat:1.48,pan:.12,zoom:.93,weather:'reverse'},
};

export const defaultLayers = ['远景','中景','近景'].map((name,cut)=>({
  id:'cut'+cut, name, cut, x:0, y:0, scale:1, angle:0, hidden:false
}));

export function shotFor(event) {
  const defaults = event.site?.id === 'london' ? londonShots[event.id] : null;
  return {...defaults, ...event.scenery?.shots?.[event.id]};
}

export function poseFor(layer, shot) {
  return {...layer, ...shot.frames?.[layer.id]};
}

// Only embedded bitmap assets may be referenced by imported scenes.
export function normalizeScenery(raw = {}) {
  const record = value => Object.entries(value && typeof value === 'object' ? value : {});
  const assets = Object.fromEntries(record(raw?.assets).filter(([,a]) =>
    typeof a?.src === 'string' && /^data:image\/(png|jpeg|webp);base64,/i.test(a.src)
  ).map(([id,a])=>[id,{name:String(a.name || id),src:a.src}]));
  const ref = id => typeof id === 'string' && Object.hasOwn(assets,id) ? id : '';
  const num = (v,min,max,fallback) => Number.isFinite(v) ? Math.max(min,Math.min(max,v)) : fallback;
  const pose = v => ({
    x:num(v.x,-8,8,0), y:num(v.y,-5,5,0), scale:num(v.scale,.05,4,1),
    angle:num(v.angle,-180,180,0), hidden:v.hidden===true
  });
  const sites = {};
  for (const [key,site] of record(raw?.sites)) {
    if (!site || Object.hasOwn(Object.prototype,key)) continue;
    const ids = new Set();
    const layers = [];
    for (const layer of Array.isArray(site.layers) ? site.layers : defaultLayers) {
      if (typeof layer?.id !== 'string' || ids.has(layer.id)) continue;
      const asset = ref(layer.asset);
      if (!asset && ![0,1,2].includes(layer.cut)) continue;
      ids.add(layer.id);
      layers.push({id:layer.id,name:String(layer.name || layer.id),...pose(layer),
        ...(asset ? {asset} : {cut:layer.cut})});
    }
    const shots = Object.fromEntries(record(site.shots).filter(([,v])=>v).map(([id,v])=>{
      const frames = Object.fromEntries(record(v.frames).filter(([k,f])=>ids.has(k)&&f)
        .map(([k,f])=>[k,pose(f)]));
      return [id,{
        ...(Number.isFinite(v.boat) && {boat:num(v.boat,-3,3)}),
        ...(Number.isFinite(v.pan) && {pan:num(v.pan,-4,4)}),
        ...(Number.isFinite(v.zoom) && {zoom:num(v.zoom,.4,2.5)}),
        ...(Number.isFinite(v.duration) && {duration:num(v.duration,0,6000)}),
        ...(['','storm','reverse'].includes(v.weather) && {weather:v.weather}),
        illustration:ref(v.illustration), frames
      }];
    }));
    sites[key]={background:ref(site.background),illustration:ref(site.illustration),layers,shots};
  }
  return {assets,sites};
}
