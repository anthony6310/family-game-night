# MVP 6: The opening sequence (3D kitchen)

Status: not started. Depends on: MVP 4 (it replaces the placeholder `opening`).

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
