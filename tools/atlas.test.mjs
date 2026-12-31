import { importProjectFile } from '../src/core/storage.js';
import { defaultLayers, poseFor, shotFor } from '../src/core/scenery.js';

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { normalizeProject } from '../src/core/project.js';
import { catalogue, chapterTitle, sceneWindow, siteChapters, sliceBy, selectEvent, siteFor } from '../src/atlas/catalog.js';
import { decodeRelief, onSphere } from '../src/atlas/globe.js';
import { plateIndex } from '../src/atlas/city.js';
import { ruler, timestamp, timelineRange, timelineWindow, calendarLabels } from '../src/atlas/ruler.js';

import {readDefaultWorld} from '../src/core/defaultWorld.js';
const data = await readDefaultWorld(JSON.parse(readFileSync('public/data/sample-world.json')),async path=>readFileSync('public/'+path));
const events = catalogue(data);
const prologue = { field: 'groups', id: data.groups[0].id };

test('全局索引与筛选使用同一批事件，序章能跨越两个城市', () => {
  assert.equal(events.length, data.events.length);
  const selected = sliceBy(events, prologue);
  assert.equal(selected.length, data.groups[0].eventIds.length);
  assert.equal(selected[0].site.id, 'london');
  assert.equal(selected.at(-1).site.id, 'chicago');
  assert.ok(sliceBy(events, { field: 'cast', id: selected[0].cast[0].id }).includes(selected[0]));
  assert.equal(siteFor({ lat: null, lng: 0 }), null);
  assert.equal(siteFor({ lat: 0, lng: 0 }).lat, 0);
});

test('全球阅读不自动展开，区域阅读直接跨城，无坐标事件回到全球并保留筛选', () => {
  const city = events.find((e) => e.site?.id === 'chicago');
  const global = selectEvent({ region: false, filter: prologue }, city);
  assert.equal(global.region, false);
  const next = selectEvent({ ...global, region: true }, city);
  assert.deepEqual(next, { id: city.id, region: true, filter: prologue });
  const other = selectEvent(next, { id: 'unlocated', site: null });
  assert.equal(other.region, false);
  assert.equal(other.filter, prologue);
});

test('刻度按实际时间分布，兼容同日、同一时刻、未标日期与公元前', () => {
  const dates = ['2007-06-03T12:00', '2007-06-03T12:10', '2007-06-03T12:40'].map((from) => ({ from }));
  assert.deepEqual(ruler(dates), [0, 0.25, 1]);
  assert.deepEqual(ruler([dates[0], dates[0]]), [0, 1]);
  assert.deepEqual(ruler([{ from: null }]), [0]);
  assert.ok(timestamp({ from: '-0030' }) < timestamp({ from: '0020' }));
  const x = ruler(events);
  assert.ok(calendarLabels(timestamp({from:'2000'}), timestamp({from:'2006'}) - timestamp({from:'2000'}), 720).some((label) => label.name === '2004'));
  assert.ok(x.every((v, i) => v >= 0 && v <= 1 && (!i || v >= x[i - 1])));
});

test('地球仪支持静态文件及 HTTP 自动解压，几何索引和球面投影有效', () => {
  const bytes = readFileSync('public/atlas/relief.gz');
  for (const payload of [bytes, gunzipSync(bytes)]) {
    const mesh = decodeRelief(payload);
    const vertices = mesh.getAttribute('position');
    assert.ok(mesh.index.array.every((i) => i < vertices.count));
    mesh.computeBoundingSphere();
    assert.ok(mesh.boundingSphere.radius > 1 && mesh.boundingSphere.radius < 1.1);
    mesh.dispose();
  }
  assert.ok(onSphere(45, 180).distanceTo(onSphere(45, -180)) < 1e-7);
});

test('自定义地点使用独立的档案剪报', () => {
  assert.equal(plateIndex('custom'), 11);
  assert.equal(plateIndex('london'), 0);
  assert.equal(plateIndex('chicago'), 1);
});

import { classify } from '../src/atlas/coast.js';
import { pack565 } from '../src/core/raster.js';

test('重绘海陆响应高度、颜色和透明洞，不改写原始栅格', () => {
  const blue = pack565(46, 122, 160),
    sand = pack565(210, 180, 110);
  const grid = {
    w: 5,
    h: 1,
    height: Float32Array.of(-0.3, 0.4, 4 / 65535, -4 / 65535, 0.8),
    color: Uint16Array.of(sand, blue, blue, sand, sand),
    mask: Uint8Array.of(255, 255, 255, 255, 0),
  };
  const before = structuredClone(grid);
  assert.deepEqual([...classify(grid)], [1, 2, 1, 2, 0]);
  assert.deepEqual(grid, before);
  grid.height[0] = 0.5;
  grid.height[1] = -0.4;
  grid.color[2] = sand;
  assert.deepEqual([...classify(grid)], [2, 1, 2, 2, 0]);
});

