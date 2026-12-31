import {ancestry,pointOf,placeImage} from '../core/places.js';
import { timeTicks } from '../core/timeline.js';
import { formatTime, timeYear } from '../core/datetime.js';

// 图志地名索引。坐标是现实城市或地标的近似中心，不是游戏公布的精确坐标。
// 参考 https://1999.fivood.com/剧情概要/主线故事 及其活动章节、角色剧情目录。
// 保持已有 11 个书页 ID 与匹配顺序。下属场景仅供查阅，不以文本猜测事件归属。
export const siteScenes = {
  london: ['泰晤士河', '巴特锡公园', '摄政街', '卡纳比街', '雷米特杯展厅', '伦敦东区十字街', '卡姆登镇', '雷蒙内尔宅邸'],
  chicago: ['瓦尔登湖酒吧', '槲寄生庄园'],
  vienna: ['维也纳分离派之家', '艺术沙龙', '多瑙黎明号终点'],
  paris: ['巴黎圣母院', '凯旋门', '空中巴黎'],
  island: ['阿派朗岛', '爱琴海火山岛'],
  don: ['渡河口村', '红柳树村', '别列格勒', '琥珀屋'],
  // 旧书页的中心实际在英格兰格拉斯顿伯里，沿用已有分区，避免第十四章改归属。
  wales: ['威尔士妖精莓果园', '格拉斯顿伯里', '银杖剧团'],
  mons: ['西线战场', '299高地'],
  paulo: ['芝诺基地', '贫民区', '荣军院', '上校庄园'],
  ushuaia: ['火地岛', '科马拉监狱'],
  south: ['罗斯岛', '麦克默多湾', '南极遗址城'],
  florence: ['佛罗伦萨'],
  'san-francisco': ['海特街', '新纪元集市', '地下乐园'],
  'los-angeles': ['唐人街', '神秘学犯罪科'],
  'mexico-city': ['绿松石蛇俱乐部'],
  'buenos-aires': ['国家图书馆', '芝诺布宜诺斯艾利斯分部'],
  sydney: ['悉尼港'],
  uluru: ['乌卢鲁运动场'],
  plesetsk: ['普列谢茨克发射基地', '米尔内'],
  'new-york': ['罗西旺学会灵知博物馆'],
  stockholm: ['桥间之城'],
  glasgow: ['格拉斯哥育幼院'],
};

// 无可靠独立落点、移动场景或异空间。只记名，不把整片地区或同名现实地标当作它们。
export const unlocatedScenes = {
  主线: ['圣洛夫基金会总部', '第一防线学校', '拉普拉斯科算中心', '奥利图欧废弃基地', '白岸学会', '贝罗索斯神秘学学院', '维尔汀的手提箱'],
  绿湖噩梦: ['绿湖营地'],
  行至摩卢旁卡: ['摩卢旁卡村', '毗因陀神庙'],
  朔日手记: ['鄂木斯克以南的草原', '沛城'],
  再见来亚什基: ['来亚什基', '大熊山'],
  '77号往事': ['奇索斯镇', '蓝手帕旅馆'],
  地球上最后的夜晚: ['努库泰澳', '麦黎岛', '自由海风号'],
  '1987宇宙组曲': ['太空'],
  长夜鸣笛: ['多瑙黎明号', '尼卡边境检查站'],
  不老春: ['祝县', '涣州'],
  绿松石蛇俱乐部: ['眼泪之谷', '西伯利亚冰原'],
  人们向何处去: ['玩具箱', '基金会纪念墓园'],
  世纪末尺度: ['诺瓦米奇'],
};

export const sites = [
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

  // 主线、回忆及角色剧情
  ['glasgow', '格拉斯哥', 'GLASGOW', '英国', 55.8642, -4.2518],
  ['rio', '里约热内卢', 'RIO DE JANEIRO', '巴西', -22.9068, -43.1729],
  ['buenos-aires', '布宜诺斯艾利斯', 'BUENOS AIRES', '阿根廷', -34.6037, -58.3816],
  ['kyiv', '基辅', 'KYIV', '乌克兰', 50.4501, 30.5234],
  ['stockholm', '斯德哥尔摩', 'STOCKHOLM', '瑞典', 59.3293, 18.0686],
  ['abydos', '阿拜多斯', 'ABYDOS', '埃及', 26.185, 31.919],
  ['new-york', '纽约', 'NEW YORK', '美国', 40.7128, -74.006],
  // 1.x 行至摩卢旁卡、复兴！乌卢鲁运动会、朔日手记
  ['chandigarh', '昌迪加尔', 'CHANDIGARH', '印度', 30.7333, 76.7794],
  ['melbourne', '墨尔本', 'MELBOURNE', '澳大利亚', -37.8136, 144.9631],
  ['alice-springs', '爱丽丝泉', 'ALICE SPRINGS', '澳大利亚', -23.698, 133.8807],
  ['uluru', '乌卢鲁', 'ULURU', '澳大利亚', -25.3444, 131.0369],
  ['omsk', '鄂木斯克', 'OMSK', '俄罗斯', 54.9885, 73.3242],
  // 2.x 飞驰！明日之城、地球上最后的夜晚、唐人街影话、1987宇宙组曲与联动
  ['san-francisco', '旧金山', 'SAN FRANCISCO', '美国', 37.7749, -122.4194],
  ['sydney', '悉尼', 'SYDNEY', '澳大利亚', -33.8688, 151.2093],
  ['los-angeles', '洛杉矶', 'LOS ANGELES', '美国', 34.0522, -118.2437],
  ['plesetsk', '普列谢茨克', 'PLESETSK', '俄罗斯', 62.9256, 40.5777],
  ['florence', '翡冷翠', 'FLORENCE', '意大利', 43.7696, 11.2558],
  ['athens', '雅典', 'ATHENS', '希腊', 37.9838, 23.7275],
  // 3.x 长夜鸣笛、绿松石蛇俱乐部
  ['istanbul', '伊斯坦布尔', 'ISTANBUL', '土耳其', 41.0082, 28.9784],
  ['budapest', '布达佩斯', 'BUDAPEST', '匈牙利', 47.4979, 19.0402],
  ['mexico-city', '墨西哥城', 'MEXICO CITY', '墨西哥', 19.4326, -99.1332],
].map(([id, name, en, country, lat, lng]) => ({
  id,
  name,
  en,
  country,
  lat,
  lng,
  scene: true,
  scenes: siteScenes[id] ?? [],
}));

