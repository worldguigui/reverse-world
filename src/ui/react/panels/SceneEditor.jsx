import {LibraryButton} from './Library.jsx';
import { IllustrationMaker } from './IllustrationMaker.jsx';
import { RoomEditor } from './RoomEditor.jsx';
import { PaperMaker } from './PaperMaker.jsx';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { sceneChoices, sceneFields, sceneRoute, sceneWindow, sites as atlasSites } from '../../../atlas/catalog.js';
import { plates, loadPlate, plateIndex } from '../../../atlas/city.js';
import { SceneRain, scenePan, stage, useSceneSound } from '../../../atlas/Stage.jsx';
import { defaultLayers, poseFor, shotFor, resolvedShot } from '../../../core/scenery.js';
import { uid } from '../../../core/project.js';
import './sceneEditor.css';

function BuiltinArt({site,save}) {
  const [id,select]=useState(plates[plateIndex(site.plate??site.id)]);
  const [image,setImage]=useState(null);
  const title=key=>atlasSites.find(s=>s.id===key)?.name??'通用档案';
  useEffect(()=>{
    let active=true;
    loadPlate(id).then(canvas=>{
      if(active) setImage(canvas.toDataURL());
    }).catch(()=>{if(active) setImage('');});
    return ()=>{active=false;};
  },[id]);
  const item={name:title(id)+' · 内置插画',src:image,atlasCell:true};
  return <>
    <label>内置插画<select aria-label="内置插画" value={id}
      onChange={e=>{setImage(null);select(e.target.value);}}>
      {plates.map(key=><option key={key} value={key}>{title(key)}</option>)}
    </select></label>
    {image ? <img src={image} style={{width:'100%'}} alt={item.name}/> :
      <small>{image===null?'正在加载…':'无法读取内置插画'}</small>}
    <button disabled={!image} onClick={()=>save(item)}>存入素材库</button>
    <button disabled={!image} onClick={()=>save(item,'background')}>存入并设为背景</button>
  </>;
}

function Slider({label, value, min, max, step=.01, set}) {
  return <label className="scene-slider">{label}
    <input type="range" aria-label={label} {...{min,max,step,value}}
      onChange={e=>set(e.target.valueAsNumber)}/>
    <output>{Number(value.toFixed(2))}</output>
  </label>;
}