test('海平面附近的中性格参考相邻海岸，经度接缝可跨越且不穿透透明洞', () => {
  const grid = {
    w: 5,
    h: 1,
    height: Float32Array.of(0, 0, 0, 0, 1),
    color: new Uint16Array(5),
    mask: Uint8Array.of(255, 0, 255, 0, 255),
  };
  assert.deepEqual([...classify(grid)], [2, 0, 1, 0, 2]);
});

test('独白优先选取最近七句之外的录音，所有触发池都有可用音频', async () => {
  const { pickMemory } = await import('../src/atlas/memories.js');
  const seen = new Set();
  for (const topic of ['idle', 'archive', 'globe', 'timeline', 'hat', 'face', 'coat', 'record']) {
    const recent = [];
    const count = { idle: 12, archive: 4, globe: 5, timeline: 4, hat: 3, face: 4, coat: 3, record: 1 }[topic];
    for (let i = 0; i < count; i++) {
      const { clip, text } = pickMemory(topic, recent);
      assert.ok(!recent.includes(clip));
      assert.ok(text.length >= 10);
      assert.ok(readFileSync('public/atlas/voice/' + clip + '.m4a').length > 1000);
      seen.add(clip);
      recent.push(clip);
    }
  }
  assert.equal(seen.size, 18);
  assert.equal(pickMemory('record', ['music']), null);
});

test('所有内置地点各有一张独立剪报', () => {
  const ids = new Set(events.map(e => e.site.id));
  assert.equal(ids.size, 11);
  assert.deepEqual(new Set([...ids].map(plateIndex)), new Set(Array.from({length:11}, (_,i) => i)));
  for (const i of [0, 1]) {
    const png = readFileSync('public/atlas/folio-' + i + '.png');
    assert.ok(png.readUInt32BE(16) >= 1200 && png.readUInt32BE(20) >= 1200);
  }
});

test('地点目录按项目顺序收录多重归属，去重并保留无编号标题', () => {
  const groups = [{id: 'a'}, {id: 'b'}, {id: 'c'}];
  const shared = {site: {id:'london'}, groups: [groups[1], groups[0]]};
  const other = {site: {id:'paris'}, groups};
  const pages = siteChapters([other, shared, shared], groups, 'london');
  assert.deepEqual(pages.map(p => p.group.id), ['a','b']);
  assert.ok(pages.every(p => p.start === shared));
  assert.equal(chapterTitle('第十一章 行于漫漫长路上'), '行于漫漫长路上');
  assert.equal(chapterTitle('第 2 章：夜色温柔'), '夜色温柔');
  assert.equal(chapterTitle('序章'), '序章');
});

test('时间轴以当前事件为中心，边缘不越界，缩放到秒时保留时间差', () => {
  const list = ['2001', '2007-06-03T12:00:00', '2007-06-03T12:00:01', '2010'].map(from => ({from}));
  const range = timelineRange(list);
  const level = range.levels.length - 1;
  const view = timelineWindow(range, level, 1);
  assert.equal(view.length, 10000);
  assert.ok(Math.abs(view.points[1] - .5) < 1e-7);
  assert.ok(Math.abs(view.points[2] - .6) < 1e-7);
  assert.equal(timelineWindow(range, level, 0).points[0], 0);
  assert.equal(timelineWindow(range, level, 3).points[3], 1);
  assert.ok(calendarLabels(view.start, view.length, 1200).some(t => t.name === '12:00:01'));
  assert.equal(timelineRange([list[0], list[0]]).levels.length, 1);
  assert.equal(timelineRange([{from:null}]).levels.length, 1);
});

test('同坐标事件可逐个查看，场景窗口不跨章节或地点', () => {
  const selected = sliceBy(events, prologue);
  const first = sceneWindow(events, selected[0], prologue.id);
  assert.deepEqual(first.map(e => e.id), selected.slice(0,3).map(e => e.id));
  assert.equal(new Set(first.map(e => e.lat)).size, 1);
  const chicago = selected.at(-1);
  assert.deepEqual(sceneWindow(events, chicago, prologue.id).map(e => e.id), [chicago.id]);
  assert.deepEqual(sceneWindow([first[1]], first[1], prologue.id), [first[1]]);
});

