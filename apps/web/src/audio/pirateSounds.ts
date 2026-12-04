import type { SoundFn } from './snowSounds';
import type { BedFn } from './spatialAudio';
import { bass, brass, noise, noiseBuffer, strings, timpani } from './synth';
import { designed, type Design } from './designedSound';

/**
 * Broadside Battle's sounds, made live by the browser's audio engine (no files). Every one was picked by ear from the
 * sound picker (three variations of each); the pick's name is in each comment. `strength` is 0..1 (how near / how big).
 * The sea ambience and the battle theme are "beds" (they loop until stopped): see `audio.startBed`.
 */


// ---------- the effects ----------

/** WICK LIGHTS: made on the sound designer ("Sharper": a higher, shorter match strike). */
const WICK_LIGHT: Design = {"macro":{"volume":0.95,"pitch":1.79,"stretch":1,"toneCut":19990,"echoTime":0.2,"echoFeedback":0.3,"echoMix":0},"layers":[{"kind":"noise","type":"highpass","f":5460,"f2":0,"q":0.9,"g":0.22,"dur":0.1404,"att":0.0039,"delay":0},{"kind":"noise","type":"bandpass","f":6760,"f2":0,"q":0.7,"g":0.12,"dur":0.546,"att":0.0039,"delay":0.0468},{"kind":"noise","type":"highpass","f":5200,"f2":0,"q":0.8,"g":0.18,"dur":0.08,"att":0.001,"delay":0}]};
export const wickLight: SoundFn = designed(WICK_LIGHT);

/** WICK BURNING: made on the sound designer ("Sharper": a faster, higher rising fizz, just under the wick's 0.7 seconds). */
const WICK_BURN: Design = {"macro":{"volume":0.95,"pitch":1,"stretch":1,"toneCut":20000,"echoTime":0.2,"echoFeedback":0.3,"echoMix":0},"layers":[{"kind":"noise","type":"bandpass","f":3250,"f2":9750,"q":0.9,"g":0.2,"dur":0.78,"att":0.312,"delay":0},{"kind":"noise","type":"highpass","f":5200,"f2":0,"q":0.8,"g":0.18,"dur":0.08,"att":0.001,"delay":0}]};
export const wickBurn: SoundFn = designed(WICK_BURN);

/** CANNON FIRES: made on the sound designer ("Heavier": a muffled, resonant rumble, a long low noise and a sub tone, three fading echoes and an echo over it all). */
const CANNON_BOOM: Design = {"macro":{"volume":1.72,"pitch":0.92,"stretch":1,"toneCut":784.3,"echoTime":0.42,"echoFeedback":0.09,"echoMix":0.15},"layers":[{"kind":"noise","type":"lowpass","f":117.8,"f2":0,"q":12.4,"g":1.23,"dur":0.56,"att":0.005,"delay":0,"count":4,"spread":0.3,"regular":true},{"kind":"noise","type":"lowpass","f":195,"f2":0,"q":0.7,"g":1.3,"dur":0.625,"att":0.0375,"delay":0.25},{"kind":"noise","type":"lowpass","f":195,"f2":0,"q":0.7,"g":0.5,"dur":0.625,"att":0.0375,"delay":0.525},{"kind":"noise","type":"lowpass","f":195,"f2":0,"q":0.7,"g":0.2,"dur":0.625,"att":0.0375,"delay":0.875},{"kind":"noise","type":"lowpass","f":11990,"f2":634,"q":0.1,"g":1.13,"dur":2.48,"att":0.00099,"delay":0},{"kind":"tone","type":"sine","f":46.37,"f2":0,"g":0.58,"dur":3,"att":0.0005,"delay":0}]};
export const cannonBoom: SoundFn = designed(CANNON_BOOM, (strength) => 0.35 + 0.65 * strength); // (a far cannon is quieter)

