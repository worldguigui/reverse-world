// The local track has quarter-sine fades on both ends. Mix them once in PCM,
// then loop from the first sample after the intro, without restarting a decoder.
const overlap = 0.25;


export function joinFades(buffer) {
  const frames = Math.round(buffer.sampleRate * overlap);
  if (frames * 2 >= buffer.length) throw new Error('Record too short');
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const samples = buffer.getChannelData(c);
    const tail = samples.length - frames;
    for (let i = 0; i < frames; i++) samples[tail + i] += samples[i];
  }
  return frames / buffer.sampleRate;
}

// Decode once without starting a playback context before a user gesture.
let cached;
export function prepareRecord(src) {
  const url=src||'./bgm/Sotheby_Mansion_faded.mp3';
  if (cached?.url===url) return cached.promise;
  const promise=(async()=>{
    const response=await fetch(url,{signal:AbortSignal.timeout(60000)});
    if (!response.ok) throw new Error('Record '+response.status);
    const decoder=new OfflineAudioContext(2,1,44100);
    const buffer=await decoder.decodeAudioData(await response.arrayBuffer());
    return {buffer,loopStart:src?0:joinFades(buffer)};
  })();
  cached={url,promise};
  promise.catch(()=>{ if (cached?.promise===promise) cached=null; });
  return promise;
}

export function createRecord(src,level=.38) {
  const context = new AudioContext();
  const controller = new AbortController();
  const gain = context.createGain();
  gain.gain.value = level;
  gain.connect(context.destination);
  let source;

  return {
    async play() {
      await context.resume();
      if (source) {
        gain.gain.setValueAtTime(0, context.currentTime);
        gain.gain.linearRampToValueAtTime(level, context.currentTime + 0.12);
        return;
      }
      const {buffer,loopStart}=await prepareRecord(src);
      controller.signal.throwIfAborted();
      source = context.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.loopStart = loopStart;
      source.connect(gain);
      source.start();
    },
    async pause() {
      const now = context.currentTime;
      const current = gain.gain.value;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(current, now);
      gain.gain.linearRampToValueAtTime(0, now + 0.12);
      await new Promise(resolve => setTimeout(resolve, 150));
      if (!controller.signal.aborted) await context.suspend();
    },
    dispose() {
      controller.abort();
      source?.stop();
      context.close();
    },
  };
}
