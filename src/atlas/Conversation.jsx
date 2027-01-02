import { useEffect, useRef, useState } from 'react';
import './conversation.css';
import { useMemories } from './memories.js';

const gestures = {
  listen: ['b_diantou', 'e_idle', 't_bizui'],
  window: ['b_idle', 'e_idle', 't_bizui'],
  wistful: ['b_idle', 'e_nanguo', 't_bizui'],
  surprised: ['b_chijing', 'e_chijing', 't_chijing'],
  amused: ['b_kaixin', 'e_kaixin', 't_kaixin'],
  nod: ['b_diantou', 'e_idle', 't_idle'],
  lookDown: ['b_ditou', 'e_idle', 't_idle'],
  shake: ['b_yaotou', 'e_idle', 't_idle'],
};
const parts = { hat: '轻碰帽檐', face: '和维尔汀打招呼', coat: '轻碰衣领' };

// IDs correspond to the supplied clip list. Captions paraphrase the English subtitles.
// Location-specific lines are written for this atlas and have no matching recording.
function replies(place, playing) {
  return {
    hat: [
      ['lookDown', '嗯？', 'V14'],
      ['shake'],
      ['lookDown', '帽子要歪了。'],
    ],
    face: [
      playing ? ['amused', '很有意思。', 'V41'] : ['nod', '你好，我是维尔汀。', 'V23'],
      ['lookDown', '我不喜欢下雨。', 'V37'],
      ['amused', '谢谢你的帮助。', 'V25'],
    ],
    coat: [
      place && place.length <= 12
        ? ['lookDown', '这张去' + place + '的票，怎么还在口袋里？']
        : ['lookDown', '嗯。', 'V04'],
      ['nod', '你觉得呢？', 'V35'],
      ['amused', '我们走吧。', 'V33'],
    ],
  };
}

function mutedPreference() {
  try {
    return localStorage.getItem('atlas.dialogue.muted') === 'yes';
  } catch {
    return false;
  }
}

export function Conversation({ rig, place, playing, context, room }) {
  const [line, setLine] = useState(null);
  const [muted, setMuted] = useState(mutedPreference);
  const previous = useRef({});
  const visits = useRef({});
  const voice = useRef(null);
  const timer = useRef(null);
  function stop(linger = false) {
    clearTimeout(timer.current);
    const player = voice.current;
    if (player) {
      if (room.current) room.current.removeAttribute('aria-busy');
      voice.current = null;
      player.onended = player.onerror = player.onplaying = null;
      player.pause();
      player.removeAttribute('src');
      player.load();
    }
    if (room.current) delete room.current.dataset.reaction;
    if (linger) rig.current?.linger();
    else rig.current?.rest();
  }
  const { note, extra } = useMemories({
    ...context,
    room,
    playing,
    muted,
    show,
    stop: () => {
      stop();
      previous.current = {};
      setLine(null);
    },
  });
  useEffect(() => () => stop(), []);

  function show(message, silent) {
    stop();
    note(message.clip);
    const [body, expression, mouth] = gestures[message.action];
    if (room.current) room.current.dataset.reaction = message.action;
    rig.current?.react({ body, expression, mouth: message.text ? mouth : 't_bizui', action: message.action });
    if (!message.text) {
      setLine(null);
      dismissAfter(message.action === 'window' ? 4300 : 2200);
      return;
    }
    setLine(message);
    let finished = false;
    function dismissAfter(ms) {
      clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        if (!finished) stop(message.action === 'amused');
        else if (room.current) delete room.current.dataset.reaction;
        setLine(null);
      }, ms);
    }
    const readingTime = Math.max(3400, message.text.length * 240);
    dismissAfter(readingTime);
    if (silent || !message.clip) return;
    const player = new Audio();
    room.current?.setAttribute('aria-busy','true');
    voice.current = player;
    player.preload = 'none';
    const finish = () => {
      if (voice.current !== player) return;
      if (room.current) room.current.removeAttribute('aria-busy');
      voice.current = null;
      finished = true;
      if (message.action === 'amused') rig.current?.linger();
      else rig.current?.rest();
    };
    player.onplaying = () => {
      if (voice.current !== player) return;
      room.current?.removeAttribute('aria-busy');
      const remaining = (player.duration - player.currentTime) * 1000;
      dismissAfter(Math.max(readingTime, Number.isFinite(remaining) ? remaining + 800 : 10000));
    };
    player.onended = finish;
    player.onerror = finish;
    player.src = './atlas/voice/' + message.clip + '.m4a';
    player.play().catch(finish);
  }
  function touch(part) {
    const last = previous.current;
    const now = performance.now();
    if (now - last.at < 350) return;
    const lines = replies(place, playing)[part];
    const continuing = last.part === part && now - last.at < 18000;
    if (!continuing) visits.current[part] = (visits.current[part] ?? 0) + 1;
    const step = continuing
      ? (last.step + 1) % (lines.length + 1)
      : visits.current[part] % 2 === 0
        ? lines.length
        : 0;
    previous.current = { part, step, at: now };
    if (part === 'hat' && (step === lines.length || (continuing && step === 0))) {
      show({ action: 'shake' }, true);
      return;
    }
    if (step === lines.length) {
      show(extra(part), muted);
      return;
    }
    const [action, text, clip] = lines[step];
    show({ action, text, clip, part, step }, muted);
  }
  function toggle() {
    const next = !muted;
    setMuted(next);
    try {
      localStorage.setItem('atlas.dialogue.muted', next ? 'yes' : 'no');
    } catch {}
    if (next) {
      stop();
      timer.current = setTimeout(() => setLine(null), 2500);
    } else show({ ...line }, false);
  }
  if (context.quiet) return null;
  return (
    <>
      {Object.entries(parts).map(([part, label]) => (
        <button
          type="button"
          key={part}
          className={'touch-part ' + part}
          aria-label={label}
          onClick={() => touch(part)}
        />
      ))}
      <div role="status" aria-live="polite" aria-atomic="true" className="speech-slot">
        {line && (
          <div
            className="vertin-line"
            data-clip={line.clip}
            key={line.part + line.step}
            data-action={line.action}
          >
            <span>{line.text}</span>
            {line.clip && (
              <button type="button" onClick={toggle} aria-label={muted ? '开启角色原声' : '关闭角色原声'}>
                <svg
                  viewBox="0 0 24 24"
                  width="17"
                  height="17"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  fill="none"
                  aria-hidden="true"
                >
                  <path d="M3 9h4l5-4v14l-5-4H3Z" />
                  <path d={muted ? 'M16 9l6 6m-6 0 6-6' : 'M15 8q4 4 0 8M18 5q7 7 0 14'} />
                </svg>
              </button>
            )}
          </div>
        )}
      </div>
    </>
  );
}
