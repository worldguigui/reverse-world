import {loadingCase} from './case.js';
import { Conversation } from './Conversation.jsx';
import { useEffect, useRef, useState } from 'react';

import { createRecord } from './record.js';

export function Desk({ region, site, context, main, assets }) {
  const [talk,speak]=useState(false);
  const actorStyle={
    right:main.actorRight===3?undefined:'calc(var(--aside) + '+main.actorRight+'vw)',
    scale:main.actorScale,transformOrigin:'center bottom'
  };
  const audio = useRef(null);
  const [state, set] = useState('idle');
  const track=assets[main.music]?.src;
  useEffect(() => {
    set('idle');
    return ()=>{
      audio.current?.dispose();
      audio.current=null;
    };
  }, [track,main.player,main.volume]);
  async function press() {
    const pause = state === 'playing';
    set('loading');
    try {
      const player = audio.current ??= createRecord(track,main.volume);
      if (pause) await player.pause();
      else await player.play();
      if (audio.current === player) set(pause ? 'idle' : 'playing');
    } catch {
      audio.current?.dispose();
      audio.current = null;
      set('error');
    }
  }
  const playing = state === 'playing';
  const label = playing
    ? '暂停唱片'
    : state === 'loading'
      ? '唱片载入中'
      : state === 'error'
        ? '重试播放'
        : '播放唱片';
  return (
    <div className={'study-desk' + (region ? ' city-desk' : '')}>
      {main.actor && (main.portrait ?
        <button className="timekeeper custom-actor" style={actorStyle} onClick={()=>speak(!talk)}>
          <img src={assets[main.portrait].src} alt="人物"/>
          {talk && main.line && <span className="actor-line">{main.line}</span>}
        </button> : <Timekeeper site={site} playing={playing} context={context} style={actorStyle}/>)}
      <div className="walnut" style={main.table?{backgroundImage:'url("'+assets[main.table].src+'")'}:undefined}>
        <svg className="paper-moth" viewBox="-55 -42 110 84" aria-hidden="true">
          <defs>
            <g id="engraved-wing" stroke="#39291a" strokeWidth="2" fill="#dfc795">
              <path d="M0 0Q21 -36 51 -32Q55 -8 30 4Q42 31 19 32Q4 27 0 0Z" />
              <path d="M4 0L48 -28M5 1L44 -13M6 1L29 4M9 6L26 25M5 0L14 24" fill="none" />
              <path d="M16 -10Q33 -29 45 -27Q44 -5 16 -10Z" fill="#341d14" />
              <circle cx="33" cy="-16" r="6" fill="#d39845" />
              <circle cx="22" cy="15" r="6" fill="#1c3231" />
            </g>
          </defs>
          <g className="flutter">
            <use href="#engraved-wing" />
            <use href="#engraved-wing" transform="scale(-1 1)" />
          </g>
          <path d="M-15 -30Q-1 -25 0 -8Q3 -26 16 -30" stroke="#e7c98e" fill="none" strokeWidth="2" />
          <ellipse rx="5" ry="22" fill="#291d12" />
          <circle r="12" fill="#f6dfb4" stroke="#855224" strokeWidth="3" />
          <path d="M-6 -5L0 0V-9" fill="none" stroke="#321c0a" strokeWidth="2" />
        </svg>
      </div>
      {main.player && <button style={{left:main.playerLeft===7?undefined:main.playerLeft+'%',scale:main.playerScale}}
        type="button"
        className="gramophone"
        aria-label={label}
        aria-pressed={playing}
        disabled={state === 'loading'}
        onClick={press}
        aria-busy={state === 'loading'}
      >
        <img src={assets[main.deck]?.src||"./atlas/player.webp"} alt="" /> {!main.deck && <Pickup />}
      </button>}
    </div>
  );
}
function Timekeeper({ site, playing, context, style }) {
  const rig = useRef(null);
  const ref = useRef(null);
  const [live, setLive] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const progress=loadingCase();
    progress.ready.then(()=>{
      if (signal.aborted) return;
      progress.actor(.1);
      return import('./vertin.js');
    })
      .then(module => {
        if (signal.aborted) return;
        progress.actor(.3);
        return module.mountVertin(ref.current, signal,progress.actor);
      })
      .then((actor) => {
        if (!signal.aborted) {
          rig.current = actor;
          setLive(true);
          progress.actor(1);
        }
      })
      .catch((error) => {
        if (!signal.aborted) progress.actor(1);
        if (!signal.aborted) console.warn('维尔汀动画加载失败', error.message);
        controller.abort();
      });
    return () => {
      rig.current = null;
      controller.abort();
    };
  }, []);
  return (
    <>
      <div className="timekeeper" style={style}>
        {!live && <img alt="维尔汀" src="./atlas/vertin/portrait.png" />}
        <canvas ref={ref} role="img" aria-label="维尔汀" hidden={!live} />
        <Conversation rig={rig} place={site?.name} playing={playing} context={context} room={ref} />
      </div>
      <a
        className="model-credit"
        href="https://github.com/Yu-Misaka/Reverse1999-OST/tree/main/Live2D/v2t-504301"
        target="_blank"
        rel="noreferrer"
      >
        © BLUEPOCH ↗
      </a>
    </>
  );
}

