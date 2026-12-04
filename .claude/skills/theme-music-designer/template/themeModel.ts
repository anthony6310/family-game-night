/**
 * A game's THEME MUSIC as data: a tempo, a row of bars (each with a chord root, a chord quality and an optional special: a cymbal swell, a drum roll, a big hit), and a few tracks
 * (a melody you draw on a piano roll, chords, a bass and drums on a step grid), each played by an instrument you pick. `scheduleBar` turns one bar of it into sound at a given time,
 * so the designer page and the game play a theme the same way (the game plays it bar by bar, a little ahead of the audio clock, and loops).
 */
import type { BedFn } from './spatialAudio';
import { R, brass, bass, midiHz, noise, strings, timpani, tone, voice } from './synth';

export type InstrumentId = 'brass' | 'strings' | 'bass' | 'whistle' | 'flute' | 'bell' | 'pluck' | 'piano' | 'organ' | 'squareLead' | 'sawLead';
export const INSTRUMENTS: { id: InstrumentId; label: string; about: string }[] = [
  { id: 'brass', label: 'Brass', about: 'warm, bold horns' },
  { id: 'strings', label: 'Strings', about: 'a soft, swelling string section' },
  { id: 'bass', label: 'Bass', about: 'a deep, round synth bass' },
  { id: 'whistle', label: 'Whistle', about: 'a pure whistled note with a little vibrato' },
  { id: 'flute', label: 'Flute', about: 'a breathy, airy flute' },
  { id: 'bell', label: 'Bell', about: 'a bright bell that rings out' },
  { id: 'pluck', label: 'Pluck (ukulele)', about: 'a short, plucked string' },
  { id: 'piano', label: 'Piano', about: 'a soft, quick-fading keyboard note' },
  { id: 'organ', label: 'Organ', about: 'a steady, hollow organ tone' },
  { id: 'squareLead', label: 'Square lead', about: 'a buzzy, retro video-game lead' },
  { id: 'sawLead', label: 'Saw lead', about: 'a bright, cutting synth lead' },
];
export type DrumVoice = 'timpaniLow' | 'timpaniHigh' | 'snare' | 'shaker' | 'cymbal';
export const DRUMS: { id: DrumVoice; label: string }[] = [{ id: 'timpaniLow', label: 'Timpani (low)' }, { id: 'timpaniHigh', label: 'Timpani (high)' }, { id: 'snare', label: 'Snare' }, { id: 'shaker', label: 'Shaker' }, { id: 'cymbal', label: 'Cymbal tick' }];
export type Quality = 'major' | 'minor' | 'sus4' | 'dim';
export const QUALITIES: Quality[] = ['major', 'minor', 'sus4', 'dim'];
export type Special = 'none' | 'swellLong' | 'swellShort' | 'roll' | 'hit';
export const SPECIALS: { id: Special; label: string }[] = [{ id: 'none', label: '—' }, { id: 'swellLong', label: 'cymbal swell (long)' }, { id: 'swellShort', label: 'cymbal swell (short)' }, { id: 'roll', label: 'drum roll' }, { id: 'hit', label: 'big hit' }];
export type ChordPattern = 'sustain' | 'beats' | 'backbeat' | 'arp16' | 'arp8';
export const CHORD_PATTERNS: { id: ChordPattern; label: string }[] = [{ id: 'sustain', label: 'hold the chord' }, { id: 'beats', label: 'every beat' }, { id: 'backbeat', label: 'beats 2 and 4' }, { id: 'arp16', label: 'racing 16ths (root, fifth)' }, { id: 'arp8', label: 'rolling 8ths (root, third, fifth)' }];
export type Voicing = 'triad' | 'root' | 'power';
export type BassPattern = 'whole' | 'beats' | 'rootFifth' | 'eighths' | 'offbeat';
export const BASS_PATTERNS: { id: BassPattern; label: string }[] = [{ id: 'whole', label: 'one long note' }, { id: 'beats', label: 'every beat' }, { id: 'rootFifth', label: 'root, then fifth' }, { id: 'eighths', label: 'pumping 8ths' }, { id: 'offbeat', label: 'off the beat' }];

