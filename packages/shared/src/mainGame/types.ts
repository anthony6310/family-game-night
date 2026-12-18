import type { IngredientId } from './ingredients';
import { EXTRA_COPIES, type RecipeId } from './recipes';

/**
 * The main game's numbers, all in one place so they can be tuned together (MVP 3 ships a simulator for that: apps/server/scripts/sim-main-game.ts).
 * Action points are spent on Draw, Play, Discard and a completed Trade; opening the shop is free.
 */
export const ACTION_POINTS_PER_TURN = 2;
export const START_HAND = 3;
export const HAND_LIMIT = 6;
export const TURN_SECONDS = 60; // a turn that runs out draws a card for the player (if it can) and passes
export const TRADE_SECONDS = 90; // a trade table that is left open this long cancels itself (MVP 8)
export const BRIEFING_SECONDS = 60; // the pre-game step before a mini-game readies everyone by itself after this long (MVP 5)
/** The numbers a match is played with. A match gets a copy (`defaultRules()`), so the simulator can try other numbers without touching these constants. */
export interface MainGameRules { actionPoints: number; startHand: number; handLimit: number; turnSeconds: number; extraCopies: number }
export const MIN_MAIN_PLAYERS = 2; // a match needs at least this many people (it ends if fewer are left)
/**
 * THE OPENING SEQUENCE before the first turn, all on the server's clock from `openingStartsAt` (which is OPENING_LEAD_SECONDS after the match is made, so phones have time to build the scene):
 * the kitchen fly-through, then the turn order, then each player's private recipe (from `openingRecipeAt`), which lasts until every player has pressed "Got it" or the safety limit runs out.
 */
export const OPENING_LEAD_SECONDS = 1.5;
export const OPENING_FLY_SECONDS = 6;
export const OPENING_ORDER_SECONDS = 5;
export const OPENING_RECIPE_MAX_SECONDS = 20;
export const MAIN_GAME_TITLE = 'Family Cook-Off';
export const RECIPE_MESSAGE = 'Collect all the cards to complete your recipe to win!';
export const MAIN_GAME_LOG_SIZE = 30; // how many public events the view carries

/** VP (victory points) paid after a mini-game, and what the shop sells (MVP 5 and MVP 8 use these). */
export const VP_FREE_FOR_ALL = [3, 2, 1] as const; // 1st, 2nd, 3rd place (ties share the higher value)
export const VP_TEAM_WIN = 3; // every member of the winning team
export const SHOP_PRICES = { extraAction: 2, extraPlay: 3, swap: 4 } as const;
export type ShopItem = keyof typeof SHOP_PRICES;

export const defaultRules = (): MainGameRules => ({ actionPoints: ACTION_POINTS_PER_TURN, startHand: START_HAND, handLimit: HAND_LIMIT, turnSeconds: TURN_SECONDS, extraCopies: EXTRA_COPIES });

/** One physical card. The id tells copies of the same ingredient apart. */
export interface Card { id: number; ingredient: IngredientId }

/** What a player may ask for on their turn. */
export type MainGameAction =
  | { type: 'draw' }
  | { type: 'play'; cardId: number } // into your bowl (public); only an ingredient your recipe still needs
  | { type: 'discard'; cardId: number } // onto the face-up discard pile
  | { type: 'endTurn' };

/** Why the engine refused something (the room turns it into an error message). */
export type MainGameError =
  | 'MATCH_OVER' | 'ROUND_COMPLETE' | 'NOT_A_PLAYER' | 'NOT_YOUR_TURN' | 'NO_ACTION_POINTS' | 'HAND_FULL' | 'NOTHING_TO_DRAW' | 'NO_SUCH_CARD' | 'NOT_NEEDED' | 'BAD_ACTION' | 'NOT_EXPIRED';

/** Something everyone may see happened. Draws do not show the card; plays and discards do (the bowl and the discard pile are face up). */
export interface MainGameLogEntry {
  seq: number;
  playerId: string;
  kind: 'draw' | 'play' | 'discard' | 'pass' | 'timeout' | 'left' | 'win';
  ingredient?: IngredientId;
}

/** What one player is allowed to see of a public player. */
export interface MainGamePlayerView {
  handCount: number;
  bowl: IngredientId[]; // everything they have played, in order. Only ingredients of their recipe can be played, so the bowl is their progress (what is still missing stays hidden)
  vp: number;
}

/**
 * The slice of the main game one player is sent. It is cut for THAT player: only their own hand and recipe are in it. Other players' hands and recipes never leave the server (the recipes
 * of everyone are revealed only once the match is won, in `recipes`).
 */
export interface MainGameView {
  round: number; // 1 for the first round of the match
  order: string[]; // the turn order, fixed for the match (players who left are removed)
  activeId: string | null; // whose turn it is; null while the round is complete (the mini-game runs) or the match is over
  ap: number; // action points the active player has left
  turnEndsAt: number; // server clock: the active player's turn runs out then
  roundComplete: boolean; // everyone has had a turn this round: the mini-game is next
  winnerId: string | null;
  deckCount: number;
  discard: IngredientId[]; // the face-up discard pile, oldest first
  players: Record<string, MainGamePlayerView>;
  you: { hand: Card[]; recipe: RecipeId } | null; // null for someone who is not in the match
  recipes: Record<string, RecipeId> | null; // everyone's recipe, only once the match is over
  log: MainGameLogEntry[];
}

/** How far each player got: the leaderboard at the end of a match (MVP 9) and the simulator use it. */
export interface Standing { playerId: string; recipe: RecipeId; matched: number; needed: number }