export function siteFor(e) {
  if (e.lat == null || e.lng == null) return null;
  const known = sites.find((p) => Math.abs(p.lat - e.lat) < 0.45 && Math.abs(p.lng - e.lng) < 0.65);
  if (known) return known;
  return {
    scene: true,
    id: e.lat + ',' + e.lng,
    lat: e.lat,
    lng: e.lng,
    name: e.lat.toFixed(2) + '°, ' + e.lng.toFixed(2) + '°',
    country: '',
    en: '',
  };
}

export function placeSite(root,lat=root.lat,lng=root.lng) {
  return {id:'place:'+root.id,name:root.name,en:root.en||'',country:'',
    lat,lng,scene:true,plate:siteFor(root)?.id};
}

// A place can have a layout before its first event. These records only exist
// in the authoring view and cannot create timeline or camera entries.
export function sceneChoices(project) {
  const events=catalogue({...project,scenery:{assets:project.scenery?.assets}}).filter(e=>e.site?.scene);
  const existing=new Set(events.map(e=>e.site.id));
  for (const place of project.places) {
    if (place.parentId) continue;
    const site=placeSite(place);
    if (!existing.has(site.id)) events.push({
      id:null, layoutOnly:true, place, site, title:place.name, groups:[],
      sceneImage:project.scenery?.assets[place.image]?.src, image:project.scenery?.assets[place.image]?.src, index:0
    });
  }
  return events;
}

// Preview can reuse the dated catalogue while the user drags a layer.
export function sceneFields(world, site, id, fallback) {
  const scenery = world?.sites?.[site?.id];
  const assets = world?.assets;
  const illustration = scenery?.shots?.[id]?.illustration || scenery?.illustration;
  const sceneImage = assets?.[illustration]?.src || fallback;
  return {scenery, assets, sceneImage};
}

export function catalogue(project) {
  const resolve=id=>project.scenery?.assets?.[id]?.src??id;
  const chapters = new Map(),
    people = new Map(project.characters.map((c) => [c.id, c]));
  for (const group of project.groups)
    for (const id of group.eventIds) {
      if (!chapters.has(id)) chapters.set(id, []);
      chapters.get(id).push(group);
    }
  const dated = timeTicks(project);
  return [...dated, ...project.events.filter((e) => timeYear(e.from) == null)].map((e, index) => {
    const path=ancestry(project.places,e.placeId);
    const root=path[0], place=path.at(-1);
    const point=pointOf(path);
    const site=root ? placeSite(root,e.lat??point.lat,e.lng??point.lng) : siteFor(e);
    const placeArt=resolve(placeImage(path,timeYear(e.from)));
    const {scenery,assets,sceneImage} = sceneFields(project.scenery,site,e.id,placeArt);
    const location=path.map(p=>p.name).join(' / ');
    const groups = chapters.get(e.id) ?? [];
    const cast = e.characters.map((id) => people.get(id)).filter(Boolean);
    return {
      ...e, scenery, assets, placeArt,
      image:resolve(e.image)||sceneImage,sceneImage,location,place,
      index,
      site,
      groups,
      cast,
      date: formatTime(e.from) || '日期未定',
      terms: [
        location,place?.description,place?.en,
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

// The regional index is independent of the timeline's character/chapter filter.
export function siteChapters(all, groups, siteId) {
  const first = new Map();
  for (const event of all) {
    if (event.site?.id !== siteId) continue;
    for (const group of event.groups) {
      if (!first.has(group.id)) first.set(group.id, event);
    }
  }
  return groups.filter(group => first.has(group.id)).map(group => ({
    group, start: first.get(group.id),
  }));
}

export function chapterTitle(name) {
  return name.replace(/^\s*第\s*[零〇一二三四五六七八九十百千万两0-9０-９]+\s*章[\s·、.：:—-]*/u, '').trim() || name;
}

// Stay in the selected chapter and location. The surrounding scenes are
// narrative neighbours, never invented coordinates on the globe.
export function sceneRoute(events, current, groupId) {
  const group = current.groups.find(g => g.id === groupId) ?? current.groups[0];
  return events.filter(e => e.site?.id === current.site.id &&
    (group ? e.groups.includes(group) : !e.groups.length));
}

export function sceneWindow(events, current, groupId) {
  const local = sceneRoute(events, current, groupId);
  const start = Math.max(0, Math.min(local.indexOf(current) - 1, local.length - 3));
  return local.slice(start, start + 3);
}
