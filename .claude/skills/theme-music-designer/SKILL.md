---
name: theme-music-designer
description: Build the theme music designer page for a game that already has a theme: one page to tune the theme by ear (tempo, the chord of each bar, a melody drawn on a piano roll, chords, bass and drums on a step grid, an instrument picked for each track), three variants, Save theme with a green check, and one JSON to copy back. Use when the user asks for the theme / music designer or a way to fine tune a game's theme music, or to apply a theme saved on that page. (Sound EFFECTS have their own skill: sound-designer.)
---

# Theme music designer (this project only)

The same idea as the `sound-designer` skill, for the game's THEME MUSIC. The user runs this skill on a game that already has a theme and gets the same page every time (first built for Broadside Battle's "Storm at sea"); they tune the music by ear, press Save theme, and Claude puts the result into the game.

The page is generic. Only one file is written per game: `game-theme-config.ts` (the game's current theme translated into the page's data). Everything else is copied from `template/` unchanged. **Do not redesign the page for one game**; if the interface should change, change `template/` (so every game gets it) and say so.

## Files

- `template/theme.ts`: the whole page (generic). `template/theme-designer.html`: the shell and styles.
- `template/themeModel.ts`: a copy of the music engine, for bootstrapping. **The source of truth is the game's own `apps/web/src/audio/themeModel.ts`** (types, the instruments, `scheduleBar`, `designedTheme`); the page imports it through the `@themeModel` alias, so the page and the game play a theme exactly the same way. Copy it into `apps/web/src/audio/` only if it is missing. If you change the engine (a new instrument, a new pattern), change that file, then copy it back to `template/`.
- `example/game-theme-config.broadside.ts`: Broadside's config. Read it before writing a new one.

## What the page has (keep all of it)

A live waveform; Play / Stop (space too); Save theme and Copy saved theme (a green ✓ on the tab while saved and unchanged); Reset this variant; three variant tabs (A the theme as it is in the game, B slower and darker, C faster). "Whole theme": tempo, volume, tone (low-pass), echo. A **bars** table: for each bar the chord root, its quality (major / minor / sus4 / dim) and a special (cymbal swell long or short, drum roll, big hit), add / remove a bar; the playing bar lights up. **Track cards** (add more of any kind; each has Solo, Mute, Remove, volume): a **melody** drawn on a piano roll (click to add / remove, note length picker, shift an octave, a copy an octave lower, chord tones shaded per bar, a playhead); **chords** (a pattern: hold, every beat, beats 2 and 4, racing 16ths, rolling 8ths; a shape: full / root / power); **bass** (one long note, every beat, root then fifth, pumping 8ths, off the beat); **drums** (a 16-step grid per bar: timpani low and high, snare, shaker, cymbal tick; click cycles off / soft / medium / loud). Every melody, chord and bass track has an **instrument picker** (brass, strings, bass, whistle, flute, bell, pluck, piano, organ, square lead, saw lead) with a "hear this instrument" button, plus octave, attack and brightness. Everything persists in the browser.

## Steps

### 1. Find the game's theme
Games' themes are `BedFn`s registered in `apps/web/src/audio/gameThemes.ts` (and the app's own background music in `music.ts` / `themeEngine.ts`). Read the game's theme code and the instruments it uses (`synth.ts`: `voice`, `brass`, `strings`, `bass`, `timpani`, `tone`, `noise`). If the game has no theme yet, stop: the user asks for one first.

### 2. Translate it into the page's data (`game-theme-config.ts`)
Write `export const GAME_THEME = { gameId, title, themeName, original: (): Theme => ({ tempo, master, bars, tracks }) }` like the example. Map what the code does:

