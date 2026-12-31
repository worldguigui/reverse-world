import { SceneButton, WorldImagePicker } from './SceneButton.jsx';
import { useState } from 'react';
import { useStore } from '../../../store/index.js';
import { uid } from '../../../core/project.js';
import { ancestry, pointOf, replacePlaces } from '../../../core/places.js';
import { sites, siteFor } from '../../../atlas/catalog.js';
import { fileToDataUrl } from '../../../utils/files.js';
import { useProjectRevision } from '../hooks.js';

const grid = { display: 'grid', gap: 7, minWidth: 0 };
export function Places({ draft, patch }) {
  const project = useStore((s) => s.project);
  const mutate = useStore((s) => s.mutateProject);
  useProjectRevision();
  const rows = project.places ?? [];
  const [chosen, set] = useState('');
  const [form, edit] = useState(null);
  const [error, warn] = useState('');
  const id = draft ? draft.placeId : chosen;
  const current = rows.find((p) => p.id === id);
  const path = (p) => ancestry(rows, p.id);
  const label = (p) =>
    path(p)
      .map((a) => a.name)
      .join(' / ');
  const coords = (p) => pointOf(path(p));
  const related = current ? project.events.filter((e) => ancestry(rows, e.placeId).includes(current)) : [];
  const cast = new Set(related.flatMap((e) => e.characters));
  const nearby = draft && siteFor(draft);
  const distance = (p) => {
    const c = coords(p);
    if (!nearby || c.lat == null) return Infinity;
    const rad = Math.PI / 180;
    return (
      12742 *
      Math.asin(
        Math.min(
          1,
          Math.sqrt(
            Math.sin(((c.lat - draft.lat) * rad) / 2) ** 2 +
              Math.cos(c.lat * rad) *
                Math.cos(draft.lat * rad) *
                Math.sin(((c.lng - draft.lng) * rad) / 2) ** 2,
          ),
        ),
      )
    );
  };
  const list = [...rows].sort((a, b) => distance(a) - distance(b) || label(a).localeCompare(label(b), 'zh'));
  function select(p, source = rows) {
    if (!draft) return set(p?.id ?? '');
    const follow = !!p && (draft.lat == null || draft.lng == null);
    patch({
      placeId: p?.id ?? null,
      followPlace: follow,
      ...(follow ? pointOf(ancestry(source, p.id)) : {}),
    });
  }
  function save(remove = false) {
    try {
      const p = { ...form, name: form.name.trim() };
      for (const key of ['lat', 'lng']) p[key] = p[key] === '' || p[key] == null ? null : Number(p[key]);
      if (remove && !window.confirm('删除地点「' + p.name + '」？')) return;
      const next = rows.filter((a) => a.id !== p.id);
      if (!remove) next.push(p);
      mutate((project) => replacePlaces(project, next));
      if (remove) select(null);
      else if (draft?.followPlace && draft.placeId === p.id) patch(pointOf(ancestry(next, p.id)));
      else if (draft?.placeId !== p.id) select(p, next);
      edit(null);
      warn('');
    } catch (e) {
      warn(e.message);
    }
  }
  const change = (fields) => edit((f) => ({ ...f, ...fields }));
  function upload(era) {
    return async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const key = form.id;
      try {
        const image = await fileToDataUrl(file);
        edit((f) =>
          f?.id !== key
            ? f
            : era
              ? { ...f, eras: [...(f.eras ?? []).filter((a) => a.year !== era.year), { ...era, image }] }
              : { ...f, image },
        );
      } catch (e) {
        warn(e.message);
      }
    };
  }
  const [year, setYear] = useState('');
  return (
    <div style={grid}>
      <span className="field-label">{draft ? '发生地点' : '地点库 · ' + rows.length}</span>
      <select
        className="inp"
        aria-label="选择地点"
        value={id || ''}
        disabled={!!form}
        onChange={(e) => select(rows.find((p) => p.id === e.target.value))}
      >
        <option value="">{draft ? '不关联 · 按坐标判定' : '选择地点'}</option>
        {list.map((p) => (
          <option key={p.id} value={p.id}>
            {label(p)}
            {distance(p) < 80 ? ' · ' + distance(p).toFixed(1) + ' km' : ''}
          </option>
        ))}
      </select>
      {!draft && !form && <>
        <SceneButton project={project} siteId={current?'place:'+path(current)[0].id:undefined}/>
        {current?.parentId && <small>同一绘本共用「{path(current)[0].name}」的场景布局。</small>}
      </>}
      {draft && current && (
        <label>
          <input
            type="checkbox"
            checked={!!draft.followPlace}
            onChange={(e) =>
              patch({ followPlace: e.target.checked, ...(e.target.checked ? coords(current) : {}) })
            }
          />{' '}
          跟随地点坐标
        </label>
      )}
      {current && (
        <details>
          <summary>
            关联 {related.length} 条事件 · {cast.size} 人
          </summary>
          <p>{current.description}</p>
          {project.characters
            .filter((c) => cast.has(c.id))
            .map((c) => c.name)
            .join('、')}
          {related.map((e) => (
            <div key={e.id}>{e.title}</div>
          ))}
        </details>
      )}
      {!form && (
        <details>
          <summary>从图志地名库添加{nearby?.en ? ' · 附近 ' + nearby.name : ''}</summary>
          <select
            className="inp"
            aria-label="内置地点"
            value=""
            onChange={(e) => {
              const p = sites.find((a) => a.id === e.target.value);
              if (p) edit({ id: uid('pl'), name: p.name, en: p.en, lat: p.lat, lng: p.lng, type: '区域' });
            }}
          >
            <option value="">选择内置地点</option>
            {sites.map((p) => (
              <option key={p.id} value={p.id}>
                {p.country} · {p.name}
              </option>
            ))}
          </select>
        </details>
      )}
      {!form ? (
        <div style={{ display: 'flex', gap: 5 }}>
          <button
            type="button"
            className="btn"
            onClick={() =>
              edit({
                id: uid('pl'),
                name: nearby?.en && !current ? nearby.name : '',
                parentId: current?.id ?? null,
                lat: draft?.lat ?? null,
                lng: draft?.lng ?? null,
              })
            }
          >
            新建地点
          </button>
          {current && (
            <button type="button" className="btn" onClick={() => edit({ ...current })}>
              编辑地点
            </button>
          )}
        </div>
      ) : (
        <>
          {Object.entries({
            name: '名称',
            en: '英文名',
            type: '类型',
            description: '简介',
            lat: '纬度',
            lng: '经度',
          }).map(([k, title]) => (
            <label key={k}>
              {title}
              <input
                className="inp"
                aria-label={'地点' + title}
                type={['lat', 'lng'].includes(k) ? 'number' : 'text'}
                step="any"
                value={form[k] ?? ''}
                onChange={(e) => change({ [k]: e.target.value })}
              />
            </label>
          ))}
          <label>绘本剪报位置
            <select className="inp" value={form.slot??''} onChange={e=>change({slot:e.target.value})}>
              <option value="">自动排列</option><option value="left">左侧</option>
              <option value="middle">中央</option><option value="right">右侧</option>
            </select>
          </label>
          <select
            aria-label="上级地点"
            className="inp"
            value={form.parentId ?? ''}
            onChange={(e) => change({ parentId: e.target.value || null })}
          >
            <option value="">无上级地点</option>
            {rows
              .filter((p) => !path(p).some((a) => a.id === form.id))
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {label(p)}
                </option>
              ))}
          </select>
          <small>坐标留空时继承上级。地点修改单独保存并立即生效，事件另行保存。</small>
          <label>
            默认场景图片
            <input type="file" accept="image/*" style={{ width: '100%' }} onChange={upload()} />
          </label>
          <WorldImagePicker onPick={image=>change({image})}/>
          {form.image && (
            <button className="btn" type="button" onClick={() => change({ image: null })}>
              移除默认图片
            </button>
          )}
          <label>
            年代配图 · 起始年份
            <input className="inp" type="number" value={year} onChange={(e) => setYear(e.target.value)} />
          </label>
          {year && Number.isInteger(+year) && (
            <>
            <WorldImagePicker onPick={image=>change({eras:[...(form.eras??[]).filter(a=>a.year!==+year),{year:+year,image}]})}/>
            <input
              key={year}
              type="file"
              accept="image/*"
              style={{ width: '100%' }}
              onChange={upload({ year: +year })}
            /></>
          )}
          {form.eras?.map((a) => (
            <button
              key={a.year}
              type="button"
              className="btn"
              onClick={() => change({ eras: form.eras.filter((b) => b !== a) })}
            >
              移除 {a.year} 年配图
            </button>
          ))}
          {error && <small role="alert">{error}</small>}
          <button className="btn btn-primary" type="button" onClick={() => save()}>
            保存地点
          </button>
          <button
            className="btn"
            type="button"
            onClick={() => {
              edit(null);
              warn('');
            }}
          >
            取消编辑地点
          </button>
          {current?.id === form.id && (
            <button
              type="button"
              className="btn"
              disabled={!!related.length || rows.some((p) => p.parentId === id)}
              onClick={() => save(true)}
            >
              删除地点
            </button>
          )}
        </>
      )}
    </div>
  );
}
