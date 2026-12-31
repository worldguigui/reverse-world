import { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  Avatar,
  Button,
  Dialog,
  Empty,
  FilmFrame,
  Flex,
  FontScope,
  Icon,
  IconButton,
  Image,
  Input,
  Link,
  List,
  NavigationMenu,
  Panel,
  Scrollbar,
  Stamp,
  Tag,
  Typography,
} from 'archive-ui-react';
import 'archive-ui-react/style.css';
import './reader.css';
import { normalizeProject } from '../core/project.js';
import { previewStoredProject } from '../core/storage.js';
import { catalogue, chapterTitle, selectEvent, sliceBy } from './catalog.js';
import { Stage } from './Stage.jsx';
import { Reel } from './Reel.jsx';

import './desk.css';

export async function start(root, query) {
  const slug=query.get('book');
  const publication=slug ? await (await import('./published.js')).publishedBook(slug) : null;
  let project=publication?.project ?? await previewStoredProject();
  const local = !publication && !!project;
  if (!project) {
    const res = await fetch('./data/sample-world.json');
    if (!res.ok) throw Error('示例档案载入失败');
    project = normalizeProject(await res.json());
  }
  if (!project.scenery.main.intro) root.dataset.skipIntro='true';
  createRoot(root).render(
    <SharedWorld initialProject={project} publication={publication} local={local} initial={query.get('event')} />,
  );
}

function releaseImages(project) {
  for (const item of Object.values(project.scenery.assets)) {
    if (item.src.startsWith('blob:')) URL.revokeObjectURL(item.src);
  }
}

// An opened local reader follows saves from the editor on the same origin.
// Published books are isolated from this channel.
function SharedWorld({ initialProject, publication, local, initial }) {
  const [project,setProject]=useState(initialProject);
  useEffect(()=>{
    if (publication || !window.BroadcastChannel) return;
    const channel=new BroadcastChannel('atlas-world-saved');
    let revision=0;
    channel.onmessage=async ()=>{
      const ticket=++revision;
      try {
        const next=await previewStoredProject();
        if (!next) return;
        if (ticket!==revision) return releaseImages(next);
        setProject(previous=>{
          // Editing a caption must not force Three.js to reconstruct the globe.
          next.rasterMaps=next.rasterMaps.map(map=>{
            const old=previous.rasterMaps.find(m=>m.id===map.id);
            return old && old.dataUrl===map.dataUrl && old.maskDataUrl===map.maskDataUrl &&
              old.w===map.w && old.h===map.h && old.name===map.name ? old : map;
          });
          return next;
        });
      } catch (err) {
        console.warn('读取更新失败，保留当前世界',err);
      }
    };
    return ()=>{ revision++; channel.close(); };
  },[publication]);
  useEffect(()=>()=>releaseImages(project),[project]);
  if (!project.events.length) return (
    <main>
      <Stage scenery={project.scenery} event={{}} places={new Map()} region={false}
        raster={project.rasterMaps.find(m=>m.id===project.baseRasterId)}/>
      <Panel className="record" material="paper" title={project.name || '当前世界'}>
        <Typography>这个世界还没有事件。可在编辑器里添加事件或载入工坊作品。</Typography>
        <Link href={publication?'./':'?editor&from=atlas'}>{publication?'返回本机':'打开编辑器 ↗'}</Link>
      </Panel>
    </main>
  );
  return <Reader project={project} publication={publication} local={local || project!==initialProject} initial={initial}/>;
}

function Directory({ project, all, page, close, filter, choose }) {
  const input = useRef(null);
  const [q, setQ] = useState('');
  const field = page === '章节' ? 'groups' : page === '人物' ? 'cast' : null;
  const prompt = field ? '搜索' + page : '搜索事件、地名、人物或正文';
  const entries = useMemo(() => {
    if (!field) return all;
    const source = field === 'groups' ? project.groups : project.characters;
    return source.map((item) => ({
      ...item,
      terms: [item.name, ...(item.aliases ?? [])].join(' ').toLowerCase(),
      count: sliceBy(all, { field, id: item.id }).length,
    }));
  }, [field, project, all]);
  const query = q.trim().toLowerCase();
  const items = entries
    .filter((item) => item.terms.includes(query))
    .map((item) => ({
      id: item.id,
      title: (
        <Button
          fullWidth
          variant="ghost"
          disabled={field != null && !item.count}
          onClick={() => (field ? filter({ field, id: item.id, name: item.name }) : choose(item))}
        >
          {field === 'cast' && <Avatar size="sm" src={project.scenery.assets[item.image]?.src} name={item.name} alt="" />}
          <span className="entry-name">
            {field ? item.name : item.title}
            {!field && item.site && <small>{item.site.name}</small>}
          </span>
          <Typography variant="caption" tone="gold">
            {field ? item.count + ' 条' : item.date}
          </Typography>
        </Button>
      ),
    }));
  return (
    <Dialog
      open
      className="directory"
      title={page}
      closeLabel="关闭"
      initialFocusRef={input}
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <Input
        ref={input}
        clearable
        fullWidth
        type="search"
        aria-label={prompt}
        placeholder={prompt}
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      <Scrollbar className="entries" maxHeight="48dvh">
        <List items={items} empty={<Empty variant="compact" title="没有匹配的档案" />} />
      </Scrollbar>
    </Dialog>
  );
}

