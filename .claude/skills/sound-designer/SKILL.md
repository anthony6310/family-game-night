---
name: sound-designer
description: Build the sound designer page for a game that already has sound effects: one page with every one of the game's sounds as editable layers (noise, tone, metal), three variants each, solo / mute / copy / reset per layer, Save sound with a green check, and one "Copy all saved sounds" JSON. Use when the user asks for the sound designer / sound interface / a way to fine tune a game's sounds, or to apply a JSON that page exported.
---

# Sound designer (this project only)

The user asks Claude to make sounds for a game. Then they run this skill on that game and get the same interface every time (it was first built for Broadside Battle), with ALL of the game's sound effects in it, so they can tune them by ear and send back one JSON. Claude then puts the sounds into the game.

The page is generic. Only one file is written per game: `game-config.ts` (the game's sounds, translated into layers). Everything else is copied from `template/` unchanged, so the interface is identical every time. **Do not redesign or "improve" the template for one game**; if the interface itself should change, change `template/` (so every game gets it) and say so.

## Files in this skill

- `template/designer.ts`: the whole page (list of sounds on the left, variant tabs, layer cards, sliders, scope, saving, copying). Generic.
- `template/layers.ts`: the layer / settings types, the `L N T M` layer helpers, `baseMacro`, `GameConfig` (what a game gives the page).
- `template/sound-designer.html`: the page shell and styles.
- Tone layers may carry `instrument` (set in `layers.ts`, played by `playNote` from the game's `audio/themeModel.ts`, which the page imports through the `@themeModel` alias). In a config use `T(name, 'sine', f, 0, g, dur, { instrument: 'strings', att })`; the layer's `g` is multiplied by 0.12 for an instrument. When translating a game's code, plain `tone(...)` calls stay plain waves; use an instrument only for a NEW sound you are proposing, and say which you picked and why.
- A brand-new sound (not in the game's code yet) is allowed: give it as a layer stack of your own design in `sounds`, make it a single-sound page if the user asked for one (its own `gameId`, e.g. `<game>-<sound>`), and do not add it to the game until the user sends the saved JSON.
- `template/designedSound.ts`: how the GAME plays a designed sound (data in, sound out). The game's copy lives at `apps/web/src/audio/designedSound.ts` (copy it there if it is missing).
- `example/game-config.broadside.ts`: Broadside Battle's finished config. Read it before writing a new one; it shows every convention below.

## What the interface has (keep all of it)

Left: every sound (a green ✓ when saved and not changed since), and at the bottom "Copy all saved sounds (N)". Top: a live waveform, then the sound's name and what it is. Three variant tabs (A, B, C). A bar: Play (space plays from anywhere and never scrolls), Save sound / Unsave, Reset this variant. "Whole sound" card: volume, pitch, length, tone (low-pass), echo amount / time / repeats. One card per layer: for a tone, an **instrument picker** (plain wave, or brass, strings, bass, whistle, flute, bell, pluck, piano, organ, square lead, saw lead: an instrument plays one steady pitch, so pitch end and wobble are hidden; attack under 0.01 means the instrument's own) and the wave; type, pitch start / end, resonance, level, length, attack, delay, wobble (tones), "repeat many times" (count, spread, evenly spaced, speeds up, pitch and loudness variation), and the buttons Solo (radio: one at a time), Mute, Copy, Reset, Remove. At the bottom: add noise / tone / metal layer and Paste layer. Everything persists in the browser (edits, tab per sound, scroll, opened sections, saved sounds, the layer clipboard).

## Steps

### 1. Find the game's sounds
Read the game's sound file (`apps/web/src/audio/<game>Sounds.ts`, or wherever its `SoundFn`s are), `apps/web/src/audio/synth.ts` (the primitives: `noise`, `tone`, `clank`, helpers), and `apps/web/src/audio/mix.ts` (`MIX_LEVELS`: the multipliers per sound). List every sound effect (not themes). If the game has no sound effects yet, stop: the user asks for those first.

### 2. Translate each sound into layers (write `game-config.ts`)
For each sound, the layers that reproduce what the code makes **at strength 1**:

| In the code | Layer |
|---|---|
| `noise(ctx, out, t + d, { type, f, f2, q, g, dur, att })` | `N(name, type, f, g, dur, { f2, q, att, delay: d })` |
| `tone(ctx, out, t + d, { type, f, f2, dur, g, att, vib: [rate, depth] })` | `T(name, type, f, f2, g, dur, { att, delay: d, vibRate, vibDepth })` |
| `clank(ctx, out, t + d, f, g, dur)` | `M(name, f, g, dur, { delay: d })` |
| a loop that scatters events over `dur` seconds (`t + R(0, dur)`) | one layer with `count: n, spread: dur` |
| a loop with even spacing (`t + i * step`) | `count: n, spread: n * step, regular: true` (and `accel` if the step shrinks: accel = shrink per step / step * n) |
| a random pitch `R(a, b)` / loudness `g * R(lo, 1)` | `f` = the middle, `jit` = (b - a) / (a + b); `gvar` = 1 - lo |
| helpers (`crackles`, `debris`, `pebbles`, `sparkle`, `whoosh`, `ping`, `bell`, `thud`, `squeak`, `chirp`, `windBed`) | expand them into the calls above |

Rules: `time: 0` of the sound is delay 0. Give every layer a plain name ("thump", "crack", "echo 2", "ratchet click"). A strength scale (`scaled(ctx, out, 0.5 + 0.5 * s)`) is NOT put in the layers (the page plays at strength 1); remember it for step 6. Anything that is not a short effect (a theme, a sequenced loop, a bed that is not "looped noise + low-pass + two slow swells") is **not covered**: leave it out of the page and say so in the final message. Only a sea / wind / room-tone style bed fits `bed`.

Write `game-config.ts` like the example: `export const GAME: GameConfig = { gameId, title, defaultSound, sounds, configured?, inGame?, bed? }`. `gameId` is the game's id (it prefixes the browser storage, so two games never share saved edits). `label` is what the player would call the moment ("Ball hits enemy ship"), `about` is one plain line. Put sounds in game order (the order of play). If the user has already finished some sounds on an earlier page for this game, add them to `configured` (and `inGame` when the game already plays them) with `rev: 1`; raise a `rev` to push a new design over an older save in their browser.

### 3. Build the page
Make a folder in the scratchpad (e.g. `<scratchpad>/sound-designer-<game>/`), copy `template/designer.ts`, `template/layers.ts`, `template/sound-designer.html` into it, put `game-config.ts` next to them, then:

```
<repo>/node_modules/.bin/esbuild designer.ts --bundle --outfile=designer.js --format=iife --log-level=error --alias:@synth=<repo>/apps/web/src/audio/synth.ts --alias:@themeModel=<repo>/apps/web/src/audio/themeModel.ts
```

Typecheck it with a tiny tsconfig in that folder (`strict`, `lib: es2020, dom`, `moduleResolution: bundler`, `paths: { "@synth": [<repo>/apps/web/src/audio/synth.ts], "@themeModel": [<repo>/apps/web/src/audio/themeModel.ts] }`, `files: ["designer.ts"]`) and run `<repo>/node_modules/.bin/tsc -p <folder>`. The page's file is `sound-designer.html` in that folder.

### 4. Check it, without touching the user's saved work
`file://` pages share one browser storage, so the user's saved edits sit beside any test. When checking with the browser tools: load the page, count the list items against the game's sounds, play one, save one (a check appears), and make sure there are no console errors. **Never call `localStorage.clear()`** and never write to the user's real keys: for a test use a different `gameId` in a throw-away copy, remove only that copy's keys afterwards (or back up every key first and restore it). A new game's own page has its own `gameId`, so it is safe to test as it is, but clean up what the test saved.

### 5. Hand it over
Say what is on the page (how many sounds, which are not covered and why), give the **full absolute path** of `sound-designer.html`, and **ask whether to open it**: this project never opens previews or pages in the user's browser without asking first. Do not run the game's server or builds for this; the page is standalone.

### 6. Apply what the user sends back
The user clicks "Copy all saved sounds" and pastes one JSON: `{ game, sounds: { <id>: { variant, name, macro, layers } } }` (a muted layer carries `"mute": true`; the page's saved sounds only). For each sound in it:
1. In the game's sound file, replace the hand-written function with data: `const <ID>: Design = {"macro": ..., "layers": [...]}; export const <id>: SoundFn = designed(<ID>, <strength scale>);` using `apps/web/src/audio/designedSound.ts` (copy it from `template/` if it is missing). Layers go in as the JSON gave them (drop `name` and fields equal to the defaults if you like; keep `kind`). Keep the old behaviour of strength: if the old sound scaled by `0.5 + 0.5 * strength`, pass `(strength) => 0.5 + 0.5 * strength` as the second argument.
2. Set that sound's level in `MIX_LEVELS` (`apps/web/src/audio/mix.ts`) to **1**: the page plays at plain volume, so the old multipliers (tuned for the old sounds) would make the game louder than what the user heard. Say you did.
3. Remove helper functions left unused, and any import they needed.
4. Odd-looking results (a layer that looks pasted from another sound) are implemented as given; mention them, never silently "fix" them.
5. In the game's entry in `GAME_RULES.md`, note that the sounds are data made on the designer (as rule 25 does for Broadside).
6. In `game-config.ts` add the sound to `configured` + `inGame` (rev bumped), so the page's A tab is the sound in the game, then rebuild the page.
7. Typecheck `apps/web` (`npx tsc --noEmit` there). Follow the project's testing policy (no full suite, no browser run of the game after every change).

Say plainly what changed and that the sounds were not heard by Claude: the user should play a round and report what feels off.

## Conventions and rules of this project to keep in mind
- Never open the page (or any preview) in the user's browser unprompted: give the path and ask.
- Never run git commands that change the repo, or `shopify` commands (the user handles version control and deployment).
- Do not touch `BLUEPRINT.md`.
