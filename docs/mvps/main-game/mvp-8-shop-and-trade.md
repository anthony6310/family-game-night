# MVP 8: Shop and trade

Status: not started. Depends on: MVP 7.

## Goal

The two extra actions: the shop (spend VP) and the trade table (cards and VP between two players, negotiated out loud).

## Shop

- Free to open, on your own turn only; each item costs VP (starting prices in the overview, constants).
- Items: **+1 action** (+1 AP this turn), **extra card play** (play one more card this turn without spending AP), **swap** (pick a player and one of your cards; you receive a random card from their hand, they get yours, they cannot refuse).
- Engine functions and server validation first, with tests; a shop panel in the UI that lists items, prices and what you can afford.

## Trade

- Starting a trade (active player, needs 1 AP) picks a partner and opens the trade table for both.
- The table shows both sides' offers to both players, side by side (cards and VP), so either player can see what is on offer from both sides. Each player edits only their own side. Any change clears both players' "Accept". Both accept = the trade completes, cards and VP move, the active player pays 1 AP. Either player can decline or cancel: nothing moves and no AP is spent. A table auto-cancels after 90 s.
- Visibility: the two players see everything; everyone else sees only that the two are trading and the amount of VP on the table (not the cards).
- A trade can never win the game (a win only happens by playing a card), so there is no double-win case.
- 3D: the camera moves to the table's center, the two offers sit as stacks on their sides; hand and VP picking is the touch overlay. Others see the same camera move and the VP chips.

## Tests

Server: trade state machine (reset on edit, decline free, completion costs AP, over-limit hands, offering cards you do not hold, leave mid-trade, timer), shop purchase rules and prices, swap fairness (never reveals the other hand), view privacy for third parties. Net test of a trade and a purchase.

## Docs touched

`main-game.md` (shop and trade sections, privacy table).

## Risks

- Hand limit on completion: a trade must not push either hand over 7; the rule is checked at accept time and the table says why it cannot complete.
