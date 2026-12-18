/**
 * The main game's shop and trade table (engine only, no sockets):  npm run test:main-shop -w @fgn/server
 */
import { HAND_LIMIT, SHOP_PRICES, TRADE_SECONDS, TURN_SECONDS, type MainGameAction } from '@fgn/shared';
import { activePlayer, applyAction, createMainGame, expireTurn, mulberry32, removePlayer, skipTurn, viewFor, type MainGameState } from '../src/mainGame/engine';

let failures = 0;
const check = (name: string, ok: boolean) => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`); };
const NOW = 1_000_000;
const ids = (n: number) => Array.from({ length: n }, (_, i) => `p${i + 1}`);
const act = (s: MainGameState, who: string, a: MainGameAction, now = NOW) => applyAction(s, who, a, now, mulberry32(1));
const edit = (s: MainGameState, f: (c: MainGameState) => void) => { const c = structuredClone(s); f(c); return c; };
const cardsOf = (s: MainGameState, who: string) => s.hands[who].map((c) => c.id);

const base = createMainGame(ids(3), NOW, mulberry32(7));
const A = activePlayer(base)!;
const [B, C] = base.order.filter((id) => id !== A);
const rich = edit(base, (s) => { s.vp[A] = 10; s.vp[B] = 5; s.vp[C] = 5; });

// ---------- shop ----------
{
  const r = act(rich, A, { type: 'shop', item: 'extraAction' });
  check('+1 action: costs its price and adds an action point', !r.error && r.state.vp[A] === 10 - SHOP_PRICES.extraAction && r.state.ap === base.ap + 1);
  check('buying with too little VP is refused and changes nothing', act(base, A, { type: 'shop', item: 'extraAction' }).error === 'NOT_ENOUGH_VP');
  check('only the active player can shop', act(rich, B, { type: 'shop', item: 'extraAction' }).error === 'NOT_YOUR_TURN');
  check('shopping costs no action point and works with none left', (() => { const z = edit(rich, (s) => { s.ap = 0; }); const r2 = act(z, A, { type: 'shop', item: 'extraAction' }); return !r2.error && r2.state.ap === 1; })());
  check('an unknown item is refused', act(rich, A, { type: 'shop', item: 'gold' as never }).error === 'BAD_ACTION');

  // extra card play: a play that costs no action point, even with none left
  const bought = act(rich, A, { type: 'shop', item: 'extraPlay' });
  check('extra play: costs its price and gives one free play', !bought.error && bought.state.freePlays === 1 && bought.state.vp[A] === 10 - SHOP_PRICES.extraPlay);
  const ing = base.recipes[A] ? ['flour'] : [];
  void ing;
  const need = (s: MainGameState) => { const r0 = s.recipes[A]; return r0; };
  void need;
  const withHand = (s: MainGameState, ap: number, free: number) => edit(s, (x) => {
    x.recipes[A] = 'margherita-pizza'; x.bowls[A] = []; x.ap = ap; x.freePlays = free;
    x.hands[A] = [{ id: 9001, ingredient: 'tomato' }, { id: 9002, ingredient: 'flour' }];
  });
  // (margherita-pizza must need tomato for these checks)
  const p = act(withHand(bought.state, 0, 1), A, { type: 'play', cardId: 9001 });
  check('a free play works with 0 action points and uses up the free play, not an action point', !p.error && p.state.freePlays === 0 && p.state.ap === 0);
  check('without a free play, 0 action points means no play', act(withHand(bought.state, 0, 0), A, { type: 'play', cardId: 9001 }).error === 'NO_ACTION_POINTS');
  const p3 = act(withHand(bought.state, 2, 1), A, { type: 'play', cardId: 9001 });
  check('with both, the free play is used first and the action points stay', !p3.error && p3.state.ap === 2 && p3.state.freePlays === 0);
  check('a free play unused at the end of the turn is lost', act(bought.state, A, { type: 'endTurn' }).state.freePlays === 0);

  // swap
  const sw = edit(rich, (s) => { s.hands[A] = [{ id: 1, ingredient: 'flour' }, { id: 2, ingredient: 'egg' }]; s.hands[B] = [{ id: 3, ingredient: 'milk' }]; });
  const s1 = act(sw, A, { type: 'shop', item: 'swap', targetId: B, cardId: 1 });
  check('swap: I give the card I named and get the other player\'s (only) card, they get mine', !s1.error && cardsOf(s1.state, A).sort().join() === '2,3' && cardsOf(s1.state, B).join() === '1' && s1.state.vp[A] === 10 - SHOP_PRICES.swap);
  check('swap: the card taken is random', (() => {
    const big = edit(sw, (s) => { s.hands[B] = [1, 2, 3, 4, 5, 6].map((n) => ({ id: 100 + n, ingredient: 'milk' as const })); });
    const got = new Set<number>();
    for (let seed = 1; seed < 30; seed++) { const r2 = applyAction(big, A, { type: 'shop', item: 'swap', targetId: B, cardId: 1 }, NOW, mulberry32(seed)); got.add(cardsOf(r2.state, A).find((id) => id >= 100)!); }
    return got.size > 2;
  })());
  check('swap: refused for yourself, an unknown player, an empty hand, or a card you do not hold', (() => {
    const empty = edit(sw, (s) => { s.hands[B] = []; });
    const errs = [act(sw, A, { type: 'shop', item: 'swap', targetId: A, cardId: 1 }).error, act(sw, A, { type: 'shop', item: 'swap', targetId: 'nobody', cardId: 1 }).error,
      act(empty, A, { type: 'shop', item: 'swap', targetId: B, cardId: 1 }).error, act(sw, A, { type: 'shop', item: 'swap', targetId: B, cardId: 777 }).error];
    return errs.join() === 'BAD_TARGET,BAD_TARGET,BAD_TARGET,NO_SUCH_CARD';
  })());
  check('swap changes nobody\'s hand size, keeps VP honest and the log does not say which cards moved', (() => {
    const e = s1.state.log[s1.state.log.length - 1];
    return s1.state.hands[A].length === 2 && s1.state.hands[B].length === 1 && e.kind === 'shop' && e.item === 'swap' && e.otherId === B && e.ingredient === undefined;
  })());
}

// ---------- the trade table ----------
const open = (s: MainGameState, partner = B, now = NOW) => act(s, A, { type: 'tradeOpen', partnerId: partner }, now);
{
  const o = open(rich);
  check('opening a trade: the table is open, the clock becomes the table\'s deadline, no action point is spent yet', !o.error && o.state.trade !== null && o.state.turnEndsAt === NOW + TRADE_SECONDS * 1000 && o.state.ap === base.ap);
  check('opening needs an action point, a real other player, and the active player', act(edit(rich, (s) => { s.ap = 0; }), A, { type: 'tradeOpen', partnerId: B }).error === 'NO_ACTION_POINTS'
    && act(rich, A, { type: 'tradeOpen', partnerId: A }).error === 'BAD_TARGET' && act(rich, A, { type: 'tradeOpen', partnerId: 'x' }).error === 'BAD_TARGET'
    && act(rich, B, { type: 'tradeOpen', partnerId: A }).error === 'NOT_YOUR_TURN');
  const t = o.state;
  check('with a table open, draw / discard / shop / end turn / a second table are refused', (['draw', 'endTurn'] as const).every((type) => act(t, A, { type }).error === 'TRADE_OPEN')
    && act(t, A, { type: 'discard', cardId: cardsOf(t, A)[0] }).error === 'TRADE_OPEN' && act(t, A, { type: 'shop', item: 'extraAction' }).error === 'TRADE_OPEN' && act(t, A, { type: 'tradeOpen', partnerId: C }).error === 'TRADE_OPEN');
  check('a third player cannot touch the table; with no table the actions say so', act(t, C, { type: 'tradeAccept' }).error === 'NOT_IN_TRADE' && act(t, C, { type: 'tradeOffer', cardIds: [], vp: 0 }).error === 'NOT_IN_TRADE' && act(rich, A, { type: 'tradeAccept' }).error === 'NO_TRADE');

  const a1 = cardsOf(t, A)[0], b1 = cardsOf(t, B)[0];
  const offered = act(act(t, A, { type: 'tradeOffer', cardIds: [a1], vp: 2 }).state, B, { type: 'tradeOffer', cardIds: [b1], vp: 1 });
  check('each player edits only their own side', !offered.error && offered.state.trade!.offers[A].cardIds.join() === String(a1) && offered.state.trade!.offers[B].cardIds.join() === String(b1) && offered.state.trade!.offers[A].vp === 2 && offered.state.trade!.offers[B].vp === 1);
  check('offering a card you do not hold, the same card twice, or more VP than you have is refused', act(t, A, { type: 'tradeOffer', cardIds: [b1], vp: 0 }).error === 'NO_SUCH_CARD' && act(t, A, { type: 'tradeOffer', cardIds: [a1, a1], vp: 0 }).error === 'NO_SUCH_CARD'
    && act(t, A, { type: 'tradeOffer', cardIds: [], vp: 11 }).error === 'NOT_ENOUGH_VP' && act(t, A, { type: 'tradeOffer', cardIds: [], vp: -1 }).error === 'NOT_ENOUGH_VP' && act(t, A, { type: 'tradeOffer', cardIds: [], vp: 1.5 }).error === 'NOT_ENOUGH_VP');
  const acc1 = act(offered.state, A, { type: 'tradeAccept' });
  check('one accept does nothing yet', !acc1.error && acc1.state.trade!.accepted.join() === A && acc1.state.ap === base.ap);
  check('any change clears both accepts', act(acc1.state, B, { type: 'tradeOffer', cardIds: [b1], vp: 0 }).state.trade!.accepted.length === 0);
  const done = act(act(offered.state, A, { type: 'tradeAccept' }).state, B, { type: 'tradeAccept' });
  const ds = done.state;
  check('both accept: cards and VP move, the table closes, the active player pays 1 action point', !done.error && ds.trade === null && ds.ap === base.ap - 1
    && ds.hands[A].some((c) => c.id === b1) && !ds.hands[A].some((c) => c.id === a1) && ds.hands[B].some((c) => c.id === a1) && !ds.hands[B].some((c) => c.id === b1)
    && ds.vp[A] === 10 - 2 + 1 && ds.vp[B] === 5 + 2 - 1);
  check('a completed trade keeps the total VP and card counts, and restores the turn clock', ds.vp[A] + ds.vp[B] === 15 && ds.hands[A].length === base.hands[A].length && ds.hands[B].length === base.hands[B].length && ds.turnEndsAt === NOW + TURN_SECONDS * 1000);
  check('a trade never wins the game (only playing a card does)', ds.winnerId === null);

  const c1 = act(offered.state, B, { type: 'tradeCancel' });
  check('either player can cancel: nothing moves, no action point is spent, the clock is back', c1.state.trade === null && c1.state.ap === base.ap && c1.state.vp[A] === 10 && c1.state.vp[B] === 5 && cardsOf(c1.state, A).join() === cardsOf(base, A).join() && c1.state.turnEndsAt === NOW + TURN_SECONDS * 1000);
  check('the active player can carry on after a cancelled trade', !act(c1.state, A, { type: 'draw' }).error);
  check('both accepting an empty table is refused', act(act(t, A, { type: 'tradeAccept' }).state, B, { type: 'tradeAccept' }).error === 'EMPTY_TRADE');

  // hand limit
  const full = edit(offered.state, (s) => { s.hands[A] = Array.from({ length: HAND_LIMIT }, (_, i) => ({ id: 500 + i, ingredient: 'flour' as const })); s.trade!.offers[A] = { cardIds: [500], vp: 0 }; s.trade!.offers[B] = { cardIds: [b1, cardsOf(s, B)[1]], vp: 0 }; });
  const lim = act(act(full, A, { type: 'tradeAccept' }).state, B, { type: 'tradeAccept' });
  check('a trade that would push your hand over the limit is refused and the table stays open', lim.error === 'HAND_FULL' && lim.state.trade !== null);
  const fullB = edit(offered.state, (s) => { s.hands[B] = Array.from({ length: HAND_LIMIT }, (_, i) => ({ id: 600 + i, ingredient: 'egg' as const })); s.trade!.offers[B] = { cardIds: [600], vp: 0 }; s.hands[A] = [...s.hands[A], { id: 700, ingredient: 'milk' }]; s.trade!.offers[A] = { cardIds: [cardsOf(s, A)[0], cardsOf(s, A)[1]], vp: 0 }; });
  check('...and it names the other player when theirs would', act(act(fullB, A, { type: 'tradeAccept' }).state, B, { type: 'tradeAccept' }).error === 'PARTNER_HAND_FULL');

  check('the table cancels itself when its time is up and the turn carries on with the time it had', (() => {
    const late = NOW + TRADE_SECONDS * 1000;
    const x = expireTurn(offered.state, late, mulberry32(1));
    return x.trade === null && activePlayer(x) === A && x.ap === base.ap && x.turnEndsAt === late + TURN_SECONDS * 1000 && x.hands[A].length === base.hands[A].length;
  })());
  check('before its time the table stays', expireTurn(offered.state, NOW + 1000).trade !== null);
  check('a table opened late in the turn gives back only the time that was left', act(open(rich, B, NOW + 50_000).state, A, { type: 'tradeCancel' }, NOW + 60_000).state.turnEndsAt === NOW + 60_000 + 10_000);

  check('the partner leaving cancels the table; the active player keeps their turn', (() => { const x = removePlayer(offered.state, B, NOW + 5000); return x.trade === null && activePlayer(x) === A && x.ap === base.ap && !(B in x.hands); })());
  check('the active player leaving closes the table and passes the turn', (() => { const x = removePlayer(offered.state, A, NOW + 5000); return x.trade === null && activePlayer(x) !== A; })());
  check('a third player leaving leaves the table alone', removePlayer(offered.state, C, NOW).trade !== null);
  check('skipping the turn (offline) clears the table', skipTurn(offered.state, NOW).trade === null);

  const vA = viewFor(offered.state, A), vB = viewFor(offered.state, B), vC = viewFor(offered.state, C);
  check('both traders see the cards on both sides', vA.trade!.cards![A].length === 1 && vA.trade!.cards![B][0].id === b1 && vB.trade!.cards![A][0].id === a1);
  check('everyone else sees no cards, only that the two are trading and the VP', vC.trade!.cards === null && vC.trade!.vp[A] === 2 && vC.trade!.vp[B] === 1 && vC.trade!.initiatorId === A && vC.trade!.partnerId === B);
  check('the view carries the free plays', viewFor(act(rich, A, { type: 'shop', item: 'extraPlay' }).state, A).freePlays === 1);
  check('nothing above mutated the original state', JSON.stringify(rich.trade) === 'null' && rich.vp[A] === 10);
}

console.log(failures === 0 ? '\nAll shop and trade checks passed.' : `\n${failures} check(s) FAILED.`);
process.exit(failures === 0 ? 0 : 1);
