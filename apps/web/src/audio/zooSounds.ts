import type { SoundFn } from './snowSounds';
import type { BedFn } from './spatialAudio';
import { noise, tone } from './synth';
import { designed, type Design } from './designedSound';

/**
 * Zoo Adoption's sounds, made live by the browser's audio engine (no files). Every one was picked by ear from the sound picker
 * (three variations of each); the pick's name is in each comment. There is deliberately no ambience for the shelter.
 * The theme is a "bed" (it loops until stopped): see `audio.startBed`.
 */


// ---------- the effects ----------

/** ANIMAL LIGHTS UP: made on the sound designer (a short, soft rising hum with a wobble). */
const GLOW_HUM: Design = {"macro":{"volume":1,"pitch":1,"stretch":1,"toneCut":20000,"echoTime":0.2,"echoFeedback":0.3,"echoMix":0},"layers":[{"kind":"tone","type":"sine","f":629.4,"f2":900,"g":0.07,"dur":0.19,"att":0.0553,"delay":0,"vibRate":9,"vibDepth":8}]};
export const glowHum: SoundFn = designed(GLOW_HUM);

/** PICKING AN ANIMAL UP: made on the sound designer (a longer, louder scoop and a slower squeak). */
const SCOOP_UP: Design = {"macro":{"volume":1,"pitch":1,"stretch":1,"toneCut":20000,"echoTime":0.2,"echoFeedback":0.3,"echoMix":0},"layers":[{"kind":"noise","type":"bandpass","f":600,"f2":1200,"q":0.8,"g":0.28,"dur":0.37,"att":0.03,"delay":0},{"kind":"tone","type":"triangle","f":836.9,"f2":1530,"g":0.14,"dur":0.2,"att":0.01594,"delay":0.09}]};
export const scoopUp: SoundFn = designed(SCOOP_UP);

/** PUTTING AN ANIMAL DOWN: made on the sound designer (a gentle plop, as it was). */
const PLOP: Design = {"macro":{"volume":1,"pitch":1,"stretch":1,"toneCut":20000,"echoTime":0.2,"echoFeedback":0.3,"echoMix":0},"layers":[{"kind":"tone","type":"sine","f":520,"f2":250,"g":0.25,"dur":0.12,"att":0.004,"delay":0}]};
export const plop: SoundFn = designed(PLOP);

/** STANDING ON THE CARPET holding an animal: made on the sound designer (a rising two-note chime, as it was). */
const PAD_CHIME: Design = {"macro":{"volume":1,"pitch":1,"stretch":1,"toneCut":20000,"echoTime":0.2,"echoFeedback":0.3,"echoMix":0},"layers":[{"kind":"tone","type":"sine","f":659,"f2":0,"g":0.12,"dur":0.25,"att":0.002,"delay":0},{"kind":"tone","type":"sine","f":1318,"f2":0,"g":0.03,"dur":0.125,"att":0.002,"delay":0},{"kind":"tone","type":"sine","f":880,"f2":0,"g":0.12,"dur":0.35,"att":0.002,"delay":0.1},{"kind":"tone","type":"sine","f":1760,"f2":0,"g":0.03,"dur":0.175,"att":0.002,"delay":0.1}]};
export const padChime: SoundFn = designed(PAD_CHIME);

/** ADOPTION (the right animal handed over): made on the sound designer (a cheerful four-note arpeggio, as it was). */
const ADOPTED_ARPEGGIO: Design = {"macro":{"volume":1,"pitch":1,"stretch":1,"toneCut":20000,"echoTime":0.2,"echoFeedback":0.3,"echoMix":0},"layers":[{"kind":"tone","type":"triangle","f":523,"f2":0,"g":0.2,"dur":0.3,"att":0.004,"delay":0},{"kind":"tone","type":"triangle","f":659,"f2":0,"g":0.2,"dur":0.3,"att":0.004,"delay":0.07},{"kind":"tone","type":"triangle","f":784,"f2":0,"g":0.2,"dur":0.3,"att":0.004,"delay":0.14},{"kind":"tone","type":"triangle","f":1047,"f2":0,"g":0.2,"dur":0.3,"att":0.004,"delay":0.21}]};
export const adoptedArpeggio: SoundFn = designed(ADOPTED_ARPEGGIO);

