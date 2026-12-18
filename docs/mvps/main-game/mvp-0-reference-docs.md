# MVP 0: Reference docs

Status: DONE, waiting for your review. Code changes: none (documentation only).

## Goal

A `docs/reference/` folder of short, high-level guides to the systems that already work, so a future session can understand a system before touching it. They are abstractions and pointers, not copies: `NEW_GAME_GUIDE.md` and `GAME_RULES.md` stay where they are and the reference docs link to them for detail.

## Files to create

- `docs/reference/README.md`: index, what each doc is for, the "living guide" convention (each doc ends with "Last verified against the code in: ..." and a "Known exceptions" list; update the doc in the same change as the feature).
- `docs/reference/mini-game-pipeline.md`: how a mini-game plugs in. The engine contract (init / reduce / tick / isOver / getWinner / scores / view), the phases around `playing`, the loading step and the moving clock, the opening standard (2 s buffer, 3-2-1 or own opening via `introSeconds`) and closing standard (own view, winner moment, `finishSeconds`), free-for-all vs team vs one-against-all, which UI to reuse (StartCountdown, WinnerMoment, StartingScreen, GameCarousel / Roulette, ResultsScreen, TeamPanel, spectator tools), sounds and themes, the action whitelist trap, test pattern. Includes a checklist and the list of 12 games with their kind.
- `docs/reference/room-and-lobby.md`: the `RoomManager` state machine and timers (`syncTimer` pattern, stale-timer guard), `personalize`, reconnect grace, identity as it works today (guest token, Supabase accounts, flagged as changing in MVP 1), clock sync, the lobby hub and its sheets.
- `docs/reference/3d-scenes-and-assets.md`: the scene class pattern, `labelTexture` name tags, fit-to-aspect cameras, procedural assets, and an inventory of reusable pieces (Roach Rumble kitchen kit: cabinets, cooker, sink, fridge, islands; animal and people kits; player colors).
- `docs/reference/main-game.md` is NOT created here: there is nothing working to describe yet. MVP 3 creates it and every later MVP extends it.

## Method

Read the code and the two existing guides, write each doc so it can be read in a few minutes, and verify every file path and name I mention exists. Anything I am unsure about goes under "Known exceptions / unclear" instead of being guessed.

## Review checklist

- Do the four docs match how you think about the system?
- Anything missing that you would want a future session to know before changing it?

## Also updated

- Memory: add a pointer to `docs/reference/` next to the existing "read NEW_GAME_GUIDE.md first" note.
