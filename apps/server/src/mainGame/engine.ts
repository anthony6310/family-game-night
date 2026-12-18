import {
  INGREDIENTS, MAIN_GAME_LOG_SIZE, RECIPES, SHOP_PRICES, TRADE_SECONDS, copiesOf, defaultRules, getRecipe,
  type Card, type MainGameAction, type MainGameError, type MainGameLogEntry, type MainGameRules, type MainGameView, type RecipeId, type Standing, type TradeView,
} from '@fgn/shared';

/**
 * THE MAIN GAME'S RULES (docs/reference/main-game.md). A pure module, like the mini-game engines: no timers, no sockets, no clock reads (the caller passes `now`), and the random source is
 * passed in so tests are exact. Every function returns a NEW state (the old one is never touched), so a state the room keeps and a view it sends can never alias.
 *
 * The idea: every player is secretly given a different recipe (5 ingredients). On your turn you have ACTION_POINTS_PER_TURN action points and spend one on each Draw, Play (an ingredient into
 * your bowl, which everyone can see) or Discard (onto the face-up pile). You can only Play an ingredient your recipe still needs (no decoys): a card you do not need is discarded or traded. You win the moment your bowl holds every ingredient of your recipe, and only by Playing the last one. When everyone has had
 * a turn the round is complete: the room runs a mini-game and then calls `startNextRound`.
 */

export type Rng = () => number;

/** A small deterministic random source (for tests and the simulator). */
export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A fair shuffle (Fisher-Yates) into a new array. */
export function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** The open trade table. Cards stay in their owners' hands until it completes. While it is open `MainGameState.turnEndsAt` is its deadline and `turnLeftMs` is what the turn clock had left. */
export interface TradeState {
  initiator: string;
  partner: string;
  offers: Record<string, { cardIds: number[]; vp: number }>;
  accepted: string[];
  endsAt: number;
  turnLeftMs: number;
}

export interface MainGameState {
  rules: MainGameRules; // the numbers this match is played with (a copy of the defaults, unless the simulator changed them)
  order: string[]; // turn order, fixed for the match (players who leave are taken out)
  acted: string[]; // who has already had their turn this round
  round: number;
  roundComplete: boolean;
  activeIndex: number; // whose turn it is, an index into `order` (meaningless while the round is complete)
  ap: number;
  freePlays: number; // extra card plays bought this turn
  trade: TradeState | null;
  turnEndsAt: number; // absolute server time (ms)
  deck: Card[]; // the top of the deck is the END of the array
  discard: Card[]; // face up, oldest first
  hands: Record<string, Card[]>;
  bowls: Record<string, Card[]>;
  recipes: Record<string, RecipeId>;
  vp: Record<string, number>;
  winnerId: string | null;
  log: MainGameLogEntry[];
  logSeq: number;
  reshuffles: number; // how many times the discard pile was shuffled back into the deck (the simulator reads it)
}

export type Result = { state: MainGameState; error?: MainGameError };

// ---------- making a match ----------

/**
 * A fresh match: a shuffled deck (copiesOf each ingredient), a DIFFERENT random recipe for every player, a random turn order, and START_HAND cards each. At most as many players as there are
 * recipes (the room holds at most MAX_PLAYERS, which a test checks is not more). `rules` overrides some of the numbers (the simulator does; the room never does).
 */
export function createMainGame(playerIds: readonly string[], now: number, rng: Rng = Math.random, rules: Partial<MainGameRules> = {}): MainGameState {
  const r: MainGameRules = { ...defaultRules(), ...rules };
  if (playerIds.length < 1 || playerIds.length > RECIPES.length) throw new Error(`The main game needs 1 to ${RECIPES.length} players`);
  if (new Set(playerIds).size !== playerIds.length) throw new Error('Player ids must be different');
  let nextId = 1;
  const cards: Card[] = [];
  for (const { id } of INGREDIENTS) for (let i = 0; i < copiesOf(id, r.extraCopies); i++) cards.push({ id: nextId++, ingredient: id });
  const deck = shuffle(cards, rng);
  const order = shuffle(playerIds, rng);
  const recipeDeal = shuffle(RECIPES.map((r) => r.id), rng);
  const state: MainGameState = {
    rules: r, order, acted: [], round: 1, roundComplete: false, activeIndex: 0, ap: r.actionPoints, freePlays: 0, trade: null, turnEndsAt: now + r.turnSeconds * 1000,
    deck, discard: [], hands: {}, bowls: {}, recipes: {}, vp: {}, winnerId: null, log: [], logSeq: 0, reshuffles: 0,
  };
  order.forEach((id, i) => { state.recipes[id] = recipeDeal[i]; state.hands[id] = []; state.bowls[id] = []; state.vp[id] = 0; });
  for (let n = 0; n < r.startHand; n++) for (const id of order) state.hands[id].push(state.deck.pop()!);
  return state;
}