| In the code | In the data |
|---|---|
| the bpm | `tempo` |
| a list of `[root, minor?]` per bar | `bars: [{ root (MIDI note), quality: 'minor' / 'major', special }]` |
| a cymbal swell on a bar, a drum roll, a big hit when the loop comes round | that bar's `special` (`swellLong` = 3 s, `swellShort` = 2 s, `roll`, `hit`) |
| a list of `[beat, note, length]` | a `melody` track's `notes: [{ beat, note, len }]` (beats from the start of the loop) |
| a note doubled an octave lower, quieter | the melody track's `doubleLevel` (the ratio of the two gains) |
| notes struck on a pattern each bar (arpeggio, strum, held chord) | a `chords` track: pick the nearest `pattern` + `voicing`; set `length` and fold the old gain into `volume` (1 = a gain of 0.05, then 0.7) |
| a bass note per bar or beat | a `bass` track (`octave: -1` = an octave under the root) |
| `timpani(...)`, shaker, snare hits on beats | a `drums` track grid (16 steps per bar; `0..3` = off, soft 0.45, medium 0.7, loud 1.1) |
| the instrument functions (`brass`, `strings`, `bass`, `tone` whistle ...) | the matching `instrument` id |

If a part of the theme does not fit (a free-form rhythm, a sound effect inside it, a time signature other than four beats a bar), keep what fits, leave the rest out, and **say exactly what was left out** in the final message. A bar is always four beats.

### 3. Build the page
Make `<scratchpad>/theme-designer-<game>/`, copy `template/theme.ts` and `template/theme-designer.html` into it, add `game-theme-config.ts`, then:

```
<repo>/node_modules/.bin/esbuild theme.ts --bundle --outfile=theme.js --format=iife --log-level=error --alias:@themeModel=<repo>/apps/web/src/audio/themeModel.ts
```

Typecheck with a tiny tsconfig in that folder (`strict`, `lib: es2020, dom`, `moduleResolution: bundler`, `paths: { "@themeModel": [<repo>/apps/web/src/audio/themeModel.ts] }`, `files: ["theme.ts"]`) and `<repo>/node_modules/.bin/tsc -p <folder>`.

### 4. Check it without touching the user's saved work
Pages opened from `file://` share one browser storage, and a browser tool may be connected to the user's own browser. When checking: load the page, play, add a note on the roll, toggle a drum step, save, and make sure nothing throws. **Never call `localStorage.clear()`** and never write to or delete the user's real key (`<gameId>-theme-designer-v1`): test with a throw-away copy that has a different `gameId`, and remove only that copy's key afterwards.

### 5. Hand it over
Say what is on the page and what was left out, give the **full absolute path** of `theme-designer.html`, and **ask whether to open it** (this project never opens a page in the user's browser unprompted; when the user asks to open it, do).

### 6. Apply the saved theme
The user says they saved it, or pastes "Copy saved theme" JSON (`{ game, variant, name, theme }`). If they say they saved it and paste nothing, the saved theme is in their browser's storage for the page: with a browser tool, load the page and **read** (never write) `localStorage['<gameId>-theme-designer-v1']`; its `saved.snap` is the saved theme as a JSON string (check it still equals `state[saved.vi].theme`). Say that you read it from there.
1. In the game's sound file replace the hand-written theme with data: `const <THEME>: Theme = {...}; export const <name>: BedFn = designedTheme(<THEME>);` (`designedTheme` and `Theme` are in `apps/web/src/audio/themeModel.ts`; keep the exported name the registry in `gameThemes.ts` already uses). A muted track is kept in the data with `"mute": true`; say which are muted.
2. Delete the old theme code and any imports it alone used.
3. Set the game's `theme` level in `MIX_LEVELS` (`audio/mix.ts`) to **1**: the page plays at plain volume, so an old multiplier would make the game louder or quieter than what the user heard. Say you did.
4. Note in the game's entry of `GAME_RULES.md` that the theme is data made on the theme designer.
5. Add the saved theme to the game's `game-theme-config.ts` (so variant A is the theme in the game) and rebuild the page.
6. Typecheck `apps/web` (`npx tsc --noEmit` there). Follow the project's testing policy (no full suite, no browser run of the game after every change).

Say plainly what changed and that Claude did not hear it: the user should play a round and report what feels off.

## Project conventions to keep in mind
- Never open a page or preview in the user's browser unprompted: give the path and ask.
- Never run git commands that change the repo, or `shopify` commands.
- Do not touch `BLUEPRINT.md`.
