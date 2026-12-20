import type { IngredientId } from './ingredients';
import { EXTRA_COPIES, type RecipeId } from './recipes';

/**
 * The main game's numbers, all in one place so they can be tuned together (MVP 3 ships a simulator for that: apps/server/scripts/sim-main-game.ts).
 * On your turn you may Draw once, Play once and Discard once (each only if you are able to, and none is compulsory), in any order; trading is free. Winning a mini-game earns an ADVANTAGE (below) that lets you do more.
 */
export const START_HAND = 3;
export const HAND_LIMIT = 6;
export const TURN_SECONDS = 60; // a turn that runs out draws a card for the player (if it has not drawn yet and can) and passes
export const TRADE_SECONDS = 90; // a trade table that is left open this long cancels itself (MVP 8)
export const BRIEFING_SECONDS = 60; // the pre-game step before a mini-game readies everyone by itself after this long (MVP 5)
/** The numbers a match is played with. A match gets a copy (`defaultRules()`), so the simulator can try other numbers without touching these constants. */
export interface MainGameRules { startHand: number; handLimit: number; turnSeconds: number; extraCopies: number }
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

/**
 * ADVANTAGES: what winning a mini-game gives (a roulette shows everyone which one). The winner (every member of a winning team) also plays FIRST in the next round, the turn order carrying on round from there.
 * Three are STORED: an extra draw or an extra discard is added to the player's pool at once and spent automatically, when they draw / discard more than once in a turn, on any turn from then on (kept until used);
 * a TRADE is what gives a player the Trade button (without one there is no way to open a trade table): it is spent when a trade they opened completes.
 * The rest are INSTANT: the winner performs them right after the roulette, before the turns start (they choose the target, or for `stealRandom` it just happens). A team game only ever gives the stored ones.
 */
export const ADVANTAGES = ['extraDraw', 'extraDiscard', 'trade', 'stealIngredient', 'stealChosen', 'stealRandom', 'fromDiscard'] as const;
export type AdvantageId = (typeof ADVANTAGES)[number];
export const STORED_ADVANTAGES: readonly AdvantageId[] = ['extraDraw', 'extraDiscard', 'trade'];
export const isStoredAdvantage = (a: AdvantageId): boolean => STORED_ADVANTAGES.includes(a);
export const ADVANTAGE_WEIGHT: Record<AdvantageId, number> = { extraDraw: 3, extraDiscard: 3, trade: 3, stealIngredient: 1, stealChosen: 3, stealRandom: 3, fromDiscard: 3 }; // (stealing a played ingredient is the rare one)
export const TEAM_ADVANTAGES: readonly AdvantageId[] = STORED_ADVANTAGES;
export const ADVANTAGE_INFO: Record<AdvantageId, { name: string; text: string }> = {
  extraDraw: { name: 'Extra draw', text: 'One more draw, used automatically when you want to draw again. Kept until you use it.' },
  extraDiscard: { name: 'Extra discard', text: 'One more discard, used automatically when you want to discard again. Kept until you use it.' },
  trade: { name: 'Trade', text: 'Lets you open a trade with another player on your turn (the Trade button). Used up when a trade is completed.' },
  stealIngredient: { name: 'Steal an ingredient', text: 'Take an ingredient another player has already played into their bowl.' },
  stealChosen: { name: 'Steal from a player', text: 'Take a random card from the hand of a player you choose.' },
  stealRandom: { name: 'Steal from anyone', text: 'Take a random card from a random player.' },
  fromDiscard: { name: 'Take from the discard pile', text: 'Pick any card from the discard pile and put it in your hand.' },
};
export const ADVANTAGE_SECONDS = 7; // how long the roulette that shows the winner's advantage runs (phase 'advantage')
export const ADVANTAGE_USE_SECONDS = 30; // after it, how long the winner has to perform an instant advantage before it is forfeited

export const defaultRules = (): MainGameRules => ({ startHand: START_HAND, handLimit: HAND_LIMIT, turnSeconds: TURN_SECONDS, extraCopies: EXTRA_COPIES });

/** One physical card. The id tells copies of the same ingredient apart. */
export interface Card { id: number; ingredient: IngredientId }

