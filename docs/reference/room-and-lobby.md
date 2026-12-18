# Room, lobby and connection

How a room works from joining to leaving: the server's state machine, its timers, what phones receive, and how a player stays the same player across refreshes. Written against the code before the main game migration; sections that will change say so.

## Where things live

| Concern | File |
|---|---|
| Room rules and state (no sockets, no timers) | `apps/server/src/rooms.ts` (`RoomManager`) |
| Sockets, timers, the game loop, broadcasting | `apps/server/src/sockets.ts` (`registerSockets`) |
| Server bootstrap, CORS | `apps/server/src/server.ts`, `index.ts`, `origins.ts` |
| Who a connection is | `apps/server/src/auth.ts`, `apps/server/src/profile.ts` (name cleaning, avatar presets) |
| Shared types and events | `packages/shared/src/events.ts` (`RoomState`, `RoomPhase`, client/server event maps), `config.ts` (all timings and limits), `types.ts` |
| Client connection and room state | `apps/web/src/room/RoomContext.tsx`, `lib/clockSync.ts` |
| Screens by phase | `apps/web/src/pages/LobbyPage.tsx` (routes a phase to a screen), `components/lobby/*` |
| Pages | `App.tsx` routes: `/` landing, `/guest` (enter your name), `/play` (room list and create), `/room` (the room) |

## Two ideas that explain most of it

1. **`RoomManager` only records when things end; it never sets a timer.** Each phase has an `...EndsAt` field in the room. `sockets.ts` keeps one timer per phase per room with `syncTimer(timers, code, endsAt, onFire)`: it reschedules only if the target time changed and the callback is passed the `endsAt` it was made for. Every `finish...(code, expectedEndsAt)` method in `RoomManager` ignores a call whose `expectedEndsAt` no longer matches (a **stale-timer guard**), so cancelled or restarted steps cannot fire late. Anything new that is timed must keep this guard.
2. **The room state is broadcast whole and mirrored by phones.** After every change `publish(state)` sends `room:state` to each member through `personalize(state, playerId)` (the privacy hook: today the room state holds nothing private so it returns it unchanged, but every broadcast goes through it), then re-syncs the timers for the phase. Phones render purely from `RoomState`; they hold no game logic. Live game frames are separate: the tick loop (25 ms) emits volatile `game:view` snapshots (every 2nd tick) for games with `tick`; other games stream after actions (batched at 100 ms).

## Phases

`RoomPhase`: `lobby`, `countdown`, `roulette`, `teams`, `starting`, `playing`, `finish`, `results`, `session-over` (the mini-game phases), and `opening`, `turns`, `briefing`, `win`, `leaderboard` (the main game; `win` is the few-second win sequence, `session-over` is used only by the arcade flow; a mini-game of the main game also uses `roulette`, `countdown`, `starting`, `playing`, `finish` and `results`, and is told apart by `main.roundComplete`).

**Two modes** (`RoomState.mode`, chosen when the server starts: `RoomManager` option `arcade`, env `ARCADE=1` on the dev server). `main` (the default): the room runs the main game. `arcade`: the old flow, where the host picks a mini-game, everyone readies up and it runs; kept for the tests (every old test passes `arcade: true`) and for developing mini-games.

Main game flow:

```
lobby --(2+ players, everyone ready)--> countdown (3 s) --> opening (3D: fly-through, turn order, private recipe; ends when everyone says "Got it", or after at most about 32 s) --> turns --(someone completes their recipe)--> leaderboard --(host: new game)--> lobby
                      turns: a full round of turns --> roulette --> briefing (description, teams, everyone Ready or a 60 s timer) --> countdown --> starting --> playing --> finish --> results (VP) --> turns, next round
```

Arcade flow:

```
lobby --(everyone ready, game or Random set)--> countdown (3 s)
countdown --> roulette (Random only, 9 s) --> [teams, host-run, only if Random landed on a team game]
          --> starting (loading, 3.5 s to 20 s)
          --> playing --> finish (winner moment) --> results (4 s) --> lobby
lobby --(host: End session)--> session-over --(host: Start new / Close)--> lobby / closed
```

- `reconcile(room)` is the single place deciding whether a countdown should run (a game or Random is set, enough players, everyone ready, teams filled). Changing the game, a team or a bet drops Ready and cancels a countdown.
- `finishCountdown`: if Random is set picks a game that fits the player count (never a team or archived one) and enters `roulette`; otherwise `afterPicking`.
- `beginStarting` creates the round (provisional clock) and `beginPlay` sets the real clock; details in `mini-game-pipeline.md`.
- `endRound` / `endTeamRound` decide the result, increment `wins`, and enter `finish`; `finishFinish` -> `results`; `finishResults` -> `advanceAfterResults` -> `toLobby`.
- `toLobby` resets per-round state; Random stays selected and rolls again.
- Host actions: pick game and settings (arcade only), `returnToLobby` (abort a round, skip results, or end a match early), `endSession`, `reset` (new session in the same room), `close` (also from the leaderboard), `newMatch` (from the leaderboard), `kick`.
- **The main game in the room** (`rooms.ts`, section "the main game"): `Room.main` is the engine's `MainGameState` (see `main-game.md`). `beginMatch` (after the countdown) makes it and sets the opening's timeline, `ackRecipe` / `startIfAllAcked` / `finishOpening` start the turns, `mainAction` applies a player's action, `expireMainTurn` is the turn timer (`syncTimer(turnTimers, ...)` keyed on `main.turnEndsAt`, same stale guard), `settleTurns` keeps turns moving (starts the next round, passes the turn of an offline player, bounded so a room of offline players cannot loop), `afterMatchLeave` removes a leaver from the match and ends it with fewer than `MIN_MAIN_PLAYERS` (2). The room state the server keeps is `ServerRoomState` (the public `RoomState` plus `mainState`, everyone's hands and recipes); `personalize(state, playerId)` turns it into the `RoomState` for one player, with `main` = that player's `MainGameView`, and drops `mainState`. **Everything broadcast must go through `personalize`.**
- **Leaving is explicit**: the Leave button, or the host's kick (`room:kick`: the sockets layer takes the target's connection out of the room, removes them like a leaver, and tells them with `room:kicked`; they may join again while the room is in the lobby). A dropped connection is not a leave (below).
- A leaver: removed from the room; before the round starts too few players calls the round off (`abortRound`); mid-round the engine's `removePlayer` runs and too few players aborts. The host role passes to whoever joined earliest.

