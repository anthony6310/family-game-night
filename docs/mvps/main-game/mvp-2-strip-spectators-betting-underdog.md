# MVP 2: Remove spectators, betting and the underdog

Status: not started. Depends on: MVP 1.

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