/** RELOADING: made on the sound designer (the original ratchet that speeds up, and one soft iron clank at the end). */
const RELOAD_CHAIN: Design = {"macro":{"volume":1,"pitch":1,"stretch":1,"toneCut":20000,"echoTime":0.2,"echoFeedback":0.3,"echoMix":0},"layers":[{"kind":"noise","type":"bandpass","f":2600,"f2":0,"q":4,"g":0.25,"dur":0.03,"att":0.001,"delay":0,"count":12,"spread":0.9,"regular":true,"accel":0.48},{"kind":"metal","type":"sine","f":1478,"f2":0,"q":0.7,"g":0.26,"dur":0.8,"att":0.0008,"delay":1.15}]};
export const reloadChain: SoundFn = designed(RELOAD_CHAIN);

/** READY TO FIRE: made on the sound designer (the double clang, as it was). */
const READY_CLANG: Design = {"macro":{"volume":1,"pitch":1,"stretch":1,"toneCut":20000,"echoTime":0.2,"echoFeedback":0.3,"echoMix":0},"layers":[{"kind":"metal","type":"sine","f":2900,"f2":0,"q":0.7,"g":1,"dur":0.14,"att":0.0008,"delay":0},{"kind":"metal","type":"sine","f":4300,"f2":0,"q":0.7,"g":1,"dur":0.18,"att":0.0008,"delay":0.08}]};
export const readyClang: SoundFn = designed(READY_CLANG);

/** YOUR BALL HITS THE ENEMY SHIP: made on the sound designer ("Heavier": a long low blast, a crash, many scattered low debris knocks and a long rumble, stretched, muffled, with an echo). */
const SHIP_HIT: Design = {"macro":{"volume":1,"pitch":0.91,"stretch":1.27,"toneCut":6000,"echoTime":0.19,"echoFeedback":0.3,"echoMix":0.18},"layers":[{"kind":"tone","type":"sine","f":65.81,"f2":24,"q":0.7,"g":0.72,"dur":1.8,"att":0.001338,"delay":0},{"kind":"noise","type":"bandpass","f":675,"f2":0,"q":0.7,"g":0.12,"dur":1.125,"att":0.0025,"delay":0},{"kind":"noise","type":"lowpass","f":322.1,"f2":579,"q":1.7,"g":0.38,"dur":0.35,"att":0.00277,"delay":0.41,"count":11,"spread":0.58,"jit":0.8,"gvar":0.96},{"kind":"noise","type":"lowpass","f":729,"f2":0,"q":0.1,"g":0.55,"dur":1.75,"att":0.0005,"delay":0}]};
export const shipHit: SoundFn = designed(SHIP_HIT, (strength) => 0.5 + 0.5 * strength); // (a far hit is quieter)

/** YOUR SHIP GETS HIT: made on the sound designer (a deep shockwave, a low body, scattered debris knocks and a long rumble, pitched down and stretched). */
const HIT_RECEIVED: Design = {"macro":{"volume":1,"pitch":0.91,"stretch":1.58,"toneCut":19990,"echoTime":0.2,"echoFeedback":0.3,"echoMix":0},"layers":[{"kind":"tone","type":"sine","f":60,"f2":28,"q":0.7,"g":0.99,"dur":0.8,"att":0.01,"delay":0},{"kind":"noise","type":"lowpass","f":400,"f2":0,"q":0.7,"g":0.88,"dur":0.6,"att":0.005,"delay":0},{"kind":"noise","type":"lowpass","f":616.3,"f2":579,"q":1.7,"g":0.38,"dur":0.35,"att":0.00277,"delay":0.41,"count":11,"spread":0.58,"jit":0.8,"gvar":0.96},{"kind":"noise","type":"lowpass","f":729,"f2":0,"q":0.1,"g":0.55,"dur":1.75,"att":0.0005,"delay":0}]};
export const hitReceived: SoundFn = designed(HIT_RECEIVED, (strength) => 0.5 + 0.5 * strength); // (a hit on a far ship is quieter)

/** CANNONBALL MISSES: made on the sound designer (a slow, low wash of water with a soft body under it: pitched down and stretched). */
const SEA_SPLASH: Design = {"macro":{"volume":0.71,"pitch":0.61,"stretch":2.13,"toneCut":20000,"echoTime":0.6,"echoFeedback":0.29,"echoMix":0},"layers":[{"kind":"noise","type":"bandpass","f":2200,"f2":450,"q":0.7,"g":0.51,"dur":1.49,"att":0.00308,"delay":0},{"kind":"noise","type":"lowpass","f":350,"f2":0,"q":0.7,"g":0.5,"dur":0.6,"att":0.005,"delay":0}]};
export const seaSplash: SoundFn = designed(SEA_SPLASH, (strength) => 0.4 + 0.6 * strength); // (a far splash is quieter)

