import { timeTicks } from '../core/timeline.js';
import { formatTime, timeYear } from '../core/datetime.js';

// Curated map anchors for the bundled chapters. Keep an exact coordinate fallback for other worlds.
const sites = [
  ['london', '伦敦', 'LONDON', '英国', 51.5085, -0.1203],
  ['chicago', '芝加哥', 'CHICAGO', '美国', 41.918, -87.642],
  ['vienna', '维也纳', 'VIENNA', '奥地利', 48.208, 16.374],
  ['paris', '巴黎', 'PARIS', '法国', 48.86, 2.35],
  ['island', '爱琴海', 'AEGEAN SEA', '希腊', 37.45, 25.35],
  ['don', '顿河', 'DON RIVER', '顿河流域', 49.3, 40.9],
  ['wales', '威尔士', 'WALES', '英国', 51.14, -2.7],
  ['mons', '蒙佩', 'MONS', '比利时', 50.45, 3.95],
  ['paulo', '圣保罗', 'SÃO PAULO', '巴西', -23.57, -46.62],
  ['ushuaia', '乌斯怀亚', 'USHUAIA', '阿根廷', -54.8, -68.3],
  ['south', '南极', 'ANTARCTICA', '罗斯岛', -77.85, 166.67],
].map(([id, name, en, country, lat, lng]) => ({
  id,
  name,
  en,
  country,
  lat,
  lng,
  scene: ['london', 'chicago'].includes(id),
}));

export function siteFor(e) {
  if (e.lat == null || e.lng == null) return null;
  const known = sites.find((p) => Math.abs(p.lat - e.lat) < 0.45 && Math.abs(p.lng - e.lng) < 0.65);
  if (known) return known;
  return {
    id: e.lat + ',' + e.lng,
    lat: e.lat,
    lng: e.lng,
    name: e.lat.toFixed(2) + '°, ' + e.lng.toFixed(2) + '°',
    country: '',
    en: '',
  };
}

export function catalogue(project) {
  const chapters = new Map(),
    people = new Map(project.characters.map((c) => [c.id, c]));
  for (const group of project.groups)
    for (const id of group.eventIds) {
      if (!chapters.has(id)) chapters.set(id, []);
      chapters.get(id).push(group);
    }
  const dated = timeTicks(project);
  return [...dated, ...project.events.filter((e) => timeYear(e.from) == null)].map((e, index) => {
    const site = siteFor(e);
    const groups = chapters.get(e.id) ?? [];
    const cast = e.characters.map((id) => people.get(id)).filter(Boolean);
    return {
      ...e,
      index,
      site,
      groups,
      cast,
      date: formatTime(e.from) || '日期未定',
      terms: [
        e.title,
        e.description,
        site?.country,
        site?.name,
        site?.en,
        ...groups.map((g) => g.name),
        ...cast.flatMap((c) => [c.name, ...c.aliases]),
        ...e.tags.flatMap((t) => [t.label, t.text]),
      ]
        .join(' ')
        .toLowerCase(),
    };
  });
}

export function selectEvent(state, event) {
  return { ...state, id: event.id, region: state.region && !!event.site?.scene };
}

export function sliceBy(events, filter) {
  if (!filter) return events;
  return events.filter((e) => e[filter.field].some((item) => item.id === filter.id));
}
