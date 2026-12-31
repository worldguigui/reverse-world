import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useStore } from '../../store/index.js';
import { normalizeTime } from '../../core/datetime.js';

/**
 * 检查器里统一的「小标题 + 控件」排版。
 *
 * 默认渲染成 <label>，点文字就能聚焦里面的输入框。但内容里只要有一排 button
 * （人物/章节 tag、事件行），就必须传 as="div"：<label> 的默认行为会把落在
 * 非交互区域上的点击转发给内部第一个可标记控件，而 button 也是可标记元素——
 * 于是 tag 行的空白处一点，中招的是第一个 tag 的 onClick，第一位人物/章节
 * 就被误删了。纯输入控件（input/textarea）才吃得到 label 的好处。
 */
export function Labeled({ label, children, as: Tag = 'label' }) {
  return (
    <Tag style={{ display: 'grid', gap: '4px' }}>
      <span className="field-label">{label}</span>
      {children}
    </Tag>
  );
}

/**
 * 描述类输入框：高度跟着内容长，全文一次摊开，不在框里出现滚动条。
 * rows 只是空内容时的最小行数；一旦写满，框就继续往下长（检查器整体滚动）。
 *
 * 输入时先量再回调：回调可能触发重渲染，等下一帧再量会闪一下。
 * 高度用 border-box 口径（项目全局 box-sizing），所以要把上下边框补进去，
 * 否则 scrollHeight 正好差这两像素，刚好多出一条滚动条。
 */
export function AutoTextarea({
  value, defaultValue, onChange, rows = 3, className = 'inp', ...rest
}) {
  const ref = useRef(null);

  const fit = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    const border = el.offsetHeight - el.clientHeight;
    el.style.height = `${el.scrollHeight + border}px`;
  }, []);

  // 切换对象、载入存档等外部变化后重新量一次
  useLayoutEffect(fit, [fit, value, defaultValue]);

  // 窗口变窄时同一段文字会折成更多行，高度要跟着重算
  useEffect(() => {
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [fit]);

  return (
    <textarea
      {...rest}
      ref={ref}
      className={`${className} auto-grow`}
      rows={rows}
      value={value}
      defaultValue={defaultValue}
      onChange={(e) => {
        fit();
        onChange?.(e);
      }}
    />
  );
}

/** 从任何详情页回到世界概览 */
export function BackToOverview() {
  const openOverview = useStore((s) => s.openOverview);
  return (
    <button
      className="btn btn-ghost"
      style={{ marginTop: '10px' }}
      onClick={() => openOverview()}
    >
      ← 返回概览
    </button>
  );
}

/**
 * 检查器里的配图：占满可用宽度、保持原始比例。
 * 外面留一圈内衬和描边，既贴边又不至于真的顶到面板边缘。
 */
export function ItemImage({ src }) {
  const url=useStore(s=>s.project?.scenery?.assets[src]?.src);
  return (
    <div className="insp-image">
      <img src={url??src} alt="" />
    </div>
  );
}

/**
 * 按名字或别名检索人物。exclude 里的 id 不进结果。
 *
 * 名字开头命中的排在名字中间命中的前面，都排在只命中别名的前面：
 * 敲「威尔逊」时正主该在第一条，而别名里带这两个字的另一位要沉到后面去。
 * 同分的保持录入先后（sort 稳定），不再另排。
 *
 * 编年史的按姓名筛也走这一套：「搜得到谁」在两处必须一致。
 */
export function searchCharacters(characters, query, exclude = []) {
  const key = query.trim().toLowerCase();
  if (!key) return [];
  const scored = [];
  for (const c of characters) {
    if (exclude.includes(c.id)) continue;
    const name = c.name.toLowerCase();
    const aliases = (c.aliases ?? []).map((a) => a.toLowerCase());
    const rank = name.startsWith(key) ? 0
      : name.includes(key) ? 1
        : aliases.some((a) => a.includes(key)) ? 2 : -1;
    if (rank >= 0) scored.push({ c, rank });
  }
  scored.sort((a, b) => a.rank - b.rank);
  return scored.map((x) => x.c);
}