/** What a player may ask for on their turn. */
export type MainGameAction =
  | { type: 'draw' }
  | { type: 'play'; cardId: number } // into your bowl (public); only an ingredient your recipe still needs
  | { type: 'discard'; cardId: number } // onto the face-up discard pile
  | { type: 'endTurn' }
  | { type: 'useAdvantage'; advantage: AdvantageId; targetId?: string; ingredient?: IngredientId } // the winner, right after the roulette: perform an INSTANT advantage (the fields it needs are listed above `useAdvantage` in engine.ts). Stored advantages (extra draw / discard) are never used this way.
  | { type: 'tradeOpen'; partnerId: string } // your turn, and you need a TRADE advantage (it is spent when the trade completes): opens the trade table with one other player
  | { type: 'tradeOffer'; cardIds: number[] } // either player: set what YOU put on the table (clears both accepts)
  | { type: 'tradeAccept' } // either player: accept what is on the table (both accepted = it happens)
  | { type: 'tradeCancel' }; // either player: decline / cancel (nothing moves)

/** Why the engine refused something (the room turns it into an error message). */
export type MainGameError =
  | 'MATCH_OVER' | 'ROUND_COMPLETE' | 'NOT_A_PLAYER' | 'NOT_YOUR_TURN' | 'ALREADY_DONE' | 'HAND_FULL' | 'NOTHING_TO_DRAW' | 'NO_SUCH_CARD' | 'NOT_NEEDED' | 'BAD_ACTION' | 'NOT_EXPIRED'
  | 'NO_ADVANTAGE' | 'BAD_TARGET' | 'TRADE_OPEN' | 'NO_TRADE' | 'NOT_IN_TRADE' | 'EMPTY_TRADE' | 'PARTNER_HAND_FULL';

/** Something everyone may see happened. Draws do not show the card; plays and discards do (the bowl and the discard pile are face up). */
export interface MainGameLogEntry {
  seq: number;
  playerId: string;
  kind: 'draw' | 'play' | 'discard' | 'pass' | 'timeout' | 'left' | 'win' | 'advantage' | 'trade' | 'tradeCancel';
  ingredient?: IngredientId; // (for a stolen ingredient or a card taken from the discard pile it is the ingredient; a card stolen from a hand stays hidden)
  advantage?: AdvantageId; // advantage: which one was used
  otherId?: string; // a steal / trade: the other player
}

/** What one player is allowed to see of a public player. */
export interface MainGamePlayerView {
  handCount: number;
  bowl: IngredientId[]; // everything they have played, in order. Only ingredients of their recipe can be played, so the bowl is their progress (what is still missing stays hidden)
  advantages: number; // how many extra draws, discards and trades they are holding
}

/**
 * The open trade table. Both players see everything on it; everyone else sees only that the two are trading (`cards` is null for them).
 * Cards stay in their owner's hand until the trade completes (the table just lists them).
 */
export interface TradeView {
  initiatorId: string;
  partnerId: string;
  endsAt: number; // server clock: the table cancels itself then (TRADE_SECONDS after it opened)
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
  turn: { drew: boolean; played: boolean; discarded: boolean }; // what the active player has already done this turn (each once; stored advantages give more)
  pending: { playerId: string; advantage: AdvantageId } | null; // an instant advantage waiting for its winner to perform it (the turns have not started yet)
  trade: TradeView | null; // the open trade table (while it is open `turnEndsAt` is the table's deadline)
  turnEndsAt: number; // server clock: the active player's turn runs out then
  roundComplete: boolean; // everyone has had a turn this round: the mini-game is next
  winnerId: string | null;
  deckCount: number;
  discard: IngredientId[]; // the face-up discard pile, oldest first
  players: Record<string, MainGamePlayerView>;
  you: { hand: Card[]; recipe: RecipeId; bonus: { draws: number; discards: number; trades: number } } | null; // null for someone who is not in the match
  recipes: Record<string, RecipeId> | null; // everyone's recipe, only once the match is over
  log: MainGameLogEntry[];
}

/** How far each player got: the leaderboard at the end of a match (MVP 9) and the simulator use it. */
export interface Standing { playerId: string; recipe: RecipeId; matched: number; needed: number }

/** The advantage a mini-game's winners get: a weighted random pick (ADVANTAGE_WEIGHT), only from TEAM_ADVANTAGES after a team game, and only from `allowed` (the ones that can be done right now). */
export function pickAdvantage(rng: () => number, team: boolean, allowed: readonly AdvantageId[] = ADVANTAGES): AdvantageId {
  const pool = (team ? TEAM_ADVANTAGES : ADVANTAGES).filter((a) => allowed.includes(a));
  if (pool.length === 0) return 'extraDraw';
  const total = pool.reduce((n, id) => n + ADVANTAGE_WEIGHT[id], 0);
  let at = rng() * total;
  for (const id of pool) { at -= ADVANTAGE_WEIGHT[id]; if (at < 0) return id; }
  return pool[pool.length - 1];
}
