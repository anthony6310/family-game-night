# 3D scenes and assets

How the three.js parts of the app are built, and what already exists to reuse. Everything is procedural: low-poly, flat-shaded meshes, canvas textures, no model files.

## The scene pattern

A scene is a **class** (for example `components/taprace/TapRaceScene.ts`) that owns a renderer, a scene, a camera, a `requestAnimationFrame` loop and a `ResizeObserver`. It exposes:

- `pushView(view)`: React feeds it every new server view (it draws, it decides nothing; local-only feedback like a tap sound is fine).
- `dispose()`: frees geometry, materials, textures, name tags and the renderer. Scenes typically keep a `disposables` list and a `track()` helper.
- small setters for things React knows (seconds left, winner, finish, aim), and `introFactor: () => number` (0 overview to 1 normal) driven from the screen for the opening camera move.

The **screen** (`components/<Game>Screen.tsx`) creates the scene once in an effect, pushes views, gates input with `useStarted` and `frozen`, draws the HUD over the canvas, and shows the shared winner banner. Anything the scene reads from the changing game must come through `useLatest(game)` because the round's clock can move after the scene is built (the loading step). Do heavy building in the constructor: it runs under the loading page.

## Camera and layout

- Phones are narrow: compute the field of view (or distance) from the aspect ratio so everything the player needs is in frame; check landscape and portrait.
- `touch-action: none` on the canvas for pointer input.
- `spectate/SpectatorRig.ts` is a shared camera rig (overview to follow-a-player, `update(dt, followed, zoom, intro)`); only Tap Race, Snowball and Penguin Lasso use it. The other scenes (9 of 12) do their own camera work, so there is no single camera standard beyond fit-to-aspect and the `introFactor` / winner-view setters.

## Names, colors, icons

- **Name tags:** `components/labelTexture.ts` (`createNameTag`, `disposeNameTag`, `makeLabelTexture`, `NAME_TAG_RENDER_ORDER`). Tags are sprites drawn on a top layer ignoring depth so nothing hides a name.
- **Player colors:** chosen in the lobby from `PLAYER_COLORS` (`packages/shared/src/config.ts`), held in `RoomState.colors`; `components/playerColors.ts` has the fallback; `ColorPicker.tsx` is the picker. Team games use `TEAM_COLORS`.
- **2D icons:** `components/Icon.tsx` (SVG paths). No emojis anywhere in the UI.
- **Avatars:** `components/Avatar.tsx` draws an image or the name's first letter; preset images are SVGs in `apps/web/public/avatars/`.

## Reusable assets (by place)

| Kit | Files (under `apps/web/src/components`) | What is in it |
|---|---|---|
| Kitchen (Roach Rumble) | `roach/RoachKitchen.ts` (all `roach/` paths are under `components/`) | `Piece` (a group plus its own materials, geometries and a floor-plan `bounds`), `buildKitchenUnits(half)` (base cabinets with worktop, sink, cooker, fridge, upper cabinets, a window), `buildPoisonBottle`, `WALL_HEIGHT`, `WALL_PLANE`. Every piece has its own materials so a scene can make just the ones in the camera's way see-through |
| Kitchen floor objects | `roach/RoachObstacles.ts` | `buildIsland`, `buildBroom`, `buildShoePair`, `buildProp`, `buildTable` (all return `Piece`) |
| Kitchen clutter | `roach/RoachLandmarks.ts` | `buildTrashHeap`, `buildMopBucket`, `makePuddle` |
| Food | `roach/RoachFood.ts` | `buildFood(kind)`: four spoiled-food models (banana peels, potatoes, pizza, gravy bowl); a style reference for ingredient meshes, but these are deliberately gross |
| Merged-model builder | `shelter/AnimalKit.ts` | `Model` (a small builder that merges coloured primitives into one vertex-coloured geometry; the kitchen and food kits are built on it) and `AnimalKit` (animals) |
| People | `shelter/People.ts` | `buildPerson(look)`, `volunteerLook(color, id)`, `adopteeLook(id)`, `PERSON_HEIGHT` |
| Effects | `snowball/effects.ts`, `taprace/sparks.ts` | particle and streak helpers |
| Scene hooks | `snowball/useSteering.ts`, `shelter/useFirstPerson.ts`, `roach/useRoachSteering.ts` | joysticks and movement, not needed by a turn-based screen |

Roach Rumble's own scene (`roach/RoachScene.ts`) shows the kitchen in use: walls as single-sided panels standing behind the cabinets, a dark kitchen with periodic lights, pieces that fade when they block the camera.

## The main game's kitchen kit (MVP 6)

`components/kitchen/KitchenRoom.ts` builds the Roach Rumble kitchen (`buildKitchenUnits`, unchanged) as a smaller, brightly lit room: floor, four walls with splashback, red stripe and chrome cap, a ceiling, and the lights; `KITCHEN_HALF` (24) is the floor's half size (the cabinets stand just outside it, so a camera must stay inside it). The floor and splashback textures are copies of Roach Rumble's (they are private to that file, which stays untouched). `components/kitchen/RoundTable.ts` builds the diner table with a place mat and bowl per player and a decorative centerpiece bowl, and `seat(i, n)` gives positions. `components/mainGame/MainGameScene.ts` is the one scene of the whole main game (opening with a camera route on a time given by `elapsed()`, name tags from `labelTexture.ts` and a ring under the viewer's bowl; then the table; then the win sequence): keep ONE scene and camera across screens that should flow into each other, a second scene is a visible cut. It takes state pushed in with `setState`, differences animated, `onProject` reports screen points for HTML name plates) and `IngredientMesh.ts` makes the 3D ingredients; a scene made this way is checked without a server with a temporary staging page.

## Rules of thumb

- Reuse a piece by importing its builder rather than copying it; if a piece needs changes for a new use, wrap it or copy it with a comment saying where it came from so the original game is never altered by accident.
- Instance or merge anything repeated.
- Dispose everything you create.
- First pass working and complete, polish on feedback.
- Tile pictures for mini-games are screenshots of models only (rule 9); the main game has no tile.

## Known exceptions

- Camera code is per scene (only three scenes share `SpectatorRig`), so a new scene with a fixed overview, such as a turn-based table, writes its own small camera.
- `RoachKitchen.ts` imports `Model` from `shelter/AnimalKit.ts`, so the kitchen kit depends on the animal kit.

Last verified: against the code at the start of the main game migration (MVP 0), 2026-12-18.