// ---------- reading ----------

/** Whose turn it is, or null while the round is complete, the match is over or nobody is left. */
export function activePlayer(state: MainGameState): string | null {
  if (state.winnerId !== null || state.roundComplete) return null;
  return state.order[state.activeIndex] ?? null;
}

export const isMatchOver = (state: MainGameState): boolean => state.winnerId !== null;

/** Is there a card to draw (in the deck, or in the discard pile that would be shuffled back into it)? */
export const canDraw = (state: MainGameState): boolean => state.deck.length + state.discard.length > 0;

/** How many of a player's recipe ingredients their bowl holds. */
export function matchedCount(state: MainGameState, playerId: string): number {
  const recipe = state.recipes[playerId] && getRecipe(state.recipes[playerId]);
  if (!recipe) return 0;
  const bowl = new Set(state.bowls[playerId].map((c) => c.ingredient));
  return recipe.ingredients.filter((i) => bowl.has(i)).length;
}

/** Does this player's recipe still need this ingredient (it is in the recipe and not yet in the bowl)? Only such a card may be played. */
export function stillNeeds(state: MainGameState, playerId: string, ingredient: string): boolean {
  const recipe = getRecipe(state.recipes[playerId]);
  return (recipe.ingredients as readonly string[]).includes(ingredient) && !state.bowls[playerId].some((c) => c.ingredient === ingredient);
}

/** Everyone's progress, most matched first (ties keep the turn order). The leaderboard at the end of a match. */
export function standings(state: MainGameState): Standing[] {
  return state.order
    .map((playerId) => ({ playerId, recipe: state.recipes[playerId], matched: matchedCount(state, playerId), needed: getRecipe(state.recipes[playerId]).ingredients.length }))
    .sort((a, b) => b.matched - a.matched); // (Array.sort is stable)
}

// ---------- doing things ----------

function note(s: MainGameState, playerId: string, kind: MainGameLogEntry['kind'], ingredient?: MainGameLogEntry['ingredient'], extra: Pick<MainGameLogEntry, 'item' | 'otherId'> = {}) {
  s.log.push({ seq: ++s.logSeq, playerId, kind, ...(ingredient ? { ingredient } : {}), ...extra });
  if (s.log.length > MAIN_GAME_LOG_SIZE) s.log.splice(0, s.log.length - MAIN_GAME_LOG_SIZE);
}

/** Starts the turn of the first player in the order who has not had one this round, or completes the round if there is none. */
function startTurn(s: MainGameState, now: number) {
  const next = s.order.findIndex((id) => !s.acted.includes(id));
  if (next === -1) { s.roundComplete = true; s.ap = 0; return; }
  s.activeIndex = next;
  s.ap = s.rules.actionPoints;
  s.freePlays = 0;
  s.trade = null;
  s.turnEndsAt = now + s.rules.turnSeconds * 1000;
}

function endTurn(s: MainGameState, now: number) {
  s.trade = null;
  s.acted.push(s.order[s.activeIndex]);
  startTurn(s, now);
}

/** Takes the top card (shuffling the discard pile back in first if the deck is empty). The caller has checked `canDraw`. */
function takeCard(s: MainGameState, rng: Rng): Card {
  if (s.deck.length === 0) { s.deck = shuffle(s.discard, rng); s.discard = []; s.reshuffles++; }
  return s.deck.pop()!;
}

/**
 * One action by one player. Refused (with the reason, and the state unchanged) unless it is that player's turn, the match is going, and the action is allowed. Winning happens here and only
 * here: playing a card that completes your recipe.
 */
