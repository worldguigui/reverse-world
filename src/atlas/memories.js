import { useEffect, useEffectEvent, useRef } from 'react';

// Captions are concise translations of the accompanying English subtitles.
const memories = {
  photo: ['nod', '嗯，这张照片是我前几天拍的。'],
  case: ['lookDown', '一次意外让我发现，箱子似乎能隔绝“暴雨”，留住上个时代的痕迹。'],
  time: ['lookDown', '也许我只该记录时间，不对眼前的一切倾注感情。'],
  tree: ['amused', '我在爱尔兰和英格兰西南部见过这种树。'],
  map: ['nod', '我在图书馆找到了防空改造的图纸，把缺少的地下通道补在了地图上。'],
  streets: ['nod', '我注意到，这附近有很多种交通方式可选。'],
  weather: ['surprised', '我记得天气预报说，今天这一带不会下雨。'],
  dream: ['lookDown', '每天醒来，睡去，独自在梦里漫游。'],
  music: ['amused', '虽然大家都没什么心情，我倒觉得这首曲子不错。'],
  samples: ['lookDown', '昨晚我试着在岛屿外围采集样本，可探测仪什么也没显示。'],
  records: ['nod', '这里的每一条记录，都能和基金会的档案一一对应。'],
  mission: ['lookDown', '这会是一项长期任务，工作量也很大。'],
  place: ['surprised', '这个地方，绝不像表面看上去那么简单。'],
  umbrella: ['nod', '我可以撑起伞，保护我的同伴。'],
  watch: ['lookDown', '可是，我的手表并没有显示“暴雨”即将来临。'],
  storm: ['lookDown', '“暴雨”会冲走这个时代几乎所有的痕迹。'],
  shelter: ['nod', '我的箱子应该可以暂时收留一些乘客。'],
  files: ['nod', '我找到了记录实验主要步骤的文件。'],
};

const pools = {
  idle: [
    'samples',
    'weather',
    'case',
    'dream',
    'tree',
    'mission',
    'umbrella',
    'watch',
    'time',
    'photo',
    'shelter',
    'storm',
  ],
  globe: ['map', 'place', 'streets', 'tree', 'samples'],
  timeline: ['photo', 'time', 'storm', 'watch'],
  archive: ['records', 'files', 'photo', 'map'],
  record: ['music'],
  hat: ['weather', 'umbrella', 'watch'],
  face: ['dream', 'samples', 'mission', 'tree'],
  coat: ['case', 'shelter', 'map', 'files'],
};

export function pickMemory(topic, recent) {
  const pool = pools[topic];
  const available = pool.filter((id) => !recent.includes(id));
  if (!available.length && pool.length === 1) return null;
  const clip = available.length
    ? available[Math.floor(Math.random() * available.length)]
    : recent.find((id) => pool.includes(id));
  const [action, text] = memories[clip];
  return { action, text, clip, part: topic, step: clip };
}

const idleDelay = () => 45000 + Math.random() * 40000;

// One timer for spontaneous lines. A deliberate tap always takes priority.
export function useMemories({ room, quiet, reading, eventId, year, playing, muted, show, stop }) {
  const recent = useRef([]);
  const clock = useRef({ last: -Infinity });
  const previous = useRef({ reading, eventId, year, playing });
  const silence = useEffectEvent(stop);
  function note(clip) {
    clock.current.last = performance.now();
    if (clip) recent.current = [...recent.current.filter((id) => id !== clip), clip].slice(-7);
  }
  const speak = useEffectEvent((topic) => {
    if (quiet || reading || document.hidden || (topic === 'record' && !playing)) return;
    const elapsed = performance.now() - clock.current.last;
    if (elapsed < 8500) return;
    const action = { idle: 'window', record: 'listen', era: 'wistful' }[topic];
    if (action) {
      show({ action }, true);
      return;
    }
    if (muted || elapsed < 35000) return;
    const message = pickMemory(topic, recent.current);
    if (message) show(message, false);
  });
  const schedule = useRef(null);
  useEffect(() => {
    const node = room.current;
    if (quiet || reading || document.hidden) silence();
    if (!node || quiet || reading) return;
    let timer, drag;
    const music = playing ? setInterval(() => {
      if (!drag && Math.random() < .65) speak('record');
    }, 26000) : null;
    function plan(topic = 'idle') {
      clearTimeout(timer);
      if (document.hidden) return;
      timer = setTimeout(
        () => {
          if (!drag) speak(topic);
          plan();
        },
        topic === 'idle' ? idleDelay() : topic === 'era' ? 650 : 4000,
      );
    }
    function down(e) {
      plan();
      if (e.target.matches('.viewport canvas')) drag = { x: e.clientX, y: e.clientY, id: e.pointerId };
    }
    function up(e) {
      if (e.pointerId !== drag?.id) return;
      if (e.type === 'pointerup' && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 48) plan('globe');
      drag = null;
    }
    function activity() {
      plan();
    }
    function visibility() {
      drag = null;
      if (document.hidden) silence();
      plan();
    }
    const controller = new AbortController();
    const options = { signal: controller.signal, passive: true, capture: true };
    document.addEventListener('pointerdown', down, options);
    document.addEventListener('pointerup', up, options);
    document.addEventListener('pointercancel', up, options);
    document.addEventListener('keydown', activity, options);
    document.addEventListener('wheel', activity, options);
    document.addEventListener('visibilitychange', visibility, options);
    schedule.current = plan;
    plan();
    return () => {
      clearTimeout(timer);
      clearInterval(music);
      controller.abort();
      schedule.current = null;
    };
  }, [quiet, reading, playing, room]);
  useEffect(() => {
    const old = previous.current;
    previous.current = { reading, eventId, year, playing };
    if (old.eventId !== eventId) {
      silence();
      const now = performance.now();
      const c = clock.current;
      c.steps = now - c.changed < 3500 ? c.steps + 1 : 1;
      c.changed = now;
      if (c.steps >= 3) schedule.current?.('timeline');
      else if (old.year !== year && ['1966','1929','1914','1999'].includes(year))
        schedule.current?.('era');
    } else if (old.reading && !reading) schedule.current?.('archive');
    else if (!old.playing && playing) schedule.current?.('record');
  }, [reading, eventId, year, playing]);
  return { note, extra: (part) => pickMemory(part, recent.current) };
}
