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

// Tick at calendar boundaries, even during years without any events.
export function yearLabels(events) {
  const start = timestamp(events[0]);
  const end = timestamp(events.at(-1));
  if (!Number.isFinite(start) || !Number.isFinite(end) || end - start < 2 * 365 * 86400000) return [];
  const first = new Date(start).getUTCFullYear();
  const last = new Date(end).getUTCFullYear();
  const step = Math.ceil((last - first) / 7);
  const labels = [{ x: 0, name: String(first) }];
  for (let year = first + step; year <= last; year += step) {
    const date = new Date(0);
    date.setUTCFullYear(year);
    const x = (date.getTime() - start) / (end - start);
    if (x - labels.at(-1).x > 0.105) labels.push({ x, name: String(year) });
  }
  return labels;
}
