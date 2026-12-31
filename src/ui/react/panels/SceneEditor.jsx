import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { catalogue, sceneFields, sceneRoute, sceneWindow } from '../../../atlas/catalog.js';
import { SceneRain, scenePan, stage } from '../../../atlas/Stage.jsx';
import { defaultLayers, poseFor, shotFor } from '../../../core/scenery.js';
import { uid } from '../../../core/project.js';
import './sceneEditor.css';

function Slider({label, value, min, max, step=.01, set}) {
  return <label className="scene-slider">{label}
    <input type="range" aria-label={label} {...{min,max,step,value}}
      onChange={e=>set(e.target.valueAsNumber)}/>
    <output>{Number(value.toFixed(2))}</output>
  </label>;
}

function Preview({event, events, pan, pose, move}) {
  const host = useRef(null), api = useRef(null), drag = useRef(null);
  const [status,setStatus] = useState('');
  useEffect(()=>{
    try { api.current = stage(host.current,setStatus,null,false,true); }
    catch { setStatus('无法打开 3D 预览'); }
    return ()=>api.current?.destroy();
  },[]);
  useEffect(()=>{
    api.current?.update(event.site.id,event,[],sceneWindow(events,event),pan);
  },[event,events,pan]);
  return <div className="scene-preview">
    <div className="viewport" ref={host}>
      <SceneRain weather={shotFor(event).weather}/>
      {pose && <div className="scene-drag"
        onPointerDown={e=>{
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = {x:e.clientX,y:e.clientY,pose,scale:api.current.dragScale()};
        }}
        onPointerMove={e=>{
          const d = drag.current;
          if (!d || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
          const limit = (v,n)=>Math.max(-n,Math.min(n,Math.round(v*100)/100));
          move({x:limit(d.pose.x+(e.clientX-d.x)/d.scale,8),
            y:limit(d.pose.y-(e.clientY-d.y)/d.scale,5)});
        }}/>}
    </div>
    <p>{status || (pose ? '拖动画面移动所选图层 · 滚轮缩放预览' : '拖动画面旋转预览 · 滚轮缩放')}</p>
  </div>;
}

async function readAsset(file) {
  if (!['image/png','image/jpeg','image/webp'].includes(file.type)) throw Error('请选择 PNG、JPEG 或 WebP 图片');
  const src = await new Promise((resolve,reject)=>{
    const reader = new FileReader();
    reader.onload = ()=>resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
  const image = new Image();
  image.src = src;
  await image.decode();
  return {name:file.name,src};
}

export default function SceneEditor({project,initial,apply,close}) {
  const dialog = useRef(null);
  useEffect(()=>{
    const el = dialog.current;
    el.showModal();
    return ()=>el.close();
  },[]);
  const [world,setWorld] = useState(project.scenery);
  const [id,select] = useState(initial ?? 'ev_jurk20bt');
  const [layerId,pick] = useState('cut0');
  const [asset,setAsset] = useState('');
  const [drag,setDrag] = useState(true);
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(false);
  const all = useMemo(()=>catalogue({...project,scenery:null}).filter(e=>e.site?.scene),[project]);
  const sites = new Map(all.map(e=>[e.site.id,e.site.name]));
  const siteId = (all.find(e=>e.id===id) ?? all[0])?.site.id;
  const local = useMemo(()=>all.filter(e=>e.site.id===siteId).map(e=>({
    ...e, ...sceneFields(world,e.site,e.id,e.sceneImage)
  })),[all,world,siteId]);
  const event = local.find(e=>e.id===id) ?? local[0];
  const route = event ? sceneRoute(local,event) : [];
  const step = route.indexOf(event);
  const config = event?.scenery ?? {layers:defaultLayers,shots:{}};
  const {layers,shots} = config;
  const layer = layers.find(l=>l.id===layerId) ?? layers[0];
  const index = layers.indexOf(layer);
  const take = event && shotFor(event);
  const shot = shots[event?.id] ?? {};
  const keyed = !!shot.frames?.[layer?.id];
  const pose = layer && poseFor(layer,take ?? {});
  const pan = event && scenePan(route,event);

  function patch(values) {
    setWorld({...world,sites:{...world.sites,[siteId]:{...config,...values}}});
  }
  function camera(values) {
    patch({shots:{...shots,[event.id]:{...shot,...values}}});
  }
  function keyframe(value) {
    const frames = {...shot.frames};
    if (value) {
      const {x,y,z,scale,angle,hidden} = value;
      frames[layer.id] = {x,y,z,scale,angle,hidden};
    } else delete frames[layer.id];
    camera({frames});
  }
  function transform(values) {
    if (keyed) keyframe({...pose,...values});
    else patch({layers:layers.map(l=>l===layer ? {...l,...values} : l)});
  }
  function reorder(offset) {
    const next = layers.slice();
    const other = layers[index+offset];
    const depth = i=>layers[i].z ?? -1.06+Math.min(i,2)*.86;
    const moved = {...layer,z:depth(index+offset)};
    next[index+offset] = {...other,z:depth(index)};
    next.splice(index,1);
    next.splice(index+offset,0,moved);
    patch({layers:next});
  }
  async function upload(file) {
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      const item = await readAsset(file);
      const found = Object.keys(world.assets).find(k=>world.assets[k].src===item.src);
      const key = found || uid('art');
      if (!found) setWorld(w=>({...w,assets:{...w.assets,[key]:item}}));
      setAsset(key);
    } catch (e) { setError(e.message || '图片读取失败'); }
    finally { setBusy(false); }
  }
  function art(label,value,set,empty) {
    return <label>{label}<select aria-label={label} value={value || ''} onChange={e=>set(e.target.value)}>
      <option value="">{empty}</option>
      {Object.entries(world.assets).map(([key,a])=><option key={key} value={key}>{a.name}</option>)}
    </select></label>;
  }
  return createPortal(<dialog className="scene-editor" ref={dialog} onCancel={close}
    aria-label="二级地图场景" onKeyDown={e=>e.stopPropagation()}>
    <header><strong>二级地图场景</strong>
      <button onClick={close}>取消</button>
      <button className="apply" disabled={busy} onClick={()=>apply(world)}>应用到世界</button>
    </header>
    {!event ? <p>请先为事件指定地点或坐标，再编辑场景。</p> : <main>
      <Preview events={local} {...{event,pan}} pose={drag && pose} move={transform}/>
      <aside>
        <label>地点<select aria-label="地点" value={siteId} onChange={e=>{
          select(all.find(item=>item.site.id===e.target.value).id);
          pick('cut0');
        }}>{Array.from(sites,([key,name])=><option key={key} value={key}>{name}</option>)}</select></label>
        <label>事件<select aria-label="事件" value={event.id} onChange={e=>select(e.target.value)}>
          {local.map(e=><option key={e.id} value={e.id}>{e.title} · {e.date}</option>)}
        </select></label>
        <div>
          <button disabled={step<=0} onClick={()=>select(route[step-1].id)}>上一镜</button>
          <button disabled={step<0 || step>=route.length-1} onClick={()=>select(route[step+1].id)}>下一镜</button>
          　{step+1} / {route.length}
        </div>
        <h3>事件镜头</h3>
        <Slider label="平移" min={-4} max={4} value={pan} set={pan=>camera({pan})}/>
        <Slider label="缩放" min={.4} max={2.5} value={take.zoom??1} set={zoom=>camera({zoom})}/>
        <Slider label="时长 ms" min={0} max={6000} step={20} value={take.duration??760} set={duration=>camera({duration})}/>
        <label>剪报<select aria-label="剪报" value={take.labels?'labels':'full'}
          onChange={e=>camera({labels:e.target.value==='labels'})}>
          <option value="labels">只显示标题</option><option value="full">显示插图</option>
        </select></label>
        <label>天气<select aria-label="天气" value={take.weather||''} onChange={e=>camera({weather:e.target.value})}>
          <option value="">无</option><option value="storm">暴雨</option><option value="reverse">逆流暴雨</option>
        </select></label>
        <h3>世界素材库</h3>
        <input aria-label="上传素材" type="file" disabled={busy} accept="image/png,image/jpeg,image/webp"
          onChange={e=>{upload(e.target.files[0]); e.target.value='';}}/>
        {error && <p role="alert">{error}</p>}
        {art('地点背景',config.background,background=>patch({background}),'内置分层背景')}
        {art('地点插图',config.illustration,illustration=>patch({illustration}),'沿用原插图')}
        {art('事件插图',shot.illustration,illustration=>camera({illustration}),'沿用地点')}
        <h3>剪纸图层 · 从远到近</h3>
        {art('新图层',asset,setAsset,'选择素材')}
        <button disabled={!asset} onClick={()=>{
          const item = {...defaultLayers[0],cut:undefined,z:Math.min(2.8,(layers.at(-1)?.z??.66)+.06),asset,id:uid('layer'),name:world.assets[asset].name};
          patch({layers:[...layers,item]});
          pick(item.id);
        }}>＋ 添加剪纸</button>
        <label>当前层<select aria-label="当前层" value={layer?.id} onChange={e=>pick(e.target.value)}>
          {layers.map((l,i)=><option key={l.id} value={l.id}>{i+1} · {l.name}{poseFor(l,take).hidden?'（隐藏）':''}</option>)}
        </select></label>
        {layer && <>
          <div>
            <button disabled={!index} onClick={()=>reorder(-1)}>后移</button>
            <button disabled={index===layers.length-1} onClick={()=>reorder(1)}>前移</button>
            {layer.asset && <button onClick={()=>patch({layers:layers.filter(l=>l!==layer)})}>移除</button>}
          </div>
          <label><input type="checkbox" checked={keyed} onChange={()=>keyframe(keyed?null:pose)}/>本事件关键帧</label>
          <small>{keyed?'仅修改当前事件，取消勾选即删除关键帧':'修改地点默认值，已有关键帧的事件保持不变'}</small>
          <label><input type="checkbox" checked={drag} onChange={()=>setDrag(!drag)}/>拖动图层</label>
          <label><input type="checkbox" checked={!pose.hidden} onChange={()=>transform({hidden:!pose.hidden})}/>显示图层</label>
          <Slider label="水平" min={-8} max={8} value={pose.x} set={x=>transform({x})}/>
          <Slider label="垂直" min={-5} max={5} value={pose.y} set={y=>transform({y})}/>
          <Slider label="深度" min={-3} max={3} value={pose.z??-1.06+Math.min(index,2)*.86} set={z=>transform({z})}/>
          <Slider label="尺寸" min={.05} max={4} value={pose.scale} set={scale=>transform({scale})}/>
          <Slider label="旋转 °" min={-180} max={180} step={1} value={pose.angle} set={angle=>transform({angle})}/>
        </>}
      </aside>
    </main>}
  </dialog>,document.body);
}