/**
 * 按标签检索事件里的 tag。标签内联在事件上（{ label, text }），不是独立实体：
 * 这里把全部事件上的标签按完整 label 去重聚合成候选，text 只留第一条做预览，
 * count 是带这个标签的事件数。排序与 searchCharacters 同一梯队：label 开头命中 →
 * label 中间命中 → 只命中 text，同分按事件数多者在前。忽略首尾空格与大小写。
 * 部分命中只是用来找出候选；拿候选建章用完整 label（chapterFromTag → eventsWithTag），
 * 「搜得到」与「筛得着」在两处一致的道理与 searchCharacters 相同。
 */
export function searchTags(events, query) {
  const key = query.trim().toLowerCase();
  if (!key) return [];
  const byLabel = new Map();
  for (const ev of events) {
    for (const t of ev.tags ?? []) {
      const label = String(t.label).trim();
      const norm = label.toLowerCase();
      if (!norm) continue;
      const hit = byLabel.get(norm);
      if (hit) hit.count += 1;
      else byLabel.set(norm, { label, text: String(t.text ?? ''), count: 1 });
    }
  }
  const scored = [];
  for (const t of byLabel.values()) {
    const label = t.label.toLowerCase();
    const text = t.text.toLowerCase();
    const rank = label.startsWith(key) ? 0 : label.includes(key) ? 1 : text.includes(key) ? 2 : -1;
    if (rank >= 0) scored.push({ t, rank });
  }
  scored.sort((a, b) => a.rank - b.rank || b.t.count - a.t.count);
  return scored.map((x) => x.t);
}

/**
 * 挂人时的候选：已经挂上的不再出现。
 * 不截断条数——菜单本身限高并可滚动，按条数截断只会让第 9 个以后的名字永远选不到。
 */
function matchCharacters(characters, taken, query) {
  return searchCharacters(characters, query, taken);
}

/**
 * 「涉及人物」：常态只列出已经挂上的那几位，其余的去搜索里找。
 *
 * 早先的写法是把项目里所有人物铺成一排可勾的 tag。人物一多，检查器里先长出一面
 * 别人的名字墙，真正要看的「这条事件都有谁」被淹在里面；而且没挂上的人跟挂上的人
 * 只差一点描边颜色，扫一眼分不出。现在反过来：已选的留成 tag，没选的只在敲了字之后
 * 才作为候选浮出来，一个都不敲就一个都不显示。
 *
 * 名字与别名一起搜——史料里同一个人常以称号出现，只认正名会搜不到。
 *
 * 它是受控的——结果由调用方写回数据，所以新建事件（写草稿）与编辑已有事件（写数据）
 * 共用一套，差别只在往哪儿写。
 *
 * @param {string[]} ids 已挂上的人物 id
 * @param {(ids: string[]) => void} onChange 变化后的完整清单
 */