/** ADOPTER JUMPS FOR JOY (also the opening pan reaching each adopter): made on the sound designer (the whoop and one long, high sparkle). */
const JOY_WHOOP: Design = {"macro":{"volume":1,"pitch":1,"stretch":1,"toneCut":20000,"echoTime":0.2,"echoFeedback":0.3,"echoMix":0},"layers":[{"kind":"tone","type":"triangle","f":400,"f2":1000,"g":0.18,"dur":0.25,"att":0.01,"delay":0},{"kind":"tone","type":"sine","f":4554,"f2":0,"g":0.08,"dur":0.54,"att":0.0006893,"delay":0.15,"spread":0.36}]};
export const joyWhoop: SoundFn = designed(JOY_WHOOP);

/** WRONG ANIMAL: made on the sound designer (a gentle uh-oh: two soft falling notes, as it was). */
const UH_OH: Design = {"macro":{"volume":1,"pitch":1,"stretch":1,"toneCut":20000,"echoTime":0.2,"echoFeedback":0.3,"echoMix":0},"layers":[{"kind":"tone","type":"triangle","f":400,"f2":330,"g":0.2,"dur":0.14,"att":0.005,"delay":0},{"kind":"tone","type":"triangle","f":330,"f2":250,"g":0.2,"dur":0.22,"att":0.005,"delay":0.15}]};
export const uhOh: SoundFn = designed(UH_OH);

/** ANIMAL RUNS OFF: made on the sound designer (a slower, lower rush of twelve footfalls and a squeak). */
const SCURRY: Design = {"macro":{"volume":1,"pitch":1,"stretch":1,"toneCut":20000,"echoTime":0.2,"echoFeedback":0.3,"echoMix":0},"layers":[{"kind":"noise","type":"bandpass","f":420.2,"f2":0,"q":3.2,"g":0.35,"dur":0.2,"att":0.01153,"delay":0.425,"count":12,"spread":0.96,"regular":true,"jit":0.33,"gvar":0.4},{"kind":"tone","type":"triangle","f":530.5,"f2":2210,"g":0.08,"dur":0.1,"att":0.004,"delay":0.1}]};
export const scurry: SoundFn = designed(SCURRY);

/** NEW ADOPTER STEPS UP: made on the sound designer (a desk bell: the note and two quick-fading overtones). */
const DESK_BELL: Design = {"macro":{"volume":1,"pitch":1,"stretch":1,"toneCut":20000,"echoTime":0.2,"echoFeedback":0.3,"echoMix":0},"layers":[{"kind":"tone","type":"sine","f":1568,"f2":0,"g":0.2,"dur":0.8,"att":0.002,"delay":0},{"kind":"tone","type":"sine","f":3136,"f2":0,"g":0.1,"dur":0.4,"att":0.002,"delay":0},{"kind":"tone","type":"sine","f":4328,"f2":0,"g":0.0667,"dur":0.2667,"att":0.002,"delay":0}]};
export const deskBell: SoundFn = designed(DESK_BELL);

/** FOOTSTEPS: made on the sound designer (one louder, soft thud; the scene plays one about every third of a second while you walk). */
const FOOTSTEP: Design = {"macro":{"volume":1,"pitch":1,"stretch":1,"toneCut":20000,"echoTime":0.2,"echoFeedback":0.3,"echoMix":0},"layers":[{"kind":"noise","type":"lowpass","f":380,"f2":0,"q":0.7,"g":0.26,"dur":0.07,"att":0.003,"delay":0,"jit":0.105}]};
export const footstep: SoundFn = designed(FOOTSTEP);