export interface Bar { root: number; quality: Quality; special: Special } // root: a MIDI note (45 = A2)
export interface TrackBase { id: string; name: string; instrument: InstrumentId; volume: number; mute: boolean; octave: number; attack: number; bright: number }
export interface MelodyTrack extends TrackBase { kind: 'melody'; notes: { beat: number; note: number; len: number }[]; doubleLevel: number /* a copy an octave down, this loud (0 = none) */ }
export interface ChordTrack extends TrackBase { kind: 'chords'; pattern: ChordPattern; voicing: Voicing; length: number /* beats for 'hold the chord'; else a share of each step */ }
export interface BassTrack extends TrackBase { kind: 'bass'; pattern: BassPattern; length: number }
export interface DrumTrack extends TrackBase { kind: 'drums'; grid: Record<DrumVoice, number[]> /* 16 steps a bar: 0 off, 1 soft, 2 medium, 3 loud */ }
export type Track = MelodyTrack | ChordTrack | BassTrack | DrumTrack;
export interface Theme { tempo: number; master: { volume: number; toneCut: number; echoMix: number; echoTime: number; echoFeedback: number }; bars: Bar[]; tracks: Track[] }

export const thirdOf = (q: Quality) => (q === 'minor' || q === 'dim' ? 3 : q === 'sus4' ? 5 : 4);
export const fifthOf = (q: Quality) => (q === 'dim' ? 6 : 7);
export const chordTones = (root: number, q: Quality): number[] => [root, root + thirdOf(q), root + fifthOf(q)];
const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export const noteName = (m: number) => NAMES[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1);

/** One note of an instrument. `dur` in seconds, `g` the loudness. `attack` 0 and `bright` 1 mean the instrument's own. */
export function playNote(ctx: BaseAudioContext, out: AudioNode, t: number, id: InstrumentId, note: number, dur: number, g: number, attack = 0, bright = 1) {
  const f = midiHz(note);
  const v = (o: { type?: OscillatorType; det: number; lp0: number; lp1: number; att: number; rel: number }) => voice(ctx, out, t, { f, dur, g, type: o.type, det: o.det, lp0: o.lp0 * bright, lp1: o.lp1 * bright, att: attack || o.att, rel: o.rel });
  const plain = attack === 0 && bright === 1;
  switch (id) {
    case 'brass': if (plain) brass(ctx, out, t, note, dur, g); else v({ det: 7, lp0: 500, lp1: 2600, att: 0.07, rel: Math.min(0.12, dur * 0.5) }); break;
    case 'strings': if (plain) strings(ctx, out, t, note, dur, g); else v({ det: 11, lp0: 900, lp1: 2000, att: Math.min(0.35, dur * 0.4), rel: Math.min(0.2, dur * 0.5) }); break;
    case 'bass': if (plain) bass(ctx, out, t, note, dur, g); else v({ det: 4, lp0: 250, lp1: 600, att: 0.02, rel: Math.min(0.1, dur * 0.5) }); break;
    case 'whistle': tone(ctx, out, t, { f, dur, g, att: attack || 0.04, vib: [5.5, f * 0.012] }); break;
    case 'flute':
      tone(ctx, out, t, { f, dur, g, att: attack || 0.06, vib: [5, f * 0.006] });
      noise(ctx, out, t, { type: 'bandpass', f: Math.min(9000, f * 2 * bright), q: 1.5, g: g * 0.5, dur: Math.max(0.05, dur * 0.8), att: attack || 0.05 });
      break;
    case 'bell': [1, 2, 2.76].forEach((m, i) => tone(ctx, out, t, { f: f * m, dur: Math.max(0.1, dur * 2) / (i + 1), g: (g * 1.6) / (i + 1), att: attack || 0.002 })); break;
    case 'pluck': tone(ctx, out, t, { type: 'triangle', f, dur: Math.min(dur, 0.45), g: g * 1.8, att: attack || 0.003 }); tone(ctx, out, t, { f: f * 2, dur: 0.12, g: g * 0.4, att: 0.002 }); break;
    case 'piano': tone(ctx, out, t, { type: 'triangle', f, dur: Math.min(dur * 1.5, 1.2), g: g * 1.6, att: attack || 0.004 }); tone(ctx, out, t, { f: f * 2, dur: 0.3, g: g * 0.35, att: 0.003 }); tone(ctx, out, t, { f: f * 3, dur: 0.15, g: g * 0.15, att: 0.003 }); break;
    case 'organ': v({ type: 'square', det: 3, lp0: 1500, lp1: 1500, att: 0.02, rel: 0.05 }); break;
    case 'squareLead': v({ type: 'square', det: 5, lp0: 1800, lp1: 1800, att: 0.01, rel: 0.05 }); break;
    case 'sawLead': v({ type: 'sawtooth', det: 9, lp0: 1200, lp1: 3200, att: 0.02, rel: 0.08 }); break;
  }
}

