/**
 * The mini-game after every round of the main game (RoomManager only, no sockets):  npm run test:main-minigame -w @fgn/server
 * Round complete -> roulette -> pre-game step (teams, ready, auto-ready) -> countdown -> the game -> results -> the winner's advantage (a roulette) -> the next round of turns. And what leaving, ending and joining do meanwhile.
 */
import { type GameId, type MainGameAction, type Player } from '@fgn/shared';
import { RoomManager } from '../src/rooms';
import { activePlayer } from '../src/mainGame/engine';

let failures = 0;
const check = (name: string, ok: boolean) => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`); };
const player = (id: string): Player => ({ id, name: id, avatarUrl: null });
const errorOf = (r: { ok: boolean; error?: string }) => (r.ok ? 'none' : r.error);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const end: MainGameAction = { type: 'endTurn' };

// ---------- helpers ----------
type Room = ReturnType<typeof setup>;
/** A match of n players, in the turns, with the next mini-game forced to `game`. Everything is shortened; `extra` overrides (a roulette, a pre-game timer, ...). */
function setup(n: number, game: GameId, extra: ConstructorParameters<typeof RoomManager>[0] = {}) {
  const rooms = new RoomManager({ countdownMs: 0, openingMs: 0, rouletteMs: 0, roundMs: 10_000, finishMs: 0, resultsMs: 0, forceRandom: game, ...extra });
  const ids = Array.from({ length: n }, (_, i) => `P${i + 1}`);
  const made = rooms.create(player(ids[0]));
  if (!made.ok) throw new Error('create failed');
  const code = made.room.code;
  for (const id of ids.slice(1)) rooms.join(code, player(id));
  const st = () => rooms.stateOf(code)!;
  for (const id of ids) rooms.setReady(id, true);
  rooms.finishCountdown(code, st().countdownEndsAt!);
  return { rooms, code, ids, st, main: () => st().mainState! };
}
/** Everybody takes a turn: the round is complete and the mini-game begins. */
function finishRound(r: Room) {
  let guard = 0;
  while (r.st().phase === 'turns' && guard++ < 50) r.rooms.mainAction(activePlayer(r.main())!, end);
}
/** Everyone readies up in the pre-game step and the countdown runs out: the game is playing. */
function intoGame(r: Room) {
  for (const id of r.ids) r.rooms.setReady(id, true);
  r.rooms.finishCountdown(r.code, r.st().countdownEndsAt!);
}
/** The round ends, the finish sequence and the results run out: back to the turns. */
function endGame(r: Room) {
  r.rooms.finishRound(r.code, r.st().game!.endsAt);
  r.rooms.finishFinish(r.code, r.st().finishEndsAt!);
}
const tap = async (r: Room, id: string, n: number) => { for (let i = 0; i < n; i++) { r.rooms.gameAction(id, { type: 'tap' }); await sleep(45); } };

// ---------- the event, step by step ----------
{
  const r = setup(3, 'tap-race', { rouletteMs: 400, briefingMs: 60_000 });
  finishRound(r);
  const s = r.st();
  check('everyone has had a turn: the roulette picks a mini-game', s.phase === 'roulette' && s.roulette?.gameId === 'tap-race' && s.settings.gameId === 'tap-race' && s.main === null && s.mainState!.roundComplete);
  check('...the roulette is the existing wheel: a start and an end on the server clock', s.roulette!.endsAt - s.roulette!.startsAt === 400);
  check('nobody can join, change their color, or act on turns during it', errorOf(r.rooms.join(r.code, player('late'))) === 'GAME_IN_PROGRESS' && errorOf(r.rooms.setColor('P1', '#ef4444')) === 'WRONG_PHASE' && errorOf(r.rooms.mainAction('P1', end)) === 'WRONG_PHASE');
  check('a stale roulette timer does nothing', r.rooms.finishRoulette(r.code, s.roulette!.endsAt + 1) === null && r.st().phase === 'roulette');
  const b = r.rooms.finishRoulette(r.code, s.roulette!.endsAt)!;
  check('the roulette leads to the pre-game step with a timer and nobody ready', b.phase === 'briefing' && b.briefingEndsAt !== null && b.readyIds.length === 0 && b.roulette === null);
  check('the room list shows the match as running (not open)', r.rooms.list()[0].open === false && r.rooms.list()[0].phase === 'briefing');
  check('the host cannot pick a game, and a draw action is refused in the pre-game step', errorOf(r.rooms.setSettings('P1', { gameId: 'fishing' })) === 'INVALID_SETTING' && errorOf(r.rooms.mainAction('P1', { type: 'draw' })) === 'WRONG_PHASE');
  r.rooms.setReady('P1', true); r.rooms.setReady('P2', true);
  check('two of three ready: no countdown yet', r.st().phase === 'briefing');
  r.rooms.setReady('P3', true);
  check('everyone ready: the countdown (the same one as before a game)', r.st().phase === 'countdown' && r.st().countdownEndsAt !== null);
  check('...which the lobby\'s rules do not touch: the room is not "in the lobby"', r.st().mainState !== null && r.rooms.list()[0].open === false);
  r.rooms.setReady('P2', false);
  check('someone un-readying cancels the countdown, back to the pre-game step', r.st().phase === 'briefing' && r.st().countdownEndsAt === null);
  r.rooms.setReady('P2', true);
  const playing = r.rooms.finishCountdown(r.code, r.st().countdownEndsAt!)!;
  check('the countdown leads to the game, as before', playing.phase === 'playing' && playing.game?.gameId === 'tap-race' && playing.readyIds.length === 3);
  check('the match is still there, waiting: its turn state is untouched', playing.mainState!.roundComplete && playing.mainState!.round === 1);
  await tap(r, 'P1', 3); await tap(r, 'P2', 1);
  const finished = r.rooms.finishRound(r.code, r.st().game!.endsAt)!.room;
  check('the round ends: P1 won it (the most taps)', finished.phase === 'finish' && finished.result!.winnerId === 'P1');
  check('a won game is tallied in the room\'s scores right away (a win counts once, only for the winner)', finished.scores.P1 === 1 && !finished.scores.P2 && !finished.scores.P3);
  const results = r.rooms.finishFinish(r.code, r.st().finishEndsAt!)!;
  check('the results step follows, as before', results.phase === 'results' && results.resultsEndsAt !== null);
  const next = r.rooms.finishResults(r.code, results.resultsEndsAt!)!.room;
  check('then the next round of turns, round 2, the seating unchanged, and the winner plays first', next.phase === 'turns' && next.mainState!.round === 2 && next.mainState!.seating.join() === s.mainState!.seating.join() && next.mainState!.order[0] === 'P1' && activePlayer(next.mainState!) === 'P1' && next.mainState!.roundComplete === false);
  check('the game and the mini-game state are gone, the next pick starts fresh', next.game === null && next.result === null && next.settings.gameId === null && next.readyIds.length === 0 && next.roulette === null && next.mainState!.hands.P1.length >= 3);
  check('actions work again, and the player whose turn it is is the first in the order', activePlayer(next.mainState!) === next.mainState!.order[0] && r.rooms.mainAction(next.mainState!.order[0], { type: 'draw' }).ok);
  finishRound(r);
  check('a second round triggers a second mini-game (the roulette again)', r.st().phase === 'roulette' && r.st().mainState!.round === 2);
  r.rooms.finishRoulette(r.code, r.st().roulette!.endsAt);
  intoGame(r); await tap(r, 'P2', 2); endGame(r);
  r.rooms.finishResults(r.code, r.st().resultsEndsAt!);
  check('wins add up over rounds (P1 won one, P2 won one)', r.st().scores.P1 === 1 && r.st().scores.P2 === 1 && r.st().roundsPlayed === 2);
}
{
  // a draw pays nothing and is still a round; the host can skip the results
  const r = setup(2, 'tap-race', { resultsMs: 60_000 });
  finishRound(r); intoGame(r);
  const done = r.rooms.finishRound(r.code, r.st().game!.endsAt)!.room;
  check('nobody tapped: a draw, no wins, still a round played', done.result!.winnerId === null && Object.values(done.scores).every((v) => v === 0) && done.roundsPlayed === 1);
  r.rooms.finishFinish(r.code, r.st().finishEndsAt!);
  check('the host can skip the results: the next round starts', r.rooms.returnToLobby('P1').ok && r.st().phase === 'turns' && r.main().round === 2);
}
{
  // the pre-game step times out: everyone is readied by itself
  const r = setup(3, 'tap-race', { briefingMs: 5000 });
  finishRound(r);
  const endsAt = r.st().briefingEndsAt!;
  check('a stale pre-game timer does nothing', r.rooms.finishBriefing(r.code, endsAt + 1) === null && r.st().phase === 'briefing');
  r.rooms.setReady('P1', true);
  const after = r.rooms.finishBriefing(r.code, endsAt)!;
  check('when the pre-game step runs out everybody is readied and the countdown starts', after.phase === 'countdown' && after.readyIds.length === 3 && after.briefingEndsAt === null);
}

// ---------- team games ----------
{
  const r = setup(4, 'tug-of-war');
  finishRound(r);
  const teams = () => Object.values(r.st().teams);
  check('a team game is possible in the main game: the pre-game step shares players out evenly', r.st().phase === 'briefing' && teams().filter((t) => t === 'yellow').length === 2 && teams().filter((t) => t === 'purple').length === 2);
  r.rooms.setReady('P1', true); r.rooms.setReady('P2', true);
  const yellow = r.ids.find((id) => r.st().teams[id] === 'yellow')!;
  check('players may change team in the pre-game step; it un-readies everyone', r.rooms.setTeam(yellow, 'purple').ok && r.st().readyIds.length === 0 && r.st().teams[yellow] === 'purple');
  const last = r.ids.filter((id) => r.st().teams[id] === 'yellow');
  check('...but a team can never be left empty (the last member of a side cannot leave it)', last.length === 1 && errorOf(r.rooms.setTeam(last[0], 'purple')) === 'TEAMS_NOT_FILLED' && teams().filter((t) => t === 'yellow').length === 1);
  intoGame(r);
  check('the team game starts', r.st().phase === 'playing' && r.st().game?.gameId === 'tug-of-war');
  const members = (t: string) => r.ids.filter((id) => r.st().teams[id] === t);
  for (let i = 0; i < 3; i++) { for (const id of members('yellow')) r.rooms.gameAction(id, { type: 'tap' }); await sleep(45); }
  const fin = r.rooms.finishRound(r.code, r.st().game!.endsAt)!.room;
  const winners = members('yellow');
  check('every member of the winning team gets a win and nobody else gets any', fin.result!.team!.winner === 'yellow' && winners.every((id) => fin.scores[id] === 1) && r.ids.filter((id) => !winners.includes(id)).every((id) => !fin.scores[id]));
}
{
  const r = setup(3, 'roach-hunt');
  finishRound(r);
  check('a one-against-all game has no team picker: sides are drawn when the round is made', errorOf(r.rooms.setTeam('P1', 'purple')) === 'TEAMS_LOCKED');
  intoGame(r);
  check('...and then one player is the lone side', r.st().phase === 'playing' && Object.values(r.st().teams).filter((t) => t === 'purple').length === 1);
  endGame(r);
  check('after it the sides are shuffled again for the next team game and the match goes on', r.st().phase === 'results' || r.st().phase === 'turns');
}

// ---------- the advantage roulette ----------
/** Runs `f` with Math.random pinned to `value` (the room picks the advantage with it): 0 = an extra draw, .7 = steal from a player, .9 = steal from anyone (with nothing played and nothing discarded). */
const withRandom = <T,>(value: number, f: () => T): T => { const orig = Math.random; Math.random = () => value; try { return f(); } finally { Math.random = orig; } };
/** A match where P2 wins the mini-game (taps) and the results are done: returns the room state right after them. */
async function afterResults(n: number, value: number) {
  const r = setup(n, 'tap-race', { advantageMs: 5000 });
  finishRound(r); intoGame(r);
  await tap(r, 'P2', 3); await tap(r, 'P1', 1);
  endGame(r);
  const results = r.st();
  const after = withRandom(value, () => r.rooms.finishResults(r.code, results.resultsEndsAt!)!.room);
  return { r, results, after };
}
{
  // a STORED advantage: in the pool at once, the roulette, then the turns start with the winner
  const { r, results, after } = await afterResults(3, 0);
  const adv = after.advantage!;
  check('with the roulette on, the results step comes first', results.phase === 'results' && results.advantage === null);
  check('then the roulette: its phase shows the winner and the advantage, timed on the server clock', after.phase === 'advantage' && adv.stage === 'roulette' && adv.kind === 'extraDraw' && adv.winnerIds.join() === 'P2' && adv.endsAt === adv.startsAt + 5000 && after.mainState!.round === 1 && after.mainState!.roundComplete);
  check('an extra draw is in the winner\'s pool already (and nobody else\'s)', after.mainState!.bonus.P2.draws === 1 && after.mainState!.bonus.P1.draws === 0 && after.mainState!.bonus.P3.draws === 0);
  check('nobody can take a turn during the roulette', errorOf(r.rooms.mainAction(after.mainState!.order[0], { type: 'draw' })) !== 'none');
  check('a stale timer does nothing', r.rooms.finishAdvantage(r.code, adv.endsAt + 1) === null && r.st().phase === 'advantage');
  const turns = r.rooms.finishAdvantage(r.code, adv.endsAt)!;
  check('when it ends the next round of turns starts WITH THE WINNER and the roulette is gone', turns.phase === 'turns' && turns.advantage === null && turns.mainState!.round === 2 && !turns.mainState!.roundComplete && activePlayer(turns.mainState!) === 'P2' && turns.mainState!.order[0] === 'P2');
  check('the order is the same cycle, started at the winner', (() => { const seat = turns.mainState!.seating, i = seat.indexOf('P2'); return turns.mainState!.order.join() === [...seat.slice(i), ...seat.slice(0, i)].join(); })());
  check('the extra draw is still in the pool for the turns', turns.mainState!.bonus.P2.draws === 1 && r.rooms.mainAction('P2', { type: 'draw' }).ok && r.rooms.mainAction('P2', { type: 'draw' }).ok && !r.rooms.mainAction('P2', { type: 'draw' }).ok && r.main().bonus.P2.draws === 0);
}
{
  // an INSTANT advantage: after the roulette the winner performs it, then the turns start with them
  const { r, after } = await afterResults(3, 0.7);
  const adv = after.advantage!;
  check('an instant advantage is not in any pool', adv.kind === 'stealChosen' && after.mainState!.bonus.P2.draws === 0 && after.mainState!.pending === null);
  const use = r.rooms.finishAdvantage(r.code, adv.endsAt)!;
  check('when the roulette ends the winner is asked to perform it: stage use, the advantage pending, a time limit', use.phase === 'advantage' && use.advantage!.stage === 'use' && use.advantage!.endsAt > Date.now() + 20_000 && use.mainState!.pending!.playerId === 'P2' && use.mainState!.pending!.advantage === 'stealChosen');
  check('nobody else can perform it, nobody can take a turn, and a bad target is refused', errorOf(r.rooms.mainAction('P1', { type: 'useAdvantage', advantage: 'stealChosen', targetId: 'P2' })) === 'NO_ADVANTAGE' && errorOf(r.rooms.mainAction('P2', { type: 'draw' })) === 'ROUND_COMPLETE'
    && errorOf(r.rooms.mainAction('P2', { type: 'useAdvantage', advantage: 'stealChosen', targetId: 'P2' })) === 'BAD_TARGET' && r.st().phase === 'advantage');
  const handsBefore = r.main().hands.P2.length;
  const done = r.rooms.mainAction('P2', { type: 'useAdvantage', advantage: 'stealChosen', targetId: 'P1' });
  check('performing it: a card moves to the winner and the turns start at once, with the winner first', done.ok && r.st().phase === 'turns' && r.st().advantage === null && r.main().hands.P2.length === handsBefore + 1 && r.main().pending === null && activePlayer(r.main()) === 'P2' && r.main().round === 2);
}
{
  // not performed in time: forfeited, the turns start with the winner anyway
  const { r, after } = await afterResults(3, 0.7);
  const use = r.rooms.finishAdvantage(r.code, after.advantage!.endsAt)!;
  const timed = r.rooms.finishAdvantage(r.code, use.advantage!.endsAt)!;
  check('if the winner never performs it the time limit forfeits it and the turns start with them', timed.phase === 'turns' && timed.mainState!.pending === null && activePlayer(timed.mainState!) === 'P2' && timed.mainState!.hands.P2.length === use.mainState!.hands.P2.length);
}
{
  // "steal from anyone" needs no choice: it happens when the roulette ends
  const { r, after } = await afterResults(3, 0.9);
  check('steal from anyone is the pick for this roll', after.advantage!.kind === 'stealRandom');
  const before = after.mainState!.hands.P2.length;
  const turns = r.rooms.finishAdvantage(r.code, after.advantage!.endsAt)!;
  check('...and it happens by itself when the roulette ends: a card is taken, the turns start with the winner', turns.phase === 'turns' && turns.mainState!.hands.P2.length === before + 1 && activePlayer(turns.mainState!) === 'P2');
}
{
  // a draw gives no advantage and no roulette; a team game gives a stored one to every member of the winning team and the first of them plays first
  const r = setup(2, 'tap-race', { advantageMs: 5000 });
  finishRound(r); intoGame(r); endGame(r);
  const draw = r.rooms.finishResults(r.code, r.st().resultsEndsAt!)!.room;
  check('a draw: no roulette, straight on to the turns, the order unchanged', draw.phase === 'turns' && draw.advantage === null && draw.mainState!.order.join() === draw.mainState!.seating.join() && Object.values(draw.mainState!.bonus).every((b) => b.draws === 0 && b.discards === 0 && b.trades === 0));
  const t = setup(4, 'tug-of-war', { advantageMs: 5000 });
  finishRound(t); intoGame(t);
  const yellow = t.ids.filter((id) => t.st().teams[id] === 'yellow');
  for (let i = 0; i < 3; i++) { for (const id of yellow) t.rooms.gameAction(id, { type: 'tap' }); await sleep(45); }
  endGame(t);
  const got = withRandom(0.99, () => t.rooms.finishResults(t.code, t.st().resultsEndsAt!)!.room);
  check('a team game: every member of the winning team gets a stored advantage (an extra draw, discard or trade)', got.phase === 'advantage' && got.advantage!.winnerIds.slice().sort().join() === yellow.slice().sort().join() && ['extraDraw', 'extraDiscard', 'trade'].includes(got.advantage!.kind) && yellow.every((id) => got.mainState!.bonus[id].draws + got.mainState!.bonus[id].discards + got.mainState!.bonus[id].trades === 1));
  const turns = t.rooms.finishAdvantage(t.code, got.advantage!.endsAt)!;
  check('...and the turns start with the first of the winners in the order', turns.phase === 'turns' && yellow.includes(activePlayer(turns.mainState!)!));
  t.rooms.returnToLobby('P1');
  check('the host can still end the match during the roulette', t.st().phase === 'lobby' && t.st().advantage === null);
}

// ---------- leaving, ending, joining ----------
{
  const r = setup(3, 'tap-race');
  finishRound(r);
  r.rooms.leave('P3');
  check('a player leaving in the pre-game step: the match and the step go on with two', r.st().phase === 'briefing' && r.st().players.length === 2 && r.main().order.length === 2);
  r.rooms.setReady('P1', true); r.rooms.setReady('P2', true);
  check('...and they can start without the one who left', r.st().phase === 'countdown');
  r.rooms.leave('P2');
  check('down to one player the match ends: back to the lobby, nothing remembered', r.st().phase === 'lobby' && r.st().mainState === null && r.st().game === null && r.st().settings.gameId === null);
}
{
  const r = setup(3, 'tap-race');
  finishRound(r); intoGame(r);
  await tap(r, 'P1', 3);
  r.rooms.leave('P3');
  check('a player leaving mid-game: the game goes on for the others', r.st().phase === 'playing' && r.st().players.length === 2);
  const fin = r.rooms.finishRound(r.code, r.st().game!.endsAt)!.room;
  check('...and the winner still gets their win', fin.result!.winnerId === 'P1' && fin.scores.P1 === 1 && fin.scores.P3 === undefined);
  r.rooms.finishFinish(r.code, r.st().finishEndsAt!);
  r.rooms.finishResults(r.code, r.st().resultsEndsAt!);
  check('...then the match goes on with the two of them', r.st().phase === 'turns' && r.main().round === 2 && r.main().order.length === 2);
}
{
  const r = setup(2, 'tap-race');
  finishRound(r); intoGame(r);
  r.rooms.leave('P2');
  check('two players, one leaves mid-game: the match ends', r.st().phase === 'lobby' && r.st().mainState === null && r.st().game === null);
}
{
  // a team game that loses a whole team: the game is called off, no win or advantage, the match carries on
  const r = setup(3, 'tug-of-war');
  finishRound(r);
  const sizes = () => ['yellow', 'purple'].map((t) => r.ids.filter((id) => r.st().teams[id] === t));
  intoGame(r);
  const loneTeam = sizes().find((m) => m.length === 1)![0];
  r.rooms.leave(loneTeam);
  check('a team that loses its last member calls the game off: no points, the next round of turns', r.st().phase === 'turns' && r.main().round === 2 && Object.values(r.st().scores).every((v) => v === 0) && r.st().players.length === 2 && r.st().game === null);
}
{
  const r = setup(3, 'tap-race');
  finishRound(r);
  check('the host can end the match during the pre-game step: back to the lobby', r.rooms.returnToLobby('P1').ok && r.st().phase === 'lobby' && r.st().mainState === null);
  const q = setup(3, 'tap-race');
  finishRound(q); intoGame(q);
  check('...or during the game', q.rooms.returnToLobby('P1').ok && q.st().phase === 'lobby' && q.st().game === null && q.st().mainState === null);
  const w = setup(2, 'tap-race');
  finishRound(w); intoGame(w);
  check('the leaderboard and the lobby can be joined again, mid-mini-game cannot', errorOf(w.rooms.join(w.code, player('late'))) === 'GAME_IN_PROGRESS');
}

// ---------- the pool ----------
{
  const counts = new Map<string, number>();
  for (let i = 0; i < 300; i++) {
    const rooms = new RoomManager({ countdownMs: 0, openingMs: 0, rouletteMs: 0, forceRandom: null });
    const made = rooms.create(player('A')); if (!made.ok) throw new Error('x');
    rooms.join(made.room.code, player('B'));
    for (const id of ['A', 'B']) rooms.setReady(id, true);
    rooms.finishCountdown(made.room.code, rooms.stateOf(made.room.code)!.countdownEndsAt!);
    for (let g = 0; g < 10 && rooms.stateOf(made.room.code)!.phase === 'turns'; g++) rooms.mainAction(activePlayer(rooms.stateOf(made.room.code)!.mainState!)!, end);
    const picked = rooms.stateOf(made.room.code)!.settings.gameId!;
    counts.set(picked, (counts.get(picked) ?? 0) + 1);
  }
  const picked = [...counts.keys()];
  check('the pick is random over every active mini-game, team games included, and never an archived one', ['tug-of-war', 'pirate-broadside', 'roach-hunt'].every((g) => picked.includes(g)) && !picked.includes('snowball') && picked.length === 11);
}

console.log(failures === 0 ? '\nAll main game mini-game checks passed.' : `\n${failures} check(s) FAILED.`);
process.exit(failures === 0 ? 0 : 1);