export function applyAction(state: MainGameState, playerId: string, action: MainGameAction, now: number, rng: Rng = Math.random): Result {
  const refuse = (error: MainGameError): Result => ({ state, error });
  if (state.winnerId !== null) return refuse('MATCH_OVER');
  if (!(playerId in state.hands)) return refuse('NOT_A_PLAYER');
  if (state.roundComplete) return refuse('ROUND_COMPLETE');
  const type = (action as { type?: unknown } | null)?.type;
  if (type === 'tradeOffer' || type === 'tradeAccept' || type === 'tradeCancel') return applyTrade(state, playerId, action, now);
  if (activePlayer(state) !== playerId) return refuse('NOT_YOUR_TURN');
  if (state.trade) return refuse('TRADE_OPEN'); // (finish or cancel the trade first)
  if (type === 'shop') return buyItem(state, playerId, action as Extract<MainGameAction, { type: 'shop' }>, rng);
  if (type === 'endTurn') { const s = structuredClone(state); note(s, playerId, 'pass'); endTurn(s, now); return { state: s }; }
  const free = type === 'play' && state.freePlays > 0; // (a bought extra play costs no action point)
  if (state.ap < 1 && !free) return refuse('NO_ACTION_POINTS');
  if (type === 'tradeOpen') return openTrade(state, playerId, action as Extract<MainGameAction, { type: 'tradeOpen' }>, now);
  if (type === 'draw') {
    if (state.hands[playerId].length >= state.rules.handLimit) return refuse('HAND_FULL');
    if (!canDraw(state)) return refuse('NOTHING_TO_DRAW');
    const s = structuredClone(state);
    s.hands[playerId].push(takeCard(s, rng));
    s.ap--;
    note(s, playerId, 'draw');
    return { state: s };
  }
  if (type === 'play' || type === 'discard') {
    const cardId = (action as { cardId?: unknown }).cardId;
    const at = typeof cardId === 'number' ? state.hands[playerId].findIndex((c) => c.id === cardId) : -1;
    if (at === -1) return refuse('NO_SUCH_CARD');
    if (type === 'play' && !stillNeeds(state, playerId, state.hands[playerId][at].ingredient)) return refuse('NOT_NEEDED');
    const s = structuredClone(state);
    const [card] = s.hands[playerId].splice(at, 1);
    if (free) s.freePlays--; else s.ap--;
    if (type === 'discard') { s.discard.push(card); note(s, playerId, 'discard', card.ingredient); return { state: s }; }
    s.bowls[playerId].push(card);
    note(s, playerId, 'play', card.ingredient);
    if (matchedCount(s, playerId) === getRecipe(s.recipes[playerId]).ingredients.length) { s.winnerId = playerId; note(s, playerId, 'win'); }
    return { state: s };
  }
  return refuse('BAD_ACTION');
}

// ---------- the shop ----------

/** Buys a shop item with VP (the active player, free to open): +1 action, an extra card play, or a swap (give one card, get a random one from another player's hand; they cannot refuse). */
function buyItem(state: MainGameState, playerId: string, a: Extract<MainGameAction, { type: 'shop' }>, rng: Rng): Result {
  const refuse = (error: MainGameError): Result => ({ state, error });
  if (!(a.item in SHOP_PRICES)) return refuse('BAD_ACTION');
  const price = SHOP_PRICES[a.item];
  if (state.vp[playerId] < price) return refuse('NOT_ENOUGH_VP');
  const s = structuredClone(state);
  if (a.item === 'swap') {
    const target = a.targetId;
    if (typeof target !== 'string' || target === playerId || !(target in s.hands) || s.hands[target].length === 0) return refuse('BAD_TARGET');
    const at = typeof a.cardId === 'number' ? s.hands[playerId].findIndex((c) => c.id === a.cardId) : -1;
    if (at === -1) return refuse('NO_SUCH_CARD');
    const takeAt = Math.floor(rng() * s.hands[target].length);
    const [mine] = s.hands[playerId].splice(at, 1);
    const [theirs] = s.hands[target].splice(takeAt, 1);
    s.hands[playerId].push(theirs);
    s.hands[target].push(mine);
    s.vp[playerId] -= price;
    note(s, playerId, 'shop', undefined, { item: 'swap', otherId: target });
    return { state: s };
  }
  s.vp[playerId] -= price;
  if (a.item === 'extraAction') s.ap++; else s.freePlays++;
  note(s, playerId, 'shop', undefined, { item: a.item });
  return { state: s };
}

// ---------- the trade table ----------

/** Puts the turn clock back as it was when the table opened and closes the table. */
function closeTrade(s: MainGameState, now: number) {
  if (!s.trade) return;
  s.turnEndsAt = now + s.trade.turnLeftMs;
  s.trade = null;
}

function openTrade(state: MainGameState, playerId: string, a: Extract<MainGameAction, { type: 'tradeOpen' }>, now: number): Result {
  const partner = a.partnerId;
  if (typeof partner !== 'string' || partner === playerId || !(partner in state.hands)) return { state, error: 'BAD_TARGET' };
  const s = structuredClone(state);
  s.trade = {
    initiator: playerId, partner, offers: { [playerId]: { cardIds: [], vp: 0 }, [partner]: { cardIds: [], vp: 0 } }, accepted: [],
    endsAt: now + TRADE_SECONDS * 1000, turnLeftMs: Math.max(0, state.turnEndsAt - now),
  };
  s.turnEndsAt = s.trade.endsAt;
  return { state: s };
}

