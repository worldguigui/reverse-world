import {LibraryButton} from './Library.jsx';
import { lazy, Suspense, useState } from 'react';
import { useStore } from '../../../store/index.js';

const SceneEditor = lazy(() => import('./SceneEditor.jsx'));

export function SceneButton({project, eventId, siteId}) {
  const [editing,setEditing] = useState(false);
  const updateProject = useStore(s=>s.updateProject);
  const close = ()=>setEditing(false);
  return <>
    <button className="btn" onClick={()=>setEditing(true)}
      aria-description={eventId ? '使用已保存的事件地点，场景单独应用到世界' : undefined}>
      编辑二级地图场景
    </button>
    {editing && <Suspense fallback={<span>正在加载场景…</span>}>
      <SceneEditor project={project} initial={eventId} initialSite={siteId} close={close}
        apply={scenery=>{updateProject({scenery}); close();}}/>
    </Suspense>}
  </>;
}

// Original illustrations stay independent of the scene's event-specific clippings.
// Both fields refer to the same world asset table.
export function WorldImagePicker({onPick}) {
  const assets=useStore(s=>s.project?.scenery?.assets);
  const images=Object.keys(assets??{}).filter(id=>assets[id].src.startsWith('data:image/'));
  return <><LibraryButton label="浏览素材库" onPick={onPick}/>
    {!!images.length && <select className="inp" value="" aria-label="从世界素材库选择配图"
    onChange={e=>onPick(images[e.target.value])}>
    <option disabled value="">从世界素材库选择配图</option>
    {images.map((item,index)=><option key={index} value={index}>{assets[item].name}</option>)}
  </select>}</>;
}