function Archive({ enter,event: e, filter, onRead, region }) {
  const place = e.site;
  const number = String(e.index + 1).padStart(3, '0');
  const placeholder = <div className="plate type-plate">{place?.en || 'ATLAS'}</div>;
  return (
    <Panel
      as="article"
      className="record reading"
      onScrollCapture={onRead}
      material="paper"
      elevation="deep"
      padding="none"
      aria-live="polite"
      header={
        <>
          <Typography variant="numeric" tone="gold">
            NO. {number}
          </Typography>
          <Typography variant="label" tone="gold" truncate>
            {region && e.groups.length ? e.groups.map(g => chapterTitle(g.name)).join(' · ') : e.groups[0]?.name ?? '散页'}
          </Typography>
        </>
      }
    >
      <Scrollbar key={e.id} className="leaf" aria-label="档案内容">
        {e.image && (
          <FilmFrame size="sm" inset={false}>
            <Image className="plate" src={e.image} alt={e.title} fit="cover" fallback={placeholder} />
          </FilmFrame>
        )}
        <Typography variant="display">{e.title}</Typography>
        <Typography className="place" variant="caption" as="div" tone="gold">
          {e.location || [place?.country, place?.name].filter(Boolean).join(' · ') || '地点未定'}
        </Typography>
        {e.place && <details className="place-info"><summary>地点档案 · {e.place.name}</summary>
          <p>{e.place.description || e.place.type}</p>
          {e.sceneImage && e.sceneImage!==e.image && <img style={{width:'100%'}} alt={e.place.name} src={e.sceneImage}/>}
          {!region && <Button size="sm" onClick={()=>enter(e)}>查看地点绘本</Button>}
        </details>}
        <section className="prose">
          <Typography as="time" variant="caption" tone="gold">
            {e.date}
          </Typography>
          <Typography>{e.description || '暂无正文'}</Typography>
          <Flex gap="xs" wrap>
            {e.cast.map((c) => (
              <Button
                key={c.id}
                size="sm"
                variant="outline"
                onClick={() => filter({ field: 'cast', id: c.id, name: c.name }, e)}
              >
                {c.name}
              </Button>
            ))}
          </Flex>
          {e.tags.map((t, i) => (
            <Typography variant="caption" as="div" tone="gold" key={i}>
              {t.label}　{t.text}
            </Typography>
          ))}
          {place?.en && (
            <div className="seal">
              <Stamp
                label={place.en}
                date={e.date.split(' ')[0]}
                variant="ring"
                size="lg"
                decorative
                rotate={-17}
              />
            </div>
          )}
        </section>
      </Scrollbar>
    </Panel>
  );
}

