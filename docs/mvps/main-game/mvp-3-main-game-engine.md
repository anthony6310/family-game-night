# MVP 3: Main game rules engine (no UI, no room wiring)

Status: not started. Depends on: MVP 2 is not required technically; can run right after MVP 0 if you want to see the rules sooner.

## Goal

The main game's rules as a pure, tested module, plus numbers showing the game is winnable and not too slow. You review recipes, constants and balance results.

## Deliverables

Shared (`packages/shared/src/mainGame/`)
- `ingredients.ts`, `recipes.ts`: the ingredient list and 8 recipes (start from the draft in the overview). `copiesOf(ingredient)` = recipes using it + 2.
- `types.ts`: `MainGameAction`, `MainGameView` (the personalized slice), constants: `ACTION_POINTS_PER_TURN` (2), `START_HAND` (3), `HAND_LIMIT` (7), `TURN_SECONDS` (60), VP and shop price tables (used from MVP 5 / 8).

Server (`apps/server/src/mainGame/`)
- `engine.ts`: pure, no timers or clock reads (caller passes `now`), random source injected so tests are deterministic.
  - `init(playerIds, rng)`: shuffled deck, distinct recipe per player, random turn order, 3-card hands.
  - `reduce(state, playerId, action, now)`: `draw`, `play { cardId }`, `discard { cardId }` (1 AP, card goes to the discard pile), `endTurn`, `timeout`. Ignores non-active players, spent AP, hand-limit violations, malformed input.
  - A player's win is decided only in `play`, when the bowl then holds every ingredient of their recipe.
  - Round tracking: when the last player ends their turn the state reports `roundComplete` (the room starts a mini-game in MVP 5).
  - Empty deck: the discard pile is shuffled back into it (no deck-out ending; the match runs until someone wins). If both are empty, `draw` is refused.
  - `removePlayer` (used for Leave and Kick: hand to the discard pile, bowl cleared, turn skipped).
  - `viewFor(state, playerId)`: own hand and own recipe only; for others: hand size, bowl contents, AP, VP, whose turn. Recipes of others appear only after the match ends.
- Trade and shop state are NOT built here (MVP 8), but the state shape leaves room for them.

Tests (server only)
- `scripts/test-main-game.ts` (`npm run test:main`): rules, edge cases (wrong player, no AP, hand limit and discarding out of it, empty deck reshuffle, deck and discard both empty, leaver mid-turn, last-card win only on play, view never leaks hands or recipes), and the supply check: for every way of giving 8 distinct recipes to 8 players, the deck holds enough copies.
- `scripts/sim-main-game.ts`: bot simulator (a greedy bot that draws until it holds a needed card and plays needed cards; variants with and without decoys). Prints median match length in rounds and turns, how often the discard pile is reshuffled, how often a match stalls with no progress possible, win rate by seat, for 2 to 8 players. This is what we use to tune copies, AP and start hand before any UI. Trading and the shop will make games shorter than the simulator shows, so the aim is "matches finish in a reasonable number of rounds and never stall", and we will say honestly what the simulator cannot cover.

Docs
- Create `docs/reference/main-game.md` (rules, state shape, view rules, constants, how to add a card type later).

## Review checklist

- The recipe and ingredient list.
- The constants (AP, hand limit, copies, timer).
- The simulator output: is the length of a match acceptable?

## Risks

- Balance may force changes to the AP, copies and start-hand numbers (more AP, more copies, a bigger start hand). That is the point of doing it first.
