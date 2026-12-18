/**
 * Balance simulator for the main game:  npm run sim:main -w @fgn/server -- [--matches 300] [--players 2,3,4,5,6,7,8] [--variant discard|trade] [--seed 1] [--max-rounds 400]
 *   rules to try (defaults are the real ones in packages/shared/src/mainGame): [--ap 2] [--hand-limit 6] [--start-hand 3] [--extra-copies 2]  and a bot habit: [--hold N] (the bot only draws while its hand is smaller than N)
 *
 * Plays whole matches with simple bots through the real engine and prints how long they take, so the numbers (copies per ingredient, action points, start hand, hand limit) can be tuned with data
 * before any screen exists. The bots only know their own recipe and hand, like real players.
 *
 *   discard  (default) draws until it holds a needed ingredient, plays needed ingredients at once, and when its hand is full gets rid of a useless card by DISCARDING it (it can be drawn again later).
 *            (Decoys cannot be played any more, so discarding is the only way to get rid of a card.)
 *   trade    the discard bot plus an OPTIMISTIC stand-in for trading: on its turn, for one action point, it swaps a useless card for a card another player holds that it needs, if that player has a card
 *            they do not need that it can give (it peeks at everyone's hand, which a real player cannot: so this is faster than real play will be, a lower bound on how long matches take)
 *
 * What it cannot show: real people (talking, bluffing, mistakes, the shop, the VP from mini-games). Read the numbers as "how long does the card flow alone take".
 */
import { MAX_PLAYERS, defaultRules, getRecipe, type IngredientId, type MainGameRules } from '@fgn/shared';
import { activePlayer, applyAction, canDraw, createMainGame, matchedCount, mulberry32, startNextRound, type MainGameState, type Rng } from '../src/mainGame/engine';

const arg = (name: string, fallback: string) => { const i = process.argv.indexOf(`--${name}`); return i > -1 ? process.argv[i + 1] : fallback; };
const MATCHES = Number(arg('matches', '300'));
const PLAYERS = arg('players', '2,3,4,5,6,7,8').split(',').map(Number);
const VARIANT = arg('variant', 'discard') as 'discard' | 'trade';
const D = defaultRules();
const RULES: Partial<MainGameRules> = { actionPoints: Number(arg('ap', String(D.actionPoints))), handLimit: Number(arg('hand-limit', String(D.handLimit))), startHand: Number(arg('start-hand', String(D.startHand))), extraCopies: Number(arg('extra-copies', String(D.extraCopies))) };
const HOLD = Number(arg('hold', String(RULES.handLimit)));
const SEED = Number(arg('seed', '1'));
const MAX_ROUNDS = Number(arg('max-rounds', '400'));
const NOW = 1_000_000;

const needed = (s: MainGameState, id: string): Set<IngredientId> => {
  const have = new Set(s.bowls[id].map((c) => c.ingredient));
  return new Set(getRecipe(s.recipes[id]).ingredients.filter((i) => !have.has(i)));
};

/** The optimistic trade stand-in: swap a useless card of mine for a card I need that its holder does not need. Costs 1 action point. */
function tryTrade(s: MainGameState, me: string): MainGameState | null {
  if (s.ap < 1) return null;
  const mine = needed(s, me);
  const useless = s.hands[me].findIndex((c) => !mine.has(c.ingredient) || s.hands[me].filter((x) => x.ingredient === c.ingredient).length > 1);
  if (useless === -1) return null;
  for (const other of s.order) {
    if (other === me) continue;
    const theirs = needed(s, other);
    const want = s.hands[other].findIndex((c) => mine.has(c.ingredient) && !theirs.has(c.ingredient));
    if (want === -1) continue;
    const c = structuredClone(s);
    [c.hands[me][useless], c.hands[other][want]] = [c.hands[other][want], c.hands[me][useless]];
    c.ap--;
    return c;
  }
  return null;
}