/** BALL HITS THE LEAPING WHALE: made on the sound designer (a soft low body and a long falling blast). */
const WHALE_BLOCKED: Design = {"macro":{"volume":1,"pitch":1,"stretch":1,"toneCut":20000,"echoTime":0.2,"echoFeedback":0.3,"echoMix":0},"layers":[{"kind":"noise","type":"lowpass","f":300,"f2":0,"q":0.7,"g":0.5,"dur":0.4,"att":0.005,"delay":0.04},{"kind":"tone","type":"sine","f":65.81,"f2":24,"q":0.7,"g":0.72,"dur":1.8,"att":0.001338,"delay":0}]};
export const whaleBlocked: SoundFn = designed(WHALE_BLOCKED, (strength) => 0.4 + 0.6 * strength); // (a far hit is quieter)

/** WHALE RUMBLE (before the big breach): made on the sound designer (a slow rising rumble with a wobbling sub tone, deeper-pitched and a little longer). */
const WHALE_RUMBLE: Design = {"macro":{"volume":1,"pitch":0.91,"stretch":1.08,"toneCut":20000,"echoTime":0.2,"echoFeedback":0.3,"echoMix":0},"layers":[{"kind":"noise","type":"lowpass","f":310.7,"f2":0,"q":1,"g":0.9,"dur":3,"att":1.399,"delay":0},{"kind":"tone","type":"sine","f":66.4,"f2":30,"q":0.7,"g":0.89,"dur":2.2,"att":2,"delay":0,"vibRate":8.7,"vibDepth":4}]};
export const whaleRumble: SoundFn = designed(WHALE_RUMBLE);

/** WHALE BLOW-HOLE SPOUT: made on the sound designer (a long, soft breath and a mid wash, a touch muffled). */
const WHALE_SPOUT: Design = {"macro":{"volume":0.95,"pitch":0.97,"stretch":1.96,"toneCut":15990,"echoTime":0.04,"echoFeedback":0,"echoMix":0},"layers":[{"kind":"noise","type":"lowpass","f":1036,"f2":0,"q":4.6,"g":0.51,"dur":2.75,"att":0.1793,"delay":0},{"kind":"noise","type":"bandpass","f":1621,"f2":0,"q":1.1,"g":0.76,"dur":2.9,"att":0.03328,"delay":0}]};
export const whaleSpout: SoundFn = designed(WHALE_SPOUT);

/** WHALE BIG SPLASH: made on the sound designer (a deep, slow wash of water with a long falling boom, and a faint echo). */
const WHALE_SPLASH: Design = {"macro":{"volume":1.08,"pitch":0.69,"stretch":1.57,"toneCut":20000,"echoTime":0.2,"echoFeedback":0.25,"echoMix":0.03},"layers":[{"kind":"noise","type":"bandpass","f":2232,"f2":0,"q":1.1,"g":0.95,"dur":2.64,"att":0.03328,"delay":0},{"kind":"tone","type":"sine","f":83.24,"f2":30,"q":0.7,"g":0.7,"dur":2.47,"att":0.0005,"delay":0}]};
export const whaleSplash: SoundFn = designed(WHALE_SPLASH);

// ---------- the beds (they loop until stopped) ----------

/** SEA AMBIENCE: "Gentle waves": low noise that swells and ebbs slowly, with a second slower swell so it never repeats exactly. */
export const seaAmbience: BedFn = (ctx, out) => {
  const source = ctx.createBufferSource();
  source.buffer = noiseBuffer(ctx);
  source.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 700;
  filter.Q.value = 0.5;
  const level = ctx.createGain();
  level.gain.value = 0.2;
  const lfos = [[0.22, 0.12], [0.13, 0.05]].map(([rate, depth]) => {
    const lfo = ctx.createOscillator();
    const amount = ctx.createGain();
    lfo.frequency.value = rate;
    amount.gain.value = depth;
    lfo.connect(amount).connect(level.gain);
    lfo.start();
    return lfo;
  });
  source.connect(filter).connect(level).connect(out);
  source.start();
  return () => {
    const end = ctx.currentTime + 1.5; // (the bed's own fade-out has finished by then)
    try { source.stop(end); lfos.forEach((l) => l.stop(end)); } catch { /* already stopped */ }
  };
};

