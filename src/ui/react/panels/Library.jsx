import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {useStore} from '../../../store/index.js';
import {uid} from '../../../core/project.js';
import {categories,categoryOf,references} from '../../../core/assets.js';
import {library} from '../../../core/prints.js';
import {readAsset} from './media.js';
import './library.css';

export function LibraryButton({world,onChange,onPick,audio=false,label='素材库'}) {
  const [open,show]=useState(false);
  const project=useStore(s=>s.project);
  const saved=useStore(s=>s.project?.scenery);
  const update=useStore(s=>s.updateProject);
  return <>
    <button type="button" className="btn" onClick={()=>show(true)}>{label}</button>
    {open && <Library project={project} world={world??saved} audio={audio} onPick={onPick}
      change={onChange??(scenery=>update({scenery}))} close={()=>show(false)}/>}
  </>;
}

function Library({project,world,change,close,onPick,audio}) {
  const dialog=useRef(null);
  useEffect(()=>{
    const el=dialog.current;
    el.showModal();
    return ()=>el.close();
  },[]);
  const [category,choose]=useState('');
  const [query,search]=useState('');
  const [tag,filter]=useState('');
  const [selected,select]=useState('');
  const [error,report]=useState('');
  const [busy,wait]=useState(false);
  const {assets}=world;
  const maps=onPick?[]:project.rasterMaps.map(m=>[m.id,{name:m.name,src:m.dataUrl,category:'地图',terrain:true}]);
  const rows=[...maps,...Object.entries(assets)].filter(([,a])=>!onPick||!!a.audio===audio);
  const tags=[...new Set(rows.flatMap(([,a])=>a.tags??[]))];
  const visible=rows.filter(([id,a])=>(!category||categoryOf(a)===category)
    && (!tag||a.tags?.includes(tag))
    && [id,a.name,...a.tags??[]].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
  const [id,item]=visible.find(([key])=>key===selected)??visible[0]??[];
  const uses=item?.terrain?['世界底图']:id?references(project,world,id):[];
  const builtin=Object.hasOwn(library,id);
  function remove() {
    if (uses.length||builtin||onPick||!window.confirm('删除未使用的素材「'+item.name+'」？')) return;
    const next={...assets};
    delete next[id];
    change({...world,assets:next});
    report('');
  }
  function patch(values) {
    change({...world,assets:{...assets,[id]:{...item,...values}}});
  }
  async function upload(file,replace=false) {
    if (!file) return;
    report('');
    wait(true);
    try {
      const a=await readAsset(file);
      if (onPick && !!a.audio!==audio) throw Error('请选择对应类型的文件');
      const found=rows.find(([,v])=>!v.terrain&&v.src===a.src)?.[0];
      if (replace) {
        if (!!item.audio!==!!a.audio) throw Error('请保持原文件类型');
        if (found) throw Error('文件已存在，请直接引用已有素材');
        if (!uses.length||window.confirm('替换后将更新 '+uses.length+' 处引用，继续？')) patch({src:a.src,atlasCell:false});
        return;
      }
      const key=found||uid('art');
      if (!found) change({...world,assets:{...assets,[key]:{...a,category:a.audio?'音频':category&&category!=='音频'?category:'场景插画'}}});
      else report('已选中同一文件，无需重复上传');
      choose('');filter('');search('');select(key);
    } catch(e) {report(e.message);}
    finally {wait(false);}
  }
  const accept=onPick?(audio?'audio/*':'image/*'):'image/*,audio/*';
  return createPortal(<dialog className="asset-library" ref={dialog} onCancel={e=>{e.stopPropagation();if(busy)e.preventDefault();else close();}}
    onClick={e=>e.stopPropagation()} onKeyDown={e=>e.stopPropagation()}>
    <header><strong>世界素材库</strong>
      <input placeholder="搜索名称、标签或 ID" value={query} onChange={e=>search(e.target.value)}/>
      <select aria-label="筛选标签" value={tag} onChange={e=>filter(e.target.value)}>
        <option value="">全部标签</option>{tags.map(t=><option key={t}>{t}</option>)}
      </select>
      <label>＋ 上传<input hidden type="file" disabled={busy} accept={accept} onChange={e=>{upload(e.target.files[0]);e.target.value='';}}/></label>
      <button type="button" disabled={busy} onClick={close}>关闭</button>
    </header>
    <nav inert={busy?true:undefined}>{['',...categories].filter(c=>!c||!onPick||(c==='音频')===audio).map(c=>
      <button type="button" key={c} aria-pressed={c===category} onClick={()=>{choose(c);select('');}}>
        {c||'全部素材'} · {rows.filter(([,a])=>!c||categoryOf(a)===c).length}</button>)}</nav>
    <section inert={busy?true:undefined}>
      {visible.map(([key,a])=><button type="button" key={key} aria-pressed={key===id} onClick={()=>select(key)}>
        {a.audio?<b>♫</b>:<img loading="lazy" src={a.src} alt=""/>}
        <strong>{a.name}</strong><small>{categoryOf(a)} {(a.tags??[]).map(t=>' #'+t)}</small>
      </button>)}
      {!visible.length && <p>暂无匹配素材</p>}
    </section>
    <aside key={id} inert={busy?true:undefined}>
      {error && <p role="status">{error}</p>}
      {item && <>
        {item.audio?<audio controls src={item.src}/>:<img src={item.src} alt={item.name}/>}
        <small>{id}</small>
        <details open><summary>引用位置 · {uses.length}</summary>
          {uses.map((v,i)=><div key={i}>{v}</div>)}</details>
        {item.terrain?<p>地形编码图，请在地图编辑器中修改。</p>:<>
        <label>素材名称<input key={'name'+id} defaultValue={item.name} onBlur={e=>{
          const name=e.target.value.trim();
          if (name && name!==item.name) patch({name});
          else e.target.value=item.name;
        }}/></label>
        <label>分类<select disabled={!!item.audio} value={categoryOf(item)} onChange={e=>patch({category:e.target.value})}>
          {categories.filter(c=>(c==='音频')===!!item.audio).map(c=><option key={c}>{c}</option>)}
        </select></label>
        <label>标签（逗号分隔）<input key={id} defaultValue={item.tags?.join('，')} onBlur={e=>{
          const tags=[...new Set(e.target.value.split(/[,，]/).map(t=>t.trim()).filter(Boolean))];
          if (tag&&!tags.includes(tag)) filter('');
          if (tags.join()!==(item.tags??[]).join()) patch({tags});
        }}/></label>
        {!onPick && <>
          <label>替换文件<input type="file" disabled={busy} accept={item.audio?'audio/*':'image/*'}
            onChange={e=>{upload(e.target.files[0],true);e.target.value='';}}/></label>
          <button type="button" disabled={busy||builtin||!!uses.length} onClick={remove}>
            {builtin?'内置素材保留':uses.length?'使用中，无法删除':'删除素材'}</button>
        </>}
        </>}
        {onPick && <button type="button" onClick={()=>{onPick(id);close();}}>使用此素材</button>}
      </>}
    </aside>
  </dialog>,document.body);
}