/** One bot turn: spend the action points, then end the turn. */
function botTurn(state: MainGameState, me: string, rng: Rng): MainGameState {
  let s = state;
  let guard = 0;
  while (activePlayer(s) === me && s.ap > 0 && guard++ < 50) {
    const need = needed(s, me);
    const hand = s.hands[me];
    const useful = hand.find((c) => need.has(c.ingredient));
    let r;
    if (useful) r = applyAction(s, me, { type: 'play', cardId: useful.id }, NOW, rng);
    else if (VARIANT === 'trade' && (r = tryTrade(s, me))) { s = r as unknown as MainGameState; continue; }
    else if (hand.length < HOLD && hand.length < s.rules.handLimit && canDraw(s)) r = applyAction(s, me, { type: 'draw' }, NOW, rng);
    else if (hand.length > 0) {
      // get rid of a useless card: one we do not need, or a spare copy of one we already hold
      const useless = hand.find((c) => !need.has(c.ingredient)) ?? hand[0];
      r = applyAction(s, me, { type: 'discard', cardId: useless.id }, NOW, rng);
    } else break;
    if (r.error) break;
    s = r.state;
  }
  if (s.winnerId !== null) return s;
  return applyAction(s, me, { type: 'endTurn' }, NOW, rng).state;
}

interface Outcome { rounds: number; turns: number; reshuffles: number; winnerSeat: number; stalled: boolean; others: number; deckLeft: number }

function playMatch(n: number, seed: number): Outcome {
  const rng = mulberry32(seed);
  let s = createMainGame(Array.from({ length: n }, (_, i) => `p${i + 1}`), NOW, rng, RULES);
  let turns = 0;
  while (s.winnerId === null && s.round <= MAX_ROUNDS) {
    const me = activePlayer(s);
    if (me === null) { s = startNextRound(s, NOW); continue; }
    s = botTurn(s, me, rng);
    turns++;
  }
  const won = s.winnerId !== null;
  const others = won ? s.order.filter((id) => id !== s.winnerId).reduce((sum, id) => sum + matchedCount(s, id), 0) / Math.max(1, n - 1) : 0;
  return { rounds: s.round, turns, reshuffles: s.reshuffles, winnerSeat: won ? s.order.indexOf(s.winnerId!) : -1, stalled: !won, others, deckLeft: s.deck.length + s.discard.length };
}

const pct = (xs: number[], p: number) => { const a = [...xs].sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.floor(a.length * p))]; };
console.log(`variant=${VARIANT}  action points/turn=${RULES.actionPoints}  hand limit=${RULES.handLimit}  start hand=${RULES.startHand}  extra copies=${RULES.extraCopies}  bot holds up to ${HOLD}  matches per size=${MATCHES}  (round cap ${MAX_ROUNDS})`);
console.log('players | rounds: median  p90  max | turns each (median) | reshuffled in | stalled | avg matched by losers | first-seat wins');
for (const n of PLAYERS) {
  if (n < 2 || n > MAX_PLAYERS) continue;
  const results = Array.from({ length: MATCHES }, (_, i) => playMatch(n, SEED * 100_000 + n * 1000 + i));
  const done = results.filter((r) => !r.stalled);
  const rounds = done.map((r) => r.rounds);
  const share = (f: (r: Outcome) => boolean) => `${Math.round((100 * results.filter(f).length) / results.length)}%`;
  console.log([
    String(n).padStart(7),
    `${String(pct(rounds, 0.5)).padStart(14)} ${String(pct(rounds, 0.9)).padStart(4)} ${String(Math.max(...rounds)).padStart(4)}`,
    String(Math.round(pct(done.map((r) => r.turns / n), 0.5))).padStart(20),
    share((r) => r.reshuffles > 0).padStart(13),
    share((r) => r.stalled).padStart(7),
    (done.reduce((a, r) => a + r.others, 0) / Math.max(1, done.length)).toFixed(1).padStart(21) + ` / 5`,
    share((r) => r.winnerSeat === 0).padStart(15) + `  (even would be ${Math.round(100 / n)}%)`,
  ].join(' | '));
}
