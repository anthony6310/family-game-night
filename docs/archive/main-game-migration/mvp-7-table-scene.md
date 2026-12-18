# MVP 7: The 3D table (bowls, hand, draw and play)

Status: DONE, waiting for your review. Depends on: MVP 4, MVP 6 (kitchen kit and ingredient art).

## Goal

The real main-game screen. The placeholder is deleted.

## What you see

- A kitchen table in the shared kitchen. One bowl per player at their seat showing only the ingredients they have played (low-poly 3D ingredient meshes). Deck stack and discard pile in the middle. Nameplates (existing `labelTexture`) with avatar, color, hand size, VP.
- The active player is highlighted (light and a turn ring with the 60 s timer); everyone else sees a clear "X is playing" state and a short public log ("Sam drew a card", "Alex played Garlic").
- Camera: a fixed overview that fits any phone shape; a short glide toward the acting player or bowl for plays and draws.
- Your hand is a touch overlay (confirmed): card fan with the ingredient icons, AP pips, VP counter, action bar Draw / Play / Discard / Trade / Shop / End turn. Play = select a card, then tap your bowl (or a Play button); Discard = select a card, then Discard (each costs 1 AP). A room menu has **Leave** for everyone and **Kick** per player for the host, both with a confirm step. Trade and Shop buttons exist but say "coming next" until MVP 8.
- Your secret recipe is available from a small "My recipe" button (progress shown as filled / empty slots); others never see it.

## What changes

Web
- `components/mainGame/MainGameScene.ts` (scene class pattern), `MainGameScreen.tsx` (lazy, mounted from `LobbyPage` for the `turns` phase and, later, the win sequence), hand and action overlay components, 3D ingredient meshes.
- Delete `MainGamePlaceholder.tsx`.

Server: none expected (the views and actions exist from MVP 4); small view additions if the scene needs them (such as the last-played card for animations).

## Verification

- Typecheck. I do not run browser checks unless you ask; you playtest. Fixed seeds / a staged page are possible if you want to review the look before playing.
- Previews open in your browser only after you say yes.

## Docs touched

`3d-scenes-and-assets.md`, `main-game.md` (screens and the hand overlay).

## Risks

- Narrow phones: 8 bowls around a table must stay readable. Plan: seats arranged in an oval, your own seat always nearest the camera, names always on the top layer.

## What was actually done

- `MainGameScene.ts` (table, bowls with dropping ingredients, deck, discard pile, turn ring, flying drawn card, fitted camera), `IngredientMesh.ts` (16 low-poly ingredients), `MainGameScreen.tsx` (HTML plates, timer, feed, hand, action bar, My recipe, Menu with Leave / Remove / End the match, each confirmed). Lazy-loaded from `LobbyPage` for `turns`.
- `MainGamePlaceholder.tsx` deleted; the leaderboard moved to `LeaderboardPlaceholder.tsx` until MVP 9. The opening's staging files were deleted (approved).
- No server changes. Checked with a temporary staging page (`apps/web/stage-table.html`) in a headless browser on my own port at phone portrait (5 and 8 players) and landscape; card select enables Play and the bowl target. Not played live on real phones; animations and sound are not judged yet.
- Left for you: delete `apps/web/stage-table.html` and `apps/web/src/stage/` once the table is approved.
