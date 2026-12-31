import { lazy, Suspense, useState } from 'react';
import { useStore } from '../../../store/index.js';

const SceneEditor = lazy(() => import('./SceneEditor.jsx'));

export function SceneButton({project, eventId}) {
  const [editing,setEditing] = useState(false);
  const updateProject = useStore(s=>s.updateProject);
  const close = ()=>setEditing(false);
  return <>
    <button className="btn" onClick={()=>setEditing(true)}
      title={eventId ? '使用已保存的事件地点，场景单独应用到世界' : undefined}>
      编辑二级地图场景
    </button>
    {editing && <Suspense fallback={<span>正在加载场景…</span>}>
      <SceneEditor project={project} initial={eventId} close={close}
        apply={scenery=>{updateProject({scenery}); close();}}/>
    </Suspense>}
  </>;
}
