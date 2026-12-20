# Mini-game pipeline

How a mini-game plugs into the platform, and everything the platform does around it so a game does not have to. Detail lives in `NEW_GAME_GUIDE.md` (how to build) and `GAME_RULES.md` (numbered rules); this is the map.

## The idea in one paragraph

The **server is authoritative**. A game is a **pure engine** (no timers, sockets or clock reads; the caller passes `now`) that turns small player **actions** into state and exposes a **view** (the slice phones may see). Phones draw the view and never decide outcomes. The **room** (`apps/server/src/rooms.ts`, timers in `sockets.ts`) is a state machine that does everything before and after the game; a game only owns what happens in the `playing` phase and its own closing sequence.

## The engine contract

`apps/server/src/games/types.ts` (`GameEngine`):

| Member | Meaning |
|---|---|
| `init(playerIds, now, teams?)` | fresh state; `now` is when the round's clock starts (after the intro) |
| `reduce(state, playerId, action, now)` | apply one validated action; ignore non-players, early, late, malformed |
| `tick?(state, dt, now)` | only for continuous games; the room calls it ~40 times a second and streams the view each tick (every 2nd tick goes out, 20 per second) |
| `isOver`, `getWinner` (null = draw), `scores` | round end and results |
| `teamScores?` | only when a team's total is not the sum of its players |
| `removePlayer` | a player left mid-round: release everything they hold |
| `view(state)` | what phones see; copy mutable parts |

Rules that bite: keep every time in state as an absolute server time from `init`'s `now` (the loading step moves the clock with `shiftTimes`, and `scripts/test-pending.ts` checks it); decide outcomes with the event's own time; engines may mutate in place so `view` must copy.

## The phases around a game (all automatic)

`lobby` -> `countdown` (3-2-1) -> [`roulette`] -> [`teams`] -> `starting` (flash and loading page) -> `playing` -> `finish` (winner moment) -> `results` -> back to `lobby`. (Brackets: only in some cases. See `room-and-lobby.md`.)

- **Loading step** (rule 8): the round is created when `starting` begins with a provisional clock; every phone mounts the real game screen under the loading page and reports `player:loaded` once drawing smoothly (`apps/web/src/lib/settle.ts`); the server waits at least `STARTING_MS` (3.5 s), at most `STARTING_MAX_MS` (20 s), then announces one `revealAt` moment and `beginPlay` shifts the engine's clock to match. Per game you only supply a tile picture (`GAME_IMAGES`) and a `GAME_LOADERS` entry in `apps/web/src/pages/LobbyPage.tsx`.
- **In-game start** (rules 10, 11): every game gets a 2 s static buffer (`GAME_INTRO_HOLD_SECONDS`), then either the standard "3, 2, 1, GO" with the camera gliding from an overview to the player's view (`StartCountdown`, `introProgress`, scene `introFactor`) or its own opening (`introSeconds: 0` or a longer value in `games.ts`, with `goAt` set to when control starts). No control before GO: the server ignores early actions and screens use `useStarted`.
- **Finish** (rules 2, 11): own view for 1.5 s, then the winner moment (camera to the winner, banner, 4 s). A longer closing sets `finishSeconds` in `games.ts`. Draws are normal (rule 4). Shared pieces in `WinnerMoment.tsx`: `isWinnerMoment`, `WinnerBanner`, `useWinnerSounds`.
- **Round clock** (rule 1): `createRoundClock` in `audio/roundClock.ts`, no options.
- **Reconnect** (rule 15): handled by the room; engines only implement `removePlayer`.

## Registering a game (the touch list)

Shared: `packages/shared/src/games.ts` (entry, alphabetical), `config.ts` (round length), `events.ts` (`GameAction`, a view in the `GameView` union). Server: engine in `apps/server/src/games/`, registered in `RoomManager`'s `engines` map, and **the action whitelist in `sockets.ts` (`game:action`) which silently drops unknown shapes**. Web: scene (`components/<game>/`), screen (`components/<Game>Screen.tsx`), `LobbyPage.tsx` (lazy import, `GAME_LOADERS`, screen branch, `GAME_IMAGES`), `public/games/<id>.png` (720x450, models only), sounds registered in `audio/mix.ts`, a theme in `audio/gameThemes.ts` (`GAME_THEMES`). Tests: `apps/server/scripts/test-<game>.ts` (engine) and `-net` (real sockets), plus an entry in `apps/server/scripts/test-pending.ts`.

## The three kinds of game

| Kind | `games.ts` | Teams come from | Winner | Games |
|---|---|---|---|---|
| Free for all | nothing special | n/a | engine's `getWinner` (null = draw) | Closing the Gap, Fishing, Frog Climb, Penguin Lasso, Santa's Helpers, Snowflake Match, Tap Race, Zoo Adoption, Snowball (archived) |
| Team (two teams: Team Pink and Team Mint, ids 'yellow' and 'purple') | `teams: true` (+ optional `teamNames`) | random balanced at join, swappable only if the host allows (`settings.teamSwap`); players picked in the lobby `TeamPanel` | the room sums player scores per team (or `teamScores`); every member of the winning team gets the point; draw if equal | Broadside Battle, Tug of War |
| One against all (a team game variant) | `teams: true, lone: true` | the room draws one random lone player (purple) when the round is created, fairly rotating | as team | Roach Rumble |