/** Edit / accept / cancel on the open table, by either of its two players (not only the one whose turn it is). */
function applyTrade(state: MainGameState, playerId: string, action: MainGameAction, now: number): Result {
  const refuse = (error: MainGameError): Result => ({ state, error });
  const t = state.trade;
  if (!t) return refuse('NO_TRADE');
  if (playerId !== t.initiator && playerId !== t.partner) return refuse('NOT_IN_TRADE');
  const s = structuredClone(state);
  const trade = s.trade!;
  if (action.type === 'tradeCancel') { note(s, playerId, 'tradeCancel', undefined, { otherId: playerId === trade.initiator ? trade.partner : trade.initiator }); closeTrade(s, now); return { state: s }; }
  if (action.type === 'tradeOffer') {
    const ids = Array.isArray(action.cardIds) ? action.cardIds : [];
    const vp = action.vp;
    if (!ids.every((id) => typeof id === 'number' && s.hands[playerId].some((c) => c.id === id)) || new Set(ids).size !== ids.length) return refuse('NO_SUCH_CARD');
    if (typeof vp !== 'number' || !Number.isInteger(vp) || vp < 0 || vp > s.vp[playerId]) return refuse('NOT_ENOUGH_VP');
    trade.offers[playerId] = { cardIds: [...ids], vp };
    trade.accepted = []; // any change clears both accepts
    return { state: s };
  }
  // accept
  if (!trade.accepted.includes(playerId)) trade.accepted.push(playerId);
  if (trade.accepted.length < 2) return { state: s };
  const a = trade.initiator, b = trade.partner;
  const give = (who: string) => trade.offers[who];
  if (give(a).cardIds.length + give(b).cardIds.length === 0 && give(a).vp + give(b).vp === 0) return refuse('EMPTY_TRADE');
  const limit = s.rules.handLimit;
  if (s.hands[a].length - give(a).cardIds.length + give(b).cardIds.length > limit) return refuse('HAND_FULL');
  if (s.hands[b].length - give(b).cardIds.length + give(a).cardIds.length > limit) return refuse('PARTNER_HAND_FULL');
  const take = (who: string) => { const out: Card[] = []; for (const id of give(who).cardIds) { const at = s.hands[who].findIndex((c) => c.id === id); out.push(...s.hands[who].splice(at, 1)); } return out; };
  const fromA = take(a), fromB = take(b);
  s.hands[a].push(...fromB); s.hands[b].push(...fromA);
  s.vp[a] += give(b).vp - give(a).vp;
  s.vp[b] += give(a).vp - give(b).vp;
  s.ap--; // the completed trade costs the active player 1 action point
  note(s, a, 'trade', undefined, { otherId: b });
  closeTrade(s, now);
  return { state: s };
}

/** `applyAction` without the reason (the contract the mini-game engines use: the same state back means "not allowed"). */
export const reduce = (state: MainGameState, playerId: string, action: MainGameAction, now: number, rng?: Rng): MainGameState => applyAction(state, playerId, action, now, rng).state;

/**
 * The active player's turn ran out (`now` is at or past `turnEndsAt`): they draw a card if they still can (an action point, room in their hand, a card to draw) and the turn passes.
 * Called by the room's turn timer. Before the time is up nothing happens.
 */
export function expireTurn(state: MainGameState, now: number, rng: Rng = Math.random): MainGameState {
  const who = activePlayer(state);
  if (who === null || now < state.turnEndsAt) return state;
  const s = structuredClone(state);
  if (s.trade) { note(s, who, 'tradeCancel', undefined, { otherId: s.trade.partner }); closeTrade(s, now); return s; } // (a trade table left open runs out: it cancels, the turn carries on)
  if (s.ap >= 1 && s.hands[who].length < s.rules.handLimit && canDraw(s)) { s.hands[who].push(takeCard(s, rng)); s.ap--; }
  note(s, who, 'timeout');
  endTurn(s, now);
  return s;
}

/** The active player's turn is passed without anything happening (their phone is offline: the room does this so nobody waits for them). */
export function skipTurn(state: MainGameState, now: number): MainGameState {
  const who = activePlayer(state);
  if (who === null) return state;
  const s = structuredClone(state);
  note(s, who, 'pass');
  endTurn(s, now);
  return s;
}

