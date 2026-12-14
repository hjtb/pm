// An original French house loop synthesized live with the Web Audio API (no audio files).
// startMusic() begins playback and returns a function that stops it.

const BPM = 122;
const STEP = 60 / BPM / 4; // one 16th note, in seconds
const LOOKAHEAD = 0.12;

const midiToFreq = (note: number) => 440 * 2 ** ((note - 69) / 12);

// One chord per bar: Am, F, C, G.
const PROGRESSION = [
  { root: 45, chord: [57, 60, 64] },
  { root: 41, chord: [57, 60, 65] },
  { root: 48, chord: [55, 60, 64] },
  { root: 43, chord: [55, 59, 62] },
];

// Semitones above the bar's root for each 16th, null for a rest.
const BASS = [0, null, 12, null, 0, 0, 12, null, 0, null, 12, 0, null, 7, 12, 7];
const STABS = new Set([2, 6, 9, 14]);

export function startMusic(): () => void {
  const ctx = new AudioContext();

  const compressor = ctx.createDynamicsCompressor();
  compressor.connect(ctx.destination);
  const master = ctx.createGain();
  master.gain.value = 0.35;
  master.connect(compressor);

  // Everything but the drums runs through this bus, which ducks on each kick.
  const pump = ctx.createGain();
  pump.connect(master);

  // Slow resonant filter sweep over stabs and arp, eight bars per cycle.
  const sweep = ctx.createBiquadFilter();
  sweep.type = "lowpass";
  sweep.frequency.value = 1800;
  sweep.Q.value = 8;
  sweep.connect(pump);
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 1 / (STEP * 16 * 8);
  const lfoDepth = ctx.createGain();
  lfoDepth.gain.value = 1500;
  lfo.connect(lfoDepth).connect(sweep.frequency);
  lfo.start();

  const bassFilter = ctx.createBiquadFilter();
  bassFilter.type = "lowpass";
  bassFilter.frequency.value = 700;
  bassFilter.Q.value = 6;
  bassFilter.connect(pump);

  const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i++) {
    samples[i] = Math.random() * 2 - 1;
  }

  const envelope = (t: number, peak: number, length: number) => {
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(peak, t + 0.005);
    env.gain.exponentialRampToValueAtTime(0.0001, t + length);
    return env;
  };

  const tone = (
    t: number,
    note: number,
    length: number,
    type: OscillatorType,
    peak: number,
    out: AudioNode,
    detune = 0
  ) => {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = midiToFreq(note);
    osc.detune.value = detune;
    osc.connect(envelope(t, peak, length)).connect(out);
    osc.start(t);
    osc.stop(t + length + 0.05);
  };

  const noiseHit = (t: number, length: number, peak: number, type: BiquadFilterType, freq: number) => {
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    src.connect(filter).connect(envelope(t, peak, length)).connect(master);
    src.start(t);
    src.stop(t + length + 0.05);
  };

  const kick = (t: number) => {
    const osc = ctx.createOscillator();
    osc.frequency.setValueAtTime(140, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.15);
    osc.connect(envelope(t, 0.9, 0.4)).connect(master);
    osc.start(t);
    osc.stop(t + 0.45);
    pump.gain.cancelScheduledValues(t);
    pump.gain.setValueAtTime(0.15, t);
    pump.gain.linearRampToValueAtTime(1, t + STEP * 3);
  };

  const playStep = (t: number, index: number) => {
    const step = index % 16;
    const bar = Math.floor(index / 16);
    const phraseBar = bar % 16;
    const { root, chord } = PROGRESSION[bar % PROGRESSION.length];

    if (step % 4 === 0) kick(t);
    if (step === 4 || step === 12) noiseHit(t, 0.18, 0.35, "bandpass", 1500);
    if (step % 4 === 2) noiseHit(t, 0.12, 0.18, "highpass", 7000);
    else if (phraseBar >= 2) noiseHit(t, 0.03, 0.06, "highpass", 9000);

    const bass = BASS[step];
    if (bass !== null) tone(t, root + bass, STEP * 0.9, "sawtooth", 0.35, bassFilter);

    if (phraseBar >= 4 && STABS.has(step)) {
      for (const note of chord) {
        tone(t, note, STEP * 1.6, "sawtooth", 0.08, sweep, -8);
        tone(t, note, STEP * 1.6, "sawtooth", 0.08, sweep, 8);
      }
    }

    if (phraseBar >= 8) {
      const note = chord[step % 3] + (step % 6 < 3 ? 12 : 24);
      tone(t, note, STEP * 0.8, "square", 0.05, sweep);
    }
  };

  let index = 0;
  let nextTime = ctx.currentTime + 0.05;
  const timer = window.setInterval(() => {
    while (nextTime < ctx.currentTime + LOOKAHEAD) {
      playStep(nextTime, index);
      index++;
      nextTime += STEP;
    }
  }, 25);

  return () => {
    window.clearInterval(timer);
    ctx.close();
  };
}