Team games are drawn in team colors (`TEAM_COLORS`); engines stay player-based and receive `teams` in `init`. Min players is 2 and the max is `MAX_PLAYERS` (8) for every game today.

Own openings and closings today: Fishing (own opening, `introSeconds: 0`, longer finish), Zoo Adoption (a pan before the 3-2-1), Broadside Battle (sinking ship before the winner), Tug of War (strain, pull, fall).

## UI to reuse (do not rebuild)

| Piece | File (under `apps/web/src`) | Use |
|---|---|---|
| Game picker tiles, looping carousel, roulette | `components/GameCarousel.tsx` (`GameCarousel`, `RouletteWheel`, `RouletteScreen`, `RandomArt`) | choosing / revealing a game; driven by `roulette.startsAt/endsAt` on the server clock |
| Lobby 3-2-1 | `components/Countdown.tsx` (`Countdown`, `useRemainingMs`) | any server-timed countdown |
| Loading page | `components/StartingScreen.tsx`, `components/screenFlash.ts` | the flash and tile picture over the building game |
| In-game 3-2-1 and camera intro | `components/StartCountdown.tsx`, `components/useStarted.ts` | every game screen |
| Winner moment | `components/WinnerMoment.tsx` | every game screen |
| Results table | `components/ResultsScreen.tsx` | after every round |
| Game info block | `components/lobby/GameHero.tsx` (picture, one-line summary, "How to play" with the full `description`) | showing a game before it starts |
| Team UI | `components/TeamPanel.tsx`, `components/lobby/TeamStep.tsx` | picking teams |
| Sheets, players strip, icons | `components/lobby/Sheet.tsx`, `PlayersStrip.tsx`, `components/Icon.tsx` | panels and status; no emojis in the UI (rule 20), use `Icon` or text |
| Name tags | `components/labelTexture.ts` | floating names in 3D, drawn on a top layer |
| Spectator follow camera | `spectate/` (`useSpectatorCamera`, `SpectatorControls`, `SpectatorRig`) | game screens still contain it, but nobody is a spectator any more (MVP 2), so it never shows; a screen's `isPlayer` is always true. Dead code to be removed in the final cleanup |

A game screen's props are standard: `game`, `players`, `colors`, `selfId`, `serverNow`, `sendAction`, `frozen`, `result`, `finishEndsAt`, mounted by `LobbyPage` with `key={room.roundId}`. Names and colors are captured once at round start.

## Sounds

Synthesized from `audio/synth.ts`; played with `audio.playFlat` or the positional API; **every sound is registered** in `audio/mix.ts` (`ENTRIES`, `MIX_LEVELS`, and `theme`); every game needs an entry in `GAME_THEMES`; the room screen (`useGameTheme`) plays it from `starting` until the finish, so a game never plays its own theme. Fine-tuning pages come from the `sound-designer` and `theme-music-designer` skills.

## Testing pattern

Engine test (no sockets), net test (in-process server via `createGameServer` with shortened timings, real websockets), then typecheck. **Tests of the mini-game flow pass `arcade: true`** to `new RoomManager({...})` / `createGameServer(...)`: since MVP 4 a room runs the main game unless the server is started in the old, arcade flow (see `room-and-lobby.md`; `ARCADE=1 npm run dev` does the same for the dev server, handy when developing a mini-game). Options such as `countdownMs`, `startingMs`, `introMs`, `finishMs`, `rouletteMs`, `forceRandom` and `reconnectGraceMs: 0` shorten flows; tests that shorten the countdown get no roulette, flash or intro unless they ask. Per the project's working rules, run only the tests relevant to a change; run the full suite when asked. Use separate ports for any dev servers.

## Known exceptions

- `LobbyPage.tsx` passes `room.colors` (players' own colors, not team colors) to Tug of War's screen, unlike the other team games; per rule 18 that game draws bodies and totals in team colors and hats in each player's own color.
- Snowball is archived (`archived: true`): hidden from the picker, carousel and Random, but still compiled and tested. Penguin Lasso and Fishing share Snowball's steering hook, so never delete it blindly.
- Rules 3 (spectators) and 5 (underdog) in `GAME_RULES.md`, and the bet parts of rules 13, 17, 19 and 21, describe features that were removed in MVP 2 of the main game migration. A new game no longer needs spectator support.

## In the main game (since MVP 5)

The pipeline above runs unchanged inside the main game, with these differences (details in `main-game.md`):
- **Nobody picks the game.** After every round of turns the server picks one at random, any active mini-game that fits the player count, **team games included**; the existing roulette wheel shows which.
- **A pre-game step (`briefing`) replaces the lobby's ready step and the host-run team step.** Everyone sees the game's description, teams are set there (balanced at random, players may change side, a team is never left empty; one-against-all games draw their side when the round is made), and everyone readies up (or a 60 s timer readies them). Then the same countdown, loading step and game. Screen: `components/MiniGameBriefing.tsx`.
- **A win is a tally and an advantage.** The winner (every member of a winning team) is tallied in `room.wins` and, after the results, gets a random advantage shown by the advantage roulette (see `main-game.md`). A draw gives nothing. There are no victory points.
- **The game ends, then results, then the match's next round of turns** (not the lobby). If too few players remain, or a team is emptied, the game is simply called off.
- A game needs nothing new for this: engines, screens, tiles and sounds are untouched. Tests of the mini-game flow itself still run in `arcade` mode.

Last verified: against the code at the start of the main game migration (MVP 0), 2026-12-18.
