import {LibraryButton} from './Library.jsx';
import { useState } from 'react';
import { uid } from '../../../core/project.js';

export function RoomEditor({world,change,upload}) {
  const {main,assets}=world;
  const [error,setError]=useState('');
  const patch=values=>change({...world,main:{...main,...values}});
  const src=k=>assets[main[k]]?.src;
  const field=(key,title,audio=false)=><><label>{title}
    <select aria-label={title} value={main[key]||''} onChange={e=>patch({[key]:e.target.value})}>
      <option value="">默认</option>
      {Object.entries(assets).filter(([,a])=>!!a.audio===audio).map(([id,a])=>
        <option key={id} value={id}>{a.name}</option>)}
    </select>
  </label><LibraryButton label={"从素材库选择"+title} world={world} onChange={change} audio={audio} onPick={id=>patch({[key]:id})}/></>;
  const slider=(key,label,min,max,step=.01)=><label>{label}
    <input type="range" min={min} max={max} step={step} value={main[key]}
      onChange={e=>patch({[key]:e.target.valueAsNumber})}/>{main[key]}</label>;
  async function addAudio(file) {
    if (!file) return;
    setError('');
    try {
      if (!/^audio\/(mpeg|mp4|ogg|wav|flac|webm)$/.test(file.type)) throw Error('请选择 MP3、M4A、OGG、WAV、FLAC 或 WebM 音频');
      const src=await new Promise((resolve,reject)=>{
        const r=new FileReader();
        r.onload=()=>resolve(r.result);
        r.onerror=()=>reject(r.error);
        r.readAsDataURL(file);
      });
      if (!Object.values(assets).some(a=>a.src===src))
        change({...world,assets:{...assets,[uid('sound')]:{src,audio:true,name:file.name}}});
    } catch(e) {setError(e.message||'读取失败');}
  }
  return <>
    <div className="room-mock" style={{backgroundImage:'url("'+(src('room')||'./atlas/study.webp')+'")',filter:'brightness('+main.brightness+')'}}>
      <img className="mock-table" src={src('table')||'./atlas/bureau.png'} alt=""/>
      {main.actor && <img className="mock-actor" src={src('portrait')||'./atlas/vertin/portrait.png'}
        style={{right:main.actorRight+'%',scale:main.actorScale}} alt="人物"/>}
      {main.player && <img className="mock-player" src={src('deck')||'./atlas/player.png'}
        style={{left:main.playerLeft+'%',scale:main.playerScale}} alt="唱片机"/>}
      <small>书房布置示意</small>
    </div>
    <aside>
      <h3>书房素材</h3>
      <input type="file" aria-label="上传书房图片" accept="image/png,image/jpeg,image/webp,image/svg+xml"
        onChange={e=>{upload(e.target.files[0]);e.target.value='';}}/>
      {field('room','房间背景')}{field('table','桌面')}
      {slider('brightness','亮度',.3,2)}
      {['intro','rain','actor','player'].map((key,i)=><label key={key}>
        <input type="checkbox" checked={main[key]} onChange={e=>patch({[key]:e.target.checked})}/>
        {['手提箱开场','窗户雨滴','显示人物','显示唱片机'][i]}</label>)}
      {main.actor && <>
        {field('portrait','静态人物')}
        {slider('actorRight','人物右距 %',0,70,1)}{slider('actorScale','人物大小',.3,2)}
        {main.portrait && <label>点击台词<input value={main.line} onChange={e=>patch({line:e.target.value})}/></label>}
      </>}
      {main.player && <>
        {field('deck','唱片机外观')}
        {slider('playerLeft','唱片机左距 %',0,70,1)}{slider('playerScale','唱片机大小',.3,2)}
      </>}
      <h3>背景音乐及事件音效</h3>
      <input type="file" aria-label="上传音频" accept="audio/*"
        onChange={e=>{addAudio(e.target.files[0]);e.target.value='';}}/>
      {error && <p role="alert">{error}</p>}
      {field('music','唱片机音乐',true)}
      {slider('volume','音量',0,1)}
      {src('music') && <audio controls src={src('music')} style={{width:'100%'}}/>}
    </aside>
  </>;
}