function drumHit(ctx: BaseAudioContext, out: AudioNode, t: number, d: DrumVoice, vel: number, vol: number) {
  const k = vel * vol;
  if (d === 'timpaniLow') timpani(ctx, out, t, k, 1.1);
  else if (d === 'timpaniHigh') timpani(ctx, out, t, k, 1.3);
  else if (d === 'snare') { noise(ctx, out, t, { type: 'bandpass', f: 1800, q: 0.8, g: 0.35 * k, dur: 0.14, att: 0.001 }); tone(ctx, out, t, { type: 'triangle', f: 190, f2: 120, dur: 0.1, g: 0.25 * k, att: 0.001 }); }
  else if (d === 'shaker') noise(ctx, out, t, { type: 'highpass', f: 6000, g: 0.1 * k, dur: 0.05, att: 0.003 });
  else noise(ctx, out, t, { type: 'highpass', f: 8000, g: 0.14 * k, dur: 0.25, att: 0.001 });
}
const LEVELS = [0, 0.45, 0.7, 1.1];

/** Schedules one bar of the theme at `s` (audio-clock seconds). */
export function scheduleBar(ctx: BaseAudioContext, out: AudioNode, th: Theme, barIndex: number, s: number, soloId?: string) {
  const B = 60 / th.tempo, bar = th.bars[barIndex], q = bar.quality;
  const [r, th3, fi] = chordTones(bar.root, q);
  const [, third, fifth] = [0, th3 - r, fi - r];
  for (const tr of th.tracks) {
    if (soloId ? tr.id !== soloId : tr.mute) continue;
    const o = tr.octave * 12, vol = tr.volume;
    if (tr.kind === 'melody') {
      for (const n of tr.notes) {
        if (n.beat < barIndex * 4 || n.beat >= barIndex * 4 + 4) continue;
        const at = s + (n.beat - barIndex * 4) * B, dur = n.len * B * 0.95;
        playNote(ctx, out, at, tr.instrument, n.note + o, dur, 0.075 * vol, tr.attack, tr.bright);
        if (tr.doubleLevel > 0) playNote(ctx, out, at, tr.instrument, n.note + o - 12, dur, 0.075 * vol * tr.doubleLevel, tr.attack, tr.bright);
      }
    } else if (tr.kind === 'chords') {
      const base = r + 12 + o;
      const chord = tr.voicing === 'root' ? [base] : tr.voicing === 'power' ? [base, base + fifth, base + 12] : [base, base + third, base + 7 + 12 - (fifth === 7 ? 0 : 1)];
      const g = 0.05 * vol;
      if (tr.pattern === 'sustain') chord.forEach((n) => playNote(ctx, out, s, tr.instrument, n, tr.length * B, g * 0.7, tr.attack, tr.bright));
      else if (tr.pattern === 'beats' || tr.pattern === 'backbeat') for (let b = tr.pattern === 'beats' ? 0 : 1; b < 4; b += tr.pattern === 'beats' ? 1 : 2) chord.forEach((n, k) => playNote(ctx, out, s + b * B + k * 0.012, tr.instrument, n, Math.max(0.05, B * 0.9 * tr.length), g * 0.7, tr.attack, tr.bright));
      else if (tr.pattern === 'arp16') for (let k = 0; k < 16; k++) playNote(ctx, out, s + (k * B) / 4, tr.instrument, base + (k % 4 === 2 ? fifth : 0), Math.max(0.03, (B / 4) * tr.length), g * 0.7, tr.attack, tr.bright);
      else for (let k = 0; k < 8; k++) playNote(ctx, out, s + (k * B) / 2, tr.instrument, chord[[0, 1, 2, 1][k % 4]], Math.max(0.05, (B / 2) * tr.length), g * 0.7, tr.attack, tr.bright);
    } else if (tr.kind === 'bass') {
      const base = r + o, g = 0.12 * vol; // (the root as written; the track's octave -1 puts it an octave under, where a bass sits)
      const note = (n: number, at: number, len: number) => playNote(ctx, out, s + at * B, tr.instrument, n, Math.max(0.04, len * B), g, tr.attack, tr.bright);
      if (tr.pattern === 'whole') note(base, 0, 4 * tr.length);
      else if (tr.pattern === 'beats') for (let b = 0; b < 4; b++) note(base, b, tr.length);
      else if (tr.pattern === 'rootFifth') { note(base, 0, 2 * tr.length); note(base + fifth, 2, 2 * tr.length); }
      else if (tr.pattern === 'eighths') for (let k = 0; k < 8; k++) note(base, k / 2, 0.5 * tr.length);
      else for (let b = 0; b < 4; b++) note(base, b + 0.5, 0.5 * tr.length);
    } else {
      for (const d of DRUMS) for (let k = 0; k < 16; k++) { const lv = tr.grid[d.id]?.[k] ?? 0; if (lv > 0) drumHit(ctx, out, s + (k * B) / 4, d.id, LEVELS[lv], vol); }
    }
  }
  if (!soloId) {
    const swell = (dur: number, g: number) => noise(ctx, out, s, { type: 'highpass', f: 5000, q: 0.5, g, dur: dur + 1.2, att: dur });
    if (bar.special === 'swellLong') swell(3, 0.1);
    if (bar.special === 'swellShort') swell(2, 0.22);
    if (bar.special === 'roll') for (let i = 0; i < 20; i++) timpani(ctx, out, s + (i * B) / 5, 0.2 + (0.8 * i) / 20, 1.1);
    if (bar.special === 'hit') timpani(ctx, out, s, 1.3, 0.8);
  }
  void R;
}