// "Storm at sea": A minor, driving, 168 bpm. Eight bars (about 11.4 s) that loop: racing strings, war drums and a heroic brass tune.
const STORM_BEAT = 60 / 168;
const STORM_BARS: [number, boolean][] = [[45, true], [45, true], [53, false], [43, false], [45, true], [53, false], [43, false], [40, false]]; // [root note, minor?] for each bar
/** The tune: [beat from the start of the 8 bars, note, length in beats]. */
const STORM_TUNE: [number, number, number][] = [[0, 69, 2], [2, 72, 1], [3, 76, 1], [4, 81, 2], [6, 79, 1], [7, 76, 1], [8, 77, 2], [10, 81, 1], [11, 77, 1], [12, 79, 2], [14, 83, 1], [15, 79, 1], [16, 81, 2], [18, 84, 1], [19, 81, 1], [20, 84, 2], [22, 81, 1], [23, 77, 1], [24, 83, 2], [26, 79, 1], [27, 74, 1], [28, 80, 4]];

/** Schedules one bar of the theme (at `s`, in audio-clock seconds). Each bar is only about 60 notes, so a phone never builds the whole loop at once. */
function stormBar(ctx: BaseAudioContext, out: AudioNode, bar: number, s: number, loopedBack: boolean) {
  const B = STORM_BEAT;
  const [root, minor] = STORM_BARS[bar];
  for (let k = 0; k < 16; k++) strings(ctx, out, s + (k * B) / 4, root + 12 + (k % 4 === 2 ? 7 : 0), 0.08, 0.035);
  [root + 12, root + 12 + (minor ? 3 : 4), root + 19].forEach((n) => brass(ctx, out, s, n, 2 * B, 0.03));
  bass(ctx, out, s, root - 12, 4 * B * 0.95, 0.12);
  for (let k = 0; k < 4; k++) timpani(ctx, out, s + k * B, k === 0 ? 1.1 : 0.7, 1.1);
  timpani(ctx, out, s + 1.5 * B, 0.45, 1.3);
  for (const [beat, note, len] of STORM_TUNE) {
    if (beat < bar * 4 || beat >= bar * 4 + 4) continue;
    brass(ctx, out, s + (beat - bar * 4) * B, note, len * B * 0.95, 0.075);
    brass(ctx, out, s + (beat - bar * 4) * B, note - 12, len * B * 0.95, 0.04);
  }
  const swell = (dur: number, g: number) => noise(ctx, out, s, { type: 'highpass', f: 5000, q: 0.5, g, dur: dur + 1.2, att: dur }); // (a cymbal swell rising into the next section)
  if (bar === 3) swell(3, 0.1);
  if (bar === 6) swell(2, 0.22);
  if (bar === 7) for (let i = 0; i < 20; i++) timpani(ctx, out, s + (i * B) / 5, 0.2 + (0.8 * i) / 20, 1.1); // the closing drum roll
  if (bar === 0 && loopedBack) timpani(ctx, out, s, 1.3, 0.8); // the big hit that lands the loop
}

/** BATTLE THEME: "Storm at sea", looping bar by bar a little ahead of the audio clock (the same way the app's background music does). */
export const stormTheme: BedFn = (ctx, out) => {
  const barLength = STORM_BEAT * 4;
  let next = ctx.currentTime + 0.15;
  let n = 0;
  const timer = setInterval(() => {
    while (next < ctx.currentTime + 1.2) { // (a long look-ahead, so a throttled timer in a background tab never leaves a gap)
      stormBar(ctx, out, n % STORM_BARS.length, next, n >= STORM_BARS.length);
      next += barLength;
      n++;
    }
  }, 100);
  return () => clearInterval(timer);
};
