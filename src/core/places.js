// Coordinates remain materialized on events so older readers and the editor agree.
export function ancestry(places, id) {
  const path = [],
    seen = new Set();
  while (id) {
    const place = places.find((p) => p.id === id);
    if (!place || seen.has(id)) throw Error('地点引用不存在或上级关系循环');
    seen.add(id);
    path.unshift(place);
    id = place.parentId;
  }
  return path;
}

export function pointOf(path) {
  const source = path.findLast((p) => p.lat != null && p.lng != null);
  return { lat: source?.lat ?? null, lng: source?.lng ?? null };
}

export function validatePlaces(rows) {
  if (!Array.isArray(rows)) throw Error('地点列表格式错误');
  const ids = new Set();
  for (const p of rows) {
    if (typeof p?.id !== 'string' || !p.id || ids.has(p.id) || typeof p.name !== 'string' || !p.name.trim())
      throw Error('地点名称或编号无效');
    ids.add(p.id);
    if (p.parentId != null && (typeof p.parentId !== 'string' || !p.parentId)) throw Error('地点上级无效');
    if (p.lat != null || p.lng != null) {
      if (!Number.isFinite(p.lat) || Math.abs(p.lat) > 90 || !Number.isFinite(p.lng) || Math.abs(p.lng) > 180)
        throw Error('请填写有效的经纬度或同时留空');
    }
    for (const key of ['description', 'en', 'type', 'image'])
      if (p[key] != null && typeof p[key] !== 'string') throw Error('地点字段错误');
    if (
      p.eras != null &&
      (!Array.isArray(p.eras) ||
        p.eras.some((e) => !Number.isInteger(e?.year) || typeof e.image !== 'string'))
    )
      throw Error('地点年代配图无效');
  }
  for (const p of rows) ancestry(rows, p.id);
  return rows;
}

export function syncPlace(places, event) {
  if (!event.placeId) return event;
  const path = ancestry(places, event.placeId);
  if (event.followPlace) Object.assign(event, pointOf(path));
  return event;
}

export function replacePlaces(project, rows) {
  validatePlaces(rows);
  const points = project.events.map((e) => syncPlace(rows, { ...e }));
  project.places = rows;
  project.events.forEach((e, i) => {
    if (e.followPlace) Object.assign(e, points[i]);
  });
}

export function placeImage(path, year) {
  for (const p of [...path].reverse()) {
    const frame = (p.eras ?? [])
      .filter((e) => year != null && e.year <= year)
      .sort((a, b) => b.year - a.year)[0];
    if (frame || p.image) return frame?.image || p.image;
  }
  return null;
}
