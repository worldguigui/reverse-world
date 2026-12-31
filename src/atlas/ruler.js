import { timeParts } from '../core/datetime.js';
// Films have equal widths. Only the engraved ruler encodes elapsed time.
export function timestamp(event) {
  if (!event.from) return null;
  const t = timeParts(event.from);
  const date = new Date(0);
  date.setUTCFullYear(t.year, (t.month ?? 1) - 1, t.day ?? 1);
  date.setUTCHours(t.hour ?? 0, t.minute ?? 0, t.second ?? 0, 0);
  return date.getTime();
}
export function ruler(events) {
  const data = events.map(timestamp);
  const min = data[0],
    max = data.findLast((t) => t != null);
  const timed = Number.isFinite(min) && Number.isFinite(max) && max > min;
  return data.map((v, i) =>
    timed && Number.isFinite(v) ? (v - min) / (max - min) : timed ? 1 : i / Math.max(events.length - 1, 1),
  );
}

const minute = 60000, hour = 60 * minute, day = 24 * hour;
const steps = [
  [365 * day, '一年'], [90 * day, '90天'], [14 * day, '两周'], [day, '一日'],
  [3 * hour, '3小时'], [30 * minute, '30分'], [5 * minute, '5分'],
  [minute, '1分'], [10_000, '10秒'],
];

// Keep a meaningful last stop for sparse archives. Undated and simultaneous
// collections retain their original ordinal slider.
export function timelineRange(events) {
  const times = events.map(timestamp);
  const start = times[0], end = times.findLast(Number.isFinite);
  const span = end - start;
  const levels = [{ length: span, name: '全览' }];
  if (Number.isFinite(start) && span > 0) {
    let gap = span;
    for (let i = 1; i < times.length; i++) {
      const diff = times[i] - times[i - 1];
      if (diff > 0) gap = Math.min(diff, gap);
    }
    for (const [length, name] of steps) {
      if (length < span * .85) levels.push({ length, name });
      if (length <= gap * 3 && levels.length > 1) break;
    }
  }
  return { start, span, levels, points: ruler(events) };
}

export function timelineWindow(range, level, index) {
  const { start, span, levels, points } = range;
  if (!level) return { start, length: span, points };
  const length = levels[level].length;
  const fraction = length / span;
  const left = Math.max(0, Math.min(1 - fraction, points[index] - fraction / 2));
  return {
    start: Math.round(start + left * span), length,
    points: points.map(x => {
      const relative = (x - left) / fraction;
      if (Math.abs(relative - 1) < 1e-7) return 1;
      return Math.abs(relative) < 1e-7 ? 0 : relative;
    }),
  };
}

const pad = n => String(n).padStart(2, '0');
const nice = (n, choices) => choices.find(x => x >= n) ?? Math.ceil(n);

// Labels follow UTC calendar boundaries. Months are stepped by calendar month,
// never by adding a fixed number of milliseconds.
export function calendarLabels(start, length, width) {
  if (!Number.isFinite(start) || !(length > 0)) return [];
  const spacing = length / Math.max(2, Math.floor(width / (width < 500 ? 70 : 105)));
  const labels = [];
  const stamp = new Date(start);
  let next, format;
  if (spacing >= 185 * day) {
    const stride = nice(spacing / (366 * day), [1, 2, 5, 10, 25, 50, 100]);
    stamp.setUTCFullYear(Math.floor(stamp.getUTCFullYear() / stride) * stride, 0, 1);
    stamp.setUTCHours(0, 0, 0, 0);
    next = () => stamp.setUTCFullYear(stamp.getUTCFullYear() + stride);
    format = () => String(stamp.getUTCFullYear());
  } else if (spacing >= 23 * day) {
    const stride = nice(spacing / (31 * day), [1, 2, 3, 6, 12]);
    stamp.setUTCMonth(Math.floor(stamp.getUTCMonth() / stride) * stride, 1);
    stamp.setUTCHours(0, 0, 0, 0);
    next = () => stamp.setUTCMonth(stamp.getUTCMonth() + stride);
    format = () => stamp.getUTCFullYear() + '.' + pad(stamp.getUTCMonth() + 1);
  } else {
    const stride = nice(spacing, [1000, 2000, 5000, 10000, 15000, 30000,
      minute, 2*minute, 5*minute, 10*minute, 15*minute, 30*minute,
      hour, 2*hour, 3*hour, 6*hour, 12*hour, day, 2*day, 3*day, 7*day, 14*day, 21*day]);
    stamp.setTime(Math.floor(start / stride) * stride);
    next = () => stamp.setTime(stamp.getTime() + stride);
    format = () => {
      const date = pad(stamp.getUTCMonth() + 1) + '.' + pad(stamp.getUTCDate());
      if (stride >= day) return date;
      const clock = pad(stamp.getUTCHours()) + ':' + pad(stamp.getUTCMinutes());
      if (stride < minute) return clock + ':' + pad(stamp.getUTCSeconds());
      return length > day ? date + ' ' + clock : clock;
    };
  }
  for (; stamp.getTime() <= start + length; next()) {
    const x = (stamp.getTime() - start) / length;
    if (x >= 0) labels.push({ x, name: format() });
  }
  return labels;
}
