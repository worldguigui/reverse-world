import { SceneButton } from './SceneButton.jsx';
import {Places} from './Places.jsx';
import { useStore } from '../../../store/index.js';
import { useProjectRevision } from '../hooks.js';
import { Labeled, AutoTextarea } from '../common.jsx';

// 数列得出来的东西：事件在长卷与刻度上、路线与区域在球上、人物在顶栏，每一格背后都有地方看。
const STATS = [
  ['events', '事件'],
  ['routes', '路线'], ['regions', '区域'],
  ['characters', '人物'],
];

/**
 * 没有选中任何对象时的世界概览：名称、简介、统计格、舞台。
 * 这一页讲的是整个世界，所以没有「配图」——配图属于某一条事件或某一个人物，属于具体的东西。
 */
export function OverviewPanel() {
  const project = useStore((s) => s.project);
  const counts = useStore((s) => s.derived.counts);
  const updateProject = useStore((s) => s.updateProject);
  const setProjectShape = useStore((s) => s.setProjectShape);
  const setInspectMode = useStore((s) => s.setInspectMode);
  const openWorkshop = useStore((s) => s.openWorkshop);
  const generateRealEarth = useStore((s) => s.generateRealEarth);
  const setOverviewOpen = useStore((s) => s.setOverviewOpen);
  useProjectRevision(); // 新建 / 生成地图后，这张脸的名字要跟着变

  const baseRaster = project.rasterMaps.find((m) => m.id === project.baseRasterId) ?? null;
  const face = baseRaster ? `地图 · ${baseRaster.name}` : '空世界';
  const shapeType = project.shape?.type === 'slab' ? 'slab' : 'sphere';

  return (
    <div className="insp-block">
      <div
        className="set-row-top"
        style={{ paddingBottom: 8, borderBottom: '1px solid var(--border)' }}
      >
        <div className="insp-title">世界概览</div>
        <button
          className="icon-btn"
          title="收起世界概览；从左上角世界名或项目菜单可以再打开"
          onClick={() => setOverviewOpen(false)}
        >
          ✕
        </button>
      </div>

      <Labeled label="名称">
        <input
          className="inp"
          defaultValue={project.name}
          onChange={(e) => updateProject({ name: e.target.value })}
        />
      </Labeled>

      <Labeled label="简介">
        <AutoTextarea
          rows={3}
          placeholder="这个世界的简要设定…"
          defaultValue={project.description || ''}
          onChange={(e) => updateProject({ description: e.target.value })}
        />
      </Labeled>

      <SceneButton project={project}/>
      <Places/>
      <div className="stat-grid">
        {STATS.map(([key, label]) => (
          <div className="stat" key={key}>
            <b>{counts?.[key] ?? 0}</b>
            <span>{label}</span>
          </div>
        ))}
      </div>

      <hr className="sep" />

      <p className="insp-hint">{`当前：${face}`}</p>

      <div style={{ display: 'grid', gap: '6px' }}>
        <button className="btn" onClick={() => openWorkshop()}>
          {baseRaster ? '编辑地图' : '自己画一个地图'}
        </button>
        <button className="btn" onClick={() => generateRealEarth()}>从真实地球生成地图</button>
      </div>

      <p className="insp-hint" style={{ marginTop: '10px' }}>
        {`形状：${shapeType === 'slab' ? '平板世界' : '球体世界'}`}
      </p>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
        <button
          className="btn"
          disabled={shapeType === 'sphere'}
          onClick={() => setProjectShape('sphere')}
        >
          球体
        </button>
        <button
          className="btn"
          disabled={shapeType === 'slab'}
          onClick={() => setProjectShape('slab')}
        >
          平板
        </button>
      </div>
      {shapeType === 'slab' && (
        <button
          className="btn"
          style={{ width: '100%', marginTop: '6px' }}
          onClick={() => setInspectMode(true)}
        >
          自由检视
        </button>
      )}

      <p className="insp-hint" style={{ marginTop: '10px' }}>
        {shapeType === 'slab'
          ? '左键拖动平移地图，滚轮缩放；点路线与区域查看详情，点事件可定位'
          : '单击球面上的路线与区域查看详情；拖动底部游标，查看事件'}
      </p>
    </div>
  );
}
