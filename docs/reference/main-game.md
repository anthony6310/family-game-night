# The main game

A hidden-objective cooking card game that wraps the mini-games. Every player is secretly given a recipe (5 ingredients). On your turn you spend action points to draw, play or discard ingredient cards (you can only play an ingredient your recipe still needs) (and, from MVP 8, trade and shop). Playing an ingredient puts it into your bowl, which everyone can see. You win by playing the last ingredient of your recipe. After every full round of turns a random mini-game runs and pays VP (the currency for trading and the shop), then the next round starts in the same order.

**Status:** the rules engine (MVP 3) and the room that runs it (MVP 4: lobby, countdown, a placeholder opening, turns, the leaderboard, Leave / kick) exist; the opening is the real 3D sequence (MVP 6, below); the turns are the real 3D table (MVP 7, below); the leaderboard is a plain placeholder (`components/mainGame/LeaderboardPlaceholder.tsx`, replaced by the real ending in MVP 9). The mini-game after every round is in (MVP 5). Plan: `docs/mvps/main-game/` (temporary). Sections marked *planned* describe agreed design that is not built.

## Where it lives

| Part | File |
|---|---|
| Ingredients (16) | `packages/shared/src/mainGame/ingredients.ts` |
| Recipes (8), copies per ingredient, deck size | `packages/shared/src/mainGame/recipes.ts` |
| Constants (`ACTION_POINTS_PER_TURN`, `START_HAND`, `HAND_LIMIT`, `TURN_SECONDS`, VP and shop prices), `MainGameRules`, `defaultRules()`, action / view / log types | `packages/shared/src/mainGame/types.ts` |
| The rules (pure functions) | `apps/server/src/mainGame/engine.ts` |
| Rules tests | `apps/server/scripts/test-main-game.ts` (`npm run test:main -w @fgn/server`) |
| Balance simulator | `apps/server/scripts/sim-main-game.ts` (`npm run sim:main -w @fgn/server -- --matches 100`; options are listed in the file's header) |

## The rules (as built)

- **Match setup (`createMainGame`)**: a shuffled deck holding `copiesOf(ingredient)` cards of each ingredient (one per recipe that uses it, plus `EXTRA_COPIES` = 2: 72 cards), a DIFFERENT random recipe per player (up to 8 players, one per recipe), a random turn order fixed for the whole match, and `START_HAND` (3) cards each.
- **A turn**: the active player has `ACTION_POINTS_PER_TURN` (2) action points and `TURN_SECONDS` (60) before their turn runs out. Each of these costs 1 point:
  - **draw**: take the top card. Refused at the hand limit (`HAND_LIMIT`, 6) and when there is nothing to draw. If the deck is empty the discard pile is shuffled back into it first; if both are empty there is nothing to draw.
  - **play**: a card from your hand goes into your bowl (public, permanent). **Only an ingredient your recipe still needs can be played** (`stillNeeds`): a card you do not need, or a second copy of one already in your bowl, is refused (`NOT_NEEDED`, nothing is lost). There are no decoys: such a card can only be discarded or (from MVP 8) traded. So a bowl is exactly a player's progress.
  - **discard**: a card from your hand goes face up onto the discard pile.
  - **endTurn** costs nothing and may be used with points left. There is no automatic end at 0 points (the shop's "+1 action" will need you to be able to act after spending your last point).
- **Winning**: the moment a played card makes your bowl hold every ingredient of your recipe. Only `play` can win (holding the cards, or drawing, never does). After a win every action is refused and everyone's recipe is revealed in the views.
- **A round** ends when everyone still in the match has had a turn: `roundComplete` becomes true, nobody is active and actions are refused until the room calls `startNextRound` (after the mini-game). The next round starts with the first player of the same order.
- **Timeouts and offline players**: `expireTurn` (called by the room's timer once `now >= turnEndsAt`) draws one card for the player if it still can and passes. `skipTurn` passes without drawing (an offline player).
- **Leaving** (`removePlayer`: Leave button, host kick, or a connection that stayed away too long): hand and bowl go onto the discard pile, the player leaves the order, and if it was their turn the next player's turn starts. If nobody left has yet to take a turn the round is complete. The room ends the match when fewer than 2 players are left. After a win nothing changes.
- **VP** (`addVp`): the engine holds each player's VP and never lets it go below 0. How VP are earned and spent is MVP 5 and MVP 8.
- **Standings** (`standings`): everyone's recipe, matched and needed ingredients, most matched first (ties keep the turn order). This is the leaderboard of MVP 9.
- **Planned (not built)**: trading (both players see both offers, both accept, the active player pays 1 point; declining or cancelling is free), the shop (+1 action, an extra card play without spending a point, swap a card with another player), the real opening, the 3D table, the win sequence and leaderboard.

## In the room (MVP 4)

- A room is in `main` mode by default (`RoomState.mode`); the old flow is `arcade` mode (tests and mini-game development only).
- Flow: lobby (2 to 8 players, everyone ready; no game to pick) -> countdown -> `opening` (the 3D sequence above) -> `turns` -> `leaderboard` when someone completes their recipe (host: New game, or Close room) -> lobby. The host can end a match early (back to the lobby).
- Code: the "the main game" section of `apps/server/src/rooms.ts`, sockets in `apps/server/src/sockets.ts` (`main:action`, `main:new-game`, `room:kick`, and the `openingTimers` / `turnTimers`). Players act with `main:action` (draw, play, discard, endTurn); a refused action is acked with the engine's reason (`NOT_YOUR_TURN`, `HAND_FULL`, `NOT_NEEDED`, ...).
- **The opening sequence (MVP 6):** after the lobby countdown the match is made and the room enters `opening`. Everything is timed on the server's clock from `openingStartsAt` (a lead of `OPENING_LEAD_SECONDS`, 1.5 s, so phones can build the scene): the kitchen fly-through (`OPENING_FLY_SECONDS`, 6 s, with the title `MAIN_GAME_TITLE`), the turn order revealed place by place (`OPENING_ORDER_SECONDS`, 5 s), then from `openingRecipeAt` each player's private recipe with `RECIPE_MESSAGE` ("Collect all the cards to complete your recipe to win!") and a "Got it" button. `main:ack-recipe` (`RoomManager.ackRecipe`) is refused before the recipe step; once every player who is connected has pressed it the first turn starts at once, otherwise at `openingEndsAt` (the recipe step lasts at most `OPENING_RECIPE_MAX_SECONDS`, 20 s). A player who is offline is not waited for; a leaver who was holding it up starts it. Phones that join the sequence late simply see it from where it is. The recipe a player sees is their own (`main.you.recipe`); nobody else's is ever sent.
  - Screen: `components/mainGame/OpeningScreen.tsx` (lazy-loaded; downloaded while the lobby counts down) over `OpeningScene.ts`. The scene draws, and reads the time from `elapsed()` (the screen sets it from `serverNow() - openingStartsAt`): a camera route through the kitchen, circling the table while each place gets its numbered name tag, settling behind the viewer's own place where their bowl glows. The words, the recipe card and the button are DOM over it (portrait: a card at the bottom; a wide short screen: a panel on the right).
  - Reusable pieces made for it: `components/kitchen/KitchenRoom.ts` (the Roach Rumble kitchen units, built unchanged, in a smaller bright room: floor, walls, ceiling, lights), `components/kitchen/RoundTable.ts` (the round table, a place setting with a bowl for each player in their color, the cloche; `seat(i, n)` gives a place's position) and `components/mainGame/IngredientIcon.tsx` / `RecipeCard.tsx` (the 16 ingredient pictures, drawn in code, and a recipe as a card; with `have` the missing ingredients are grayed out, which the leaderboard will use). The table scene of MVP 7 builds on the same kitchen and table.
- **The table screen (MVP 7):** `components/mainGame/MainGameScreen.tsx` (lazy) over `MainGameScene.ts`. The 3D part: the kitchen and round table of the opening, a bowl per player showing the ingredients they played (`IngredientMesh.ts`, low-poly, one factory per scene), the deck (red stack) and the discard pile (top ingredient on it) in the middle, a ring under the active player. You always sit at the front; the others follow in turn order. The camera looks down from the front and is fitted to the screen shape (a tall phone is limited by width; a wide short one puts the table in the left half beside the hand panel). Differences between two pictures are animated (an ingredient drops into its bowl, a card flies from the deck to whoever drew; the first picture is not animated). Names, hand size and VP are HTML plates positioned from the scene's `onProject` points every frame (crisp text, always on top, no re-render). Over it: turn banner with the server-clock timer, the last three events, AP pips and VP, your hand (cards with `IngredientIcon`; a green border marks a card your recipe still needs), and the buttons Draw / Play / Discard / Trade / Shop / End turn. Play = select a card, then Play or tap the pulsing ring over your bowl (only for a needed card). Trade and Shop only say "arrives soon" until MVP 8. "My recipe" opens your recipe with filled / grayed ingredients; "Menu" has Leave for everyone and, for the host, Remove per player and End the match, each with a Yes / No step. The screen decides nothing: refusals come back as a message.
  - Looking at it without a server: the temporary staging page `apps/web/stage-table.html` (`?players=2..8&mine=&active=&hand=&bowl=&deck=&recipe=`); delete it with `apps/web/src/stage/` when the table is approved.
- **The mini-game event (MVP 5):** when everyone has had a turn (`roundComplete`), `beginMiniGame` picks a random active mini-game that fits the number of players, team games included, and the room runs the existing pipeline around it: `roulette` (the existing wheel) -> `briefing` (the pre-game step) -> `countdown` (the same 3-2-1) -> `starting` (loading) -> `playing` -> `finish` -> `results` -> back to `turns`, round + 1, same order. While it runs `main.roundComplete` stays true (that is how a phone and the room know a mini-game belongs to the match: `miniEvent()`), and the match state is untouched (hands, bowls, order).
  - **Pre-game step (`briefing`):** the game's picture, name and full description; for a team game the two teams, shared out evenly at random when the step starts, and players may change side while each side keeps a member (`TEAMS_NOT_FILLED` otherwise); a one-against-all game has no picker, its lone player is drawn when the round is made. Everyone readies up; `BRIEFING_SECONDS` (60) after it starts, `finishBriefing` readies everyone who has not (same stale-timer guard) so a sleeping phone cannot hold the room. The lobby's selections (name, avatar, color) are locked once a match is running.
  - **VP:** `endRound` / `endTeamRound` pay out when the game ends: free for all 3 / 2 / 1 by the round's scores (`freeForAllVp`: ties share the better place's value, players who scored nothing get nothing, a draw pays nothing, the game's own winner always gets 3); a team game gives every member of the winning team 3 (`teamVp`). The VP go into the match state (`addVp`) at once, are in `RoundResult.vp` for the results screen and the winner banner, and are the room's `scores`. A draw is still a round.
  - **A mini-game called off** (too few players left, or a team emptied) just does not happen: no VP, the next round of turns (`skipMiniGame`). Fewer than 2 players in the match ends it. The host's "End the match" works in every step. Nobody can join while a match runs (the room list's `open` flag is false).
- **Turns:** the active player's 60 s timer is a server timer; when it runs out they draw a card (if they can) and the turn passes. A player whose phone is offline has their turn passed at once (they keep seat and cards; after the 5 minute grace they leave). When everyone has had a turn the next round starts by itself.
- **Leaving and kicking:** the Leave button, or the host's Remove button (`room:kick`). Both run the engine's `removePlayer` (hand and bowl onto the discard pile, turn passes); with fewer than 2 players left the match ends and the room goes back to the lobby. A kicked player is told and may join again while the room is in the lobby. Nobody can join while a match is running (`GAME_IN_PROGRESS`); the room list shows it as "Playing now".
- **Privacy:** the server keeps the whole `MainGameState` in `ServerRoomState.mainState`; `personalize()` gives each socket its own `main` view and drops `mainState`. A socket test checks that no socket is ever sent another player's hand or recipe before the end.
- Tests: `test:main-room` (room logic, no sockets; `miniGames: false` keeps it to the turns; includes the opening timeline and "Got it"), `test:main-net` (real sockets: a whole match, a new game, a host kick, a dropped connection that comes back), `test:main-minigame` (the event step by step, VP, teams, leaving, the pool) and `test:main-minigame-net` (one whole round with a mini-game over sockets), all `npm run ... -w @fgn/server`.

## State and privacy

The engine never mutates a state; every function returns a new one, so a state kept by the room and a view sent to a phone can never alias. Times in the state are absolute server times (`turnEndsAt`) computed from the `now` the caller passes.

`viewFor(state, playerId)` is the ONLY thing that may be sent to a phone, and it is cut for that player:

| Everyone sees | Only you see | Nobody sees until the match is won |
|---|---|---|
| the round and turn order, whose turn it is, action points, timer, deck size, the face-up discard pile, every player's hand SIZE, their bowl (their progress, though not which ingredients are still missing) and their VP, the public log (who drew, who played / discarded which ingredient) | your own hand (with card ids) and your own recipe | everyone else's recipe (then `recipes` carries all of them) |

The deck's contents and order are never sent. A test checks that other players' hands and recipes are not in a view, and that a view does not alias the state. `personalize()` in `rooms.ts` is the hook the room will use when it wires this in.

## The numbers (and what the simulator says)

The recipes are in `recipes.ts`; edit them freely, tests check the structure (5 distinct existing ingredients each, distinct sets, none sharing 4 of 5, at least as many recipes as seats) and that for every way of choosing 2 to 8 recipes the deck has enough copies of every ingredient.

Match length and deadlock risk were measured with `sim-main-game.ts`, which plays whole matches with simple bots through the real engine (options in the file's header). Results are medians over 200 matches per size with the real numbers: 2 action points, hand limit 6, start hand 3, 2 extra copies, no decoys. **Read them as "how long does the card flow alone take", not as a prediction of real play.**

| Rounds until someone wins (median) | 2 players | 3 | 4 | 5 | 6 | 7 | 8 |
|---|---|---|---|---|---|---|---|
| Bots draw, play what they need, discard junk, never trade | 17 | 14 | 13 | 12 | 11 | 11 | 10 |
| Plus an optimistic trade stand-in (a swap costs 1 action point and the bot sees everyone's hand) | 9 | 6 | 5 | 5 | 5 | 5 | 5 |

- **No stalls to speak of:** without trading, 0% of matches fail to finish up to 7 players and 2% at 8 players (bots that never trade can still hoard cards); with trading none. (With a hand limit of 7 and decoys allowed, 70% of 8-player matches and up to 93% in the decoy case never finished: that is why the limit is 6 and decoys are not allowed.)
- **Length:** every round includes a mini-game, so without trading 10 to 17 rounds would be too long; with trading 5 to 9. Real play will land between, which is what to watch in playtests.
- **First seat:** the first player in the order wins a little more than their share in short matches (with trading at 5 to 7 players: 31% to 37% against 14% to 20%). If playtests show it, rotate who starts each round.

## Adding to the main game later

- **A new card type** (an action card): add it to `Card` / the deck builder in `createMainGame` and an action to `MainGameAction`; decide what `viewFor` may reveal; add the rules to `applyAction` with tests. Ingredient cards are the only kind today.
- **A new recipe or ingredient**: edit `ingredients.ts` / `recipes.ts`; `npm run test:main` checks the structure and the supply.
- **A new tuning number**: add it to `MainGameRules` and `defaultRules()` so the simulator can vary it.

## Known exceptions

- The engine is not a `GameEngine` (the mini-game contract in `apps/server/src/games/types.ts`): the main game is turn-based and personalized per player, so it has its own functions and is held by the room beside, not inside, the mini-game slot.

Last verified: against the code at the end of MVP 3 (with the no-decoys rule and hand limit 6), 2026-12-18.
