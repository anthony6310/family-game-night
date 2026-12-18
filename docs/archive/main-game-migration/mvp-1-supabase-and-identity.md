# MVP 1: Remove Supabase, local identity, profile editing in the lobby

Status: DONE, waiting for your review. Depends on: MVP 0 (done).

## Goal

No accounts, no database. Everyone is a player identified by a signed guest token (already how guests work). Name, avatar and color are chosen in the lobby only.

## What changes

Server (`apps/server`)
- Delete `src/supabase.ts`, `src/results.ts`, the JWT path in `src/auth.ts` (keep guest tokens), `/health/supabase` in `server.ts`, and the `onRound` / `onSession` hooks and their record types.
- `authenticate` accepts `{ guestName, guestToken }` and a preset avatar id; the server validates both (name cleaned and length-limited, avatar must be one of the presets).
- New socket event `player:profile { name, avatar }`, allowed in the lobby only (rejected once a match starts). Colors keep today's rule: unique per room, from `PLAYER_COLORS`.
- Remove dependencies `@supabase/supabase-js` and `jose`; drop `--env-file=.env` from test scripts that no longer need it.

Shared (`packages/shared`)
- Remove `Profile`, `AvatarPreset`, `SessionHistoryRow`, avatar-upload constants. Add an `AVATARS` preset list (the 8 existing SVGs in `apps/web/public/avatars`, plus a few cooking-themed ones if you want them).
- `Player` loses `isGuest`; `avatarUrl` is always a preset.

Web (`apps/web`)
- Delete `LoginPage`, `ProfilePage`, `HistoryPage`, `lib/supabase.ts`, the Supabase parts of `AuthContext`, `RoomContext` and `DevStatus`. The landing page goes straight to "enter your name". Name and avatar are remembered in localStorage and sent when joining.
- The lobby "Me" sheet gets: name field, avatar grid, and the existing `ColorPicker`. Other players see changes live.

Repo
- Delete `supabase/` migrations, `.agents/skills/supabase*`, Supabase lines in `.env.example` and `skills-lock.json`.
- Tests: delete `test-rls`, `test-results`, `test-history`; `test-rooms` and `test-session` use Supabase accounts, so first step is an inventory, then rewrite them for guests or delete them.

## Not in this MVP

Spectators, betting, underdog (MVP 2). The room still runs today's flow (host picks a game).

## Verification

- `npm run typecheck` for server and web.
- Targeted server tests that touch the lobby (lobby, colors, reconnect, roomlist), after the inventory.
- You: create a room, join from a second device, change name / avatar / color in the lobby, refresh a tab and stay the same player.

## Docs touched

`room-and-lobby.md` (identity section rewritten).

## Risks

- `Player.isGuest` and `avatarUrl` are used in many screens; the type change will ripple, but the compiler finds every use.

## What was actually done (differences from the plan above)

- `createGameServer` keeps optional `onRound` / `onSession` callbacks, now defaulting to nothing, and `rooms.ts` still produces its round and session records. Nothing is saved. Removing them would have rewritten about ten tests that check "a decided round" for no benefit, and the main game MVPs replace this part of `rooms.ts` anyway; MVP 10 removes whatever is left.
- `Player` lost `isGuest`; `avatarUrl` stays nullable in the type (team entries and tests draw stand-ins) but every real player gets a preset.
- Deleted: server `supabase.ts`, `results.ts`, `/health/supabase`; web `LoginPage`, `ProfilePage`, `HistoryPage`, `lib/supabase.ts`; the `supabase/` folder, `.agents/` (Supabase skills), `skills-lock.json`; tests `test-rls`, `test-results`, `test-history`. Dependencies `@supabase/supabase-js` and `jose` removed from both `package.json` files and the lock file (`node_modules` was not pruned: run `npm prune` or `npm install` when convenient).
- New: `packages/shared/src/avatars.ts` (`AVATARS`), `apps/server/src/profile.ts`, `player:profile` event, `RoomManager.setProfile`, `components/lobby/ProfileEditor.tsx`, `scripts/test-profile.ts` (`npm run test:profile`). `test-rooms` and the other tests no longer need `.env`.
- Your own `.env` files still hold Supabase keys; they are ignored now and can be deleted.

