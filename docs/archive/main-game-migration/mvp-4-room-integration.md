# MVP 4: Room integration and a placeholder screen

Status: DONE, waiting for your review. Depends on: MVP 2 and MVP 3 (done).

## Goal

A whole match is playable on real phones: lobby, ready, countdown, turns, play to a win. The screen is deliberately plain and temporary (buttons and lists) so we can playtest the rules and the flow before the 3D work. Mini-games are not hooked in yet: after a full round the next round simply begins.

## What changes

Server
- `RoomManager` option `arcade` (default false). With `arcade: true` the room behaves exactly as today (host picks a game, ready, countdown, mini-game, results, lobby). Every existing test that drives the old flow gets `arcade: true` (a one-line change per script; the first step is an inventory list for you to see).
- Main mode: the room owns a `MainGameState`. Lobby ready-up and the 3-2-1 countdown stay; the host no longer picks a game. Then new phases `opening` (a short placeholder timer here, real in MVP 6) and `turns`.
- `main:action` socket event with its own validation (the mini-game action whitelist is not touched). `RoomState.main` carries the personalized `MainGameView`; `personalize` is extended so hands and recipes are never in another player's copy.
- Turn timer (60 s, same `syncTimer` stale-guard pattern): timeout = auto-draw then pass.
- Leaving is explicit: a **Leave** button for every player (already in the room menu) and a host-only **Kick** (`room:kick`, new; works in the lobby and in a match; a kicked player may rejoin while the room is in the lobby). Both run the engine's `removePlayer`; under 2 players the match ends. A dropped connection is not a leave: the seat is held, the turn timer auto-passes their turns, and after a 5 minute grace (`RECONNECT_GRACE_SECONDS` raised from 30 to 300 in this MVP) it counts as a leave.
- Host-only "End match" returns everyone to the lobby.
- Win: the match goes to a placeholder `leaderboard` phase (real in MVP 9) with host New game / Close room.
- `RoomListing` shows the match state and whether it is joinable.

Web
- `MainGamePlaceholder.tsx`: your hand, your bowl, other players' bowls and hand sizes, AP, VP, whose turn, a plain log, buttons Draw / Play (pick a card) / Discard (pick a card) / End turn, Leave, and (host) a Kick button per player. Marked temporary in its header comment and deleted in MVP 7.
- Lobby: remove the game picker and Game hero in main mode (keep them under `arcade`).

Tests
- `test-main-net.ts`: real sockets, scripted bots, a full match to a win including a discard-pile reshuffle; Leave and host Kick mid-turn (a kicked player can rejoin in the lobby, not in a started match); reconnect keeps the hand; hands never appear in another socket's state.
- Re-run the tests I changed for `arcade`.

## Verification

- Typecheck server and web; the new net test; the affected old tests only.
- You: play a match with 2 to 3 devices. Judge the pace and the rules, not the look.

## Docs touched

`room-and-lobby.md` (the new phases), `main-game.md` (the room-level flow, personalization).

## Risks

- Adding a mode flag to a 1,100-line `RoomManager` is the riskiest edit of the whole plan; the plan is to put main-game logic in its own module and keep the `RoomManager` changes to phase routing and delegation.

## What was actually done (differences from the plan above)

- Modes: `RoomState.mode` is `main` or `arcade`. The server option is `arcade` (`ARCADE=1` for the dev server, `OPENING_MS` shortens the placeholder opening). All 25 old test scripts that drive the old flow now pass `arcade: true` (a one-line change each); they all still pass.
- Privacy: the server keeps `ServerRoomState` (the public state plus `mainState`); `personalize` builds each player's `main` view and drops `mainState`.
- New events: `main:action`, `room:kick`, `main:new-game`, `room:kicked`. New phases: `opening`, `turns`, `leaderboard`. New room errors: the engine's reasons (`NOT_YOUR_TURN`, ...) are room errors too.
- Grace period raised from 30 s to 5 minutes (`RECONNECT_GRACE_SECONDS`).
- Kick: a "Remove a player" list in the lobby's room menu (host) and a Remove button per player on the placeholder screen. A kicked player may rejoin while the room is in the lobby.
- The placeholder screen is `MainGamePlaceholder.tsx` (opening, turns, leaderboard, Leave, host End match / Remove / New game / Close room). The lobby shows "The main game" instead of the game picker.
- Tests added: `test:main-room` (56 checks, no sockets) and `test:main-net` (29 checks, real sockets). I broke the room logic on purpose three ways (leaking `mainState`, not ending the match with too few players, not skipping offline players) and the tests caught each.
- Decided while building: a turn that begins for an offline player is passed at once (bounded, so a room of offline players cannot loop); the leaderboard can be joined (a new game is about to start); `scores` in the room state are the match's VP (all zero until MVP 5).
- Not done (by design): the mini-game after a round (MVP 5), the real opening (MVP 6), the real screens (MVP 7 onwards).

