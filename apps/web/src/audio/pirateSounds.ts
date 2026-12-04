import type { SoundFn } from './snowSounds';
import type { BedFn } from './spatialAudio';
import { noiseBuffer } from './synth';
import { designedTheme, type Theme } from './themeModel';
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

/** LIGHTNING STRIKES (thunder): made on the sound designer (a deep boom, a resonant rolling rumble and four echoing rolls, pitched up and stretched; the crack, the snap and the bass rumble were taken out). Plays a moment after every flash. */
const THUNDER: Design = {"macro":{"volume":1.26,"pitch":1.32,"stretch":1.24,"toneCut":20000,"echoTime":0.2,"echoFeedback":0.3,"echoMix":0},"layers":[{"kind":"tone","type":"sine","f":72,"f2":28,"g":0.85,"dur":1.7,"att":0.012,"delay":0.03},{"kind":"noise","type":"lowpass","f":205.8,"f2":0,"q":4.8,"g":1.35,"dur":2.96,"att":0.0322,"delay":0.1},{"kind":"noise","type":"lowpass","f":131.1,"f2":0,"q":0.7,"g":0.74,"dur":1.78,"att":0.3,"delay":0.5,"count":4,"spread":2.2,"jit":0.2,"gvar":0.6}]};
export const thunder: SoundFn = designed(THUNDER);

/** WHALE APPEARS: made on the sound designer (a deep falling swell with a fast wobble, a slow rush of water, and a second shorter, higher swell). Plays as the whale leaps out of the sea and as it surfaces to blow. */
const WHALE_APPEARS: Design = {"macro":{"volume":1,"pitch":1,"stretch":1,"toneCut":20000,"echoTime":0.2,"echoFeedback":0.3,"echoMix":0},"layers":[{"kind":"tone","type":"sine","f":122,"f2":38,"g":0.55,"dur":2.89,"att":0.8,"delay":0,"vibRate":11.6,"vibDepth":15.5},{"kind":"noise","type":"lowpass","f":546.6,"f2":1400,"q":0.8,"g":0.35,"dur":2.83,"att":1.134,"delay":0.2},{"kind":"tone","type":"sine","f":251.8,"f2":38,"g":0.42,"dur":0.92,"att":0.606,"delay":0,"vibRate":16.2,"vibDepth":16}]};
export const whaleAppears: SoundFn = designed(WHALE_APPEARS);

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

// ---------- the battle theme (made on the theme designer) ----------

/** BATTLE THEME: "Storm at sea", made on the theme designer: the original eight bars (A minor), at 158 bpm, with the tune an octave lower and brighter, the brass chords, the bass and the war drums, under a muffled echo. (The racing strings are muted: left in so they can be switched back on.) */
const STORM_THEME: Theme = {"tempo":158,"master":{"volume":1,"toneCut":1502,"echoMix":0.17,"echoTime":0.56,"echoFeedback":0.3},"bars":[{"root":45,"quality":"minor","special":"hit"},{"root":45,"quality":"minor","special":"none"},{"root":53,"quality":"major","special":"none"},{"root":43,"quality":"major","special":"none"},{"root":45,"quality":"minor","special":"none"},{"root":53,"quality":"major","special":"none"},{"root":43,"quality":"major","special":"none"},{"root":40,"quality":"major","special":"roll"}],"tracks":[{"id":"melody","kind":"melody","name":"Heroic tune","instrument":"brass","volume":1,"mute":false,"octave":-1,"attack":0,"bright":1.98,"doubleLevel":0.5,"notes":[{"beat":0,"note":69,"len":2},{"beat":2,"note":72,"len":1},{"beat":3,"note":76,"len":1},{"beat":4,"note":81,"len":2},{"beat":6,"note":79,"len":1},{"beat":7,"note":76,"len":1},{"beat":8,"note":77,"len":2},{"beat":10,"note":81,"len":1},{"beat":11,"note":77,"len":1},{"beat":12,"note":79,"len":2},{"beat":14,"note":83,"len":1},{"beat":15,"note":79,"len":1},{"beat":16,"note":81,"len":2},{"beat":18,"note":84,"len":1},{"beat":19,"note":81,"len":1},{"beat":20,"note":84,"len":2},{"beat":22,"note":81,"len":1},{"beat":23,"note":77,"len":1},{"beat":24,"note":83,"len":2},{"beat":26,"note":79,"len":1},{"beat":27,"note":74,"len":1},{"beat":28,"note":80,"len":4}]},{"id":"strings","kind":"chords","name":"Racing strings","instrument":"strings","volume":1,"mute":true,"octave":0,"attack":0,"bright":1,"pattern":"arp16","voicing":"root","length":0.9},{"id":"brass","kind":"chords","name":"Brass chords","instrument":"brass","volume":0.86,"mute":false,"octave":0,"attack":0,"bright":1,"pattern":"sustain","voicing":"triad","length":2},{"id":"bass","kind":"bass","name":"Bass","instrument":"bass","volume":1,"mute":false,"octave":-1,"attack":0,"bright":1,"pattern":"whole","length":0.95},{"id":"drums","kind":"drums","name":"War drums","instrument":"brass","volume":1,"mute":false,"octave":0,"attack":0,"bright":1,"grid":{"timpaniLow":[3,0,0,0,2,0,0,0,2,0,0,0,2,0,0,0],"timpaniHigh":[0,0,0,0,0,0,1,0,0,0,0,0,0,0,0,0],"snare":[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],"shaker":[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],"cymbal":[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]}}]};
export const stormTheme: BedFn = designedTheme(STORM_THEME);
