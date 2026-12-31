import { useEffect, useMemo, useRef, useState } from 'react';
import { IconButton } from 'archive-ui-react';
import { calendarLabels, timelineRange, timelineWindow } from './ruler.js';

export function Reel({ events, index, choose, playing, toggle, pause }) {
  const [preview, setPreview] = useState(null);
  const dragging = useRef(false);
  const rulerRef = useRef(null);
  const [width, setWidth] = useState(800);
  const [level, setLevel] = useState(0);
  const range = useMemo(() => timelineRange(events), [events]);
  const max = range.levels.length - 1;
  const scale = Math.min(level, max);
  const { start, length, points: positions } = timelineWindow(range, scale, index);
  const labels = calendarLabels(start, length, width);
  const minor = labels.slice(1).flatMap((label, j) => {
    const x = labels[j].x;
    const gap = label.x - x;
    const divisions = gap * width > 130 ? 10 : 5;
    return Array.from({ length: divisions - 1 }, (_, k) => x + gap * (k + 1) / divisions);
  });
  const pinch = useRef(null);
  const touch = useRef(null);
  const lastWheel = useRef(-Infinity);
  const lastZoom = useRef(-Infinity);
  const zoom = delta => {
    if (!dragging.current) setLevel(prev => Math.max(0, Math.min(max, prev + delta)));
  };
  useEffect(() => {
    const node = rulerRef.current;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(node);
    function wheel(e) {
      if (!(node.parentElement.contains(e.target) || e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      if (!e.deltaY || e.timeStamp - lastZoom.current < 105 || dragging.current) return;
      lastZoom.current = e.timeStamp;
      setLevel(prev => Math.max(0, Math.min(max, prev - Math.sign(e.deltaY))));
    }
    const footer = node.closest('footer');
    footer.addEventListener('wheel', wheel, { passive: false });
    return () => {
      observer.disconnect();
      footer.removeEventListener('wheel', wheel);
    };
  }, [max]);
  const distance = touches => Math.hypot(touches[0].clientX - touches[1].clientX,
    touches[0].clientY - touches[1].clientY);
  function beginPinch(e) {
    if (e.touches.length !== 2) return;
    touch.current = null;
    dragging.current = false;
    setPreview(null);
    pinch.current = distance(e.touches);
  }
  function movePinch(e) {
    if (!pinch.current || e.touches.length !== 2) return;
    const gap = distance(e.touches);
    if (Math.abs(gap - pinch.current) < 26) return;
    zoom(Math.sign(gap - pinch.current));
    pinch.current = gap;
  }
  function endPinch(e) {
    if (!e.touches.length) pinch.current = null;
  }
  const i = preview != null && events[preview] ? preview : index;
  const event = events[i];
  const [day, clock] = event.date.split(' ');
  function seek(e, commit = false) {
    const r = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    let best = index;
    for (let j = 0; j < positions.length; j++)
      if (positions[j] >= 0 && positions[j] <= 1 && Math.abs(x - positions[j]) < Math.abs(x - positions[best])) best = j;
    if (commit) {
      dragging.current = false;
      setPreview(null);
      choose(events[best]);
    } else setPreview(best);
  }
  return (
    <footer className="reel" data-level={scale}
      onTouchStart={beginPinch} onTouchMove={movePinch} onTouchEnd={endPinch} onTouchCancel={endPinch}>
      <div className="transport">
        <IconButton
          variant="ghost"
          aria-label="上一事件"
          disabled={index === 0}
          onClick={() => choose(events[index - 1])}
        >
          ‹
        </IconButton>
        <time>
          {day}
          <small>{clock}</small>
        </time>
        <IconButton
          variant="ghost"
          className="play"
          aria-label={playing ? '暂停' : '播放'}
          onClick={toggle}
          disabled={events.length < 2}
        >
          {playing ? 'Ⅱ' : '▶'}
        </IconButton>
        <IconButton
          variant="ghost"
          aria-label="下一事件"
          disabled={index === events.length - 1}
          onClick={() => choose(events[index + 1])}
        >
          ›
        </IconButton>
      </div>
      <div
        className="strip"
        style={{ '--magnify': 1 + Math.min(4, scale) * .14 }}
        onWheel={(e) => {
          if (e.ctrlKey || e.metaKey) return;
          const distance = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
          if (Math.abs(distance) < 3 || e.timeStamp - lastWheel.current < 180) return;
          lastWheel.current = e.timeStamp;
          choose(events[index + Math.sign(distance)]);
        }}
        onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
        onTouchEnd={(e) => {
          if (touch.current == null || pinch.current) return;
          const dx = e.changedTouches[0].clientX - touch.current;
          if (Math.abs(dx) > 36) choose(events[index - Math.sign(dx)]);
        }}
      >
        {events.slice(Math.max(0, i - 4), i + 5).map((e) => {
          const offset = events.indexOf(e) - i;
          return (
            <button
              className="still"
              style={{ '--offset': offset }}
              key={e.id}
              title={e.date + ' · ' + e.title}
              aria-label={e.title}
              aria-current={offset === 0 ? 'true' : undefined}
              onClick={() => choose(e)}
            >
              {e.image ? (
                <img src={e.image} alt="" />
              ) : (
                <div className="type-plate">{e.site?.en || 'ATLAS'}</div>
              )}
              <small>{String(e.index + 1).padStart(3, '0')}</small>
              {scale > 0 && <em>{e.date}</em>}
              <span>{e.title}</span>
            </button>
          );
        })}
      </div>
      <div className="scale-band">
        <div className="film-winder" style={{ '--turn': (scale * 42) + 'deg' }}>
          <button type="button" className="rewind" title="回到全览" aria-label="重置时间轴"
            onClick={() => setLevel(0)}>
            <svg viewBox="-16 -16 32 32" aria-hidden="true">
              <circle r="14" fill="#b18d58" stroke="#ecd2a4" />
              <circle r="12.2" fill="none" stroke="#6b4d31" strokeWidth=".7" />
              {[0,72,144,216,288].map(a => <circle key={a} transform={'rotate(' + a + ')'}
                cy="-8" r="3.15" fill="#171411" stroke="#ecc788" strokeWidth=".65" />)}
              <circle r="2.5" fill="#422c1f" stroke="#ffe1ae" />
            </svg>
          </button>
          <input type="range" aria-label="时间轴缩放" title={'拖动调节时间跨度 · ' + range.levels[scale].name}
            min="0" max={max} step="1" disabled={!max} value={scale}
            aria-valuetext={range.levels[scale].name}
            onChange={e => setLevel(e.target.valueAsNumber)} />
        </div>
        <div className="ruler" ref={rulerRef} title="滚轮缩放 · 拖动定位">
          {minor.map((x, j) => <u key={j} style={{ left: x * 100 + '%' }} />)}
          {positions.map((x, j) => x >= 0 && x <= 1 && (
            <i key={j} style={{ left: x * 100 + '%' }} />
          ))}
          {labels.map(({ name, x }) => (
            <span key={x} style={{ left: x * 100 + '%' }}>{name}</span>
          ))}
          <b style={{ left: positions[i] * 100 + '%' }} />
          <input
            type="range"
            min={0}
            max={events.length - 1}
            value={i}
            aria-label="时间刻度"
            aria-valuetext={event.date + ' ' + event.title}
            onChange={(e) => {
              if (!dragging.current) choose(events[e.target.valueAsNumber]);
            }}
            onPointerDown={(e) => {
              e.preventDefault();
              if (!e.isPrimary || pinch.current) return;
              pause();
              dragging.current = true;
              e.currentTarget.setPointerCapture(e.pointerId);
              seek(e);
            }}
            onPointerMove={(e) => {
              if (dragging.current) seek(e);
            }}
            onPointerUp={(e) => {
              if (dragging.current) seek(e, true);
            }}
            onLostPointerCapture={() => {
              dragging.current = false;
              setPreview(null);
            }}
          />
        </div>
      </div>
    </footer>
  );
}
