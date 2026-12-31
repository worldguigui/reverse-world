import { downloadPackage } from '../../core/storage.js';
import { pickFile } from '../../utils/files.js';
import { useStore } from '../../store/index.js';
import { session } from '../../session.js';

/**
 * 项目菜单：世界级操作（新建 / 示例 / 导入导出）与几个数据生成入口。
 * 开合状态由 Toolbar 持有，这里只负责渲染菜单项并在点击后关掉菜单。
 */
export function ProjectMenu({ onClose, onWorkshop }) {
  const newProject = useStore((s) => s.newProject);
  const loadSample = useStore((s) => s.loadSample);
  const importFile = useStore((s) => s.importFile);
  const exportProject = useStore((s) => s.exportProject);
  const openWorkshop = useStore((s) => s.openWorkshop);
  const generateRealEarth = useStore((s) => s.generateRealEarth);
  const importTerrainMask = useStore((s) => s.importTerrainMask);
  const openOverview = useStore((s) => s.openOverview);
  const setMode = useStore((s) => s.setMode);

  const item = (label, run) => (
    <button className="menu-item" onClick={() => { onClose(); run(); }}>{label}</button>
  );

  return (
    // 菜单内部的点击不该冒泡到 document，否则会立刻把菜单关掉
    <div className="menu glass" onClick={(e) => e.stopPropagation()}>
      {item('在地球仪中阅读', async () => {
        const { project, selection, lastEventId, toast, viewMode } = useStore.getState();
        if (viewMode) return toast('请先在编辑器中打开项目');
        if (!(await session.autosaver?.flush(project))) return toast('保存失败，已保留当前页面，请先导出项目');
        const url = new URL('./', location.href);
        const id = selection?.kind === 'event' ? selection.id : lastEventId;
        if (id && project.events.some(e => e.id === id)) url.searchParams.set('event', id);
        location.assign(url);
      })}
      <div className="menu-sep" />
      {item('新建空白世界', newProject)}
      {item('载入示例世界', loadSample)}
      <div className="menu-sep" />
      {item('地图工坊', () => openWorkshop())}
      {item('真实地球地图', () => generateRealEarth())}
      {item('导入外部掩膜', () => pickFile('image/png,image/*').then((f) => f && importTerrainMask(f)))}
      <div className="menu-sep" />
      {item('导入项目 (.world / .world.json)', () => pickFile('.world,.json,application/json').then((f) => f && importFile(f)))}
      {item('导出项目', exportProject)}
      {item('导出资源包 (.world)', async ()=>{
        const {project,toast}=useStore.getState();
        if (!project) return toast('请先打开一个世界');
        try { await downloadPackage(project); }
        catch (error) { toast('导出失败 · '+error.message); }
      })}
      {item('导出网站默认资源包 (.zip)', async ()=>{
        const {project,toast}=useStore.getState();
        if (!project) return toast('请先打开一个世界');
        try {
          await downloadPackage(project,true);
          toast('解压到 public/ 后重新构建。默认世界将自动生成真实地形。');
        } catch (error) { toast('导出失败 · '+error.message); }
      })}
      {item('创意工坊', onWorkshop)}
      <div className="menu-sep" />
      {item('世界概览', () => { setMode('browse'); openOverview(); })}
    </div>
  );
}