// The original photo includes a fixed pickup. Rebuild the deck above its plinth.
function Pickup() {
  return (
    <svg className="deck" viewBox="0 0 540 270" aria-hidden="true">
      <defs>
        <linearGradient id="deck-wood" x2="0.2" y2="1">
          <stop stopColor="#391d11" />
          <stop offset=".6" stopColor="#744125" />
          <stop offset="1" stopColor="#492615" />
        </linearGradient>
        <linearGradient id="pickup-metal" x2=".35" y2="1">
          {['#6c3611', '#f8cb79', '#9e5b24', '#ffe7ac', '#8a4513'].map((c, i) => (
            <stop key={c} offset={i / 4} stopColor={c} />
          ))}
        </linearGradient>
        <linearGradient id="grooves">
          <stop stopColor="#12100f" />
          <stop offset=".25" stopColor="#433c38" />
          <stop offset=".54" stopColor="#0e0d0e" />
          <stop offset=".8" stopColor="#2e2924" />
          <stop offset="1" stopColor="#080709" />
        </linearGradient>
      </defs>
      <path fill="url(#deck-wood)" d="M260 23H492L512 113L415 130L370 163H275Z" />
      <ellipse
        cx="227"
        cy="85"
        rx="185"
        ry="76"
        fill="url(#grooves)"
        stroke="url(#pickup-metal)"
        strokeWidth="4"
      />
      {Array.from({ length: 25 }, (_, i) => (
        <ellipse
          key={i}
          cx="227"
          cy="85"
          rx={63 + i * 5}
          ry={26 + i * 2}
          stroke="#d4bd94"
          strokeOpacity=".14"
          fill="none"
        />
      ))}
      <g transform="translate(227 85) scale(1 .41)">
        <g className="record-label">
          <circle r="59" fill="#762319" stroke="#d39851" strokeWidth="3" />
          <path d="M-36 -22Q0 -54 36 -22" fill="none" stroke="#ffdb90" strokeWidth="9" />
          <circle cy="35" r="7" fill="#edc991" />
        </g>
      </g>
      <path d="M227 84V71" stroke="url(#pickup-metal)" strokeWidth="11" />
      <ellipse cx="463" cy="53" rx="37" ry="24" fill="url(#pickup-metal)" />
      <g className="tonearm">
        <path d="M465 37Q424 37 407 75T318 122" fill="none" stroke="#381c0c" strokeWidth="20" />
        <path d="M465 36Q424 36 407 74T318 121" fill="none" stroke="url(#pickup-metal)" strokeWidth="15" />
        <path d="M465 32Q424 32 407 70T318 117" fill="none" stroke="#ffe9ae" strokeWidth="3" />
        <g transform="translate(319 121) rotate(-18)">
          <rect x="-23" y="-11" width="48" height="28" rx="5" fill="#26150d" />
          <rect x="-23" y="-14" width="48" height="22" rx="5" fill="url(#pickup-metal)" />
          <circle r="4" fill="#503018" />
        </g>
      </g>
      <circle cx="465" cy="36" r="24" fill="url(#pickup-metal)" stroke="#4a2714" strokeWidth="4" />
    </svg>
  );
}
