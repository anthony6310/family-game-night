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
/**
 * THE WIN SEQUENCE after someone plays their last ingredient, on the server's clock from `winStartsAt`: the camera goes to the winner's bowl, the bowl swirls (from WIN_SWIRL_AT), the finished dish
 * appears (WIN_DISH_AT) with the winner's name, and at WIN_SECONDS the leaderboard replaces it.
 */
export const WIN_SWIRL_AT = 2.6;
export const WIN_DISH_AT = 7;
export const WIN_SECONDS = 11;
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
  | { type: 'endTurn' }
  | { type: 'shop'; item: ShopItem; targetId?: string; cardId?: number } // spend VP (free to open, your own turn); a swap names the player and the card you give
  | { type: 'tradeOpen'; partnerId: string } // your turn, 1 action point (spent when the trade completes): opens the trade table with one other player
  | { type: 'tradeOffer'; cardIds: number[]; vp: number } // either player: set what YOU put on the table (clears both accepts)
  | { type: 'tradeAccept' } // either player: accept what is on the table (both accepted = it happens)
  | { type: 'tradeCancel' }; // either player: decline / cancel (nothing moves, no action point is spent)

/** Why the engine refused something (the room turns it into an error message). */
export type MainGameError =
  | 'MATCH_OVER' | 'ROUND_COMPLETE' | 'NOT_A_PLAYER' | 'NOT_YOUR_TURN' | 'NO_ACTION_POINTS' | 'HAND_FULL' | 'NOTHING_TO_DRAW' | 'NO_SUCH_CARD' | 'NOT_NEEDED' | 'BAD_ACTION' | 'NOT_EXPIRED'
  | 'NOT_ENOUGH_VP' | 'BAD_TARGET' | 'TRADE_OPEN' | 'NO_TRADE' | 'NOT_IN_TRADE' | 'EMPTY_TRADE' | 'PARTNER_HAND_FULL';

/** Something everyone may see happened. Draws do not show the card; plays and discards do (the bowl and the discard pile are face up). */
export interface MainGameLogEntry {
  seq: number;
  playerId: string;
  kind: 'draw' | 'play' | 'discard' | 'pass' | 'timeout' | 'left' | 'win' | 'shop' | 'trade' | 'tradeCancel';
  ingredient?: IngredientId;
  item?: ShopItem; // shop: what was bought
  otherId?: string; // swap / trade: the other player
}

/** What one player is allowed to see of a public player. */
export interface MainGamePlayerView {
  handCount: number;
  bowl: IngredientId[]; // everything they have played, in order. Only ingredients of their recipe can be played, so the bowl is their progress (what is still missing stays hidden)
  vp: number;
}

/**
 * The open trade table. Both players see everything on it; everyone else sees only that the two are trading and the VP on each side (`cards` is null for them).
 * Cards stay in their owner's hand until the trade completes (the table just lists them).
 */
export interface TradeView {
  initiatorId: string;
  partnerId: string;
  endsAt: number; // server clock: the table cancels itself then (TRADE_SECONDS after it opened)
  vp: Record<string, number>; // what each of the two puts up
  cards: Record<string, Card[]> | null; // what each puts up (only the two players)
  accepted: string[]; // who has accepted what is on the table now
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
  freePlays: number; // extra card plays bought this turn (a play that costs no action point)
  trade: TradeView | null; // the open trade table (while it is open `turnEndsAt` is the table's deadline)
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