export function CharacterPicker({ ids = [], onChange }) {
  const project = useStore((s) => s.project);
  const characters = project?.characters ?? [];
  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);
  const [hit, setHit] = useState(0);

  const picked = ids.map((id) => characters.find((c) => c.id === id)).filter(Boolean);
  const cands = matchCharacters(characters, ids, query);
  // 输着字且光标还在框里时才展开候选；面板一失焦就收，免得挡住下面的字段
  const open = focused && query.trim().length > 0;

  // 候选可能比菜单高；键盘移到看不见的那条时把它滚进视野
  const hitRef = useRef(null);
  useEffect(() => {
    hitRef.current?.scrollIntoView({ block: 'nearest' });
  }, [hit, query]);

  const add = (id) => {
    onChange([...ids, id]);
    setQuery('');
    setHit(0); // 候选换了一批，高亮位要退回第一条，否则会指到不存在的那一行上
  };

  const onKeyDown = (e) => {
    // 输入法还在组字时，回车是在确认候选字，不是在选人物
    if (e.nativeEvent.isComposing) return;
    if (e.key === 'Escape') {
      setQuery('');
      e.currentTarget.blur();
      return;
    }
    if (!cands.length) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHit((i) => (i + 1) % cands.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHit((i) => (i - 1 + cands.length) % cands.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      add(cands[Math.min(hit, cands.length - 1)].id);
    }
  };

  if (!characters.length) {
    return <p className="insp-hint">还没有人物，在顶栏的「人物」先新建一个吧。</p>;
  }

  return (
    <div className="char-pick">
      {picked.length === 0 ? (
        <p className="insp-hint">目前还没有人物，手动添加一个吧</p>
      ) : (
        <div className="chips">
          {picked.map((c) => (
            <button
              key={c.id}
              type="button"
              className={`chip on${c.color ? ' own' : ''}`}
              style={c.color ? { '--chip-color': c.color } : undefined}
              title="点一下从这条事件里移除"
              onClick={() => onChange(ids.filter((x) => x !== c.id))}
            >
              <span className="chip-name">{c.name}</span>
              <span className="chip-x">✕</span>
            </button>
          ))}
        </div>
      )}

      <div className="char-search">
        <input
          className="inp"
          type="text"
          value={query}
          placeholder="搜索人物（名字或别名）"
          onChange={(e) => { setQuery(e.target.value); setHit(0); }}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onKeyDown={onKeyDown}
        />
        {open && (
          <div className="char-menu">
            {cands.length === 0 ? (
              <p className="char-none">没有匹配的人物</p>
            ) : (
              cands.map((c, i) => (
                <button
                  key={c.id}
                  ref={i === hit ? hitRef : null}
                  type="button"
                  className={`char-opt${i === hit ? ' hit' : ''}`}
                  // 按下时挡掉默认行为，别让候选抢走输入框的焦点：
                  // 一失焦候选就收起来，紧接着的 click 落在一张已经不存在的列表上，点了白点
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() => setHit(i)}
                  onClick={() => add(c.id)}
                >
                  <i className="char-dot" style={{ background: c.color }} />
                  <span className="char-name">{c.name}</span>
                  {c.aliases?.length > 0 && <span className="char-alias">{c.aliases.join('、')}</span>}
                </button>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * 章节候选：已经挂上的不再出现；名字开头命中的排在名字中间命中的前面。
 * 不截断条数，理由同人物候选：菜单自己会滚动，截断只会让后面的章节选不到。
 */
function matchGroups(groups, taken, query) {
  const key = query.trim().toLowerCase();
  if (!key) return [];
  const scored = [];
  for (const g of groups) {
    if (taken.includes(g.id)) continue;
    const name = g.name.toLowerCase();
    const rank = name.startsWith(key) ? 0 : name.includes(key) ? 1 : -1;
    if (rank >= 0) scored.push({ g, rank });
  }
  scored.sort((a, b) => a.rank - b.rank);
  return scored.map((x) => x.g);
}

/**
 * 「所属章节」：与「涉及人物」同一套搜索下拉——常态只列出已经挂上的章节，
 * 其余的在搜索框里敲字才浮出来。
 *
 * 早先这里把项目里每一章都铺成一排可勾的 tag，没挂上的章节也留在原地（只差描边），
 * 于是「威廉二世」这一章会出现在每一条事件下面，看上去像所有事件都属于他。
 * 现在没挂上的章节在界面上完全不占位置，一条事件属于哪几章，看到的就只有哪几章。
 *
 * 一条事件可以同时挂进多章；点已完成章节上的 ✕ 或再搜一次即可摘掉。
 *
 * @param {string[]} ids 已挂上的章节 id
 * @param {(ids: string[]) => void} onChange 变化后的完整清单
 */
export function GroupPicker({ ids = [], onChange }) {
  const project = useStore((s) => s.project);
  const groups = project?.groups ?? [];
  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);
  const [hit, setHit] = useState(0);

  const picked = ids.map((id) => groups.find((g) => g.id === id)).filter(Boolean);
  const cands = matchGroups(groups, ids, query);
  // 输着字且光标还在框里时才展开候选；一失焦就收，免得挡住下面的字段
  const open = focused && query.trim().length > 0;

  // 候选可能比菜单高；键盘移到看不见的那条时把它滚进视野
  const hitRef = useRef(null);
  useEffect(() => {
    hitRef.current?.scrollIntoView({ block: 'nearest' });
  }, [hit, query]);

  const add = (id) => {
    onChange([...ids, id]);
    setQuery('');
    setHit(0); // 候选换了一批，高亮位要退回第一条，否则会指到不存在的那一行上
  };

  const onKeyDown = (e) => {
    // 输入法还在组字时，回车是在确认候选字，不是在选章节
    if (e.nativeEvent.isComposing) return;
    if (e.key === 'Escape') {
      setQuery('');
      e.currentTarget.blur();
      return;
    }
    if (!cands.length) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHit((i) => (i + 1) % cands.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHit((i) => (i - 1 + cands.length) % cands.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      add(cands[Math.min(hit, cands.length - 1)].id);
    }
  };

  if (!groups.length) {
    return <p className="insp-hint">还没有章节。在顶栏的「章节」先新建一个吧。</p>;
  }

  return (
    <div className="char-pick">
      {picked.length === 0 ? (
        <p className="insp-hint">目前还没有所属章节，手动添加一个吧</p>
      ) : (
        <div className="chips">
          {picked.map((g) => (
            <button
              key={g.id}
              type="button"
              className="chip on"
              title="点一下从这一章里移除"
              onClick={() => onChange(ids.filter((x) => x !== g.id))}
            >
              <span className="chip-name">{g.name}</span>
              <span className="chip-x">✕</span>
            </button>
          ))}
        </div>
      )}

      <div className="char-search">
        <input
          className="inp"
          type="text"
          value={query}
          placeholder="搜索章节"
          onChange={(e) => { setQuery(e.target.value); setHit(0); }}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onKeyDown={onKeyDown}
        />
        {open && (
          <div className="char-menu">
            {cands.length === 0 ? (
              <p className="char-none">没有匹配的章节</p>
            ) : (
              cands.map((g, i) => (
                <button
                  key={g.id}
                  ref={i === hit ? hitRef : null}
                  type="button"
                  className={`char-opt${i === hit ? ' hit' : ''}`}
                  // 与人物候选同一个坑：按下时挡住默认行为，别让候选抢走输入框焦点
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() => setHit(i)}
                  onClick={() => add(g.id)}
                >
                  <span className="char-name">{g.name}</span>
                  <span className="char-alias">{g.eventIds?.length ?? 0} 条事件</span>
                </button>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * 年份输入：空 = 该端开放（自始 / 至今）。
 *
 * 用 defaultValue 而不是 value：年份是敲出来的，受控的话每敲一个字符都会回写数据，
 * 「19」→「191」→「1914」中途的每一次都会被当成一次内容改动，触发整层重建。
 * 失焦或回车才提交，中间态留在输入框里。
 *
 * @param {number|null} value 当前年份
 * @param {(year: number|null) => void} onChange
 * @param {string} placeholder 空值时的提示语（自始 / 至今）
 */
export function YearInput({ value, onChange, placeholder = '自始' }) {
  const shown = value ?? '';
  const ref = useRef(null);

  // 外部值变了（例如换到另一条内容）就同步到输入框；正在输入时不打断
  useEffect(() => {
    if (ref.current && document.activeElement !== ref.current) ref.current.value = shown;
  }, [shown]);

  const commit = (input) => {
    const text = input.value.trim();
    if (!text) {
      input.value = '';
      onChange(null);
      return;
    }
    // 只认十进制：Number() 还会把 0x10、1e3 当成合法年份，界面显示的与实际存入的对不上
    const n = /^[-+]?(?:\d+\.?\d*|\.\d+)$/.test(text) ? Number(text) : NaN;
    if (!Number.isFinite(n)) {
      input.value = shown;
      return;
    }
    input.value = String(n);
    onChange(n);
  };

  return (
    <input
      ref={ref}
      className="inp"
      type="text"
      inputMode="numeric"
      placeholder={placeholder}
      defaultValue={shown}
      onBlur={(e) => commit(e.target)}
      onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) e.target.blur(); }}
    />
  );
}

/**
 * 事件 / 人物的时间输入：Y、YM、YMD、YMDH、YMDHM、YMDHMS 都可，空格后写备注。
 *
 * 与 YearInput 一样失焦或回车才提交；提交后只把各段补零并回写，没写的月日时分秒不会补。
 * 日期与小时之间必须用 T——空格留给备注。非法输入退回上一次的有效值。
 *
 * @param {string|null} value 规范时间串
 * @param {(value: string|null) => void} onChange
 * @param {string} placeholder 空值时的提示语
 */
export function TimeInput({ value, onChange, placeholder = '如 1914、1914-06、1914-06-28T08:30' }) {
  const shown = normalizeTime(value) ?? '';
  const ref = useRef(null);

  // 外部值变了（例如切换到另一条事件）就同步到输入框；正在输入时不打断
  useEffect(() => {
    if (ref.current && document.activeElement !== ref.current) ref.current.value = shown;
  }, [shown]);

  const commit = (raw) => {
    const text = raw.trim();
    if (!text) {
      if (ref.current) ref.current.value = '';
      onChange(null);
      return;
    }
    const normalized = normalizeTime(text);
    if (!normalized) {
      if (ref.current) ref.current.value = shown;
      return;
    }
    if (ref.current) ref.current.value = normalized;
    onChange(normalized);
  };

  return (
    <input
      ref={ref}
      className="inp"
      type="text"
      spellCheck={false}
      placeholder={placeholder}
      defaultValue={shown}
      title="格式：1914 / 1914-06 / 1914-06-28 / 1914-06-28T08 / 1914-06-28T08:30 / 1914-06-28T08:30:15；空格后可写备注"
      onBlur={(e) => commit(e.target.value)}
      onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) e.target.blur(); }}
    />
  );
}

/**
 * 经纬度输入：失焦或回车提交，并夹到合法区间。
 * 用 value 做 key 是为了让球面重新选点或提交后的规范值能立刻回显——
 * 输入框在编辑过程中保持非受控，不会每敲一个字符就回写 store。
 */
export function CoordInput({ id, value, min, max, onChange, placeholder = '' }) {
  const shown = typeof value === 'number' ? value.toFixed(4) : '';
  const commit = (raw, input) => {
    const text = raw.trim();
    const n = Number(text);
    if (!text || !Number.isFinite(n)) {
      input.value = shown;
      return;
    }
    onChange(Math.min(max, Math.max(min, n)));
  };
  return (
    <input
      id={id}
      key={shown}
      className="inp"
      type="text"
      inputMode="decimal"
      placeholder={placeholder}
      defaultValue={shown}
      onBlur={(e) => commit(e.target.value, e.target)}
      onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) e.target.blur(); }}
    />
  );
}

/**
 * 标签编辑器：展示性注记 { label, text } 的增删改。受控组件——结果由调用方写回
 * （新建事件写 store 草稿、编辑事件写本地草稿），与 CharacterPicker 同一套约定。
 * 本组件定义在模块层：定义进组件函数体会因函数身份每次变化导致内部状态重置
 * （见 EventEditor 里 RelationFields 的注释，同一坑）。
 */
export function TagEditor({ tags = [], onChange }) {
  const patch = (i, key, value) => {
    onChange(tags.map((t, j) => (j === i ? { ...t, [key]: value } : t)));
  };
  return (
    <div className="tag-edit">
      {tags.length === 0 ? (
        <p className="insp-hint">暂无标签。标签仅有展示作用。</p>
      ) : (
        <div className="tag-rows">
          {tags.map((t, i) => (
            <div key={i} className="tag-row">
              <input
                className="inp"
                value={t.label}
                placeholder="标签名"
                onChange={(e) => patch(i, 'label', e.target.value)}
              />
              <input
                className="inp"
                value={t.text}
                placeholder="内容"
                onChange={(e) => patch(i, 'text', e.target.value)}
              />
              <button
                type="button"
                className="btn btn-mini"
                title="移除这个标签"
                onClick={() => onChange(tags.filter((_, j) => j !== i))}
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      )}
      <button
        type="button"
        className="btn btn-mini"
        onClick={() => onChange([...tags, { label: '', text: '' }])}
      >
        ＋ 添加标签
      </button>
    </div>
  );
}

/**
 * 标签阅读态：一排小 chip，只显示 label，完整 text 放在 title 里（悬停可看）。
 * max 限制展示条数，余下的折成 +N——长卷卡片空间小，两个足够看出有注记，
 * 悬停 +N 可看到被折起的标签名。chip 渲染成 span 而不是 button：长卷卡片本身就是
 * button，里面再嵌交互元素会把点击语义搅乱；这里只是展示，不需要自己的点击行为。
 */
export function TagChips({ tags = [], max = 0 }) {
  if (!tags.length) return null;
  const shown = max > 0 ? tags.slice(0, max) : tags;
  const extra = tags.length - shown.length;
  return (
    <span className="tag-chips">
      {shown.map((t, i) => (
        <span key={i} className="tag-chip" title={`${t.label}:${t.text}`}>{t.label}</span>
      ))}
      {extra > 0 && (
        <span
          className="tag-chip tag-more"
          title={tags.slice(max).map((t) => `${t.label}:${t.text}`).join('\n')}
        >
          +{extra}
        </span>
      )}
    </span>
  );
}
