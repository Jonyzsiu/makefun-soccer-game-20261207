// Riverside Strikers — all sound, synthesised with WebAudio.
// One clear job: kicks, whistles and crowd cheers with no audio files.
// Every call is safe before the first user gesture: a context that cannot
// start yet just stays silent.

export function createSoundBank() {
  let context = null;
  let master = null;
  let muted = false;

  function ensure() {
    if (context) return true;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return false;
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = 0.5;
      master.connect(context.destination);
    } catch (error) {
      return false;
    }
    return true;
  }

  function resume() {
    if (ensure() && context.state === 'suspended') context.resume();
  }

  function noiseBuffer(seconds) {
    const buffer = context.createBuffer(1, Math.floor(context.sampleRate * seconds), context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  function burst(duration, filterFreq, peak) {
    if (!ensure() || muted || context.state !== 'running') return;
    const source = context.createBufferSource();
    source.buffer = noiseBuffer(duration);
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    filter.Q.value = 0.8;
    const gain = context.createGain();
    gain.gain.setValueAtTime(peak, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + duration);
    source.connect(filter).connect(gain).connect(master);
    source.start();
    source.stop(context.currentTime + duration);
  }

  function tone(freq, duration, type, peak, slideTo) {
    if (!ensure() || muted || context.state !== 'running') return;
    const oscillator = context.createOscillator();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(freq, context.currentTime);
    if (slideTo) oscillator.frequency.exponentialRampToValueAtTime(slideTo, context.currentTime + duration);
    const gain = context.createGain();
    gain.gain.setValueAtTime(peak, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + duration);
    oscillator.connect(gain).connect(master);
    oscillator.start();
    oscillator.stop(context.currentTime + duration);
  }

  return {
    unlock() {
      resume();
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    isMuted() {
      return muted;
    },
    kick(power) {
      burst(0.09, 320, 0.25 + 0.45 * power);
      tone(140, 0.08, 'sine', 0.3, 60);
    },
    pass() {
      burst(0.06, 700, 0.18);
    },
    bounce() {
      burst(0.05, 500, 0.12);
    },
    whistle(blasts) {
      for (let i = 0; i < blasts; i += 1) {
        const at = i * 0.28;
        setTimeout(() => tone(2350, 0.22, 'square', 0.12), at * 1000);
      }
    },
    cheer(big) {
      burst(big ? 2.4 : 1.2, 900, big ? 0.5 : 0.28);
      if (big) setTimeout(() => burst(1.6, 1200, 0.3), 500);
    },
    click() {
      tone(880, 0.05, 'sine', 0.12);
    },
  };
}
