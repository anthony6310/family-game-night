/**
 * The main game's rules (engine only, no sockets):  npm run test:main -w @fgn/server
 * Data (recipes, deck), making a match, the turn rules, winning, rounds, the deck running out, timeouts, leaving, and what a player's view may contain.
 */
import {
  DECK_SIZE, HAND_LIMIT, INGREDIENTS, MAX_PLAYERS, RECIPES, RECIPE_SIZE, START_HAND, TURN_SECONDS, copiesOf, getRecipe, recipesUsing,
  type Card, type IngredientId, type MainGameAction,
} from '@fgn/shared';
import {
  activePlayer, applyAction, canDraw, createMainGame, expireTurn, grantAdvantage, mulberry32, removePlayer, shuffle, skipTurn, standings, startNextRound, stillNeeds, viewFor, type MainGameState,
} from '../src/mainGame/engine';

let failures = 0;
const check = (name: string, ok: boolean) => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`); };
const NOW = 1_000_000;
const ids = (n: number) => Array.from({ length: n }, (_, i) => `p${i + 1}`);
const fresh = (n: number, seed = 7) => createMainGame(ids(n), NOW, mulberry32(seed));
const act = (s: MainGameState, who: string, action: MainGameAction, now = NOW) => applyAction(s, who, action, now, mulberry32(1));
const active = (s: MainGameState) => activePlayer(s)!;
const card = (id: number, ingredient: IngredientId): Card => ({ id, ingredient });
/** An ingredient the player's recipe needs / does not need (for building hands in tests). */
const neededIng = (s: MainGameState, who: string) => getRecipe(s.recipes[who]).ingredients[0];
const junkIng = (s: MainGameState, who: string) => INGREDIENTS.map((i) => i.id).find((i) => !(getRecipe(s.recipes[who]).ingredients as readonly string[]).includes(i))!;
/** A copy of the state with edits applied (the engine never mutates, tests may). */
const edit = (s: MainGameState, f: (c: MainGameState) => void) => { const c = structuredClone(s); f(c); return c; };

// ---------- the data ----------
check('there are 16 different ingredients', INGREDIENTS.length === 16 && new Set(INGREDIENTS.map((i) => i.id)).size === 16);
check('there are four recipes (players are dealt one at random, so a recipe can be shared)', RECIPES.length === 4);
check('every recipe has exactly RECIPE_SIZE different, existing ingredients', RECIPES.every((r) => r.ingredients.length === RECIPE_SIZE && new Set(r.ingredients).size === RECIPE_SIZE && r.ingredients.every((i) => INGREDIENTS.some((x) => x.id === i))));
check('no two recipes are the same set of ingredients, and ids and names are unique', new Set(RECIPES.map((r) => [...r.ingredients].sort().join())).size === RECIPES.length && new Set(RECIPES.map((r) => r.id)).size === RECIPES.length && new Set(RECIPES.map((r) => r.name)).size === RECIPES.length);
check('no dead cards: an ingredient no recipe uses has no copies, and every ingredient in the deck is shared by at least TWO recipes', INGREDIENTS.every((i) => recipesUsing(i.id) === 0 ? copiesOf(i.id) === 0 : recipesUsing(i.id) >= 2) && INGREDIENTS.filter((i) => recipesUsing(i.id) > 0).length === 8);
check('the mix of sharing: one ingredient in all four recipes, some in three, some in two', INGREDIENTS.some((i) => recipesUsing(i.id) === 4) && INGREDIENTS.some((i) => recipesUsing(i.id) === 3) && INGREDIENTS.some((i) => recipesUsing(i.id) === 2));
check('recipes overlap on purpose, but no two are the same set (they always differ by at least one ingredient)', RECIPES.every((a, i) => RECIPES.every((b, j) => i === j || a.ingredients.filter((x) => (b.ingredients as readonly string[]).includes(x)).length < 5)));
check('the deck holds copiesOf each ingredient and DECK_SIZE cards', DECK_SIZE === INGREDIENTS.reduce((n, i) => n + copiesOf(i.id), 0) && createMainGame(ids(1), NOW).deck.length + START_HAND === DECK_SIZE);

// the supply: an ingredient wanted by more recipes has more copies (two for every recipe that uses it, plus the spare ones)
check('the card counts follow the recipes: two copies per recipe that uses an ingredient, plus 2', INGREDIENTS.every((i) => recipesUsing(i.id) === 0 || copiesOf(i.id) === recipesUsing(i.id) * 2 + 2) && DECK_SIZE === 56);

check('the agreed numbers: hand limit 6, start hand 3, 60 second turns', HAND_LIMIT === 6 && START_HAND === 3 && TURN_SECONDS === 60);

// ---------- making a match ----------
{
  const s = fresh(5);
  check('init: everyone has a hand of START_HAND cards, the rest is the deck', s.order.every((id) => s.hands[id].length === START_HAND) && s.deck.length === DECK_SIZE - 5 * START_HAND && s.discard.length === 0);
  check('init: every player has one of the recipes, and with 5 players some must share', Object.values(s.recipes).every((r) => RECIPES.some((x) => x.id === r)) && new Set(Object.values(s.recipes)).size <= 4);
  check('init: the turn order is everyone, once', [...s.order].sort().join() === ids(5).sort().join() && s.order.length === 5);
  check('init: round 1, the first player has a fresh turn and a turn timer', s.round === 1 && !s.turn.drew && !s.turn.played && !s.turn.discarded && s.turnEndsAt === NOW + TURN_SECONDS * 1000 && active(s) === s.order[0]);
  const all = [...s.deck, ...Object.values(s.hands).flat()];
  check('init: every card has its own id and the copies of each ingredient are right', new Set(all.map((c) => c.id)).size === all.length && INGREDIENTS.every((i) => all.filter((c) => c.ingredient === i.id).length === copiesOf(i.id)));
  check('init: the same seed makes the same match, a different seed a different one', JSON.stringify(fresh(5, 7)) === JSON.stringify(fresh(5, 7)) && JSON.stringify(fresh(5, 7)) !== JSON.stringify(fresh(5, 8)));
  check('init: nobody has an advantage yet and the bowls are empty', Object.values(s.bonus).every((v) => v.draws === 0 && v.discards === 0) && s.pending === null && Object.values(s.bowls).every((b) => b.length === 0));
  const eight = fresh(8);
  check('init: 8 players each get a recipe, picked at random (over many matches every recipe is dealt)', Object.keys(eight.recipes).length === 8 && new Set(Array.from({ length: 30 }, (_, i) => Object.values(fresh(8, 100 + i).recipes)).flat()).size === 4);
  let threw = 0;
  for (const bad of [[], ids(9), ['a', 'a']]) { try { createMainGame(bad, NOW); } catch { threw++; } }
  check('init: no players, too many players, or the same player twice is an error', threw === 3);
  const sh = shuffle([1, 2, 3, 4, 5, 6], mulberry32(3));
  check('shuffle keeps every item exactly once', [...sh].sort().join() === '1,2,3,4,5,6');
}

// ---------- the turn rules ----------
{
  const s = fresh(3);
  const a = active(s), other = s.order[1], hand = s.hands[a];
  const before = JSON.stringify(s);
  check('someone else cannot act on your turn', act(s, other, { type: 'draw' }).error === 'NOT_YOUR_TURN' && act(s, other, { type: 'endTurn' }).error === 'NOT_YOUR_TURN');
  check('a stranger cannot act', act(s, 'nobody', { type: 'draw' }).error === 'NOT_A_PLAYER');
  check('a refused action returns the same state', act(s, other, { type: 'draw' }).state === s);
  const d1 = act(s, a, { type: 'draw' });
  check('draw: one more card in hand, one fewer in the deck, the turn\'s draw is used', !d1.error && d1.state.hands[a].length === START_HAND + 1 && d1.state.deck.length === s.deck.length - 1 && d1.state.turn.drew);
  check('the old state is never touched', JSON.stringify(s) === before);
  check('a second draw in the same turn is refused (but you may still end the turn)', act(d1.state, a, { type: 'draw' }).error === 'ALREADY_DONE' && !act(d1.state, a, { type: 'endTurn' }).error);
  const dd = act(d1.state, a, { type: 'discard', cardId: d1.state.hands[a][0].id });
  check('draw, discard and play are separate once-a-turn actions: drawing does not stop you discarding', !dd.error && dd.state.turn.drew && dd.state.turn.discarded && act(dd.state, a, { type: 'discard', cardId: dd.state.hands[a][0].id }).error === 'ALREADY_DONE');
  const dis = act(s, a, { type: 'discard', cardId: hand[0].id });
  check('discard: the card goes face up onto the discard pile, and uses the turn\'s discard', !dis.error && dis.state.discard.length === 1 && dis.state.discard[0].id === hand[0].id && dis.state.hands[a].length === START_HAND - 1 && dis.state.turn.discarded);
  const withNeeded = edit(s, (c) => { c.hands[a][1] = card(9001, neededIng(c, a)); });
  const pl = act(withNeeded, a, { type: 'play', cardId: 9001 });
  check('play: the card goes into your bowl, and uses the turn\'s play', !pl.error && pl.state.bowls[a].length === 1 && pl.state.bowls[a][0].id === 9001 && pl.state.hands[a].length === START_HAND - 1 && pl.state.turn.played);
  const twoNeeded = edit(withNeeded, (c) => { c.hands[a][0] = card(9005, getRecipe(c.recipes[a]).ingredients[1]); });
  check('only one play a turn: a second needed card is refused until the next turn', act(act(twoNeeded, a, { type: 'play', cardId: 9001 }).state, a, { type: 'play', cardId: 9005 }).error === 'ALREADY_DONE');
  check('you can only play or discard a card you hold', act(s, a, { type: 'play', cardId: 99999 }).error === 'NO_SUCH_CARD' && act(s, a, { type: 'discard', cardId: s.hands[other][0].id }).error === 'NO_SUCH_CARD');
  const junk: unknown[] = [null, undefined, {}, { type: 'steal' }, 'draw', 7, { type: 'play' }, { type: 'play', cardId: '1' }, { type: 'discard', cardId: null }];
  check('malformed actions are refused and change nothing', junk.every((j) => { const r = act(s, a, j as MainGameAction); return r.error !== undefined && r.state === s; }));
  // the hand limit
  const full = edit(s, (c) => { while (c.hands[a].length < HAND_LIMIT) c.hands[a].push(c.deck.pop()!); });
  check('draw is refused at the hand limit', act(full, a, { type: 'draw' }).error === 'HAND_FULL');
  const freed = act(full, a, { type: 'discard', cardId: full.hands[a][0].id });
  check('...and discarding makes room to draw again', !freed.error && !act(freed.state, a, { type: 'draw' }).error && act(freed.state, a, { type: 'draw' }).state.hands[a].length === HAND_LIMIT);
  const fullWithNeeded = edit(full, (c) => { c.hands[a][0] = card(9002, neededIng(c, a)); });
  check('...and playing a card makes room too', !act(act(fullWithNeeded, a, { type: 'play', cardId: 9002 }).state, a, { type: 'draw' }).error);
  // passing
  const end = act(s, a, { type: 'endTurn' });
  check('end turn: the next player in the order is up, with a fresh turn and timer', active(end.state) === s.order[1] && !end.state.turn.drew && end.state.turnEndsAt === NOW + TURN_SECONDS * 1000);
  check('nothing is compulsory: a turn can end without doing anything, and what was not done does not carry over', !act(s, a, { type: 'endTurn' }).error && !act(d1.state, a, { type: 'endTurn' }).state.turn.drew);
}

// ---------- winning ----------
{
  const s0 = fresh(2);
  const a = active(s0), recipe = getRecipe(s0.recipes[a]);
  // the player holds every ingredient of their recipe (and nothing else)
  const holding = edit(s0, (c) => { c.hands[a] = recipe.ingredients.map((ing, i) => card(1000 + i, ing)); });
  const other = s0.order.find((x) => x !== a)!;
  /** Passes turns (and runs the rounds between them) until it is `a`'s turn. */
  const untilMine = (st: MainGameState) => { let x = st; for (let guard = 0; activePlayer(x) !== a && guard < 20; guard++) { x = act(x, active(x), { type: 'endTurn' }).state; if (x.roundComplete) x = startNextRound(x, NOW); } return x; };
  let s = holding;
  let won = false;
  for (let n = 0; n < RECIPE_SIZE; n++) {
    s = untilMine(s);
    const r = act(s, a, { type: 'play', cardId: 1000 + n });
    s = r.state;
    won = s.winnerId === a;
    if (n < RECIPE_SIZE - 1) { check(`playing ingredient ${n + 1} of ${RECIPE_SIZE} does not win yet`, !won && !r.error); s = act(s, a, { type: 'endTurn' }).state; } // (one play a turn)
  }
  check('playing the LAST ingredient wins', won && s.winnerId === a && s.log[s.log.length - 1].kind === 'win');
  check('after a win every action is refused', ['draw', 'endTurn'].every((t) => act(s, a, { type: t } as MainGameAction).error === 'MATCH_OVER') && act(s, other, { type: 'draw' }).error === 'MATCH_OVER' && activePlayer(s) === null);
  check('after a win everyone\'s recipe is revealed in the views', JSON.stringify(viewFor(s, other).recipes) === JSON.stringify(s.recipes) && viewFor(s, other).winnerId === a);
}
{
  // NO DECOYS: you can only play an ingredient your recipe still needs
  const s0 = fresh(2);
  const a = active(s0), recipe = getRecipe(s0.recipes[a]);
  const need = recipe.ingredients[0], junk = junkIng(s0, a);
  let s = edit(s0, (c) => { c.hands[a] = [card(2000, junk), card(2001, need), card(2002, need)]; });
  const bad = act(s, a, { type: 'play', cardId: 2000 });
  check('an ingredient your recipe does not need cannot be played, nothing is lost (the play is not used, the card stays in hand)', bad.error === 'NOT_NEEDED' && bad.state === s && !s.turn.played && s.hands[a].length === 3);
  const dumped = act(s, a, { type: 'discard', cardId: 2000 });
  check('...it can be discarded instead', !dumped.error && dumped.state.discard[0].ingredient === junk);
  s = act(s, a, { type: 'play', cardId: 2001 }).state;
  check('an ingredient your recipe needs goes into the bowl', s.bowls[a].length === 1 && s.bowls[a][0].ingredient === need);
  const dup = act(edit(s, (c) => { c.turn.played = false; }), a, { type: 'play', cardId: 2002 });
  check('a second copy of an ingredient already in your bowl is not needed either (refused)', dup.error === 'NOT_NEEDED' && stillNeeds(s, a, need) === false && stillNeeds(s, a, recipe.ingredients[1]) === true && stillNeeds(s, a, junk) === false);
  const everything = fresh(8);
  check('so a bowl only ever holds ingredients of its owner\'s recipe (every card the player holds is tried: only needed ones go in)', everything.order.every((id) => {
    let st = everything, played = 0;
    for (const c of everything.hands[id]) { const r = applyAction(edit(st, (x) => { x.activeIndex = x.order.indexOf(id); x.turn.played = false; }), id, { type: 'play', cardId: c.id }, NOW, mulberry32(1)); if (!r.error) { played++; st = r.state; } }
    return st.bowls[id].every((c) => (getRecipe(everything.recipes[id]).ingredients as readonly string[]).includes(c.ingredient)) && st.bowls[id].length === played;
  }));
  // a complete bowl by other means is not a win until a card is PLAYED: holding all five does not win
  const holdAll = edit(s0, (c) => { c.hands[a] = recipe.ingredients.map((ing, i) => card(3000 + i, ing)); });
  check('holding every ingredient in your hand does not win', holdAll.winnerId === null && applyAction(holdAll, a, { type: 'draw' }, NOW, mulberry32(1)).state.winnerId === null);
}

// ---------- rounds ----------
{
  let s = fresh(3);
  const order = [...s.order];
  for (let i = 0; i < 3; i++) { check(`round 1: turn ${i + 1} belongs to ${order[i]}`, active(s) === order[i]); s = act(s, active(s), { type: 'endTurn' }).state; }
  check('when everyone has had a turn the round is complete: nobody is active and actions are refused', s.roundComplete && activePlayer(s) === null && act(s, order[0], { type: 'draw' }).error === 'ROUND_COMPLETE' && viewFor(s, order[0]).roundComplete);
  check('startNextRound does nothing before the round is complete', startNextRound(fresh(3), NOW) !== undefined && startNextRound(fresh(3), NOW).round === 1);
  const next = startNextRound(s, NOW + 5000);
  check('the next round has the same order, starts with the first player, a fresh turn and timer', next.round === 2 && !next.roundComplete && next.order.join() === order.join() && active(next) === order[0] && !next.turn.drew && next.turnEndsAt === NOW + 5000 + TURN_SECONDS * 1000);
  check('hands, bowls and advantages carry over to the next round', JSON.stringify(next.hands) === JSON.stringify(s.hands) && JSON.stringify(next.bowls) === JSON.stringify(s.bowls));
  const prized = grantAdvantage(next, [order[0], order[1], 'ghost'], 'extraDraw');
  check('a stored advantage can be granted to several players (and not to someone who is not in the match)', prized.bonus[order[0]].draws === 1 && prized.bonus[order[1]].draws === 1 && prized.bonus[order[2]].draws === 0 && prized.bonus.ghost === undefined && next.bonus[order[0]].draws === 0);
}

// ---------- the deck runs out ----------
{
  const s0 = fresh(2);
  const a = active(s0);
  const one = edit(s0, (c) => { c.discard = c.deck.splice(0, c.deck.length - 1); }); // 1 card in the deck, the rest in the discard pile
  const d1 = act(one, a, { type: 'draw' });
  check('drawing the last card of the deck is fine', !d1.error && d1.state.deck.length === 0 && d1.state.reshuffles === 0);
  const d2 = act(edit(d1.state, (c) => { c.turn.drew = false; }), a, { type: 'draw' });
  check('when the deck is empty the discard pile is shuffled back into it and the draw succeeds', !d2.error && d2.state.reshuffles === 1 && d2.state.discard.length === 0 && d2.state.deck.length === one.discard.length - 1);
  const dry = edit(s0, (c) => { c.deck = []; c.discard = []; });
  check('with no deck and no discard pile there is nothing to draw (refused, the draw is not used up)', !canDraw(dry) && act(dry, a, { type: 'draw' }).error === 'NOTHING_TO_DRAW' && !act(dry, a, { type: 'draw' }).state.turn.drew);
  const dry2 = act(dry, a, { type: 'discard', cardId: dry.hands[a][0].id }).state;
  check('...until someone discards a card, which can then be drawn again', canDraw(dry2) && !act(dry2, a, { type: 'draw' }).error);
  check('the match never ends just because the deck is empty', !dry.winnerId && activePlayer(dry) === a);
}

// ---------- the turn timer ----------
{
  const s = fresh(3);
  const a = active(s);
  check('expireTurn does nothing before the time is up', expireTurn(s, s.turnEndsAt - 1, mulberry32(1)) === s);
  const t = expireTurn(s, s.turnEndsAt, mulberry32(1));
  check('a turn that runs out draws a card for the player and passes to the next', t.hands[a].length === START_HAND + 1 && active(t) === s.order[1] && !t.turn.drew && t.log.some((e) => e.kind === 'timeout' && e.playerId === a) && t.turnEndsAt === s.turnEndsAt + TURN_SECONDS * 1000);
  const fullHand = edit(s, (c) => { while (c.hands[a].length < HAND_LIMIT) c.hands[a].push(c.deck.pop()!); });
  check('...but no card if the hand is full', expireTurn(fullHand, fullHand.turnEndsAt, mulberry32(1)).hands[a].length === HAND_LIMIT);
  const drew = act(s, a, { type: 'draw' }).state;
  check('...or if they already drew this turn', expireTurn(drew, drew.turnEndsAt, mulberry32(1)).hands[a].length === START_HAND + 1);
  const dry = edit(s, (c) => { c.deck = []; c.discard = []; });
  check('...or if there is nothing to draw (it still passes)', active(expireTurn(dry, dry.turnEndsAt, mulberry32(1))) === s.order[1]);
  const sk = skipTurn(s, NOW + 10);
  check('skipTurn passes without drawing (an offline player)', sk.hands[a].length === START_HAND && active(sk) === s.order[1] && sk.turnEndsAt === NOW + 10 + TURN_SECONDS * 1000);
  let last = s;
  for (let i = 0; i < 3; i++) last = skipTurn(last, NOW);
  check('skipping the last player of a round completes it', last.roundComplete && skipTurn(last, NOW) === last);
}

// ---------- leaving ----------
{
  const s = fresh(4);
  const [p0, p1, p2, p3] = s.order;
  const left = removePlayer(s, p0, NOW + 1);
  check('the active player leaving: their hand goes to the discard pile, they leave the order, the next player starts their turn', left.order.join() === [p1, p2, p3].join() && left.discard.length === START_HAND && active(left) === p1 && !(p0 in left.hands) && !(p0 in left.recipes) && left.turnEndsAt === NOW + 1 + TURN_SECONDS * 1000);
  const withBowl = edit(s, (c) => { c.bowls[p2] = [card(5000, 'flour'), card(5001, 'egg')]; });
  const l2 = removePlayer(withBowl, p2, NOW);
  check('a player leaving with cards in their bowl: hand and bowl both go to the discard pile', l2.discard.length === START_HAND + 2 && active(l2) === p0 && l2.order.join() === [p0, p1, p3].join());
  const mid = act(act(s, p0, { type: 'endTurn' }).state, p1, { type: 'endTurn' }).state; // p2 is up
  const l3 = removePlayer(mid, p0, NOW);
  check('someone who already had their turn leaving does not change whose turn it is', active(l3) === p2 && l3.order.join() === [p1, p2, p3].join());
  const l4 = removePlayer(mid, p3, NOW);
  check('someone who has not had their turn leaving just drops out of the line', active(l4) === p2 && l4.order.join() === [p0, p1, p2].join());
  const lastUp = act(act(act(s, p0, { type: 'endTurn' }).state, p1, { type: 'endTurn' }).state, p2, { type: 'endTurn' }).state; // p3 is up
  const l5 = removePlayer(lastUp, p3, NOW);
  check('the last player of the round leaving completes the round', l5.roundComplete && activePlayer(l5) === null && l5.order.length === 3);
  const done = act(lastUp, p3, { type: 'endTurn' }).state;
  check('leaving once the round is complete keeps it complete', removePlayer(done, p1, NOW).roundComplete);
  check('an unknown player leaving changes nothing', removePlayer(s, 'ghost', NOW) === s);
  const two = fresh(2);
  const alone = removePlayer(two, two.order[1], NOW);
  check('down to one player: the engine still works (the room ends the match)', alone.order.length === 1 && active(alone) === two.order[0]);
  const won = edit(s, (c) => { c.winnerId = p0; });
  check('once the match is won, leaving changes nothing', removePlayer(won, p1, NOW) === won);
}

// ---------- what a player may see ----------
{
  const s = fresh(4);
  const [p0, p1] = s.order;
  const v = viewFor(s, p0);
  const mine = s.hands[p0];
  check('your view has your own hand and your own recipe', JSON.stringify(v.you!.hand) === JSON.stringify(mine) && v.you!.recipe === s.recipes[p0]);
  check('other players are only a hand COUNT, their bowl and how many advantages they hold', s.order.every((id) => Object.keys(v.players[id]).sort().join() === ['advantages', 'bowl', 'handCount'].join()) && v.players[p1].handCount === START_HAND);
  const text = JSON.stringify(v);
  const othersCards = s.order.filter((id) => id !== p0).flatMap((id) => s.hands[id]);
  check('no card from anyone else\'s hand is in your view (not even the deck: only its size)', othersCards.every((c) => !v.you!.hand.some((m) => m.id === c.id)) && !('deck' in v) && v.deckCount === s.deck.length && !text.includes('"hands"'));
  check('no other player\'s recipe is in your view (and nobody\'s until the match is won)', s.order.filter((id) => id !== p0).every((id) => s.recipes[id] === s.recipes[p0] || !text.includes(s.recipes[id])) && v.recipes === null);
  check('a view for someone who is not in the match has no hand or recipe', viewFor(s, 'ghost').you === null);
  const fake = viewFor(s, p0);
  fake.you!.hand.pop(); fake.players[p1].bowl.push('flour'); fake.discard.push('egg'); fake.log.push({ seq: 99, playerId: p0, kind: 'pass' });
  check('a view never aliases the state', s.hands[p0].length === START_HAND && s.bowls[p1].length === 0 && s.discard.length === 0 && s.log.length === 0);
  // the public log
  const afterDraw = act(s, p0, { type: 'draw' }).state;
  const withNeed = edit(afterDraw, (c) => { c.hands[p0][0] = card(9003, neededIng(c, p0)); });
  const afterPlay = act(withNeed, p0, { type: 'play', cardId: 9003 }).state;
  const lg = afterPlay.log;
  check('the log says who drew (without the card) and who played (with the card)', lg[0].kind === 'draw' && lg[0].ingredient === undefined && lg[1].kind === 'play' && lg[1].ingredient === neededIng(withNeed, p0) && lg[1].seq === 2);
  let chatty = s;
  for (let i = 0; i < 40; i++) { chatty = edit(chatty, (c) => { c.turn.drew = false; c.turn.discarded = false; if (c.hands[p0].length < HAND_LIMIT && c.deck.length) c.hands[p0].push(c.deck.pop()!); }); chatty = act(chatty, p0, { type: 'draw' }).state; if (chatty.hands[p0].length >= HAND_LIMIT) chatty = act(chatty, p0, { type: 'discard', cardId: chatty.hands[p0][0].id }).state; }
  check('the log is capped (the newest entries are kept, in order)', chatty.log.length <= 30 && chatty.log.every((e, i, all) => i === 0 || e.seq === all[i - 1].seq + 1));
}

// ---------- standings ----------
{
  const s0 = fresh(3);
  const [a, b, c] = s0.order;
  const give = (st: MainGameState, id: string, n: number) => edit(st, (x) => { x.bowls[id] = getRecipe(x.recipes[id]).ingredients.slice(0, n).map((ing, i) => card(7000 + i, ing)); });
  const s = give(give(give(s0, a, 1), b, 4), c, 2);
  const st = standings(s);
  check('standings: most matched first, with matched and needed', st.map((x) => x.playerId).join() === [b, c, a].join() && st[0].matched === 4 && st[0].needed === RECIPE_SIZE && st[2].matched === 1);
  const tie = standings(give(give(give(s0, a, 2), b, 2), c, 2));
  check('standings: ties keep the turn order', tie.map((x) => x.playerId).join() === s0.order.join());
}

console.log(failures === 0 ? '\nAll main game checks passed.' : `\n${failures} check(s) FAILED.`);
process.exit(failures === 0 ? 0 : 1);
