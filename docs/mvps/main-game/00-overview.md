# Main game migration: overview and MVP list

Temporary planning folder. When the migration is finished this whole folder can be archived; nothing outside it should link here. Lasting knowledge goes to `docs/reference/` (see MVP 0). Ask before archiving.

Vocabulary: the card game is the **main game**. The existing games are **mini-games**. A **round** is every player taking one turn, followed by one mini-game. A **match** is one main game from the lobby countdown to the leaderboard.

## How we work

- One MVP at a time. After each one I stop, report what was verified, and wait for your approve / change request. Each MVP has its own file in this folder.
- Reference docs (`docs/reference/`) are living guides, not law: align when practical, update them when a feature or exception changes the picture. Every MVP lists which docs it touches.
- Standing rules from you: no state-changing git or shopify commands (you commit); no emojis in the UI; `BLUEPRINT.md` is untouched; server tests only and only the relevant ones (full suite only when you ask); my own test servers use other ports, never 3001/5173; no opening previews in your browser without asking.
- Server is authoritative. Hidden information (hands, recipes) is only ever sent to its owner.

## What the main game is

A hidden-objective card game with a cooking theme. Each player is secretly given a recipe (8 recipes, 5 ingredients each, no two players share a recipe). Everyone starts with 3 ingredient cards. On your turn you spend action points (AP) on: **Draw** a card, **Play** an ingredient card into your bowl, **Discard** one card, or **Trade** with one player. **Shop** is free to open; items cost VP. Your bowl is public and shows only what you have played. You win by playing the last ingredient of your recipe. After every full round of turns a random mini-game runs; its winners earn VP, which are the currency for the shop and for trading.

## Room flow

```
lobby -> countdown -> opening (3D kitchen, turn order, private recipe reveal)
  -> turns (one player at a time) ... all players have had a turn ->
  roulette (existing wheel, any mini-game incl. team games)
  -> briefing (description, team picker if needed, everyone Ready)
  -> countdown -> starting (loading) -> playing -> finish -> results (VP awarded)
  -> turns (next round, same order) ...
  -> win sequence (bowl swirls into the dish) -> leaderboard (host: New game / Close room)
```

Existing phases that go away: `underdog`, the host-run `teams` step, `session-over` (replaced by the leaderboard). Spectators, betting and the underdog are removed.

## Decisions (from your answers)

| Topic | Decision |
|---|---|
| Recipes | 8 recipes, 5 ingredients each, ingredients overlap, recipes distinct, one recipe per player |
| Deck | Enough copies that any 8 players can all finish; hand limit 6; starting hand 3; empty deck is refilled by shuffling the discard pile back in |
| Playing a card | Only an ingredient your recipe still needs; it goes into your bowl (public). Win only on playing your last needed ingredient |
| AP | Spent on Play, Draw, Discard (1 card) and a completed Trade only. Shop is free to open |
| Trade | Trade table shows both offers to both players; both accept = done and 1 AP; decline/cancel = no AP. Others see only the VP amount |
| Shop (start) | Play an extra card, +1 action, swap cards with another player |
| Mini-games | Fully random, team games included; pre-game step handles teams; per-player VP |
| Lobby | Name, avatar (presets), color (existing palette) chosen in the lobby only |
| Removed | Supabase, spectators, betting, underdog |
| Leaving | Leave button for everyone, host Kick; nobody joins a started match |
| Look | 3D, reusing the Roach Rumble kitchen assets where they fit |
| End | Win sequence, then a leaderboard of recipes (filled / grayed out), sorted by most matched; host starts a new game or closes the room |
| Old flow | Kept as a hidden test/dev path (`arcade` mode) so the existing mini-game tests keep passing |

## Confirmed rules (your answers to my assumptions)

