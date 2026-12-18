# MVP 2: Remove spectators, betting and the underdog

Status: DONE, waiting for your review. Depends on: MVP 1 (done).

## Goal

A room holds only players (max 8). The three features are gone from code, UI and tests. The old lobby-to-mini-game flow still works unchanged otherwise (it becomes the hidden `arcade` path in MVP 4).

## What changes

Shared
- Remove `MAX_SPECTATORS`, `MIN_STAKE`, `UNDERDOG_*`, `Bet`, `BetResult`, `Underdog`, and from `RoomState`: `watchingIds`, `spectatorOnlyIds`, `bets`, `underdog`, `underdogEndsAt`; the `underdog` room phase; events `player:watching`, `player:bet`; `RoundResult` bet and underdog fields.

Server (`rooms.ts`, `sockets.ts`)
- Remove `spectators`, `watching`, `bets`, `underdog*`, `setWatching`, `setBet`, `promoteSeats`, `findUnderdog`, `settleBets`, `lockStakes`, `cleanBets`; the bet part of `personalize`.
- Joining a room that has started a match is refused (new error `MATCH_IN_PROGRESS`); reconnecting a held seat is unchanged. A full room is 8 players.
- Every player in a room is a participant, so `participants()` becomes the player list.

Web
- Remove `BetPanel`, `UnderdogReveal`, the spectator and give-up-seat parts of the lobby "Me" sheet, "Join as spectator" on the play page, the winning-bettors part of `WinnerBanner`, bet text in the results screen.
- Leave `apps/web/src/spectate/*` and the `isPlayer` branches inside mini-game screens alone: they become unreachable but removing them touches 12 screens for no gain. Optional cleanup in MVP 10.

Tests
- Delete `test-betting`, `test-underdog`, `test-underdog-net`, `test-spectators`; fix the others that mention spectators or bets (finish, game, starting, starting-net and the mini-game tests use them only incidentally, to be confirmed by the inventory).

## Verification

- Typecheck server and web.
- Targeted: lobby, finish, starting, starting-net, reconnect, teams, roomlist; the engine tests of the mini-games are untouched.
- You: play any mini-game through the old flow with 2+ devices; confirm nothing about spectating or betting appears.

## Docs touched

`room-and-lobby.md`, `mini-game-pipeline.md` (spectator rule marked retired), and a note in `NEW_GAME_GUIDE.md` / `GAME_RULES.md` rules 3 and 5 pointing at the retirement (small edits, not rewrites).

## Risks

- `RoundResult` and `RoomState` are consumed by every results/winner component; the compiler will catch them all, but it is a wide diff.

## What was actually done (differences from the plan above)

- Joining a running round is refused with the existing `GAME_IN_PROGRESS` error (no new `MATCH_IN_PROGRESS`). Refused phases: `teams`, `roulette`, `starting`, `playing`, `finish`. The room list shows those rooms as "Playing now" with Join disabled.
- `personalize` stays as an identity function (the privacy hook the main game will use for hands and recipes).
- `underdog` phase, its timer and `finishUnderdog` are gone; so are `setWatching`, `setBet`, `promoteSeats`, `settleBets`, `findUnderdog` and the seat/line bookkeeping. `RoundResult` lost `bets`, `winningBettors` and `underdog`; `RoomState` lost `watchingIds`, `spectatorOnlyIds`, `bets`, `underdog`, `underdogEndsAt`.
- Web: deleted `BetPanel` and `UnderdogReveal`; "Join as spectator", the seat give-up text and the bet panels are gone; the winner banner no longer lists bettors; about 35 lines of dead CSS removed.
- Left alone on purpose: `apps/web/src/spectate/*` and the `isPlayer` branches inside the 12 mini-game screens (unreachable now; removal is in MVP 10).
- Tests deleted: `test-betting`, `test-underdog`, `test-underdog-net`, `test-spectators`. Edited to match: colors, finish, lobby, lone, roomlist, rooms, starting, teams.
- Docs: reference guides updated; a "Retired" note added at the top of `GAME_RULES.md` and in `NEW_GAME_GUIDE.md` instead of rewriting the old rule text now.