function Preview({event, events, pan, pose, move, pick, volume}) {
  useSceneSound(event.assets[shotFor(event).sound]?.src,event.id,volume);
  const host = useRef(null), api = useRef(null), drag = useRef(null);
  const [status,setStatus] = useState('');
  useEffect(()=>{
    try { api.current = stage(host.current,setStatus,null,true); }
    catch { setStatus('无法打开 3D 预览'); }
    return ()=>api.current?.destroy();
  },[]);
  useEffect(()=>{
    api.current?.update(event.site.id,event,[],event.layoutOnly?[]:sceneWindow(events,event),pan,sceneRoute(events,event));
  },[event,events,pan]);
  return <div className="scene-preview">
    <div className="viewport" ref={host}>
      <SceneRain weather={shotFor(event).weather}/>
      {pose && <div className="scene-drag"
        onPointerDown={e=>{
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = {x:e.clientX,y:e.clientY,pose,scale:api.current?.dragScale() || 1};
        }}
        onPointerUp={e=>{
          const d=drag.current;
          if (d && Math.hypot(e.clientX-d.x,e.clientY-d.y)<3) {
            const id=api.current?.pick(e.clientX,e.clientY);
            if (id) pick(id);
          }
          drag.current=null;
        }}
        onPointerMove={e=>{
          const d = drag.current;
          if (!d || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
          const limit = (v,n)=>Math.max(-n,Math.min(n,Math.round(v*100)/100));
          move({x:limit(d.pose.x+(e.clientX-d.x)/d.scale,8),
            y:limit(d.pose.y-(e.clientY-d.y)/d.scale,5)});
        }}/>}
    </div>
    <p>{status || (pose ? '单击选取 · 拖动移动当前层 · 滚轮缩放预览' : '拖动画面旋转预览 · 滚轮缩放')}</p>
  </div>;
}

import {readAsset} from './media.js';

export default function SceneEditor({project,initial,initialSite,apply,close}) {
  const dialog = useRef(null);
  useEffect(()=>{
    const el = dialog.current;
    el.showModal();
    return ()=>el.close();
  },[]);
  const [world,replace] = useState(project.scenery);
  const history=useRef({past:[],future:[]});
  function setWorld(next) {
    const h=history.current;
    if (!h.grouped) {
      h.past.push(world);
      if (h.past.length>60) h.past.shift();
      h.grouped=h.active;
    }
    h.future=[];
    replace(next);
  }
  function undo(from,to) {
    if (!from.length) return;
    to.push(world);
    notify('');
    replace(from.pop());
  }
  const {past,future}=history.current;
  const all=useMemo(()=>sceneChoices({...project,scenery:world}),[project,world.assets]);
  const [selected,choose]=useState(()=>all.find(e=>e.site.id===initialSite) ??
    all.find(e=>e.id===(initial??'ev_jurk20bt')) ?? all[0]);
  const select=id=>choose(all.find(e=>e.id===id));
  const [layerId,pick] = useState('cut0');
  const [room,setRoom]=useState(false);
  const [playing,play] = useState(false);
  const [asset,setAsset] = useState('');
  const [drag,setDrag] = useState(true);
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(false);
  const [showArt,setShowArt]=useState(false);
  const sites = new Map(all.map(e=>[e.site.id,e.site.name]));
  const siteId = selected?.site.id;
  const local = useMemo(()=>all.filter(e=>e.site.id===siteId).map(e=>({
    ...e, ...sceneFields(world,e.site,e.id,e.sceneImage)
  })),[all,world,siteId]);
  const event = local.find(e=>e.id===selected?.id) ?? local[0];
  const route = event && !event.layoutOnly ? sceneRoute(local,event) : [];
  const step = route.indexOf(event);
  const config = event?.scenery ?? {layers:defaultLayers,shots:{}};
  const {layers,shots} = config;
  const layer = layers.find(l=>l.id===layerId) ?? layers[0];
  const index = layers.indexOf(layer);
  const take = event && resolvedShot(event,route);
  const shot = shots[event?.id] ?? {};
  const keyed = !!shot.frames?.[layer?.id];
  const pose = layer && poseFor(layer,take ?? {});
  const interpolated = !keyed && !!take?.frames?.[layer?.id];
  const pan = event && scenePan(route,event);

  useEffect(()=>{
    if (!playing) return;
    if (!route[step+1]) { play(false); return; }
    const timer=setTimeout(()=>select(route[step+1].id),Math.max(900,take.duration??760,...Object.values(take.frames).map(f=>f.ms??0))+250);
    return ()=>clearTimeout(timer);
  },[playing,step,local]);
  function changeLayer(values) {
    patch({layers:layers.map(l=>l===layer?{...l,...values}:l)});
  }
  function removeLayer() {
    const rest=Object.fromEntries(Object.entries(shots).map(([id,s])=>{
      const frames={...s.frames};
      delete frames[layer.id];
      return [id,{...s,frames}];
    }));
    patch({layers:layers.filter(l=>l!==layer),shots:rest});
  }
  function duplicate() {
    const id=uid('layer');
    const item={...pose,id,name:layer.name+' 副本',x:Math.min(8,pose.x+.25),
      z:Math.min(3,(pose.z??-1.06+Math.min(index,2)*.86)+.02),locked:false};
    patch({layers:[...layers,item]});
    pick(id);
  }
  function patch(values) {
    setWorld({...world,sites:{...world.sites,[siteId]:{...config,...values}}});
  }
  function camera(values) {
    if (event.layoutOnly) return;
    patch({shots:{...shots,[event.id]:{...shot,...values}}});
  }
  function keyframe(value) {
    const frames = {...shot.frames};
    if (value) {
      const {x,y,z,scale,angle,hidden,tilt,turn,tint,opacity,ms} = value;
      frames[layer.id] = {x,y,z,scale,angle,hidden,tilt:tilt??0,turn:turn??0,tint:tint??"#ffffff",opacity:opacity??1,ms};
    } else delete frames[layer.id];
    camera({frames});
  }
  function transform(values) {
    if (layer.locked) return;
    if (keyed || interpolated) keyframe({...pose,...values});
    else patch({layers:layers.map(l=>l===layer ? {...l,...values} : l)});
  }
  function reorder(offset) {
    const next = layers.slice();
    const other = layers[index+offset];
    if (other.locked) return;
    const depth = i=>layers[i].z ?? -1.06+Math.min(i,2)*.86;
    const moved = {...layer,z:depth(index+offset)};
    next[index+offset] = {...other,z:depth(index)};
    next.splice(index,1);
    next.splice(index+offset,0,moved);
    const reordered=Object.fromEntries(Object.entries(shots).map(([id,shot])=>{
      const frames={...shot.frames};
      const a=frames[layer.id],b=frames[other.id];
      if (a) frames[layer.id]={...a,z:b?.z??depth(index+offset)};
      if (b) frames[other.id]={...b,z:a?.z??depth(index)};
      return [id,{...shot,frames}];
    }));
    patch({layers:next,shots:reordered});
  }
  const sources=useMemo(()=>[...project.events,...project.characters,...project.places,
    ...project.places.flatMap(p=>(p.eras??[]).map(era=>({...era,name:p.name+' '+era.year})))]
    .filter(v=>world.assets[v.image]),[project,world.assets]);
  const [feedback,notify]=useState('');
  function newLayer(asset,name,x=0) {
    const item={...defaultLayers[0],cut:undefined,z:Math.min(2.8,(layers.at(-1)?.z??.66)+.06),
      x,asset,id:uid('layer'),name};
    pick(item.id);
    return {layers:[...layers,item]};
  }
  function saveArt(item,target='asset') {
    item={category:target==='layer'?'场景物件':'场景插画',...item};
    const found=Object.keys(world.assets).find(k=>world.assets[k].src===item.src);
    const key=found||uid('art');
    const name=found?world.assets[key].name:item.name;
    const assets=found?world.assets:{...world.assets,[key]:item};
    let changes;
    if (target==='background') changes={background:key};
    if (target==='event') changes={shots:{...shots,[event.id]:{...shot,illustration:key,labels:false}}};
    if (target==='layer') changes=newLayer(key,name,-1.9);
    const sites=changes?{...world.sites,[siteId]:{...config,...changes}}:world.sites;
    if (target==='asset' && !found) {
      // Preserve any edits made while the browser decoded an upload.
      replace(current=>({...current,assets:{...current.assets,[key]:item}}));
      history.current.future=[];
    } else if (changes) setWorld({...world,assets,sites});
    setAsset(key);
    notify(({background:'已设为地点背景',event:'已设为事件插图',layer:'已添加剪纸'})[target]
      ?? (found?'已选中已有素材':'已存入素材库'));
  }
  async function upload(file) {
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      const item=await readAsset(file);
      if (item.audio) throw Error('请选择图片');
      saveArt(item);
    } catch (e) { setError(e.message || '图片读取失败'); }
    finally { setBusy(false); }
  }
  function art(label,value,set,empty,audio=false) {
    return <><label>{label}<select aria-label={label} value={value || ''} onChange={e=>set(e.target.value)}>
      <option value="">{empty}</option>
      {Object.entries(world.assets).filter(([,a])=>!!a.audio===audio).map(([key,a])=><option key={key} value={key}>{a.name}</option>)}
    </select></label><LibraryButton label={"从素材库选择"+label} world={world} onChange={setWorld} audio={audio} onPick={set}/></>;
  }
  return createPortal(<dialog className="scene-editor" ref={dialog} onCancel={close}
    onPointerDownCapture={()=>{history.current.active=true;history.current.grouped=false;}}
    onPointerUpCapture={()=>{history.current.active=false;history.current.grouped=false;}}
    aria-label="二级地图场景"  onKeyDown={e=>e.stopPropagation()}>
    <header><strong>二级地图场景</strong>
      <button onClick={()=>{setRoom(!room);play(false);}}>{room?'地点场景':'主场景'}</button>
      <button disabled={busy || !past.length} onClick={()=>undo(past,future)}>撤销</button>
      <button disabled={busy || !future.length} onClick={()=>undo(future,past)}>重做</button>
      <button onClick={close}>取消</button>
      <button className="apply" disabled={busy} onClick={()=>apply(world)}>应用到世界</button>
    </header>
    {room && error && <p role="alert">{error}</p>}
    {room ? <main><RoomEditor world={world} change={setWorld} upload={upload}/></main> : !event ? <p>请先在世界概览里新建地点，或为事件指定坐标。</p> : <main>
      <section className="scene-work" data-layout-only={!!event.layoutOnly}>
        <Preview volume={world.main.volume} events={local} {...{event,pan,pick}} pose={drag && pose} move={transform}/>
        <div className="scene-tracks">
          <table><tbody>{(event.layoutOnly ? layers : [null,...layers]).map(l=><tr key={l?.id??'camera'}>
            <th><button aria-pressed={l ? layer===l : playing} onClick={()=>{
              if (l) pick(l.id);
              else { if (!playing && !route[step+1]) select(route[0].id); play(!playing); }
            }}>{l ? (l.locked?'🔒 ':'')+l.name : playing?'Ⅱ 暂停':'▶ 连播'}</button></th>
            {route.map((e,i)=><td key={e.id}>
              <button aria-label={e.title} aria-current={e===event?'step':undefined}
                onClick={()=>{play(false);select(e.id);if(l)pick(l.id);}}>
                {l ? shots[e.id]?.frames?.[l.id]?'◆':'·' : i+1}
              </button>
            </td>)}
          </tr>)}</tbody></table>
        </div>
      </section>
      <aside>
        <label>地点<select aria-label="地点" value={siteId} onChange={e=>{
          play(false); notify('');
          choose(all.find(item=>item.site.id===e.target.value));
          pick('cut0');
        }}>{Array.from(sites,([key,name])=><option key={key} value={key}>{name}</option>)}</select></label>
        <IllustrationMaker key={siteId} name={event.site.name} layoutOnly={event.layoutOnly} save={saveArt}/>
        {feedback && world.assets[asset] && <small role="status">{feedback} · {world.assets[asset].name}</small>}
        {event.layoutOnly ? <p>可先布置地点。关联事件后即可设置镜头和关键帧。</p> : <>
        <label>事件<select aria-label="事件" value={event.id} onChange={e=>select(e.target.value)}>
          {local.map(e=><option key={e.id} value={e.id}>{e.title} · {e.date}</option>)}
        </select></label>
        <div>
          <button disabled={step<=0} onClick={()=>select(route[step-1].id)}>上一镜</button>
          <button disabled={step<0 || step>=route.length-1} onClick={()=>select(route[step+1].id)}>下一镜</button>
          　{step+1} / {route.length}
        </div>
        <h3>事件镜头</h3>
        <small>这里的插图显示在绘本剪报。事件表单中的配图保留在档案正文。</small>
        <Slider label="平移" min={-4} max={4} value={pan} set={pan=>camera({pan})}/>
        <Slider label="缩放" min={.4} max={2.5} value={take.zoom??1} set={zoom=>camera({zoom})}/>
        <Slider label="时长 ms" min={0} max={6000} step={20} value={take.duration??760} set={duration=>camera({duration})}/>
        <label>缓动<select value={take.ease??'smooth'} onChange={e=>camera({ease:e.target.value})}>
          <option value="smooth">平滑</option><option value="linear">线性</option>
          <option value="in">加速</option><option value="out">减速</option>
        </select></label>
        <Slider label="俯仰" min={-.35} max={.9} value={take.pitch??0} set={pitch=>camera({pitch})}/>
        <Slider label="偏航" min={-1.5} max={1.5} value={take.yaw??0} set={yaw=>camera({yaw})}/>
        <Slider label="灯光" min={0} max={3} value={take.light??1} set={light=>camera({light})}/>
        <label>剪报<select aria-label="剪报" value={take.labels?'labels':'full'}
          onChange={e=>camera({labels:e.target.value==='labels'})}>
          <option value="labels">只显示标题</option><option value="full">显示插图</option>
        </select></label>
        <label>天气<select aria-label="天气" value={take.weather||''} onChange={e=>camera({weather:e.target.value})}>
          <option value="">无</option><option value="storm">暴雨</option><option value="reverse">逆流暴雨</option>
        </select></label>
        {art('进入音效',shot.sound,sound=>camera({sound}),'无 · 在主场景上传音频',true)}
        </>}
        <h3>世界素材库</h3>
        <small>上传或点选图片，展开「制作剪纸」调整轮廓、描边和颗粒。</small>
        <input aria-label="上传素材" type="file" disabled={busy} accept="image/png,image/jpeg,image/webp,image/svg+xml"
          onChange={e=>{upload(e.target.files[0]); e.target.value='';}}/>
        {error && <p role="alert">{error}</p>}
        {sources.length>0 && <label>已有配图<select value="" onChange={e=>{
          const row=sources[+e.target.value];
          if (row) setAsset(row.image);
        }}><option disabled value="">从事件、人物、地点选取</option>
          {sources.map((row,i)=><option key={i} value={i}>{row.name||row.title}</option>)}
        </select></label>}
        <div className="scene-gallery">{Object.entries(world.assets).filter(([,a])=>!a.audio).map(([id,item])=>
          <button key={id} aria-label={item.name} aria-pressed={asset===id} onClick={()=>{setAsset(id);notify('');}}>
            <img alt={item.name} src={item.src} loading="lazy"/>
          </button>)}</div>
        {world.assets[asset] && <>
          <a href={world.assets[asset].src} download={world.assets[asset].name}>下载所选素材</a>
          <PaperMaker key={asset} asset={asset} item={world.assets[asset]} save={saveArt}/>
        </>}
        {art('地点背景',config.background,background=>patch({background}),'内置分层背景')}
        <details onToggle={e=>setShowArt(e.currentTarget.open)}>
          <summary>浏览内置城市插画</summary>
          {showArt && <BuiltinArt key={siteId} site={event.site} save={saveArt}/>}
        </details>
        {art('地点插图',config.illustration,illustration=>patch({illustration}),'沿用原插图')}
        {take.labels && <small>当前剪报只显示标题。将剪报改为「显示插图」可查看地点插图。</small>}
        {!event.layoutOnly && art('事件插图',shot.illustration,illustration=>camera({illustration,labels:false}),'沿用地点')}
        <h3>剪纸图层 · 从远到近</h3>
        <label>借用布局<select value="" onChange={e=>{
          const source=world.sites[e.target.value];
          if (!source) return;
          const first=Object.values(source.shots)[0]??{};
          const copies=source.layers.filter(l=>l.asset).map(l=>({
            ...poseFor(l,first),id:uid('layer'),locked:false
          }));
          patch({layers:[...layers,...copies]});
          if (copies.length) pick(copies[0].id);
        }}>
          <option value="" disabled>追加其他地点的剪纸</option>
          {Array.from(sites,([key,name])=>key!==siteId && world.sites[key]?.layers.some(l=>l.asset) &&
            <option key={key} value={key}>{name}</option>)}
        </select></label>
        {art('新图层',asset,setAsset,'选择素材')}
        <button disabled={!world.assets[asset]}
          onClick={()=>patch(newLayer(asset,world.assets[asset].name))}>＋ 添加剪纸</button>
        <label>当前层<select aria-label="当前层" value={layer?.id} onChange={e=>pick(e.target.value)}>
          {layers.map((l,i)=><option key={l.id} value={l.id}>{i+1} · {l.name}{poseFor(l,take).hidden?'（隐藏）':''}</option>)}
        </select></label>
        {layer && <>
          <button onClick={()=>changeLayer({locked:!layer.locked})}>{layer.locked?'解锁':'锁定'}</button>
          <button onClick={duplicate}>复制</button>
          <fieldset disabled={layer.locked}>
          {layer.asset && art('替换图片',layer.asset,asset=>asset && changeLayer({asset}),'选择素材')}
          <label>名称<input value={layer.name} onChange={e=>changeLayer({name:e.target.value})}/></label>
          <div>
            <button disabled={!index || layers[index-1]?.locked} onClick={()=>reorder(-1)}>后移</button>
            <button disabled={index===layers.length-1 || layers[index+1]?.locked} onClick={()=>reorder(1)}>前移</button>
            {(layer.asset || layers.filter(l=>l.cut===layer.cut).length>1) && <button onClick={removeLayer}>移除</button>}
          </div>
          {!event.layoutOnly && <>
          <label><input type="checkbox" checked={keyed} onChange={()=>keyframe(keyed?null:pose)}/>本事件关键帧</label>
          {keyed && <Slider label="本层 ms" min={0} max={6000} step={20}
            value={pose.ms??take.duration??760} set={ms=>transform({ms})}/>}
          <label><input type="checkbox" checked={!!layer.interpolate}
            onChange={()=>changeLayer({interpolate:!layer.interpolate})}/>自动补间空白事件</label>
          <small>{interpolated?'当前为补间姿态，修改将记录本事件关键帧':keyed?'仅修改当前事件，取消勾选即删除关键帧':'修改地点默认值，已有关键帧的事件保持不变'}</small>
          </>}
          <label><input type="checkbox" checked={drag} onChange={()=>setDrag(!drag)}/>拖动图层</label>
          <label><input type="checkbox" checked={!pose.hidden} onChange={()=>transform({hidden:!pose.hidden})}/>显示图层</label>
          <Slider label="水平" min={-8} max={8} value={pose.x} set={x=>transform({x})}/>
          <Slider label="垂直" min={-5} max={5} value={pose.y} set={y=>transform({y})}/>
          <Slider label="深度" min={-3} max={3} value={pose.z??-1.06+Math.min(index,2)*.86} set={z=>transform({z})}/>
          <Slider label="尺寸" min={.05} max={4} value={pose.scale} set={scale=>transform({scale})}/>
          <Slider label="旋转 °" min={-180} max={180} step={1} value={pose.angle} set={angle=>transform({angle})}/>
          <Slider label="倾斜 °" min={-180} max={180} step={1} value={pose.tilt??0} set={tilt=>transform({tilt})}/>
          <Slider label="转向 °" min={-180} max={180} step={1} value={pose.turn??0} set={turn=>transform({turn})}/>
          <Slider label="不透明度" min={0} max={1} value={pose.opacity??1} set={opacity=>transform({opacity})}/>
          <label>着色<input type="color" value={pose.tint??'#ffffff'} onChange={e=>transform({tint:e.target.value})}/></label>
          </fieldset>
        </>}
      </aside>
    </main>}
  </dialog>,document.body);
}
