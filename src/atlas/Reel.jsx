import { useMemo, useRef, useState } from 'react';
import { IconButton } from 'archive-ui-react';
import { formatTime } from '../core/datetime.js';

import { ruler, timestamp, yearLabels } from './ruler.js';
function tick(event, span) {
  if (!event.from) return '—';
  const [date, clock] = formatTime(event.from).split(' ');
  return span > 86400000 * 360
    ? date.split('.')[0]
    : span > 86400000
      ? date.slice(date.indexOf('.') + 1)
      : clock || date;
}

export function Reel({ events, index, choose, playing, toggle, pause }) {
  const [preview, setPreview] = useState(null);
  const dragging = useRef(false);
  const positions = useMemo(() => ruler(events), [events]);
  const span = timestamp(events.at(-1)) - timestamp(events[0]);
  const i = preview != null && events[preview] ? preview : index;
  const event = events[i];
  const [day, clock] = event.date.split(' ');
  function seek(e, commit = false) {
    const r = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    let best = 0;
    for (let j = 1; j < positions.length; j++)
      if (Math.abs(x - positions[j]) < Math.abs(x - positions[best])) best = j;
    if (commit) {
      dragging.current = false;
      setPreview(null);
      choose(events[best]);
    } else setPreview(best);
  }
  const labels = yearLabels(events);
  const useEventLabels = labels.length === 0;
  for (let j = 0; useEventLabels && j < events.length; j++) {
    const name = tick(events[j], span),
      prev = labels.at(-1);
    if (!prev || (positions[j] - prev.x > 0.13 && name !== prev.name)) labels.push({ x: positions[j], name });
  }
  const touch = useRef(null);
  const lastWheel = useRef(0);
  return (
    <footer className="reel">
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
        onWheel={(e) => {
          const distance = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
          if (Math.abs(distance) < 3 || e.timeStamp - lastWheel.current < 180) return;
          lastWheel.current = e.timeStamp;
          choose(events[index + Math.sign(distance)]);
        }}
        onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
        onTouchEnd={(e) => {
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
              <span>{e.title}</span>
            </button>
          );
        })}
      </div>
      <div className="ruler">
        {positions.map((x, j) => (
          <i key={j} style={{ left: x * 100 + '%' }} />
        ))}
        {labels.map(({ name, x }) => (
          <span key={x} style={{ left: x * 100 + '%' }}>
            {name}
          </span>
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
    </footer>
  );
}
