// EXAMPLE game-theme-config.ts: Broadside Battle's "Storm at sea" translated from the game's code (variant A of the page). A new game's config is written the same way (SKILL.md, step 2).
// Broadside Battle's theme "Storm at sea" (apps/web/src/audio/pirateSounds.ts) as data: A minor, driving, 168 bpm, eight bars that loop.
import type { Theme } from '@themeModel';

const row = (steps: Record<number, number>) => { const a = new Array(16).fill(0); for (const [i, v] of Object.entries(steps)) a[+i] = v; return a; };
const tune: [number, number, number][] = [[0, 69, 2], [2, 72, 1], [3, 76, 1], [4, 81, 2], [6, 79, 1], [7, 76, 1], [8, 77, 2], [10, 81, 1], [11, 77, 1], [12, 79, 2], [14, 83, 1], [15, 79, 1], [16, 81, 2], [18, 84, 1], [19, 81, 1], [20, 84, 2], [22, 81, 1], [23, 77, 1], [24, 83, 2], [26, 79, 1], [27, 74, 1], [28, 80, 4]];

export const GAME_THEME = {
  gameId: 'pirate-broadside',
  title: 'Broadside theme designer',
  themeName: 'Storm at sea',
  original: (): Theme => ({
    tempo: 168,
    master: { volume: 1, toneCut: 20000, echoMix: 0, echoTime: 0.25, echoFeedback: 0.3 },
    bars: [[45, 'minor', 'hit'], [45, 'minor', 'none'], [53, 'major', 'none'], [43, 'major', 'swellLong'], [45, 'minor', 'none'], [53, 'major', 'none'], [43, 'major', 'swellShort'], [40, 'major', 'roll']].map(([root, quality, special]) => ({ root, quality, special }) as Theme['bars'][number]),
    tracks: [
      { id: 'melody', kind: 'melody', name: 'Heroic tune', instrument: 'brass', volume: 1, mute: false, octave: 0, attack: 0, bright: 1, doubleLevel: 0.53, notes: tune.map(([beat, note, len]) => ({ beat, note, len })) },
      { id: 'strings', kind: 'chords', name: 'Racing strings', instrument: 'strings', volume: 1, mute: false, octave: 0, attack: 0, bright: 1, pattern: 'arp16', voicing: 'root', length: 0.9 },
      { id: 'brass', kind: 'chords', name: 'Brass chords', instrument: 'brass', volume: 0.86, mute: false, octave: 0, attack: 0, bright: 1, pattern: 'sustain', voicing: 'triad', length: 2 },
      { id: 'bass', kind: 'bass', name: 'Bass', instrument: 'bass', volume: 1, mute: false, octave: -1, attack: 0, bright: 1, pattern: 'whole', length: 0.95 },
      { id: 'drums', kind: 'drums', name: 'War drums', instrument: 'brass', volume: 1, mute: false, octave: 0, attack: 0, bright: 1, grid: { timpaniLow: row({ 0: 3, 4: 2, 8: 2, 12: 2 }), timpaniHigh: row({ 6: 1 }), snare: row({}), shaker: row({}), cymbal: row({}) } },
    ],
  }),
};
