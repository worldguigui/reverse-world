import { useEffect, useRef, useState } from 'react';
import './conversation.css';

const gestures = {
  surprised: ['b_chijing', 'e_chijing', 't_chijing'],
  amused: ['b_kaixin', 'e_kaixin', 't_kaixin'],
  nod: ['b_diantou', 'e_idle', 't_idle'],
  lookDown: ['b_ditou', 'e_idle', 't_idle'],
  shake: ['b_yaotou', 'e_idle', 't_idle'],
};
const parts = { hat: '轻碰帽檐', face: '和维尔汀打招呼', coat: '轻碰衣领' };

// Original dialogue for the atlas. A new place starts a new conversation.
function replies(place, playing) {
  const here = place && place.length <= 12 ? place : '这里';
  return {
    hat: [
      ['surprised', '嗯？我的帽子歪了吗？'],
      ['nod', '往左一点……好了，谢谢。'],
      ['shake', '再往左，就该你戴了。'],
    ],
    face: [
      ['nod', playing ? '嘘，听。这一段我很喜欢。' : '你好。也来这儿躲雨吗？'],
      ['amused', '我还以为，你在看我身后的地图。'],
      ['lookDown', '等雨停了，我们一起出去走走吧。'],
    ],
    coat: [
      ['lookDown', place ? '这张去' + here + '的票，怎么还在口袋里？' : '口袋里又多了一张没有日期的车票。'],
      ['surprised', '奇怪，背面写着明天的日期。'],
      ['amused', '收好它吧。说不定还有回程。'],
    ],
  };
}

function localVoice(synth) {
  const voices = synth.getVoices().filter((v) => v.localService && /^zh[-_](CN|Hans)/i.test(v.lang));
  return voices.find((v) => /Huihui|Xiaoxiao|Tingting|Ting-Ting|晓晓|慧慧/i.test(v.name)) || voices[0];
}
function mutedPreference() {
  try {
    return localStorage.getItem('atlas.dialogue.muted') === 'yes';
  } catch {
    return false;
  }
}

export function Conversation({ rig, place, playing }) {
  const [line, setLine] = useState(null);
  const [muted, setMuted] = useState(mutedPreference);
  const previous = useRef({});
  const voice = useRef(null);
  const timer = useRef(null);
  const synth = window.speechSynthesis;
  const [canSpeak, setCanSpeak] = useState(false);
  useEffect(() => {
    if (!synth || !window.SpeechSynthesisUtterance) return;
    const check = () => setCanSpeak(!!localVoice(synth));
    check();
    synth.addEventListener('voiceschanged', check);
    return () => synth.removeEventListener('voiceschanged', check);
  }, [synth]);
  function stop() {
    clearTimeout(timer.current);
    if (voice.current) {
      voice.current = null;
      synth?.cancel();
    }
    rig.current?.rest();
  }
  useEffect(() => {
    const hide = () => {
      if (document.hidden) {
        stop();
        setLine(null);
      }
    };
    document.addEventListener('visibilitychange', hide);
    return () => {
      document.removeEventListener('visibilitychange', hide);
      stop();
    };
  }, []);

  function show(message, silent) {
    stop();
    const [body, expression, mouth] = gestures[message.action];
    rig.current?.react({ body, expression, mouth });
    setLine(message);
    const finish = () => {
      clearTimeout(timer.current);
      voice.current = null;
      rig.current?.rest();
      timer.current = setTimeout(() => setLine(null), 1300);
    };
    const duration = Math.max(2300, message.text.length * 210);
    timer.current = setTimeout(finish, duration);
    if (silent || !synth || !window.SpeechSynthesisUtterance) return;
    const selected = localVoice(synth);
    if (!selected) return;
    const speech = new SpeechSynthesisUtterance(message.text);
    speech.voice = selected;
    speech.lang = speech.voice.lang;
    speech.rate = 0.96;
    speech.volume = 0.82;
    voice.current = speech;
    speech.onend = () => {
      if (voice.current === speech) finish();
    };
    speech.onstart = () => {
      if (voice.current !== speech) return;
      clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        stop();
        setLine(null);
      }, 10000);
    };
    speech.onerror = () => {
      if (voice.current !== speech) return;
      voice.current = null;
      clearTimeout(timer.current);
      timer.current = setTimeout(finish, duration);
    };
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      stop();
      setLine(null);
    }, 10000);
    synth.speak(speech);
  }
  function touch(part) {
    const last = previous.current;
    const now = performance.now();
    if (now - last.at < 350) return;
    const lines = replies(place, playing)[part];
    const step = last.part === part && now - last.at < 18000 ? (last.step + 1) % lines.length : 0;
    previous.current = { part, step, at: now };
    const [action, text] = lines[step];
    show({ action, text, part, step }, muted);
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
          <div className="vertin-line" key={line.part + line.step} data-action={line.action}>
            <span>{line.text}</span>
            {canSpeak && (
              <button type="button" onClick={toggle} aria-label={muted ? '开启对白朗读' : '关闭对白朗读'}>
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