function Reader({ project, publication, local, initial }) {
  const [revision,refresh]=useState(0);
  const all=useMemo(()=>catalogue(project),[project,revision]);
  const [sceneError,setSceneError]=useState('');
  const first =
    all.find((e) => e.id === initial) || all.find((e) => e.id === project.groups[0]?.eventIds[0]) || all[0];
  const raster = project.rasterMaps.find((m) => m.id === project.baseRasterId);
  const [selection, set] = useState({ id: first.id, region: false, filter: null });
  const selected=all.find(e=>e.id===selection.id);
  const group=selection.filter && selected?.[selection.filter.field].find(g=>g.id===selection.filter.id);
  const state = {
    id:selected?.id ?? first.id,
    region:selection.region && !!selected?.site?.scene,
    filter:group ? {...selection.filter,name:group.name} : null
  };
  useEffect(()=>{
    if (selection.id!==state.id || selection.region!==state.region || selection.filter?.id!==state.filter?.id)
      set(state);
  },[all,selection]);
  const [read, setRead] = useState(false),
    [page, setPage] = useState(null),
    [playing, play] = useState(false);
  const events = useMemo(() => sliceBy(all, group ? selection.filter : null), [all, group, selection.filter]);
  const index = events.findIndex((e) => e.id === state.id),
    event = events[index];
  useEffect(()=>{
    if (!publication || !state.region) return;
    let active=true;
    const loading=publication.loadSite(event.site.id);
    setSceneError('');
    loading?.then(()=>{
      if (active) refresh(n=>n+1);
    }).catch(error=>{if(active)setSceneError(error.message);});
    return ()=>{active=false;};
  },[state.region,event.site?.id,publication,project]);
  const places = useMemo(() => {
    const result = new Map();
    for (const e of events) if (e.site?.lat!=null && !result.has(e.site.id)) result.set(e.site.id, e);
    if (event.site?.lat!=null) result.set(event.site.id, event);
    return result;
  }, [events, event]);
  const readingTimer = useRef();
  useEffect(() => () => clearTimeout(readingTimer.current), []);
  function onRead() {
    setRead(true);
    play(false);
    clearTimeout(readingTimer.current);
    readingTimer.current = setTimeout(() => setRead(false), 2600);
  }
  function enter(e) {
    play(false);
    set((prev) => ({ ...prev, id: e.id, region: !!e.site?.scene }));
  }
  function choose(e) {
    if (!e) return;
    set((prev) => selectEvent(prev, e));
    play(false);
  }
  function filter(f, e) {
    const start = e ?? sliceBy(all, f)[0];
    setPage(null);
    play(false);
    set((prev) => ({ ...selectEvent(prev, start), filter: f }));
  }
  function toggle() {
    if (!playing && index === events.length - 1) choose(events[0]);
    play(!playing);
  }
  function open(p) {
    play(false);
    setPage(p);
  }
  function leave() {
    set((prev) => ({ ...prev, region: false }));
  }
  useEffect(() => {
    if (!playing) return;
    if (index === events.length - 1) {
      play(false);
      return;
    }
    const timer = setTimeout(() => set((prev) => selectEvent(prev, events[index + 1])), 6500);
    return () => clearTimeout(timer);
  }, [playing, index, events]);
  useEffect(() => {
    function key(e) {
      if (page || e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey || e.target.tagName === 'INPUT')
        return;
      if (e.key === 'Escape') {
        leave();
      }
      if (e.key === 'ArrowLeft') choose(events[index - 1]);
      if (e.key === 'ArrowRight') choose(events[index + 1]);
      if (e.code === 'Space' && e.target.tagName !== 'BUTTON') {
        e.preventDefault();
        toggle();
      }
    }
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });
  return (
    <FontScope>
      <header className="mast">
        <div className="brand-name">
          <span>✧</span> 世界图志 <small>{publication ? project.name : local ? '本机存档' : 'ATLAS / 1999'}</small>
        </div>
        <NavigationMenu
          aria-label="图志导航"
          items={[
            { id: 'world', label: '世界', active: !state.filter && !state.region },
            { id: 'groups', label: '章节', active: state.filter?.field === 'groups' },
            { id: 'cast', label: '人物', active: state.filter?.field === 'cast' },
            { id: 'archive', label: '档案' },
          ]}
          onSelect={({ id, label }) => {
            if (id !== 'world') return open(label);
            leave();
            filter(null, event);
            setRead(false);
          }}
        />
        <IconButton variant="ghost" className="find" aria-label="查找档案" onClick={() => open('查找档案')}>
          <Icon viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.5" fill="none">
            <circle cx="10" cy="10" r="7.5" />
            <path d="m16 16 6 6" />
          </Icon>
        </IconButton>
        {publication ? <Link href="./">返回本机</Link> :
          <Link href={'?editor&from=atlas&event=' + encodeURIComponent(event.id)}>编辑器 ↗</Link>}
      </header>
      <main>
        {sceneError && state.region && <div role="alert">{sceneError}</div>}
        <Stage scenery={project.scenery}
          raster={raster}
          quiet={!!page || playing}
          reading={read}
          event={event}
          places={places}
          chapters={project.groups}
          events={events}
          groupId={state.filter?.field === 'groups' ? state.filter.id : undefined}
          choose={choose}
          all={all}
          openChapter={(group, start) => {
            const visible = events.find(item => item.site?.id === event.site.id && item.groups.includes(group));
            if (visible) choose(visible);
            else filter(null, start);
          }}
          enter={enter}
          region={state.region}
          leave={leave}
        />

        <Archive enter={enter} region={state.region} event={event} filter={filter} onRead={onRead} />
      </main>
      {state.filter && (
        <Tag
          variant="archive"
          tone="gold"
          className="clear-filter"
          removeLabel="清除筛选"
          onRemove={() => filter(null, event)}
        >
          {state.region && state.filter.field === 'groups' ? chapterTitle(state.filter.name) : state.filter.name}　{index + 1}/{events.length}
        </Tag>
      )}
      <Reel
        key={state.filter?.id}
        events={events}
        index={index}
        choose={choose}
        playing={playing}
        toggle={toggle}
        pause={() => play(false)}
      />
      {page && (
        <Directory
          page={page}
          project={project}
          all={all}
          close={() => setPage(null)}
          filter={filter}
          choose={(e) => filter(null, e)}
        />
      )}
    </FontScope>
  );
}
