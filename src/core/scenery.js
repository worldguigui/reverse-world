import { library } from './prints.js';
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

// Upgrade old six-shot files once. Deleted objects must stay deleted on reload.
export function migrateScenes(project) {
  const world = project.scenery;
  if (world.sites.london?.version === 2 || !project.events.some(e=>Object.hasOwn(londonShots,e.id))) return;
  const site = world.sites.london ?? {layers:defaultLayers.map(l=>({...l})),shots:{}};
  site.version = 2;
  for (const [kind,x,z] of [['river',0,.96],['boat',-1.94,1.16],['phone',2.85,1.38],['lamp',2.30,1.39]]) {
    const asset = 'print_'+kind;
    const id = 'original_'+kind;
    site.layers.push({id,asset,name:library[asset].name,x,y:.17,z,scale:1,angle:0,hidden:true});
    for (const [key,defaults] of Object.entries(londonShots)) {
      const shot = site.shots[key] ??= {};
      shot.frames ??= {};
      shot.frames[id] = {x:kind==='boat' ? shot.boat ?? defaults.boat : x,y:.17,z,scale:1,angle:0,hidden:false};
    }
  }
  for (const [id,{boat,...defaults}] of Object.entries(londonShots)) {
    const shot = site.shots[id];
    delete shot.boat;
    site.shots[id] = {labels:true,...defaults,...shot};
  }
  world.sites.london = normalizeScenery({...world,sites:{london:site}}).sites.london;
}

export function shotFor(event) {
  return event.scenery?.shots?.[event.id] ?? {};
}

export function poseFor(layer, shot) {
  return {...layer, ...shot.frames?.[layer.id]};
}

// Only embedded bitmap assets may be referenced by imported scenes.
export function normalizeScenery(raw = {}) {
  const record = value => Object.entries(value && typeof value === 'object' ? value : {});
  const assets = {...library,...Object.fromEntries(record(raw?.assets).filter(([id,a]) =>
    typeof a?.src === 'string' && (library[id]?.src===a.src || /^data:(?:image\/(?:png|jpeg|gif|webp)|audio\/(?:mpeg|mp4|wav|ogg|flac|webm));base64,/i.test(a.src))
  ).map(([id,a])=>{
    const item={...library[id],name:String(a.name||id),src:a.src};
    if (a.atlasCell===true) item.atlasCell=true;
    if (a.category) item.category=String(a.category);
    else if (library[id] && a.src.startsWith('data:')) item.category='场景物件';
    if (Array.isArray(a.tags)) item.tags=a.tags.map(String);
    if (a.src.startsWith('data:audio/')) item.audio=true;
    return [id,item];
  }))};
  const ref = (id,audio=false) => typeof id === 'string' && Object.hasOwn(assets,id) && !!assets[id].audio===audio ? id : '';
  const num = (v,min,max,fallback) => Number.isFinite(v) ? Math.max(min,Math.min(max,v)) : fallback;
  const pose = v => ({
    x:num(v.x,-8,8,0), y:num(v.y,-5,5,0), scale:num(v.scale,.05,4,1),
    ...(Number.isFinite(v.z) && {z:num(v.z,-3,3)}),
    tilt:num(v.tilt,-180,180,0), turn:num(v.turn,-180,180,0),
    opacity:num(v.opacity,0,1,1), tint:/^#[a-f0-9]{6}$/i.test(v.tint)?v.tint:'#ffffff',
    ...(Number.isFinite(v.ms) && {ms:num(v.ms,0,6000)}),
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
      layers.push({id:layer.id,locked:!!layer.locked,interpolate:!!layer.interpolate,name:String(layer.name || layer.id),...pose(layer),
        ...(asset ? {asset} : {cut:layer.cut})});
    }
    const shots = Object.fromEntries(record(site.shots).filter(([,v])=>v).map(([id,v])=>{
      const frames = Object.fromEntries(record(v.frames).filter(([k,f])=>ids.has(k)&&f)
        .map(([k,f])=>[k,pose(f)]));
      return [id,{
        ...(['linear','smooth','in','out'].includes(v.ease) && {ease:v.ease}),
        ...(Number.isFinite(v.light) && {light:num(v.light,0,3)}),
        ...(Number.isFinite(v.pitch) && {pitch:num(v.pitch,-.35,.9)}),
        ...(Number.isFinite(v.yaw) && {yaw:num(v.yaw,-1.5,1.5)}),
        ...(typeof v.labels==="boolean" && {labels:v.labels}),
        ...(Number.isFinite(v.boat) && {boat:num(v.boat,-3,3)}),
        ...(Number.isFinite(v.pan) && {pan:num(v.pan,-4,4)}),
        ...(Number.isFinite(v.zoom) && {zoom:num(v.zoom,.4,2.5)}),
        ...(Number.isFinite(v.duration) && {duration:num(v.duration,0,6000)}),
        ...(['','storm','reverse'].includes(v.weather) && {weather:v.weather}),
        ...(ref(v.sound,true) && {sound:v.sound}),
        illustration:ref(v.illustration), frames
      }];
    }));
    sites[key]={version:site.version===2?2:1,background:ref(site.background),illustration:ref(site.illustration),layers,shots};
  }
  const v=raw?.main??{};
  const main={
    room:ref(v.room),table:ref(v.table),deck:ref(v.deck),portrait:ref(v.portrait),music:ref(v.music,true),
    line:typeof v.line==='string'?v.line:'',
    brightness:num(v.brightness,.3,2,1),volume:num(v.volume,0,1,.38),
    actorRight:num(v.actorRight,0,70,3),actorScale:num(v.actorScale,.3,2,1),
    playerLeft:num(v.playerLeft,0,70,7),playerScale:num(v.playerScale,.3,2,1),
    intro:v.intro!==false,rain:v.rain!==false,actor:v.actor!==false,player:v.player!==false,
  };
  return {assets,sites,main};
}

export function ease(t, mode) {
  t = Math.max(0,Math.min(1,t));
  if (mode==='linear') return t;
  if (mode==='in') return t*t;
  if (mode==='out') return 1-(1-t)**2;
  return t*t*(3-2*t);
}

// Fill only gaps bracketed by explicit frames in this chapter. Never write derived keys.
export function resolvedShot(event, route) {
  const shot = shotFor(event);
  const frames = {...shot.frames};
  const index = route.indexOf(event);
  for (const layer of event.scenery?.layers ?? []) {
    if (!layer.interpolate || frames[layer.id] || index<0) continue;
    const key = i=>shotFor(route[i]).frames?.[layer.id];
    let a=index-1,b=index+1;
    while (a>=0 && !key(a)) a--;
    while (b<route.length && !key(b)) b++;
    if (a<0 || b===route.length) continue;
    const left=key(a), right=key(b), t=(index-a)/(b-a);
    const result = {...left};
    for (const field of ['x','y','z','scale','angle','tilt','turn','opacity']) {
      if (Number.isFinite(left[field]) && Number.isFinite(right[field]))
        result[field] = left[field]+(right[field]-left[field])*t;
    }
    frames[layer.id] = result;
  }
  return {...shot,frames};
}
