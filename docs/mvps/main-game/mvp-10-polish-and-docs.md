# MVP 10: Sound, cleanup, final docs

Status: not started. Depends on: MVP 9.

## Goal

Finish the migration so nothing temporary is left.

## Tasks

- Main game audio: a theme for the table (through the existing `GAME_THEMES` / theme engine) and sounds for draw, play, shop, trade, win. Offer the sound designer and theme music designer pages for fine tuning afterwards (each sound registered in `audio/mix.ts`, as the guide requires).
- Remove dead code that earlier MVPs deliberately left: the spectator camera tools and `isPlayer` branches in mini-game screens, anything only the old `underdog` / `teams` host step used, leftover Supabase mentions in docs.
- Decide with you whether the `arcade` path stays (as the test path) or the tests move to a smaller helper.
- Docs: `main-game.md` complete and re-verified against the code; `mini-game-pipeline.md` and `room-and-lobby.md` brought up to date; short pointers in `NEW_GAME_GUIDE.md` and `GAME_RULES.md` where rules changed (`BLUEPRINT.md` untouched); update my memory notes.
- Typecheck server and web and a web build. The full server test suite runs only if you ask me to.
- Delete this planning folder when you say so.

## Review

Whole-game playtest by you; list of anything first-guess (tuning numbers, dish models, prices) so you can ask for changes.