/**
 * A theme as a bed (it loops until stopped): the theme's own volume, muffling and echo, then its bars scheduled one at a time a little ahead of the audio clock (the way the app's background music does),
 * so a phone never builds the whole loop at once and a throttled timer in a background tab never leaves a gap.
 */
export function designedTheme(th: Theme): BedFn {
  return (ctx, out) => {
    const m = th.master;
    const input = ctx.createGain(); input.gain.value = m.volume;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = m.toneCut; lp.Q.value = 0.5;
    input.connect(lp); lp.connect(out);
    if (m.echoMix > 0) {
      const delay = ctx.createDelay(1.5), feedback = ctx.createGain(), wet = ctx.createGain();
      delay.delayTime.value = m.echoTime; feedback.gain.value = m.echoFeedback; wet.gain.value = m.echoMix;
      lp.connect(delay); delay.connect(feedback); feedback.connect(delay); delay.connect(wet); wet.connect(out);
    }
    const barLength = (60 / th.tempo) * 4;
    let next = ctx.currentTime + 0.15;
    let n = 0;
    const timer = setInterval(() => {
      while (next < ctx.currentTime + 1.2) { scheduleBar(ctx, input, th, n % th.bars.length, next); next += barLength; n++; }
    }, 100);
    return () => clearInterval(timer);
  };
}
