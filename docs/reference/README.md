# Reference guides

Short, high-level descriptions of systems that already work, so a session can understand one before changing or extending it. They are abstractions and pointers, not copies of the code or of the long rule documents.

These are **living guides, not law**. Align with them when practical. When a feature or an exception changes the picture, update the guide in the same change and note the exception rather than bending the feature to fit a stale doc.

## Index

| Guide | Read it when you are... |
|---|---|
| [mini-game-pipeline.md](mini-game-pipeline.md) | adding or changing a mini-game, or anything that wraps one (the loading step, the opening and finish standards, teams, which UI to reuse) |
| [room-and-lobby.md](room-and-lobby.md) | touching the room state machine, the server timers, the lobby, joining and leaving, reconnecting, or who a player is |
| [3d-scenes-and-assets.md](3d-scenes-and-assets.md) | building or reusing three.js scenes, name tags, kitchen and character assets, camera fitting |
| [main-game.md](main-game.md) | working on the main game (the hidden-recipe card game around the mini-games): rules, state and privacy, the numbers and the simulator |
| [ui-guidelines.html](ui-guidelines.html) | styling any screen or panel: the palette, text, buttons, chips, panels, countdowns and cards, with the do and don't rules (open it in a browser; the live variables are at the top of `apps/web/src/styles.css`) |

## Where the older, longer documents are

- `NEW_GAME_GUIDE.md` (repo root): the full checklist and traps for building a mini-game. The pipeline guide here summarizes it and links to it.
- `GAME_RULES.md` (repo root, large): the numbered rules for the standard building blocks, plus one section per game. Look up a rule there when a guide here cites it ("rule 8").
- `BLUEPRINT.md`: the original milestone plan. Do not update or lean on it.

## Conventions for every guide

- Starts with what the system is for in two or three sentences.
- Names real files and functions (checked to exist when written).
- Ends with **Known exceptions** (places the code does not follow the pattern, and why) and **Last verified** (the change the guide was last checked against).
- If a guide describes something that is about to change, it says so in a "Planned change" note instead of describing the future as fact.

## Planned changes affecting these guides

The main game migration is finished: it removed Supabase accounts, spectators, betting and the underdog and added the main game above the mini-game pipeline (`main-game.md`). Two leftovers remain on purpose: the old host-picks-a-mini-game flow survives as `arcade` mode (the test path), and the mini-game screens still contain unused spectator branches (`isPlayer`, `spectate/`), harmless because every room member is always a player.
