/**
 * The main game's advantages and trade table (engine only, no sockets):  npm run test:main-advantage -w @fgn/server
 */
import { ADVANTAGES, ADVANTAGE_WEIGHT, HAND_LIMIT, TEAM_ADVANTAGES, TRADE_SECONDS, TURN_SECONDS, pickAdvantage, type AdvantageId, type MainGameAction } from '@fgn/shared';
import { activePlayer, applyAction, createMainGame, expireTurn, feasibleAdvantages, grantAdvantage, mulberry32, removePlayer, setPending, skipPending, skipTurn, startNextRound, viewFor, type MainGameState } from '../src/mainGame/engine';

let failures = 0;
const check = (name: string, ok: boolean) => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`); };
const NOW = 1_000_000;
const ids = (n: number) => Array.from({ length: n }, (_, i) => `p${i + 1}`);
const act = (s: MainGameState, who: string, a: MainGameAction, now = NOW, seed = 1) => applyAction(s, who, a, now, mulberry32(seed));
const edit = (s: MainGameState, f: (c: MainGameState) => void) => { const c = structuredClone(s); f(c); return c; };
const cardsOf = (s: MainGameState, who: string) => s.hands[who].map((c) => c.id);

const base = createMainGame(ids(3), NOW, mulberry32(7));
const A = activePlayer(base)!;
const [B, C] = base.order.filter((id) => id !== A);
const give = (s: MainGameState, adv: AdvantageId, who = A) => grantAdvantage(s, [who], adv);
const use = (s: MainGameState, a: Omit<Extract<MainGameAction, { type: 'useAdvantage' }>, 'type'>, who = A, seed = 1) => act(s, who, { type: 'useAdvantage', ...a }, NOW, seed);
const fill = (s: MainGameState, who = A) => edit(s, (x) => { while (x.hands[who].length < HAND_LIMIT) x.hands[who].push(x.deck.pop()!); });

// ---------- the pick ----------
{
  check('there are seven advantages and a team game only gets the stored ones (extra draw, extra discard, trade)', ADVANTAGES.length === 7 && TEAM_ADVANTAGES.join() === 'extraDraw,extraDiscard,trade');
  const rng = mulberry32(5);
  const counts: Record<string, number> = {};
  for (let i = 0; i < 6000; i++) { const k = pickAdvantage(rng, false); counts[k] = (counts[k] ?? 0) + 1; }
  check('every advantage comes up, and stealing a played ingredient is the rare one', ADVANTAGES.every((k) => counts[k] > 0) && ADVANTAGES.filter((k) => k !== 'stealIngredient').every((k) => counts.stealIngredient < counts[k] * 0.6) && ADVANTAGE_WEIGHT.stealIngredient < ADVANTAGE_WEIGHT.extraDraw);
  const team: Record<string, number> = {};
  for (let i = 0; i < 500; i++) { const k = pickAdvantage(rng, true); team[k] = (team[k] ?? 0) + 1; }
  check('after a team game only a stored advantage is picked', Object.keys(team).sort().join() === 'extraDiscard,extraDraw,trade');
}

// ---------- stored advantages: an extra draw or discard is added to the pool and spent automatically ----------
{
  const draws = grantAdvantage(base, [A], 'extraDraw');
  check('an extra draw goes into the pool at once (and only the winner\'s), an extra discard too', draws.bonus[A].draws === 1 && draws.bonus[B].draws === 0 && grantAdvantage(base, [A, B], 'extraDiscard').bonus[B].discards === 1 && base.bonus[A].draws === 0);
  check('a stored advantage is never "used" by hand: the action is refused', use(draws, { advantage: 'extraDraw' }).error === 'NO_ADVANTAGE');
  const d1 = act(draws, A, { type: 'draw' }).state;
  check('the turn\'s own draw is used first and the pool is untouched', d1.turn.drew && d1.bonus[A].draws === 1);
  const d2 = act(d1, A, { type: 'draw' });
  check('a second draw in the same turn spends the extra draw automatically', !d2.error && d2.state.hands[A].length === base.hands[A].length + 2 && d2.state.bonus[A].draws === 0);
  check('...and a third is refused: it is consumed only when used', act(d2.state, A, { type: 'draw' }).error === 'ALREADY_DONE');
  check('an extra draw not used this turn is kept for later turns', (() => { const x = act(draws, A, { type: 'endTurn' }).state; return x.bonus[A].draws === 1; })());
  check('an extra draw still obeys the hand limit and an empty deck', act(fill(d1), A, { type: 'draw' }).error === 'HAND_FULL' && act(edit(d1, (x) => { x.deck = []; x.discard = []; }), A, { type: 'draw' }).error === 'NOTHING_TO_DRAW' && act(fill(d1), A, { type: 'draw' }).state.bonus[A].draws === 1);
  const discs = grantAdvantage(base, [A], 'extraDiscard');
  const x1 = act(discs, A, { type: 'discard', cardId: cardsOf(discs, A)[0] }).state;
  check('the turn\'s own discard is used first', x1.turn.discarded && x1.bonus[A].discards === 1);
  const x2 = act(x1, A, { type: 'discard', cardId: cardsOf(x1, A)[0] });
  check('a second discard in the same turn spends the extra discard, a third is refused', !x2.error && x2.state.discard.length === 2 && x2.state.bonus[A].discards === 0 && act(x2.state, A, { type: 'discard', cardId: cardsOf(x2.state, A)[0] }).error === 'ALREADY_DONE');
  check('with no extra discard a second discard is refused as before', act(x1, A, { type: 'discard', cardId: 1 }).error !== undefined && act(act(base, A, { type: 'discard', cardId: cardsOf(base, A)[0] }).state, A, { type: 'discard', cardId: cardsOf(base, A)[1] }).error === 'ALREADY_DONE');
  check('the pool is public only as a count, the owner sees which', viewFor(draws, B).players[A].advantages === 1 && viewFor(draws, A).you!.bonus.draws === 1 && viewFor(discs, A).you!.bonus.discards === 1 && !JSON.stringify(viewFor(draws, B).you).includes('"draws":1'));
  check('a player leaving takes their pool with them', !(A in removePlayer(draws, A, NOW).bonus));
}

// ---------- instant advantages: the winner performs them before the turns start ----------
const roundOver = (s: MainGameState) => edit(s, (x) => { x.roundComplete = true; x.acted = [...x.order]; });
const pend = (s: MainGameState, adv: AdvantageId, who = A) => setPending(roundOver(s), who, adv);
{
  check('only an instant advantage can be pending (a stored one is ignored)', setPending(base, A, 'extraDraw') === base && setPending(base, 'ghost', 'stealChosen') === base && pend(base, 'stealChosen').pending!.playerId === A);
  const bowled = edit(pend(base, 'stealIngredient'), (s) => { s.bowls[B] = [{ id: 800, ingredient: 'flour' }, { id: 801, ingredient: 'egg' }]; });
  const si = use(bowled, { advantage: 'stealIngredient', targetId: B, ingredient: 'egg' });
  const last = si.state.log[si.state.log.length - 1];
  check('steal an ingredient: it leaves their bowl, goes to your hand, the log shows it, and it is no longer pending', !si.error && si.state.bowls[B].map((c) => c.ingredient).join() === 'flour' && si.state.hands[A].some((c) => c.id === 801) && si.state.pending === null
    && last.advantage === 'stealIngredient' && last.ingredient === 'egg' && last.otherId === B);
  check('...refused for yourself, an unknown player or an ingredient not in their bowl, and it stays pending', use(bowled, { advantage: 'stealIngredient', targetId: A, ingredient: 'egg' }).error === 'BAD_TARGET' && use(bowled, { advantage: 'stealIngredient', targetId: 'x', ingredient: 'egg' }).error === 'BAD_TARGET'
    && use(bowled, { advantage: 'stealIngredient', targetId: B, ingredient: 'milk' }).error === 'NO_SUCH_CARD' && use(bowled, { advantage: 'stealIngredient', targetId: B, ingredient: 'milk' }).state === bowled);
  check('the hand limit is waived for it (you may end up one over)', use(fill(bowled), { advantage: 'stealIngredient', targetId: B, ingredient: 'egg' }).state.hands[A].length === HAND_LIMIT + 1);

  const sc = pend(base, 'stealChosen');
  const s1 = use(sc, { advantage: 'stealChosen', targetId: B });
  const l1 = s1.state.log[s1.state.log.length - 1];
  check('steal from a player: a random card from their hand moves to yours, the log does not say which', !s1.error && s1.state.hands[A].length === base.hands[A].length + 1 && s1.state.hands[B].length === base.hands[B].length - 1 && l1.ingredient === undefined && l1.otherId === B && s1.state.pending === null);
  check('...the card taken is random', (() => { const got = new Set<number>(); for (let seed = 1; seed < 40; seed++) { const x = use(sc, { advantage: 'stealChosen', targetId: B }, A, seed); got.add(cardsOf(x.state, A).find((id) => !cardsOf(sc, A).includes(id))!); } return got.size > 1; })());
  check('...refused for yourself, an unknown player or an empty hand', use(sc, { advantage: 'stealChosen', targetId: A }).error === 'BAD_TARGET' && use(sc, { advantage: 'stealChosen', targetId: 'x' }).error === 'BAD_TARGET' && use(edit(sc, (s) => { s.hands[B] = []; }), { advantage: 'stealChosen', targetId: B }).error === 'BAD_TARGET');
  const sr = pend(base, 'stealRandom');
  const seen = new Set<string>();
  for (let seed = 1; seed < 40; seed++) { const x = use(sr, { advantage: 'stealRandom' }, A, seed); if (!x.error) seen.add(x.state.log[x.state.log.length - 1].otherId!); }
  check('steal from anyone: a random other player (never yourself) who has cards', seen.size === 2 && !seen.has(A) && use(sr, { advantage: 'stealRandom' }).state.hands[A].length === base.hands[A].length + 1);
  check('...and it never picks a player with no cards, and is refused if nobody has any', (() => {
    const onlyC = edit(sr, (s) => { s.hands[B] = []; });
    for (let seed = 1; seed < 20; seed++) if (use(onlyC, { advantage: 'stealRandom' }, A, seed).state.log.at(-1)?.otherId === B) return false;
    return use(edit(sr, (s) => { s.hands[B] = []; s.hands[C] = []; }), { advantage: 'stealRandom' }).error === 'BAD_TARGET';
  })());
  const fd = edit(pend(base, 'fromDiscard'), (s) => { s.discard = [{ id: 900, ingredient: 'milk' }, { id: 901, ingredient: 'egg' }, { id: 902, ingredient: 'milk' }]; });
  const f1 = use(fd, { advantage: 'fromDiscard', ingredient: 'milk' });
  check('take from the discard pile: the ingredient you name (the newest copy) goes to your hand', !f1.error && f1.state.hands[A].some((c) => c.id === 902) && f1.state.discard.map((c) => c.id).join() === '900,901' && f1.state.pending === null);
  check('...refused if it is not in the pile', use(fd, { advantage: 'fromDiscard', ingredient: 'rice' }).error === 'NO_SUCH_CARD');
  check('only the winner can perform it, and only the advantage that is pending', use(sc, { advantage: 'stealChosen', targetId: A }, B).error === 'NO_ADVANTAGE' && use(sc, { advantage: 'fromDiscard', ingredient: 'milk' }).error === 'NO_ADVANTAGE' && use(base, { advantage: 'stealChosen', targetId: B }).error === 'NO_ADVANTAGE' && use(sc, { advantage: 'gold' as AdvantageId }).error === 'BAD_ACTION');
  check('nobody can take a turn action while it is pending (the round is complete)', act(sc, A, { type: 'draw' }).error === 'ROUND_COMPLETE');
  check('the pending advantage is public (who and what), and skipping or leaving clears it', viewFor(sc, B).pending!.playerId === A && viewFor(sc, B).pending!.advantage === 'stealChosen' && skipPending(sc).pending === null && removePlayer(sc, A, NOW).pending === null);
  check('which advantages are possible depends on the table: nothing to steal means those are not offered', (() => {
    const empty = edit(base, (s) => { s.hands[B] = []; s.hands[C] = []; s.discard = []; });
    return feasibleAdvantages(empty, A).join() === 'extraDraw,extraDiscard,trade' && feasibleAdvantages(base, A).includes('stealChosen') && !feasibleAdvantages(base, A).includes('stealIngredient') && !feasibleAdvantages(base, A).includes('fromDiscard');
  })());
}

// ---------- the next round starts with the winner ----------
{
  const four = createMainGame(ids(4), NOW, mulberry32(3));
  const [p0, p1, p2, p3] = four.order;
  const over = roundOver(four);
  const r = startNextRound(over, NOW + 5, p2);
  check('the winner plays first and the order carries on round from there, ending with the player before them', r.order.join() === [p2, p3, p0, p1].join() && activePlayer(r) === p2 && r.round === 2);
  check('the seating (what the table picture uses) does not change', r.seating.join() === four.seating.join() && viewFor(r, p0).order.join() === four.order.join());
  const after = (() => { let x = r; const seq: string[] = []; for (let i = 0; i < 4; i++) { seq.push(activePlayer(x)!); x = act(x, activePlayer(x)!, { type: 'endTurn' }).state; } return seq; })();
  check('the turns then go winner, next, ..., previous', after.join() === [p2, p3, p0, p1].join());
  check('the first player winning again, or no winner given, changes nothing', startNextRound(over, NOW, p0).order.join() === four.order.join() && startNextRound(over, NOW).order.join() === four.order.join());
  check('a winner who is not in the match is ignored', startNextRound(over, NOW, 'ghost').order.join() === four.order.join());
  check('starting the round clears a pending advantage', startNextRound(pend(four, 'stealChosen', p2), NOW, p2).pending === null);
}

// ---------- the trade table ----------
const rich = grantAdvantage(base, [A], 'trade'); // (A won a trade advantage: without one there is no trade)
const open = (s: MainGameState, partner = B, now = NOW) => act(s, A, { type: 'tradeOpen', partnerId: partner }, now);
{
  const o = open(rich);
  check('without a trade advantage no table can be opened', open(base).error === 'NO_ADVANTAGE' && open(base).state === base && grantAdvantage(base, [A], 'trade').bonus[A].trades === 1 && grantAdvantage(base, [A, B], 'trade').bonus[B].trades === 1);
  check('opening a trade: the table is open and the clock becomes the table\'s deadline', !o.error && o.state.trade !== null && o.state.turnEndsAt === NOW + TRADE_SECONDS * 1000);
  check('opening needs a real other player and the active player; it costs nothing and can be done after drawing', act(rich, A, { type: 'tradeOpen', partnerId: A }).error === 'BAD_TARGET' && act(rich, A, { type: 'tradeOpen', partnerId: 'x' }).error === 'BAD_TARGET'
    && act(rich, B, { type: 'tradeOpen', partnerId: A }).error === 'NOT_YOUR_TURN' && !open(act(rich, A, { type: 'draw' }).state).error);
  const t = o.state;
  check('with a table open, draw / discard / end turn / a second table are refused', (['draw', 'endTurn'] as const).every((type) => act(t, A, { type }).error === 'TRADE_OPEN')
    && act(t, A, { type: 'discard', cardId: cardsOf(t, A)[0] }).error === 'TRADE_OPEN' && act(t, A, { type: 'tradeOpen', partnerId: C }).error === 'TRADE_OPEN');
  check('a third player cannot touch the table; with no table the actions say so', act(t, C, { type: 'tradeAccept' }).error === 'NOT_IN_TRADE' && act(t, C, { type: 'tradeOffer', cardIds: [] }).error === 'NOT_IN_TRADE' && act(rich, A, { type: 'tradeAccept' }).error === 'NO_TRADE');

  const a1 = cardsOf(t, A)[0], b1 = cardsOf(t, B)[0];
  const offered = act(act(t, A, { type: 'tradeOffer', cardIds: [a1] }).state, B, { type: 'tradeOffer', cardIds: [b1] });
  check('each player edits only their own side', !offered.error && offered.state.trade!.offers[A].cardIds.join() === String(a1) && offered.state.trade!.offers[B].cardIds.join() === String(b1));
  check('offering a card you do not hold or the same card twice is refused', act(t, A, { type: 'tradeOffer', cardIds: [b1] }).error === 'NO_SUCH_CARD' && act(t, A, { type: 'tradeOffer', cardIds: [a1, a1] }).error === 'NO_SUCH_CARD');
  const acc1 = act(offered.state, A, { type: 'tradeAccept' });
  check('one accept does nothing yet', !acc1.error && acc1.state.trade!.accepted.join() === A);
  check('any change clears both accepts', act(acc1.state, B, { type: 'tradeOffer', cardIds: [] }).state.trade!.accepted.length === 0);
  const done = act(act(offered.state, A, { type: 'tradeAccept' }).state, B, { type: 'tradeAccept' });
  const ds = done.state;
  check('both accept: the cards move, the table closes, the trade advantage is used up and nothing else is', !done.error && ds.trade === null && ds.bonus[A].trades === 0 && !ds.turn.drew && !ds.turn.played && !ds.turn.discarded
    && ds.hands[A].some((c) => c.id === b1) && !ds.hands[A].some((c) => c.id === a1) && ds.hands[B].some((c) => c.id === a1) && !ds.hands[B].some((c) => c.id === b1));
  check('a completed trade keeps the card counts and restores the turn clock; it never wins the game', ds.hands[A].length === base.hands[A].length && ds.hands[B].length === base.hands[B].length && ds.turnEndsAt === NOW + TURN_SECONDS * 1000 && ds.winnerId === null);

  const c1 = act(offered.state, B, { type: 'tradeCancel' });
  check('either player can cancel: nothing moves, the trade advantage is kept and the clock is back', c1.state.trade === null && c1.state.bonus[A].trades === 1 && cardsOf(c1.state, A).join() === cardsOf(base, A).join() && c1.state.turnEndsAt === NOW + TURN_SECONDS * 1000);
  check('the active player can carry on after a cancelled trade', !act(c1.state, A, { type: 'draw' }).error);
  check('both accepting an empty table is refused', act(act(t, A, { type: 'tradeAccept' }).state, B, { type: 'tradeAccept' }).error === 'EMPTY_TRADE');

  const full = edit(offered.state, (s) => { s.hands[A] = Array.from({ length: HAND_LIMIT }, (_, i) => ({ id: 500 + i, ingredient: 'flour' as const })); s.trade!.offers[A] = { cardIds: [500] }; s.trade!.offers[B] = { cardIds: [b1, cardsOf(s, B)[1]] }; });
  const lim = act(act(full, A, { type: 'tradeAccept' }).state, B, { type: 'tradeAccept' });
  check('a trade that would push your hand over the limit is refused and the table stays open', lim.error === 'HAND_FULL' && lim.state.trade !== null);
  const fullB = edit(offered.state, (s) => { s.hands[B] = Array.from({ length: HAND_LIMIT }, (_, i) => ({ id: 600 + i, ingredient: 'egg' as const })); s.trade!.offers[B] = { cardIds: [600] }; s.hands[A] = [...s.hands[A], { id: 700, ingredient: 'milk' }]; s.trade!.offers[A] = { cardIds: [a1, 700] }; });
  check('...and it names the other player when theirs would', act(act(fullB, A, { type: 'tradeAccept' }).state, B, { type: 'tradeAccept' }).error === 'PARTNER_HAND_FULL');

  check('the table cancels itself when its time is up and the turn carries on with the time it had', (() => {
    const late = NOW + TRADE_SECONDS * 1000;
    const x = expireTurn(offered.state, late, mulberry32(1));
    return x.trade === null && activePlayer(x) === A && x.turnEndsAt === late + TURN_SECONDS * 1000 && x.hands[A].length === base.hands[A].length;
  })());
  check('before its time the table stays', expireTurn(offered.state, NOW + 1000).trade !== null);
  check('a table opened late in the turn gives back only the time that was left', act(open(rich, B, NOW + 50_000).state, A, { type: 'tradeCancel' }, NOW + 60_000).state.turnEndsAt === NOW + 60_000 + 10_000);

  check('the partner leaving cancels the table; the active player keeps their turn', (() => { const x = removePlayer(offered.state, B, NOW + 5000); return x.trade === null && activePlayer(x) === A && !(B in x.hands); })());
  check('the active player leaving closes the table and passes the turn', (() => { const x = removePlayer(offered.state, A, NOW + 5000); return x.trade === null && activePlayer(x) !== A; })());
  check('a third player leaving leaves the table alone', removePlayer(offered.state, C, NOW).trade !== null);
  check('skipping the turn (offline) clears the table', skipTurn(offered.state, NOW).trade === null);

  const vA = viewFor(offered.state, A), vB = viewFor(offered.state, B), vC = viewFor(offered.state, C);
  check('both traders see the cards on both sides', vA.trade!.cards![A].length === 1 && vA.trade!.cards![B][0].id === b1 && vB.trade!.cards![A][0].id === a1);
  check('everyone else sees no cards, only that the two are trading', vC.trade!.cards === null && vC.trade!.initiatorId === A && vC.trade!.partnerId === B);
  check('the view carries what the active player has done this turn', viewFor(act(base, A, { type: 'draw' }).state, B).turn.drew === true);
  check('nothing above mutated the original state', base.trade === null && base.bonus[A].draws === 0 && base.pending === null);
}

console.log(failures === 0 ? '\nAll advantage and trade checks passed.' : `\n${failures} check(s) FAILED.`);
process.exit(failures === 0 ? 0 : 1);