/** The first turn really starts now (the opening sequence took the time between `createMainGame` and now): a fresh turn timer. */
export function restartTurnTimer(state: MainGameState, now: number): MainGameState {
  if (activePlayer(state) === null) return state;
  return { ...state, turnEndsAt: now + state.rules.turnSeconds * 1000 };
}

/** The mini-game is over: the next round starts, in the same turn order. Does nothing unless the round is complete. */
export function startNextRound(state: MainGameState, now: number): MainGameState {
  if (!state.roundComplete || state.winnerId !== null) return state;
  const s = structuredClone(state);
  s.round++;
  s.roundComplete = false;
  s.acted = [];
  startTurn(s, now);
  return s;
}

/** Adds victory points (what a mini-game paid out). */
export function addVp(state: MainGameState, awards: Record<string, number>): MainGameState {
  const s = structuredClone(state);
  for (const [id, points] of Object.entries(awards)) if (id in s.vp) s.vp[id] = Math.max(0, s.vp[id] + points);
  return s;
}

/**
 * A player left (the Leave button, a kick, or a connection that stayed away too long): their hand and their bowl go onto the discard pile, they leave the turn order, and if it was their turn the
 * next player's turn starts. If nobody is left who has not had a turn, the round is complete.
 */
export function removePlayer(state: MainGameState, playerId: string, now: number): MainGameState {
  if (!(playerId in state.hands) || state.winnerId !== null) return state; // (once the match is won nothing changes: the room handles who is still in the room)
  const s = structuredClone(state);
  if (s.trade && (s.trade.initiator === playerId || s.trade.partner === playerId)) closeTrade(s, now); // (a trade with someone who left is cancelled)
  const wasActive = activePlayer(s) === playerId;
  const stillActive = wasActive ? null : activePlayer(s);
  s.discard.push(...s.hands[playerId], ...s.bowls[playerId]);
  for (const table of [s.hands, s.bowls, s.recipes, s.vp] as Record<string, unknown>[]) delete table[playerId];
  s.order = s.order.filter((id) => id !== playerId);
  s.acted = s.acted.filter((id) => id !== playerId);
  note(s, playerId, 'left');
  if (s.roundComplete) return s;
  if (wasActive) startTurn(s, now);
  else if (stillActive !== null) s.activeIndex = s.order.indexOf(stillActive);
  if (!s.roundComplete && s.order.every((id) => s.acted.includes(id))) s.roundComplete = true;
  return s;
}

// ---------- what a player is sent ----------

/**
 * The view for ONE player. Their own hand and recipe are in it; everyone else's hand is only a count and their recipe is not there at all (everyone's recipe is revealed only once the match is won).
 * Copies everything, so it can be sent and kept without ever aliasing the state.
 */
export function viewFor(state: MainGameState, playerId: string): MainGameView {
  const players: MainGameView['players'] = {};
  for (const id of state.order) players[id] = { handCount: state.hands[id].length, bowl: state.bowls[id].map((c) => c.ingredient), vp: state.vp[id] };
  return {
    round: state.round,
    order: [...state.order],
    activeId: activePlayer(state),
    ap: state.ap,
    freePlays: state.freePlays,
    trade: tradeView(state, playerId),
    turnEndsAt: state.turnEndsAt,
    roundComplete: state.roundComplete,
    winnerId: state.winnerId,
    deckCount: state.deck.length,
    discard: state.discard.map((c) => c.ingredient),
    players,
    you: playerId in state.hands ? { hand: state.hands[playerId].map((c) => ({ ...c })), recipe: state.recipes[playerId] } : null,
    recipes: state.winnerId !== null ? { ...state.recipes } : null,
    log: state.log.map((e) => ({ ...e })),
  };
}

/** The trade table as one player may see it: the two players see the cards on both sides; everyone else only the VP. */
function tradeView(state: MainGameState, playerId: string): TradeView | null {
  const t = state.trade;
  if (!t) return null;
  const involved = playerId === t.initiator || playerId === t.partner;
  const ids = [t.initiator, t.partner];
  return {
    initiatorId: t.initiator, partnerId: t.partner, endsAt: t.endsAt, accepted: [...t.accepted],
    vp: Object.fromEntries(ids.map((id) => [id, t.offers[id].vp])),
    cards: involved ? Object.fromEntries(ids.map((id) => [id, t.offers[id].cardIds.map((cid) => ({ ...state.hands[id].find((c) => c.id === cid)! }))])) : null,
  };
}