1. **2 AP per turn.** Approved (a tunable constant).
2. **Discard, and no decoys (updated after the MVP 3 simulation).** You can only Play an ingredient your recipe still needs; a card you do not need is **discarded for 1 AP** (into the discard pile) or traded. The hand limit is **6** (was 7). So AP is spent on Draw, Play, Discard and a completed Trade.
3. **No deck-out ending.** When the deck is empty the discard pile is shuffled back into it and the match goes on until someone wins. If the deck and the discard pile are both empty, Draw is simply unavailable until a card is discarded.
4. **Balance is the unknown we tune first.** MVP 3 ships a bot simulator so copies / AP / start hand are tuned with numbers before any UI.
5. **VP:** mini-game 1st = 3, 2nd = 2, 3rd = 1 (ties share the higher value); in a team game every member of the winning team gets 3; a draw gives nothing. VP reset every match.
6. **Shop starting prices:** +1 action 2 VP, extra card play (no AP) 3 VP, swap 4 VP. Swap = give one of your cards, receive a random card from the chosen player's hand, they cannot refuse. All tunable.
7. **Turn timer 60 s** (auto-draw then pass). A trade table auto-cancels after 90 s and the pre-game ready step auto-readies everyone after 60 s (my additions, same spirit).
8. **Leaving is explicit.** Every player has a **Leave** button; the host has a **Kick** option for any other player. Either one removes the player for good: their turn is skipped, their hand goes to the discard pile, their bowl is cleared, and with fewer than 2 players left the match ends. Nobody can join a match that has started.
   - A kicked player may rejoin (only while the room is in the lobby, since nobody can join a started match).
   - A dropped connection is not a leave: it holds the seat and the player's turns auto-pass; after a **5 minute** grace (raised from 30 s) it is treated as a leave so a dead phone cannot stall the room.
9. **The hand and the action buttons are touch UI over the 3D scene.** Approved. Everything else on the table is 3D.
10. **Host can end a match early** (back to the lobby). Approved.

## Draft recipes (to be fixed in MVP 3, edit freely)

16 ingredients: Flour, Egg, Butter, Sugar, Milk, Tomato, Cheese, Basil, Onion, Garlic, Potato, Carrot, Chicken, Rice, Chili, Lemon.

| Recipe | Ingredients |
|---|---|
| Margherita Pizza | Flour, Tomato, Cheese, Basil, Garlic |
| Lemon Cake | Flour, Egg, Sugar, Butter, Lemon |
| Chicken Soup | Chicken, Carrot, Onion, Potato, Garlic |
| Fried Rice | Rice, Egg, Carrot, Onion, Chili |
| Tomato Soup | Tomato, Onion, Garlic, Milk, Basil |
| Cheesy Potato Bake | Potato, Cheese, Butter, Milk, Chili |
| Cheese Omelette | Egg, Cheese, Milk, Onion, Chili |
| Spicy Chicken Rice | Chicken, Rice, Onion, Chili, Garlic |

Copies per ingredient = (recipes that use it) + 2, so supply can never block 8 players (Onion would be 7 copies, Lemon 3; about 72 cards).

## The MVPs

| # | File | What you can review at the end |
|---|---|---|
| 0 | `mvp-0-reference-docs.md` | The `docs/reference/` folder |
| 1 | `mvp-1-supabase-and-identity.md` | No accounts; name / avatar / color edited in the lobby |
| 2 | `mvp-2-strip-spectators-betting-underdog.md` | Those three features gone, old flow intact |
| 3 | `mvp-3-main-game-engine.md` | Recipes, deck, rules engine, balance numbers (tests only, no UI) |
| 4 | `mvp-4-room-integration.md` | A full match playable on phones with a plain placeholder screen |
| 5 | `mvp-5-mini-game-loop.md` | Round -> roulette -> pre-game -> mini-game -> VP -> next round |
| 6 | `mvp-6-opening-sequence.md` | 3D kitchen opening, turn order, private recipe reveal |
| 7 | `mvp-7-table-scene.md` | The 3D table, bowls, hand, draw and play |
| 8 | `mvp-8-shop-and-trade.md` | Shop and the trade table |
| 9 | `mvp-9-win-and-leaderboard.md` | Win sequence, leaderboard, new game / close |
| 10 | `mvp-10-polish-and-docs.md` | Sound, dead-code cleanup, final docs |

Status: plan updated after your answers on assumptions 1 to 10; nothing started.

Order reasoning: remove the old foundations first (1, 2) so the rooms code is smaller before the new layer goes on it; get the rules right with tests (3) before any screen; get a playable thing early (4, 5) with a throwaway screen; then the 3D work (6 to 9).
