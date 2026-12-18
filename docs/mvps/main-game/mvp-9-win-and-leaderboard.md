# MVP 9: Win sequence and leaderboard

Status: DONE, waiting for your review. Depends on: MVP 7 (MVP 8 not required).

## Goal

The ending you described, replacing the placeholder `leaderboard` phase.

## Sequence (server-timed)

1. The winning player plays their last ingredient; the camera goes to their bowl and the card drops in.
2. The bowl swirls chaotically (ingredients orbit and blur, the bowl spins and shakes) and resolves into the player's actual recipe as a finished dish.
3. The dish is shown with a banner naming the winner and the recipe.
4. The leaderboard: every player's recipe revealed, ingredients they collected shown filled in and missing ones grayed out, sorted from most matched to fewest, with "matched / needed". The game is paused here.
5. Host buttons: **New game** (back to the lobby with VP, recipes and decks reset, same players) or **Close room**. Other players see "Waiting for the host".

## What changes

Shared / server: a `won` result in main-game state (winner, recipe, per-player matched counts), `winSequenceEndsAt`, the phase that replaces `session-over`; host actions `main:new-game` and the existing close; tests for the result data, sorting and host-only actions.

Web: 8 procedural 3D dishes (one per recipe, built from simple primitives, reusing ingredient meshes where it helps), the swirl effect, the leaderboard screen (3D board or overlay; decided with you once you see it), host controls.

## Verification

Server tests for the above; typecheck. The look is for you to review after a playtest to a win.

## Docs touched

`main-game.md` (ending), `room-and-lobby.md` (`session-over` retired).

## Risks

- 8 dish models is the largest art task in the plan. First pass = recognizable colored layers, not detailed models; polish on your notes.

## What was actually done

- Server: phase `win` (+ `winStartsAt` / `winEndsAt`, `WIN_SECONDS` 11, timer `finishWin`) before `leaderboard`; `winMs` option (0 in tests that shorten the countdown). Tests added to `test:main-room` (timing, stale timer, refused actions / join / new game / close during it, leaving, host ending it); all main suites pass.
- Web: `setWin` in `MainGameScene` (camera to the winner's bowl, shake and orbit swirl, dish reveal with light burst and sparkles), `DishMesh.ts` (8 dishes), `Leaderboard.tsx` (recipes with filled / grayed ingredients, sorted, host New game / Close room), win banner. `LeaderboardPlaceholder.tsx` deleted; the leaderboard is an overlay on the dish (your call whether it should be a 3D board instead).
- Checked on a temporary staging page (`apps/web/stage-table.html` + `src/stage/stageWin.tsx`, `?t=<seconds>&recipe=&winner=&players=&host=1`): the swirl, the cake, soup and pizza dishes, the leaderboard at phone portrait. The other five dishes and landscape were not looked at. Not played live; timings and dishes are first-pass.
- `session-over` stays for the arcade flow only (it is not used in the main game), so it was not removed; MVP 10's dead-code cleanup can decide.