// ---------- the theme (a bed that loops until stopped) ----------

/** One whistled note: a pure tone with a slight vibrato. */
function whistle(ctx: BaseAudioContext, out: AudioNode, t: number, note: number, dur: number, g = 0.12) {
  const f = 440 * 2 ** ((note - 69) / 12);
  tone(ctx, out, t, { f, dur, g, att: 0.04, vib: [5.5, f * 0.012] });
}

// "Sunny stroll": C major, relaxed, 100 bpm: ukulele-style strums, a walking bass, a shaker and a whistled tune. Eight bars (19.2 s) that loop.
const STROLL_BEAT = 60 / 100;
const STROLL_BARS: [number, boolean][] = [[48, false], [43, false], [45, true], [41, false], [48, false], [43, false], [41, false], [48, false]]; // [root note, minor?] for each bar
/** The tune: [beat from the start of the 8 bars, note, length in beats]. */
const STROLL_TUNE: [number, number, number][] = [[0, 76, 1], [1, 79, 0.5], [1.5, 81, 0.5], [2, 79, 1], [3, 76, 1], [4, 74, 1], [5, 79, 1], [6, 83, 1], [7, 79, 1], [8, 76, 1], [9, 81, 1], [10, 84, 1], [11, 81, 1], [12, 77, 1], [13, 81, 0.5], [13.5, 79, 0.5], [14, 77, 2], [16, 79, 1], [17, 84, 1], [18, 83, 0.5], [18.5, 81, 0.5], [19, 79, 1], [20, 79, 1], [21, 83, 1], [22, 86, 2], [24, 84, 1], [25, 81, 1], [26, 77, 1], [27, 81, 1], [28, 79, 1], [29, 76, 1], [30, 72, 2]];

/** Schedules one bar of the theme (at `s`, in audio-clock seconds): about 30 notes, so a phone never builds the whole loop at once. */
function strollBar(ctx: BaseAudioContext, out: AudioNode, bar: number, s: number) {
  const B = STROLL_BEAT;
  const [root, minor] = STROLL_BARS[bar];
  const hz = (n: number) => 440 * 2 ** ((n - 69) / 12);
  [0, 2].forEach((b) => tone(ctx, out, s + b * B, { type: 'triangle', f: hz(root - (b ? 5 : 12)), dur: B * 0.8, g: 0.2, att: 0.004 })); // the walking bass: the root, then the fifth
  [1, 3].forEach((b) => [root + 12, root + 12 + (minor ? 3 : 4), root + 19].forEach((n, k) => tone(ctx, out, s + b * B + k * 0.012, { type: 'triangle', f: hz(n + 12), dur: B * 0.35, g: 0.07, att: 0.003 }))); // a strummed chord
  for (let k = 0; k < 8; k++) noise(ctx, out, s + (k * B) / 2, { type: 'highpass', f: 6000, g: k % 2 ? 0.05 : 0.08, dur: 0.05, att: 0.003 }); // the shaker
  for (const [beat, note, len] of STROLL_TUNE) {
    if (beat < bar * 4 || beat >= bar * 4 + 4) continue;
    whistle(ctx, out, s + (beat - bar * 4) * B, note, len * B * 0.92, 0.12);
  }
}

/** GAME THEME: "Sunny stroll", looping bar by bar a little ahead of the audio clock (the same way the app's background music does). */
export const strollTheme: BedFn = (ctx, out) => {
  const barLength = STROLL_BEAT * 4;
  let next = ctx.currentTime + 0.15;
  let n = 0;
  const timer = setInterval(() => {
    while (next < ctx.currentTime + 1.2) { // (a long look-ahead, so a throttled timer in a background tab never leaves a gap)
      strollBar(ctx, out, n % STROLL_BARS.length, next);
      next += barLength;
      n++;
    }
  }, 100);
  return () => clearInterval(timer);
};
