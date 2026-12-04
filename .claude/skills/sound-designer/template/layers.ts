/**
 * The building blocks the sound designer and a game's config share: a sound is a stack of LAYERS (filtered noise, glided tones, metal clangs) plus a few settings for the whole sound.
 * (This is exactly the data `audio/designedSound.ts` plays in the game.)
 */
export type Kind = 'noise' | 'tone' | 'metal';
export interface Layer {
  kind: Kind; name: string;
  type: string; // noise: filter type; tone: wave
  instrument?: string; // tone only: play the note on an INSTRUMENT (brass, strings, bell ...) instead of a plain wave; unset or 'wave' = the plain wave. An instrument plays one steady pitch (no pitch end, no wobble).
  f: number; f2: number; q: number; g: number; dur: number; att: number; delay: number;
  vibRate: number; vibDepth: number; // tone only
  count: number; spread: number; regular: boolean; accel: number; jit: number; gvar: number; // many hits
  mute?: boolean; // silenced without being removed
  ref?: number; // which layer of the variant's starting point this is (for its own reset button)
}
export interface Macro { volume: number; pitch: number; stretch: number; toneCut: number; echoTime: number; echoFeedback: number; echoMix: number }
export interface Variant { name: string; macro: Macro; layers: Layer[] }
export const L = (o: Partial<Layer> & { kind: Kind }): Layer => ({ name: '', type: o.kind === 'noise' ? 'lowpass' : 'sine', f: 440, f2: 0, q: 0.7, g: 0.3, dur: 0.3, att: 0.005, delay: 0, vibRate: 0, vibDepth: 0, count: 1, spread: 0.5, regular: false, accel: 0, jit: 0, gvar: 0, ...o });
export const N = (name: string, type: string, f: number, g: number, dur: number, extra: Partial<Layer> = {}) => L({ kind: 'noise', name, type, f, g, dur, ...extra });
export const T = (name: string, type: string, f: number, f2: number, g: number, dur: number, extra: Partial<Layer> = {}) => L({ kind: 'tone', name, type, f, f2, g, dur, ...extra });
export const M = (name: string, f: number, g: number, dur: number, extra: Partial<Layer> = {}) => L({ kind: 'metal', name, f, g, dur, att: 0.0008, ...extra });
export const baseMacro = (): Macro => ({ volume: 1, pitch: 1, stretch: 1, toneCut: 20000, echoTime: 0.2, echoFeedback: 0.3, echoMix: 0 });
export const clone = <X,>(x: X): X => JSON.parse(JSON.stringify(x));
export function derive(layers: Layer[], pitch: number, time: number, extra: Layer[] = []): Layer[] {
  const ls = clone(layers);
  for (const l of ls) { l.f *= pitch; if (l.f2) l.f2 *= pitch; l.dur *= time; l.att *= time; l.delay *= time; l.spread *= time; }
  return [...ls, ...extra];
}
// The sounds already made on this page and now in the game: variant A of these is the one in the game (the plain original is no longer kept).
export interface Bed { f: number; q: number; level: number; lfo1Rate: number; lfo1Depth: number; lfo2Rate: number; lfo2Depth: number; volume: number }

/** What a game gives the designer (see game-config.ts, written for each game). */
export interface GameConfig {
  gameId: string; // the storage key prefix: one per game, so two games never share saved edits
  title: string; // the page's title
  defaultSound: string; // the sound shown first
  /** Every sound effect of the game, as layers: the sound AS IT IS in the game's code today (translated by hand). Variants B and C are derived from it. */
  sounds: Record<string, { label: string; about: string; layers: Layer[] }>;
  /** Sounds the user has already finished on the designer (variant A is then this design, not the original). `rev`: raise it to push a new design over an older save in the user's browser. */
  configured?: Record<string, { macro: Macro; layers: Layer[]; rev?: number }>;
  inGame?: string[]; // which of the configured sounds are already in the game's code (the tab says so)
  /** OPTIONAL: one looping ambience (looped noise through a low-pass with two slow swells). Leave out if the game has none or it is a different shape. */
  bed?: { id: string; label: string; about: string; variants: () => { name: string; bed: Bed }[] };
}
