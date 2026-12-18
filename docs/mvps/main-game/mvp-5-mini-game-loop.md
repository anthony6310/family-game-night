# MVP 5: The mini-game event (roulette, pre-game, VP, next round)

Status: DONE, waiting for your review. Depends on: MVP 4 (done).

## Goal

After every full round, a random mini-game runs through the existing pipeline and pays out VP; then the next round starts with the same turn order. Still the placeholder main-game screen, but the mini-game part is the real, final flow.

## Flow

`turns` (round complete) -> `roulette` -> `briefing` -> `countdown` -> `starting` (loading) -> `playing` (with the game's own opening) -> `finish` -> `results` (VP awarded) -> `turns` (next round).

## What changes

Server
- Mini-game pick: random from all `ACTIVE_GAMES` that fit the player count, team games included (the old "Random never picks a team game" rule applies only to `arcade`). Roulette phase and `RouletteScreen` are reused as they are.
- New `briefing` phase replacing the host-run `teams` step: shows the game, its description and how to play; for a team game the teams are pre-assigned (balanced, random) and players may change their own team; a one-against-all game draws its sides at the start as today. Everyone presses Ready; a 60 s safety readies everyone. Then the existing countdown (reused, told what it leads to), loading step, game.
- VP payout after `finish`: free-for-all 3 / 2 / 1 by the engine's scores (ties share the higher value), team game 3 to every member of the winning team, draw nothing. VP is stored in main-game state; in main mode `RoomState.scores` shows VP.
- A player leaving mid-mini-game: the existing abort logic runs; an aborted mini-game gives no VP and the round carries on.

Web
- `briefing` screen built from existing parts: `GameHero`, `TeamPanel`, `Countdown`, `PlayersStrip`, ready chips.
- `ResultsScreen` shows "+N VP" and the new totals instead of "+1 point"; round counter and turn-order strip.

Tests
- Server tests for pool selection (team and free-for-all, player-count limits), briefing ready / auto-ready, VP payout table, abort path, then a net test of one full round (use the existing `forceRandom` and shortened durations).

## Verification

- Typecheck; the new tests; the existing `starting`, `intro`, `finish-length`, `teams`, `lone` tests (they exercise the shared pipeline I touch).
- You: play 2 rounds on devices, including at least one team game.

## Docs touched

`mini-game-pipeline.md` (the briefing step, VP payout, Random is no longer team-free in main mode), `main-game.md`.

## Risks

- The `countdown` phase is lobby-specific today; making it generic is the main change. Tests that shorten the countdown rely on that; I will keep their behavior.

## What was actually done (differences from the plan above)

- New phase `briefing` (the pre-game step) with its own server timer; the countdown, loading step, game, finish and results are the existing phases, reused. While a mini-game runs the match state stays in the room (`main.roundComplete` is true), which is how the room and the phones tell a mini-game's countdown from the lobby's.
- The pool is every active mini-game that fits the player count, team games included (11 games; Snowball stays archived). The roulette is the existing wheel (9 s).
- Briefing: description in full (the games have no separate how-to text, as agreed), teams for a team game (shared out evenly at random, swapping allowed, a side can never be left empty), lone-player explanation for Roach Rumble, Ready, 60 s auto-ready.
- VP: `freeForAllVp` and `teamVp` (in `packages/shared/src/mainGame/vp.ts`). A zero score earns nothing even in 2nd or 3rd place, and the game's own winner always gets 3. Shown on the winner banner ("+3 VP") and the results screen.
- The room list has a new `open` flag (can someone join now); the Join button uses it. The lobby's name / avatar / color changes are locked once a match is running.
- Server options for tests and dev: `miniGames` (false keeps the turn-only tests turn-only), `briefingMs`, `rouletteMs`, `forceRandom` (also `BRIEFING_MS`, `ROULETTE_MS` for the dev server).
- Tests added: `test:main-minigame` (53 checks, no sockets: the whole event step by step, the payout rules, teams, leaving mid-event, ending, the pool) and `test:main-minigame-net` (one whole round with a real mini-game over sockets). Six deliberate breakages were all caught.
- Not done (by design): the real screens for the mini-game's surroundings beyond the plain pre-game screen (they come with the 3D work), the how-to texts (later, as agreed).

