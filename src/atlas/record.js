// The local FLAC has quarter-sine fades on both ends. Mix them once in PCM,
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
      const response = await fetch(src||'./bgm/Sotheby_Mansion_faded.flac', { signal: controller.signal });
      if (!response.ok) throw new Error('Record ' + response.status);
      const buffer = await context.decodeAudioData(await response.arrayBuffer());
      controller.signal.throwIfAborted();
      const loopStart = src?0:joinFades(buffer);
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
