import type { SoundFn } from './snowSounds';
import { midiHz, noise, thud, tone, whoosh } from './synth';

/**
 * The main game's sounds (cooking card game at the round table), made live by the browser's audio engine, no files. First guesses by ear-of-the-author: the sound designer page can tune them.
 * Played through `audio.playFlat` and registered in the mixer table (mix.ts, game 'main-game').
 */

/** DRAW: a card slides off the deck: a short soft paper swish. */
export const cardDraw: SoundFn = (ctx, out, t) => {
  whoosh(ctx, out, t, 2500, 6000, 0.14, 0.22, 0.02);
  noise(ctx, out, t + 0.1, { type: 'bandpass', f: 4500, q: 1.5, g: 0.08, dur: 0.03, att: 0.002 });
};

/** PLAY: the ingredient drops into the bowl: a soft ceramic clink and a warm rising two-note chime. */
export const cardPlay: SoundFn = (ctx, out, t) => {
  whoosh(ctx, out, t, 1200, 400, 0.18, 0.12, 0.04);
  tone(ctx, out, t + 0.16, { f: 2400, f2: 2200, dur: 0.12, g: 0.18, att: 0.002 }); // the clink
  noise(ctx, out, t + 0.16, { type: 'bandpass', f: 3200, q: 4, g: 0.12, dur: 0.05, att: 0.001 });
  tone(ctx, out, t + 0.2, { f: midiHz(72), dur: 0.35, g: 0.12, att: 0.004 });
  tone(ctx, out, t + 0.3, { f: midiHz(79), dur: 0.5, g: 0.12, att: 0.004 });
};

/** DISCARD: the card is tossed on the pile: a flick and a flat little slap. */
export const cardDiscard: SoundFn = (ctx, out, t) => {
  whoosh(ctx, out, t, 3500, 1500, 0.1, 0.2, 0.01);
  noise(ctx, out, t + 0.1, { type: 'lowpass', f: 900, g: 0.25, dur: 0.07, att: 0.002 });
};

/** YOUR TURN: two friendly rising notes (a little bell). */
export const yourTurn: SoundFn = (ctx, out, t) => {
  tone(ctx, out, t, { f: midiHz(76), dur: 0.4, g: 0.16, att: 0.004 });
  tone(ctx, out, t + 0.14, { f: midiHz(83), dur: 0.7, g: 0.16, att: 0.004 });
  tone(ctx, out, t + 0.14, { f: midiHz(95), dur: 0.5, g: 0.03, att: 0.004 });
};

/** SHOP: coins: two bright metallic chinks and a little jingle. */
export const shopBuy: SoundFn = (ctx, out, t) => {
  [0, 0.09, 0.19].forEach((d, i) => {
    tone(ctx, out, t + d, { f: 2600 + i * 450, dur: 0.18, g: 0.14, att: 0.001 });
    tone(ctx, out, t + d, { f: 3900 + i * 600, dur: 0.1, g: 0.06, att: 0.001 });
  });
  noise(ctx, out, t + 0.2, { type: 'highpass', f: 7000, g: 0.1, dur: 0.25, att: 0.002 });
};

/** SWAP: a quick whoosh across and back. */
export const shopSwap: SoundFn = (ctx, out, t) => {
  whoosh(ctx, out, t, 500, 3500, 0.25, 0.25, 0.1);
  whoosh(ctx, out, t + 0.22, 3500, 500, 0.25, 0.25, 0.05);
};

/** TRADE OPENS: a table bell: one clear ding. */
export const tradeOpen: SoundFn = (ctx, out, t) => {
  tone(ctx, out, t, { f: midiHz(84), dur: 0.9, g: 0.16, att: 0.002 });
  tone(ctx, out, t, { f: midiHz(84) * 2.76, dur: 0.4, g: 0.05, att: 0.002 });
};

/** TRADE DONE: a handshake: coins and a happy up-down-up chime. */
export const tradeDone: SoundFn = (ctx, out, t) => {
  [72, 76, 79, 84].forEach((n, i) => tone(ctx, out, t + i * 0.09, { f: midiHz(n), dur: 0.4, g: 0.13, att: 0.003 }));
  noise(ctx, out, t, { type: 'highpass', f: 6500, g: 0.08, dur: 0.3, att: 0.004 });
};

/** TRADE CALLED OFF / ACCEPT: a soft low blip (also used for "accepted": one tick of agreement). */
export const tradeCancel: SoundFn = (ctx, out, t) => {
  tone(ctx, out, t, { f: midiHz(64), f2: midiHz(57), dur: 0.3, g: 0.16, att: 0.004 });
};
export const tradeAccept: SoundFn = (ctx, out, t) => {
  tone(ctx, out, t, { f: midiHz(79), dur: 0.2, g: 0.12, att: 0.003 });
};

/** TURN CLOCK LOW: a dry wooden tick (the last seconds of a turn). */
export const turnTick: SoundFn = (ctx, out, t) => {
  noise(ctx, out, t, { type: 'bandpass', f: 1800, q: 3, g: 0.3, dur: 0.025, att: 0.001 });
  tone(ctx, out, t, { f: 1100, dur: 0.03, g: 0.15, att: 0.001 });
};

/** WIN SWIRL (about 4.4 s): the bowl spinning up: a rising airy whoosh with a shimmering rising tone and a low rumble. */
export const winSwirl: SoundFn = (ctx, out, t) => {
  whoosh(ctx, out, t, 300, 5000, 4.4, 0.3, 3.2);
  tone(ctx, out, t, { f: 200, f2: 1200, dur: 4.4, g: 0.1, att: 3, vib: [7, 12] });
  noise(ctx, out, t, { type: 'lowpass', f: 150, f2: 400, g: 0.25, dur: 4.4, att: 3.5 });
  for (let i = 0; i < 14; i++) tone(ctx, out, t + 0.4 + i * 0.28, { f: midiHz(84 + (i % 5) * 2), dur: 0.12, g: 0.04 + i * 0.004, att: 0.003 });
};

/** WIN DISH: the reveal: a cymbal splash, a boom and a bright rising arpeggio ending on a held chord. */
export const winDish: SoundFn = (ctx, out, t) => {
  noise(ctx, out, t, { type: 'highpass', f: 6000, g: 0.35, dur: 1.6, att: 0.003 });
  thud(ctx, out, t, 0.9);
  [60, 64, 67, 72, 76, 79, 84].forEach((n, i) => tone(ctx, out, t + 0.12 + i * 0.09, { f: midiHz(n), dur: 0.5, g: 0.13, att: 0.004 }));
  [72, 76, 79, 84].forEach((n) => tone(ctx, out, t + 0.8, { f: midiHz(n), dur: 1.6, g: 0.09, att: 0.03 }));
};