## People in a room (today)

- **Everyone plays.** A room holds `MAX_PLAYERS` (8) people and every one of them is a player: there are no spectators, no betting and no underdog (removed in MVP 2 of the main game migration). A room that is in the middle of a round or a match (`joinable()`: any match phase except `leaderboard`, and the arcade round phases) cannot be joined (`GAME_IN_PROGRESS`); joining in the lobby, countdown, results and session-over steps is fine. A player who was already in comes back with `room:rejoin`, which is not a join. The room list shows these rooms as "Playing now"; `RoomListing.open` says whether Join works.
- **Colors:** each member has a unique color from `PLAYER_COLORS` (16), the first free one on joining, changeable in the lobby (`setColor`); the same color in every game.
- **Teams:** every member gets a team on joining (balanced, random); swappable only when the host turns `teamSwap` on.
- **Score:** `wins` per player id for the session (rounds won). The session winner is whoever has most; `roster` keeps people who left so their wins still count.
- **Joining:** the room list (`rooms:list`, `RoomListing`), optional password (hashed in `passwords.ts`, wrong guesses rate limited), `MAX_ROOMS` 200. Creating and joining are rate limited per network address (`limits.ts`, `AttemptLimiter`).

## Staying the same player (reconnect)

- A dropped connection does not remove a player. `setOffline` holds the seat for `RECONNECT_GRACE_SECONDS` (5 minutes since MVP 4; it was 30 s); others see "reconnecting"; the dropped player is un-readied; their character stands still in a round. If they do not return, `leave` runs as if they pressed Leave.
- The phone sends `room:rejoin` on every connect while it holds a seat. A connection takes over a seat only when it **claims** it (create, join, rejoin); the old one gets `session:replaced`. A closed tab stays closed until the player chooses "Use this tab instead". Detail: `GAME_RULES.md` rule 15. Test: `test:reconnect`.
- Server clock: phones estimate the server's clock (`ClockSync`, pinging every 2 s, plus the stamp on every message) and **all shared timing is drawn from that clock**, never the phone's.

## Identity

There are no accounts and no database. A player is a **name**, a **preset avatar** (`AVATARS` in `packages/shared/src/avatars.ts`, pictures in `apps/web/public/avatars/`) and a **signed id**.

- Browser: `auth/AuthContext.tsx` keeps the name (`fgn.guestName`) and avatar id (`fgn.avatar`) in localStorage, shared by every tab (one browser is one player); a random preset is picked the first time. `RoomContext` keeps the signed id (`fgn.guestToken`) and sends `{ guestName, avatar, guestToken }` in the handshake on every connect. The name is asked for once (`GuestPage`).
- Server: `auth.ts` `authenticate(handshake)` cleans the name (`cleanDisplayName`: control and direction characters removed, spaces tidied, cut to `DISPLAY_NAME_MAX`), accepts only a preset avatar id (anything else gets a random preset, so a picture address from a client is never used), and keeps the id if the token is genuine (`verifyGuestToken`), otherwise makes a new `guest_<uuid>`. `Player` is `{ id, name, avatarUrl }`.
- Changing it: `player:profile { name?, avatar? }` (`RoomManager.setProfile`), lobby and countdown only, refused with `INVALID_PROFILE` (nothing changes) or `WRONG_PHASE`. Players keep their place in the join order; everyone sees it through `RoomState.players`. The browser adopts what the server accepted (an effect in `RoomContext`). The UI is `components/lobby/ProfileEditor.tsx` in the lobby's Me sheet, with the color picker under it.
- Nothing is persisted: `createGameServer` still takes optional `onRound` / `onSession` callbacks (what was decided; tests spy on them) but nothing is saved. Rooms and wins live in memory only.

## The lobby hub (client)

`LobbyHub` (rule 19) has one job, getting everyone to Ready: room title, `PlayersStrip`, `GameHero`, chips, status line, a Ready button, a bottom bar opening sheets (Game for the host, Team, Me, Scores) and a Room sheet (settings icon). Host-only controls are not shown to others. `LobbyPage` decides which screen the current phase shows (roulette, team step, loading page over the game, results, session over, else the hub).

## Traps

- Anything timed needs the `endsAt` stale guard; add its timer to `publish` and to `clearTimers`.
- A new action type must be added to the `game:action` whitelist in `sockets.ts`.
- Changing a room default can break tests that assumed the old one.
- A room's state also carries the current `game` view, so large views are re-sent with every publish; keep them small.

## Known exceptions

- Tests that shorten the countdown get no roulette, flash or intro unless they pass `rouletteMs`, `startingMs`, `introMs`.
- `RoomManager` is large (about 1,150 lines) because every phase lives in it; new phases should add focused methods, not branches inside existing ones.

Last verified: against the code at the start of the main game migration (MVP 0), 2026-12-18.
