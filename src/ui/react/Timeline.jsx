import { useRef } from 'react';
import { useStore } from '../../store/index.js';
import { useProjectRevision } from './hooks.js';
import { timeDomain, timeTicks, formatYear } from '../../core/timeline.js';
import { formatTime, timeYear } from '../../core/datetime.js';
import { isViewFiltered } from '../../core/project.js';
import { Chronicle } from './Chronicle.jsx';

/**
 * 底部时间轴：一条按时间线性铺开的轴 + 一根可拖的游标，外加编年史入口。
 *
 * 轴上没有「槽位」这个概念——刻度由事件自己的年份算出来，游标是一根连续的数轴。
 * 定义域里一条带时间的对象都没有时整根轴不出现：纯地理的世界不需要叙事轴。
 */
export function Timeline() {
  const project = useStore((s) => s.project);
  const cursor = useStore((s) => s.cursor);
  const stepCursor = useStore((s) => s.stepCursor);
  const jumpToEvent = useStore((s) => s.jumpToEvent);
  const setChronicleOpen = useStore((s) => s.setChronicleOpen);
  const toggleChronicle = useStore((s) => s.toggleChronicle);
  const viewFilter = useStore((s) => s.viewFilter);
  useProjectRevision(); // 事件的年份改了，轴上的刻度要跟着重排

  const trackRef = useRef(null);
  const dragging = useRef(false);

  const domain = timeDomain(project);
  // 收窄视图只收窄画在轴上的刻度：轴的跨度与游标照旧，拖与点都不受影响。
  // 选中的章节与实时人物筛都在 viewFilter 里，轴上与长卷看到的是同一批事件
  const ticks = timeTicks(project, viewFilter);
  const filtering = isViewFiltered(viewFilter);
  const span = domain ? domain.end - domain.start : 0;
  const posOf = (year) => (span > 0 ? ((year - domain.start) / span) * 100 : 0);

  if (!project || !domain) return null;

  const yearAt = (clientX) => {
    const r = trackRef.current?.getBoundingClientRect();
    if (!r || r.width < 2) return null;
    const t = Math.min(Math.max((clientX - r.left) / r.width, 0), 1);
    return domain.start + t * span;
  };

  const scrub = (clientX) => {
    const y = yearAt(clientX);
    if (y != null) useStore.getState().setCursorYear(y);
  };

  const onPointerDown = (e) => {
    // 只有主键/第一根手指拖游标；右键与中键要留给浏览器和后续交互
    if (e.button !== 0 || !e.isPrimary) return;
    // 点在刻度上就交给刻度自己处理，别在这里又拖一次游标
    if (e.target.closest('.tl-tick')) return;
    dragging.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    scrub(e.clientX);
  };
  const onPointerMove = (e) => { if (dragging.current) scrub(e.clientX); };
  const onPointerUp = (e) => {
    dragging.current = false;
    e.currentTarget.releasePointerCapture?.(e.pointerId);
  };

  return (
    <>
      <Chronicle />

      <div className="tl-inner">
        {/* 读数只报游标停在哪一年。「讲的是哪一条」由长卷高亮与检查器说了算——
            这里再报一遍事件标题就是第三个信号，同年里挤着好几条时它挑不准，
            反倒与另外两处打架 */}
        <div className="tl-readout">
          <span className="tl-year">{formatYear(cursor)}</span>
          {ticks.length === 0 && (
            <span className="tl-near">{filtering ? '筛选内没有事件' : '还没有事件'}</span>
          )}
        </div>

        <button className="tl-arrow" aria-label="上一个刻度 (←)" onClick={() => stepCursor(-1)}>◀</button>

        <div
          className="tl-track"
          ref={trackRef}
          aria-description="拖动游标，或单击轴上任意一年"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          {ticks.map((t, i) => {
            // 事件时间精确到秒，但轴只按年铺开：这里取年份再定位
            const fromYear = timeYear(t.from);
            const endYear = timeYear(t.to);
            // 有终点的刻度拉一根横线表示区间；没有终点就只是孤零零一个点
            const end = endYear != null && endYear > fromYear ? endYear : null;
            const atCursor = Math.abs(fromYear - cursor) < (span > 0 ? span * 0.004 : 1);
            return (
              <span key={t.id}>
                {end != null && (
                  <span
                    className="tl-span"
                    style={{ left: `${posOf(fromYear)}%`, width: `${posOf(end) - posOf(fromYear)}%` }}
                  />
                )}
                <button
                  className={`tl-tick${atCursor ? ' at-cursor' : ''}`}
                  style={{
                    left: `${posOf(fromYear)}%`,
                    // 同年（乃至同刻度堆里）的刻度叠在同一个 x 上，DOM 后面的会盖住
                    // 前面的——不反转的话点到的永远是堆里最晚的那条。按渲染序倒着
                    // 给 z-index，先发生的沉到上层：点轴得到的是最早的一条
                    zIndex: ticks.length - i,
                  }}
                  aria-label={`${t.title} · ${formatTime(t.from)}`}
                  // 与事件清单的「看」同一套：跳过去的同时把长卷拉起来，
                  // 高亮与滚动到选中条才有落脚处（刻度本就在当前视图内，不用退筛选）
                  onClick={() => { setChronicleOpen(true); jumpToEvent(t.id); }}
                />
              </span>
            );
          })}
          <span className="tl-cursor" style={{ left: `${posOf(cursor)}%` }} />
        </div>

        <button className="tl-arrow" aria-label="下一个刻度 (→)" onClick={() => stepCursor(1)}>▶</button>

        <button className="tl-arrow" id="tl-chronicle" aria-label="编年史长卷：全部事件" onClick={toggleChronicle}>📜</button>
      </div>
    </>
  );
}
