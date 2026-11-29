// audio.js — every sound is synthesized with WebAudio. No audio files, no
// network. The context is created lazily on the first user gesture, as the
// browser requires, and every effect is a short burst of oscillator or noise.

export function createAudio() {
  const audio = {
    ctx: null,
    master: null,
    muted: false,
  };

  function ensure() {
    if (audio.ctx) {
      if (audio.ctx.state === 'suspended') audio.ctx.resume();
      return true;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      audio.ctx = new AC();
      audio.master = audio.ctx.createGain();
      audio.master.gain.value = 0.5;
      audio.master.connect(audio.ctx.destination);
      return true;
    } catch {
      return false;
    }
  }

  function noiseBuffer(seconds) {
    const ctx = audio.ctx;
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  function burst({ type = 'sine', freq = 440, freqEnd = null, dur = 0.15, gain = 0.3, noise = false, filterFreq = null }) {
    if (audio.muted || !ensure()) return;
    const ctx = audio.ctx;
    const t = ctx.currentTime;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    let src;
    if (noise) {
      src = ctx.createBufferSource();
      src.buffer = noiseBuffer(dur);
    } else {
      src = ctx.createOscillator();
      src.type = type;
      src.frequency.setValueAtTime(freq, t);
      if (freqEnd !== null) src.frequency.exponentialRampToValueAtTime(Math.max(1, freqEnd), t + dur);
    }
    let node = src;
    if (filterFreq !== null) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = filterFreq;
      src.connect(f);
      node = f;
    }
    node.connect(g);
    g.connect(audio.master);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  return {
    unlock() { ensure(); },
    setMuted(m) { audio.muted = m; },
    play(name, strength = 1) {
      if (audio.muted) return;
      if (name === 'thud') {
        burst({ type: 'sine', freq: 120, freqEnd: 45, dur: 0.14, gain: 0.25 * strength, filterFreq: 400 });
        burst({ noise: true, dur: 0.08, gain: 0.12 * strength, filterFreq: 500 });
      } else if (name === 'snap') {
        burst({ noise: true, dur: 0.09, gain: 0.3, filterFreq: 2400 });
        burst({ type: 'square', freq: 900, freqEnd: 300, dur: 0.06, gain: 0.08 });
      } else if (name === 'boom') {
        burst({ type: 'sine', freq: 160, freqEnd: 32, dur: 0.6, gain: 0.6 });
        burst({ noise: true, dur: 0.45, gain: 0.4, filterFreq: 900 });
      } else if (name === 'ding') {
        burst({ type: 'sine', freq: 880, dur: 0.22, gain: 0.25 });
        setTimeout(() => burst({ type: 'sine', freq: 1318, dur: 0.35, gain: 0.25 }), 110);
      } else if (name === 'pop') {
        burst({ type: 'sine', freq: 520, freqEnd: 780, dur: 0.07, gain: 0.15 });
      } else if (name === 'click') {
        burst({ type: 'square', freq: 1200, dur: 0.03, gain: 0.08 });
      }
    },
  };
}