import {replacePlaces} from '../src/core/places.js';
import {addItem,updateItem,createProject} from '../src/core/project.js';
test('地点继承、手动定位、年代配图和项目往返',()=>{
 const p=createProject();
 const root={id:'a',name:'伦敦',lat:51.5,lng:-.12};
 const child={id:'b',name:'船',parentId:'a',eras:[{year:1960,image:'1960'},{year:1980,image:'1980'}]};
 replacePlaces(p,[root,child]);
 const ev=addItem(p,'event',{placeId:'b',followPlace:true,from:'1966'});
 assert.equal(ev.lat,51.5);
 replacePlaces(p,[{...root,lat:52},child]);
 assert.equal(ev.lat,52);
 updateItem(p,'event',ev.id,{lat:53});
 replacePlaces(p,[root,child]);
 assert.equal(ev.lat,53);
 const saved=normalizeProject(JSON.parse(JSON.stringify(p)));
 const [item]=catalogue(saved);
 assert.equal(item.image,'1960');
 assert.equal(item.location,'伦敦 / 船');
 assert.equal(item.site.lat,53);
 assert.throws(()=>replacePlaces(p,[child]));
 assert.throws(()=>replacePlaces(p,[{...root,parentId:'b'},child]));
 assert.throws(()=>replacePlaces(p,[]));
 assert.equal(p.places.length,2);
});
test('无坐标的独立空间可读，不冒用地理位置',()=>{
 const p=createProject();
 replacePlaces(p,[{id:'box',name:'箱内'}]);
 addItem(p,'event',{placeId:'box',followPlace:true});
 const [e]=catalogue(normalizeProject(p));
 assert.equal(e.site.lat,null);
 assert.equal(e.site.name,'箱内');
});

test('场景随世界文件往返，素材跨地点复用，关键帧按事件隔离', async () => {
  const src = 'data:image/png;base64,AAAA';
  const shot = {pan:.75,zoom:1.24,duration:1800,boat:.3,weather:'reverse',
    frames:{cut0:{x:2,y:.6,angle:15,scale:1.1,hidden:true}}};
  const scenery = {assets:{art:{name:'剪纸',src}},sites:{
    london:{background:'art',layers:defaultLayers,shots:{ev_jurk20bt:shot}},
    chicago:{illustration:'art'}
  }};
  const file = new File([JSON.stringify({...data,scenery})],'test.world.json');
  const result = await importProjectFile(file);
  const rows = catalogue(result);
  const first = rows.find(e=>e.id==='ev_jurk20bt');
  const second = rows.find(e=>e.id==='ev_jurkirrd');
  const other = rows.find(e=>e.site?.id==='chicago');
  assert.equal(first.assets[first.scenery.background].src,other.sceneImage);
  assert.equal(other.sceneImage,src);
  assert.equal(shotFor(first).frames.original_boat.x,.3);
  assert.equal(poseFor(first.scenery.layers[0],shotFor(first)).x,2);
  assert.equal(poseFor(second.scenery.layers[0],shotFor(second)).x,0);
  assert.equal(shotFor(second).frames.original_boat.x,-1.34);
  assert.deepEqual(rows.map(e=>e.site),events.map(e=>e.site));
  assert.deepEqual(result.scenery,normalizeProject(result).scenery);
});

import { resolvedShot } from '../src/core/scenery.js';
test('船、河、电话亭、路灯独立，删除不复活，跨事件补间不写回存档',()=>{
  const project=normalizeProject(data);
  const site=project.scenery.sites.london;
  const boat=site.layers.find(l=>l.asset==='print_boat');
  assert.ok(boat);
  site.layers=site.layers.filter(l=>l.asset!=='print_lamp');
  assert.ok(normalizeProject(project).scenery.sites.london.layers.every(l=>l.asset!=='print_lamp'));
  const route=['ev_jurk20bt','ev_jurkirrd','ev_66rblaz'].map(id=>({id,scenery:site}));
  delete site.shots[route[1].id].frames[boat.id];
  boat.interpolate=true;
  assert.ok(Math.abs(resolvedShot(route[1],route).frames[boat.id].x+1.215)<.0001);
  assert.equal(site.shots[route[1].id].frames[boat.id],undefined);
});

