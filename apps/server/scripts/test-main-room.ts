/**
 * The main game inside a room (RoomManager only, no sockets):  npm run test:main-room -w @fgn/server
 * Lobby and countdown into a match, the opening, turns, rounds, timers, offline players, leaving, kicking, winning, the leaderboard, and what each player is sent.
 */
import { HAND_LIMIT, MIN_MAIN_PLAYERS, OPENING_FLY_SECONDS, OPENING_LEAD_SECONDS, OPENING_ORDER_SECONDS, OPENING_RECIPE_MAX_SECONDS, getRecipe, type MainGameAction, type Player } from '@fgn/shared';
import { RoomManager, personalize, type ServerRoomState } from '../src/rooms';
import { activePlayer, type MainGameState } from '../src/mainGame/engine';

let failures = 0;
const check = (name: string, ok: boolean) => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`); };
const player = (id: string): Player => ({ id, name: id, avatarUrl: null });
const errorOf = (r: { ok: boolean; error?: string }) => (r.ok ? 'none' : r.error);

/** A room of n players (the first is the host), everyone ready and the countdown over: the match has begun. */
function start(n: number, options: ConstructorParameters<typeof RoomManager>[0] = {}) {
  const rooms = new RoomManager({ countdownMs: 0, openingMs: 0, miniGames: false, ...options });
  const ids = Array.from({ length: n }, (_, i) => `P${i + 1}`);
  const made = rooms.create(player(ids[0]));
  if (!made.ok) throw new Error('create failed');
  const code = made.room.code;
  for (const id of ids.slice(1)) rooms.join(code, player(id));
  const st = () => rooms.stateOf(code)!;
  for (const id of ids) rooms.setReady(id, true);
  rooms.finishCountdown(code, st().countdownEndsAt!);
  const main = () => st().mainState!;
  return { rooms, code, ids, st, main, active: () => activePlayer(main())! };
}
const draw: MainGameAction = { type: 'draw' };
const end: MainGameAction = { type: 'endTurn' };
type Match = ReturnType<typeof start>;
/** One bot turn using the server's own state (tests may look at everything): play what is needed, else draw, else discard junk, then end the turn. */
function botTurn(m: Match) {
  const me = m.active();
  for (let i = 0; i < 4 && m.st().phase === 'turns' && m.active() === me; i++) { // (draw, play and discard are once a turn each)
    const s = m.main();
    const recipe = getRecipe(s.recipes[me]);
    const have = new Set(s.bowls[me].map((c) => c.ingredient));
    const useful = s.hands[me].find((c) => (recipe.ingredients as readonly string[]).includes(c.ingredient) && !have.has(c.ingredient));
    const junk = s.hands[me].find((c) => !useful || c.id !== useful.id);
    const move: MainGameAction = useful ? { type: 'play', cardId: useful.id } : s.hands[me].length < HAND_LIMIT && s.deck.length + s.discard.length > 0 && !s.turn.drew ? draw : { type: 'discard', cardId: junk?.id ?? -1 };
    if (move.type === 'discard' && (!junk || s.turn.discarded)) break;
    if (!m.rooms.mainAction(me, move).ok) break;
  }
  if (m.st().phase === 'turns' && m.active() === me) m.rooms.mainAction(me, end);
}

// ---------- lobby, countdown, opening ----------
{
  const rooms = new RoomManager({ countdownMs: 0, openingMs: 500, miniGames: false });
  const made = rooms.create(player('A'));
  if (!made.ok) throw new Error('create failed');
  const code = made.room.code;
  check('a new room is in the main game mode', made.room.mode === 'main' && made.room.main === null && made.room.phase === 'lobby');
  check('ready works without picking a game (there is no game to pick)', rooms.setReady('A', true).ok);
  check('one player alone does not start a countdown', rooms.stateOf(code)!.phase === 'lobby' && rooms.stateOf(code)!.countdownEndsAt === null);
  rooms.setReady('A', false);
  check('the host cannot pick a mini-game (the main game chooses them)', errorOf(rooms.setSettings('A', { gameId: 'tap-race' })) === 'INVALID_SETTING' && errorOf(rooms.setSettings('A', { gameId: 'random' })) === 'INVALID_SETTING');
  rooms.join(code, player('B'));
  rooms.setReady('A', true);
  check(`everyone ready with ${MIN_MAIN_PLAYERS} players starts the countdown`, rooms.stateOf(code)!.phase === 'lobby');
  rooms.setReady('B', true);
  const counting = rooms.stateOf(code)!;
  check('...and now it does', counting.phase === 'countdown' && counting.countdownEndsAt !== null);
  check('the main game exists only after the countdown', counting.mainState === null);
  const opening = rooms.finishCountdown(code, counting.countdownEndsAt!)!;
  check('the countdown leads to the opening, with the match made and everyone un-readied', opening.phase === 'opening' && opening.openingEndsAt !== null && opening.mainState !== null && opening.readyIds.length === 0);
  check('...everyone has a hand and a recipe (which may be the same one)', opening.mainState!.order.length === 2 && Object.keys(opening.mainState!.recipes).length === 2 && Object.values(opening.mainState!.hands).every((h) => h.length === 3));
  check('nobody can act during the opening', errorOf(rooms.mainAction('A', draw)) === 'WRONG_PHASE');
  check('nobody can join during the opening', errorOf(rooms.join(code, player('late'))) === 'GAME_IN_PROGRESS');
  check('a stale opening timer does nothing', rooms.finishOpening(code, opening.openingEndsAt! + 1) === null && rooms.stateOf(code)!.phase === 'opening');
  const turns = rooms.finishOpening(code, opening.openingEndsAt!)!;
  check('the opening leads to the first turn, with a fresh turn timer', turns.phase === 'turns' && turns.openingEndsAt === null && turns.mainState!.turnEndsAt >= opening.mainState!.turnEndsAt && turns.mainState!.round === 1);
  check('the room list calls the room "Main game" and not joinable', rooms.list()[0].gameName === 'Main game' && rooms.list()[0].phase === 'turns');
}

// ---------- the opening sequence: timeline and "Got it" ----------
{
  const real = new RoomManager({ countdownMs: 0, openingMs: -1, miniGames: false });
  const made = real.create(player('A'));
  if (!made.ok) throw new Error('create failed');
  real.join(made.room.code, player('B'));
  for (const id of ['A', 'B']) real.setReady(id, true);
  const t0 = Date.now();
  const opening = real.finishCountdown(made.room.code, real.stateOf(made.room.code)!.countdownEndsAt!)!;
  check('the real opening has a lead, then the fly-through (6 s), the turn order (5 s), then the recipe step (up to 20 s)',
    opening.phase === 'opening' && Math.abs(opening.openingStartsAt! - (t0 + OPENING_LEAD_SECONDS * 1000)) < 200
    && opening.openingRecipeAt! - opening.openingStartsAt! === (OPENING_FLY_SECONDS + OPENING_ORDER_SECONDS) * 1000
    && opening.openingEndsAt! - opening.openingRecipeAt! === OPENING_RECIPE_MAX_SECONDS * 1000 && opening.openingAckedIds.length === 0);
  check('nobody can say "Got it" before the recipe step has started', errorOf(real.ackRecipe('A')) === 'WRONG_PHASE' && real.stateOf(made.room.code)!.openingAckedIds.length === 0);
  check('...and "Got it" outside the opening is refused too', errorOf(new RoomManager({ countdownMs: 0 }).ackRecipe('nobody')) === 'NOT_IN_ROOM');
}
{
  const m = start(3, { openingMs: 5000, openingRecipeAfterMs: 200 });
  check('a compressed opening for tests: the recipe step starts a little after it begins', m.st().phase === 'opening' && m.st().openingRecipeAt! - m.st().openingStartsAt! === 200 && m.st().openingEndsAt! - m.st().openingStartsAt! === 5000);
  const [a, b, c] = m.ids;
  check('too early', errorOf(m.rooms.ackRecipe(a)) === 'WRONG_PHASE');
  await new Promise((r) => setTimeout(r, 230));
  check('once the recipe step has started a player can say "Got it", and everyone is told', m.rooms.ackRecipe(a).ok && m.st().openingAckedIds.join() === a && m.st().phase === 'opening');
  check('saying it twice changes nothing', m.rooms.ackRecipe(a).ok && m.st().openingAckedIds.length === 1);
  m.rooms.ackRecipe(b);
  check('with one player still to go the opening goes on', m.st().phase === 'opening' && m.st().openingAckedIds.length === 2);
  m.rooms.ackRecipe(c);
  check('the moment everyone has said it the first turn starts, with a fresh turn timer', m.st().phase === 'turns' && m.st().openingEndsAt === null && m.st().openingStartsAt === null && m.st().openingAckedIds.length === 0 && m.main().turnEndsAt > Date.now() + 50_000);
  check('...and the opening timer that was waiting is now harmless', m.rooms.finishOpening(m.code, 1) === null);
}
{
  const m = start(3, { openingMs: 5000, openingRecipeAfterMs: 0 });
  const [a, b, c] = m.ids;
  m.rooms.setOffline(c);
  m.rooms.ackRecipe(a);
  check('the opening does not wait for someone whose phone is offline', m.st().phase === 'opening');
  m.rooms.ackRecipe(b);
  check('...the others saying "Got it" is enough', m.st().phase === 'turns' && m.main().hands[c].length === 3);
  const n = start(3, { openingMs: 5000, openingRecipeAfterMs: 0 });
  n.rooms.ackRecipe(n.ids[0]); n.rooms.ackRecipe(n.ids[1]);
  check('two of three said it: still waiting for the third', n.st().phase === 'opening');
  n.rooms.leave(n.ids[2]);
  check('the one who was holding the opening up leaving starts the first turn', n.st().phase === 'turns' && n.main().order.length === 2);
  const o = start(3, { openingMs: 5000, openingRecipeAfterMs: 0 });
  o.rooms.ackRecipe(o.ids[0]); o.rooms.ackRecipe(o.ids[1]);
  o.rooms.setOffline(o.ids[2]);
  check('...and so does the last one going offline', o.st().phase === 'turns');
  const p = start(2, { openingMs: 60, openingRecipeAfterMs: 0 });
  await new Promise((r) => setTimeout(r, 90));
  check('the safety limit: nobody says it and the first turn starts when the time runs out (the timer calls finishOpening)', p.rooms.finishOpening(p.code, p.st().openingEndsAt!) !== null && p.st().phase === 'turns');
}

// ---------- what each player is sent ----------
{
  const m = start(3);
  const [a, b] = m.ids;
  const view = personalize(m.st(), a);
  check('a player is sent their own hand and recipe', view.main!.you!.hand.length === 3 && view.main!.you!.recipe === m.main().recipes[a] && JSON.stringify(view.main!.you!.hand) === JSON.stringify(m.main().hands[a]));
  check('...never the server-side main state', !('mainState' in view) && !JSON.stringify(view).includes('"hands"'));
  const text = JSON.stringify(view);
  check('...and nothing of the others\' hands or recipes', m.main().hands[b].every((c) => !view.main!.you!.hand.some((h) => h.id === c.id)) && (m.main().recipes[b] === m.main().recipes[a] || !text.includes(m.main().recipes[b])) && view.main!.recipes === null);
  check('the room state says whose turn it is and the scores are the (still empty) tally of won games', view.main!.activeId === m.active() && Object.values(view.scores).every((v) => v === 0) && Object.keys(view.scores).length === 0);
  check('the mode and phase are in the state', view.mode === 'main' && view.phase === 'turns');
}

// ---------- turns and rounds ----------
{
  const m = start(3);
  const first = m.active();
  const other = m.ids.find((x) => x !== first)!;
  check('someone else cannot act on your turn', errorOf(m.rooms.mainAction(other, draw)) === 'NOT_YOUR_TURN');
  check('the active player can draw', m.rooms.mainAction(first, draw).ok && m.main().hands[first].length === 4);
  check('a bad action is refused', errorOf(m.rooms.mainAction(first, { type: 'steal' } as never)) === 'BAD_ACTION' && errorOf(m.rooms.mainAction(first, { type: 'play', cardId: 123456 })) === 'NO_SUCH_CARD');
  const junk = m.main().hands[first].find((c) => !(getRecipe(m.main().recipes[first]).ingredients as readonly string[]).includes(c.ingredient));
  if (junk) check('playing an ingredient your recipe does not need is refused, and discarding it works', errorOf(m.rooms.mainAction(first, { type: 'play', cardId: junk.id })) === 'NOT_NEEDED' && m.rooms.mainAction(first, { type: 'discard', cardId: junk.id }).ok);
  m.rooms.mainAction(first, end);
  check('ending the turn passes it on', m.active() !== first);
  const order = m.main().order;
  const roundBefore = m.main().round;
  while (m.main().round === roundBefore) m.rooms.mainAction(m.active(), end);
  check('when everyone has had a turn the next round starts by itself (the mini-game comes in MVP 5), in the same order', m.main().round === roundBefore + 1 && m.main().order.join() === order.join() && m.active() === order[0] && m.st().roundsPlayed === 1 && m.st().phase === 'turns');
  check('hands carry over between rounds', m.main().hands[first].length >= 3);
  check('actions in the lobby are refused', (() => { const r = new RoomManager({ countdownMs: 0, miniGames: false }); const c = r.create(player('X')); return c.ok && errorOf(r.mainAction('X', draw)) === 'WRONG_PHASE'; })());
}

// ---------- the turn timer ----------
{
  const m = start(2);
  const first = m.active();
  const endsAt = m.main().turnEndsAt;
  check('a stale turn timer does nothing', m.rooms.expireMainTurn(m.code, endsAt + 1) === null && m.active() === first);
  const after = m.rooms.expireMainTurn(m.code, endsAt)!;
  check('a turn that runs out draws a card for the player and passes', after.mainState!.hands[first].length === 4 && activePlayer(after.mainState!) !== first && after.mainState!.log.some((e) => e.kind === 'timeout'));
  check('the timer for the old turn cannot fire again', m.rooms.expireMainTurn(m.code, endsAt) === null);
}

// ---------- offline players ----------
{
  const m = start(3);
  const [x, y, z] = m.main().order;
  m.rooms.setOffline(x);
  check('the active player going offline: their turn is passed at once', m.active() === y && m.main().hands[x].length === 3);
  m.rooms.mainAction(y, end);
  m.rooms.setOffline(z);
  check('someone whose turn comes up while they are offline is skipped (z is offline and active: the round completes, round 2 starts, x is offline too, so y is up)', m.main().round === 2 && m.active() === y && m.st().roundsPlayed === 1);
  check('the offline players keep their seat and their hand', m.st().players.length === 3 && m.main().hands[z].length === 3 && m.st().offlineIds.includes(z));
  const all = start(3);
  for (const id of all.ids) all.rooms.setOffline(id);
  check('a room where everybody is offline does not loop forever', all.st().phase === 'turns');
  const back = start(2);
  const first = back.active();
  back.rooms.setOffline(first); back.rooms.rejoin(first);
  check('coming back (rejoin) later gives the seat back: the hand is untouched', back.main().hands[first].length === 3 && !back.st().offlineIds.includes(first));
}

// ---------- leaving and kicking ----------
{
  const m = start(4);
  const order = m.main().order;
  const active = m.active();
  const handSize = m.main().hands[active].length;
  m.rooms.leave(active);
  check('the active player leaving: the turn passes, their hand goes to the discard pile, they are out of the order', m.active() !== active && !m.main().order.includes(active) && m.main().discard.length === handSize && m.st().players.length === 3 && m.st().phase === 'turns');
  const later = m.main().order[m.main().order.length - 1];
  m.rooms.leave(later);
  check('another leaving keeps the match going', m.st().phase === 'turns' && m.main().order.length === 2);
  const stayer = m.main().order[0];
  m.rooms.leave(m.main().order[1]);
  check(`with fewer than ${MIN_MAIN_PLAYERS} players left the match ends: back to the lobby, nothing remembered`, m.st().phase === 'lobby' && m.st().mainState === null && m.st().players.length === 1 && Object.keys(m.st().scores).length === 0 && m.st().readyIds.length === 0 && order.length === 4 && stayer !== undefined);

  const k = start(3);
  const host = k.ids[0], victim = k.ids[2];
  check('only the host can kick', errorOf(k.rooms.canKick(victim, k.ids[1])) === 'NOT_HOST' && k.rooms.canKick(host, victim).ok);
  check('the host cannot kick themselves or a stranger', errorOf(k.rooms.canKick(host, host)) === 'INVALID_SETTING' && errorOf(k.rooms.canKick(host, 'ghost')) === 'INVALID_SETTING');
  const kicked = k.rooms.leave(victim);
  check('a kicked player is removed like a leaver (the sockets layer takes their connection out)', kicked !== null && kicked.room !== null && !k.st().players.some((p) => p.id === victim) && k.st().phase === 'turns');
  check('...and may join again once the room is back in the lobby', (() => { k.rooms.returnToLobby(host); return k.rooms.join(k.code, player(victim)).ok; })());
  const lobbyKick = new RoomManager({ countdownMs: 0, miniGames: false });
  const lk = lobbyKick.create(player('H')); if (!lk.ok) throw new Error('x');
  lobbyKick.join(lk.room.code, player('G'));
  check('the host can kick in the lobby too', lobbyKick.canKick('H', 'G').ok);
}

// ---------- ending a match early, winning, the leaderboard ----------
{
  const m = start(3);
  check('only the host can end the match early', errorOf(m.rooms.returnToLobby(m.ids[1])) === 'NOT_HOST');
  check('the host ends it: back to the lobby, the match forgotten', m.rooms.returnToLobby(m.ids[0]).ok && m.st().phase === 'lobby' && m.st().mainState === null && m.st().roundsPlayed === 0);
  check('...and a new match can be started from there', (() => { for (const id of m.ids) m.rooms.setReady(id, true); m.rooms.finishCountdown(m.code, m.st().countdownEndsAt!); return m.st().phase === 'turns' && m.st().mainState !== null; })());
}
{
  const m = start(3);
  let guard = 0;
  while (m.st().phase === 'turns' && guard++ < 400) botTurn(m);
  const s = m.st();
  check('a whole match plays out to a winner: the leaderboard', s.phase === 'leaderboard' && s.mainState!.winnerId !== null);
  const winner = s.mainState!.winnerId!;
  const recipe = getRecipe(s.mainState!.recipes[winner]);
  check('the winner\'s bowl holds every ingredient of their recipe', recipe.ingredients.every((i) => s.mainState!.bowls[winner].some((c) => c.ingredient === i)));
  const view = personalize(s, m.ids.find((x) => x !== winner)!);
  check('now everyone\'s recipe is revealed to everyone', view.main!.recipes !== null && Object.keys(view.main!.recipes!).length === 3 && view.main!.winnerId === winner && view.main!.activeId === null);
  check('no more actions once someone has won', errorOf(m.rooms.mainAction(m.ids[0], draw)) === 'WRONG_PHASE');
  check('a room on the leaderboard can be joined (a new game is about to start)', m.rooms.join(m.code, player('late')).ok);
  check('only the host can start a new game', errorOf(m.rooms.newMatch(m.ids[1])) === 'NOT_HOST' && errorOf(m.rooms.newMatch(m.ids[0])) === 'none' && m.st().phase === 'lobby' && m.st().mainState === null);
  check('...which also means nobody keeps old points', Object.keys(m.st().scores).length === 0 && m.st().readyIds.length === 0);
  const m2 = start(2);
  while (m2.st().phase === 'turns') botTurn(m2);
  check('the host can close the room from the leaderboard', m2.rooms.close('P1').ok);
  check('a new game is refused outside the leaderboard', errorOf(start(2).rooms.newMatch('P1')) === 'WRONG_PHASE');
}

// ---------- the win sequence ----------
{
  const m = start(3, { winMs: 400 });
  let guard = 0;
  while (m.st().phase === 'turns' && guard++ < 400) botTurn(m);
  const s = m.st();
  check('a win starts the win sequence first, timed on the server clock', s.phase === 'win' && s.winStartsAt !== null && s.winEndsAt !== null && s.winEndsAt - s.winStartsAt === 400 && s.mainState!.winnerId !== null);
  const view = personalize(s, m.ids[1]);
  check('everyone already sees the winner and every recipe during it (the dish is about to be shown)', view.main!.winnerId === s.mainState!.winnerId && view.main!.recipes !== null && view.winEndsAt === s.winEndsAt);
  check('no actions, no joining, no new game and no close while it plays', errorOf(m.rooms.mainAction(m.ids[0], draw)) === 'WRONG_PHASE' && !m.rooms.join(m.code, player('late')).ok && errorOf(m.rooms.newMatch(m.ids[0])) === 'WRONG_PHASE' && !m.rooms.close(m.ids[0]).ok);
  check('a stale timer does nothing; the right one moves on to the leaderboard', m.rooms.finishWin(m.code, s.winEndsAt! + 1) === null && m.st().phase === 'win' && m.rooms.finishWin(m.code, s.winEndsAt!) !== null && m.st().phase === 'leaderboard' && m.st().winEndsAt === null);
  check('...and a second call (a late timer) changes nothing', m.rooms.finishWin(m.code, s.winEndsAt!) === null && m.st().phase === 'leaderboard');
  const loser = m.ids.find((x) => x !== s.mainState!.winnerId && x !== m.ids[0])!;
  const w = start(3, { winMs: 400 });
  while (w.st().phase === 'turns') botTurn(w);
  const other = w.ids.find((x) => x !== w.ids[0])!;
  check('someone leaving during the win sequence neither ends it nor changes the result', w.rooms.leave(other) !== undefined && w.st().phase === 'win' && w.st().mainState!.winnerId !== null);
  const e = start(3, { winMs: 400 });
  while (e.st().phase === 'turns') botTurn(e);
  check('the host can still end the match during it', e.rooms.returnToLobby(e.ids[0]).ok && e.st().phase === 'lobby' && e.st().winStartsAt === null && e.st().winEndsAt === null);
  void loser;
}

// ---------- the host picks the next mini-game ----------
{
  const m = start(3, { miniGames: true, rouletteMs: 1000, briefingMs: 1000 });
  const [host, other] = m.ids;
  check('only the host can pick the next mini-game', errorOf(m.rooms.setNextGame(other, 'tap-race')) === 'NOT_HOST');
  check('an unknown game is refused', errorOf(m.rooms.setNextGame(host, 'nope')) === 'INVALID_SETTING');
  check('the host picks one and everyone sees it', m.rooms.setNextGame(host, 'tap-race').ok && m.st().nextGame === 'tap-race');
  check('...and can go back to random', m.rooms.setNextGame(host, null).ok && m.st().nextGame === null);
  m.rooms.setNextGame(host, 'tap-race');
  for (let i = 0; i < 40 && m.st().phase === 'turns'; i++) botTurn(m);
  check('the round-end mini-game is the picked one, and the pick is used up', m.st().phase === 'roulette' && m.st().roulette?.gameId === 'tap-race' && m.st().nextGame === null);
}

// ---------- the arcade flow still has the old rules ----------
{
  const rooms = new RoomManager({ arcade: true, countdownMs: 0 });
  const made = rooms.create(player('A'));
  if (!made.ok) throw new Error('x');
  check('in the arcade flow the mode says so and the host can pick a mini-game (a new room starts on the Random tile)', made.room.mode === 'arcade' && made.room.settings.random && rooms.setSettings('A', { gameId: 'tap-race' }).ok && rooms.stateOf(made.room.code)!.settings.gameId === 'tap-race');
}

console.log(failures === 0 ? '\nAll main game room checks passed.' : `\n${failures} check(s) FAILED.`);
process.exit(failures === 0 ? 0 : 1);
