# MVP 3: Main game rules engine (no UI, no room wiring)

Status: DONE (decisions applied), waiting for your review. Depends on: MVP 2 (done).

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
- `scripts/sim-main-game.ts`: bot simulator (a greedy bot that draws until it holds a needed card and plays needed cards; a variant with an optimistic trading stand-in). Prints median match length in rounds and turns, how often the discard pile is reshuffled, how often a match stalls with no progress possible, win rate by seat, for 2 to 8 players. This is what we use to tune copies, AP and start hand before any UI. Trading and the shop will make games shorter than the simulator shows, so the aim is "matches finish in a reasonable number of rounds and never stall", and we will say honestly what the simulator cannot cover.

Docs
- Create `docs/reference/main-game.md` (rules, state shape, view rules, constants, how to add a card type later).

## Review checklist

- The recipe and ingredient list.
- The constants (AP, hand limit, copies, timer).
- The simulator output: is the length of a match acceptable?

## Risks

- Balance may force changes to the AP, copies and start-hand numbers (more AP, more copies, a bigger start hand). That is the point of doing it first.

## What was built

- Shared: `packages/shared/src/mainGame/` (`ingredients.ts`, `recipes.ts`, `types.ts`, `index.ts`). 16 ingredients, 8 recipes (the draft from the overview, unchanged), deck of 72 (copies = recipes using it + 2).
- Server: `apps/server/src/mainGame/engine.ts` (pure; actions draw, play, discard, endTurn; plus `expireTurn`, `skipTurn`, `startNextRound`, `removePlayer`, `addVp`, `standings`, `viewFor`). The tuning numbers live in the state as `rules` (a copy of `defaultRules()`), so the simulator can vary them; the room never does.
- Tests: `npm run test:main -w @fgn/server` (86 checks). I also broke the engine on purpose six ways (a wrong win check, no reshuffle, no hand limit, no turn check, leaking `you`, revealing recipes early) and the tests caught every one.
- Simulator: `npm run sim:main -w @fgn/server -- --matches 100 --players 2,4,6,8 [--variant discard|trade] [--ap N] [--hand-limit N] [--start-hand N] [--extra-copies N] [--hold N]`.
- Docs: `docs/reference/main-game.md` (new).
- Not done on purpose: no room wiring, no sockets, no trade or shop state (MVP 8), no VP payout rules (MVP 5).

## Changes after your review (decisions applied)

- **No decoys.** `play` only accepts an ingredient the player's recipe still needs (new `stillNeeds`, new error `NOT_NEEDED`; a refused play costs nothing). A card you do not need can be discarded (and, from MVP 8, traded). A second copy of an ingredient already in your bowl is also "not needed". The simulator's decoy variant is gone.
- **Hand limit 6** (was 7). Action points stay at 2.
- Tests: 86 checks, the old decoy test replaced by tests of the refusal, of duplicates, and of "a bowl only ever holds ingredients of its owner's recipe"; I broke the new rule on purpose (no check, and duplicates allowed) and the tests caught both.

## Simulator results with the final numbers (200 matches per size)

2 action points, hand limit 6, start hand 3, 2 extra copies, no decoys. Median rounds until someone wins; a match "stalls" if nobody has won after 400 rounds.

| | 2 players | 3 | 4 | 5 | 6 | 7 | 8 |
|---|---|---|---|---|---|---|---|
| Bots that never trade | 17 | 14 | 13 | 12 | 11 | 11 | 10 |
| p90 (slow matches) | 28 | 24 | 23 | 20 | 19 | 16 | 16 |
| Stalled matches | 0% | 0% | 0% | 0% | 0% | 0% | **2%** |
| Optimistic trade stand-in | 9 | 6 | 5 | 5 | 5 | 5 | 5 |
| Stalled with trading | 0% | 0% | 0% | 0% | 0% | 0% | 0% |

Compared with before (hand limit 7 and decoys): the 70% stall rate at 8 players (and 29% at 7) is gone, and decoy deadlocks cannot happen.

What to take from it:
- **The deadlock problem is solved by the two changes**, apart from 2% of 8-player matches among bots that never trade (they hoard cards nobody will swap). Real players discard and trade, so I would not add anything for it, but a playtest at 8 players is worth watching.
- **Length is the open question.** Without trading a match is 10 to 17 rounds; with the optimistic trading stand-in 5 to 9. Each round contains a mini-game, so real play needs to land near the low end. Trading (MVP 8) is what makes this work, so the match length is best judged in a playtest after MVP 8.
- **First seat advantage** shows up only in the short, trading matches (31% to 37% at 5 to 7 players against 14% to 20% even). If it shows in real play, rotate who starts each round.
- If matches turn out too long, the cheapest levers (tested earlier, same bots) are action points 3 (about 30% shorter) or a start hand of 5 with hand limit 6.