import { packWorld } from '../src/core/worldPackage.js';
import { unzipSync, strFromU8 } from 'fflate';
test('世界包内嵌剪纸，跨地点和事件图片去重，损坏包拒绝导入',async()=>{
  const world=normalizeProject(data);
  const src='data:image/png;base64,AQID';
  world.events[0].image=src;
  world.scenery.assets.picture={name:'素材',src};
  world.scenery.sites.london.background='picture';
  const bytes=await packWorld(world,path=>readFileSync('public/'+path));
  const files=unzipSync(bytes);
  const refs=JSON.parse(strFromU8(files['world.json']));
  assert.deepEqual(refs.events[0].image,refs.scenery.assets.picture.src);
  const loaded=await importProjectFile(new File([bytes],'测试.world'));
  assert.equal(loaded.events[0].image,'picture');
  assert.deepEqual(loaded.scenery.sites,world.scenery.sites);
  assert.ok(loaded.scenery.assets.print_boat.src.startsWith('data:image/png;base64,'));
  await assert.rejects(importProjectFile(new File([bytes.slice(0,100)],'损坏.world')));
});

test('主场景图片、唱片和事件音效区分媒体类型，外链无效',()=>{
  const settings=structuredClone(data);
  const {assets,main,sites}=settings.scenery;
  assets.chime={name:'音效',src:'data:audio/wav;base64,AQID'};
  assets.external={name:'外部文件',src:'https://invalid.example/test'};
  Object.assign(main,{music:'chime',portrait:'chime',table:'external',actor:false,volume:2});
  sites.london.shots.ev_jurk20bt.sound='chime';
  const out=normalizeProject(settings).scenery;
  assert.equal(out.main.music,'chime');
  assert.equal(out.main.portrait,'');
  assert.equal(out.main.table,'');
  assert.equal(out.main.volume,1);
  assert.equal(out.main.actor,false);
  assert.equal(out.sites.london.shots.ev_jurk20bt.sound,'chime');
});

test('30 个事件与人物、地点、年代共享一张图',async()=>{
  const {collectImages}=await import('../src/core/assets.js');
  const image='data:image/png;base64,AAAA';
  const p={scenery:{assets:{}},events:Array.from({length:30},()=>({image})),characters:[{image}],places:[{image,eras:[{image}]}]};
  let n=0;
  collectImages(p,()=>String(++n));
  assert.equal(n,1);
  assert.equal(JSON.stringify(p).split(image).length,2);
  assert.ok([...p.events,...p.characters,...p.places,...p.places[0].eras].every(v=>v.image==='1'));
});

test('引用位置包含年代、主场景、图层与每个事件镜头',async()=>{
  const {references}=await import('../src/core/assets.js');
  const p={events:[{id:'event',title:'下雨',image:'a'}],characters:[{name:'甲',image:'a'}],
    places:[{id:'city',name:'松湾',image:'a',eras:[{year:1999,image:'a'}]}]};
  const world={main:{portrait:'a',music:'b'},sites:{'place:city':{
    background:'a',illustration:'a',layers:[{asset:'a',name:'树'}],
    shots:{event:{illustration:'a',sound:'b'}}}}};
  assert.equal(references(p,world,'a').length,9);
  assert.deepEqual(references(p,world,'b'),['主场景 · 音乐','松湾 · 下雨 · 音效']);
  assert.deepEqual(references(p,world,'c'),[]);
});

test('网站默认包分离媒体、忽略地形，两端按同一 ID 读取新人物配图',async()=>{
  const {packDefaultWorld}=await import('../src/core/worldPackage.js');
  const p=structuredClone(data);
  const id=p.characters.find(c=>c.image).image;
  const portrait=p.scenery.assets[id];
  portrait.src='data:image/png;base64,AQID';
  portrait.tags=['新版'];
  p.rasterMaps=[{id:'map',dataUrl:'data:image/png;base64,AAAB'}];
  p.baseRasterId='map';
  p.scenery.assets.music={audio:true,name:'唱片',src:'data:audio/mpeg;base64,BAUG'};
  p.scenery.main.music='music';
  const files=unzipSync(await packDefaultWorld(p));
  const json=strFromU8(files['data/sample-world.json']);
  assert.ok(!json.includes(';base64,'));
  const reader=await readDefaultWorld(JSON.parse(json));
  assert.equal(reader.baseRasterId,null);
  assert.deepEqual(reader.rasterMaps,[]);
  assert.equal(p.baseRasterId,'map');
  assert.ok(reader.scenery.assets[id].src.startsWith('./world-assets/characters/'));
  assert.ok(reader.scenery.assets.music.src.startsWith('./world-assets/audio/'));
  const editor=await readDefaultWorld(JSON.parse(json),async path=>files[path.slice(2)]);
  assert.deepEqual(editor.scenery.assets[id],portrait);
  assert.equal(editor.scenery.assets.music.src,p.scenery.assets.music.src);
  assert.deepEqual(editor.characters,p.characters);
  assert.equal(Object.keys(files).length,Object.keys(editor.scenery.assets).length+1);
});
