# MVP 5: The mini-game event (roulette, pre-game, VP, next round)

Status: not started. Depends on: MVP 4.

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
