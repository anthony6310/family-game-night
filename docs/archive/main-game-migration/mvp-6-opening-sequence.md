# MVP 6: The opening sequence (3D kitchen)

Status: DONE, waiting for your review. Depends on: MVP 4 (done).

## Goal

After the lobby countdown, everyone watches a brief 3D kitchen opening, sees the turn order, and each player privately sees their recipe with "Collect all the cards to complete your recipe to win!".

## Sequence (server-timed, like the mini-game intros)

1. Kitchen flythrough, about 6 s, with the main game's title.
2. Turn order reveal, about 5 s: random order shown to everyone (player nameplates in their colors with avatars).
3. Private recipe reveal: each phone shows only its own recipe card (name and 5 ingredients) and the message. A "Got it" button; the sequence waits for everyone, with a 20 s safety, then `turns` begins.

The order and recipes are decided by the engine at match start (MVP 3); this MVP only presents them.

## What changes

Web
- `components/kitchen/` shared kit: import the Roach Rumble kitchen builders (cabinets, cooker, sink, fridge, islands) and add what the main game needs (a table). Roach Rumble is NOT edited; if a piece needs changing it is wrapped or copied with a note, so the mini-game stays safe.
- `OpeningScene.ts` (scene class pattern: `pushView`, `dispose`, camera fit to aspect) and `OpeningScreen.tsx`, lazy-loaded.
- Ingredient art kit: 16 procedural SVG icons (no emojis) used by the recipe card here and the hand in MVP 7; recipe card component.

Server
- `opening` phase with `openingEndsAt` and a per-player acknowledged set (same stale-timer guard as the other phases).

## Verification

- Typecheck; server test for the acknowledge / timeout logic.
- You (and I only if you ask): run the opening on a phone-sized and a landscape screen. First pass = working and complete, polished after your notes.

## Docs touched

`3d-scenes-and-assets.md` (the kitchen kit now shared), `main-game.md`.

## Risks

- Scene construction cost on slow phones: build everything in the constructor and reuse the existing "settle" check before the sequence starts.

## What was actually done (differences from the plan above)

- Server: the opening has a real timeline on the server clock (`openingStartsAt` after a 1.5 s lead, `openingRecipeAt` after 6 s of fly-through and 5 s of turn order, `openingEndsAt` 20 s after that), a new event `main:ack-recipe` ("Got it", refused before the recipe step), the per-player acknowledged list in the room state (`openingAckedIds`), and an early start of the first turn once every connected player has acknowledged (offline players are not waited for; a leaver who was holding it up starts it). Test options `openingMs` / `openingRecipeAfterMs` compress it.
- Web: the 3D opening (kitchen fly-through of the Roach Rumble kitchen, circling a round table where each place is named in turn order, settling behind your own place with your bowl glowing), the title, the turn order list, your private recipe card with "Collect all the cards to complete your recipe to win!" and "Got it", and the "Waiting for the others (k/n)" state. Portrait and landscape layouts. The placeholder opening is gone.
- Ingredient art: all 16 drawn in code as SVG; `RecipeCard` (with a `have` option that grays out missing ingredients, for the leaderboard).
- The game's working title is `MAIN_GAME_TITLE` = "Family Cook-Off" (one constant in `packages/shared/src/mainGame/types.ts`; change it freely).
- Checked with a temporary staging page (`apps/web/stage-opening.html`, `?t=<seconds>&players=2..8&mine=..`) in a headless browser on my own port (stopped again): the fly-through, the order reveal and the recipe step at phone portrait and landscape sizes, with 4, 6 and 8 players. First draft: not played on a real phone, no sounds yet (MVP 10), tuning (camera route, timing, light) is first-guess.
- Fixed while checking: my first camera route started outside the walls (inside a cabinet); now it stays inside the room. The recipe card covered the viewer's own bowl: it is more compact, the camera tilts up, and on a wide short screen it is a side panel.
- Tests: `test:main-room` gained the opening timeline and "Got it" checks (the compressed and the real timeline, too-early refusal, early start, offline and leaving cases, the safety timer) and `test:main-net` the same over sockets.
- Left on purpose for you: delete `apps/web/stage-opening.html` and `apps/web/src/stage/` when you have approved the opening.

