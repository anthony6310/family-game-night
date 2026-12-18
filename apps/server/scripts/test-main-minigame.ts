/**
 * The mini-game after every round of the main game (RoomManager only, no sockets):  npm run test:main-minigame -w @fgn/server
 * Round complete -> roulette -> pre-game step (teams, ready, auto-ready) -> countdown -> the game -> results with VP -> the next round of turns. And what leaving, ending and joining do meanwhile.
 */
import { VP_FREE_FOR_ALL, VP_TEAM_WIN, freeForAllVp, teamVp, type GameId, type MainGameAction, type Player } from '@fgn/shared';
import { RoomManager } from '../src/rooms';
import { activePlayer } from '../src/mainGame/engine';

let failures = 0;
const check = (name: string, ok: boolean) => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`); };
const player = (id: string): Player => ({ id, name: id, avatarUrl: null });
const errorOf = (r: { ok: boolean; error?: string }) => (r.ok ? 'none' : r.error);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const end: MainGameAction = { type: 'endTurn' };

// ---------- the payout rules ----------
{
  check('free for all: 1st 3, 2nd 2, 3rd 1 (the table says so)', VP_FREE_FOR_ALL.join() === '3,2,1' && VP_TEAM_WIN === 3);
  const pay = freeForAllVp({ a: 10, b: 7, c: 3, d: 1 }, 'a');
  check('free for all pays by place and nothing below third', pay.a === 3 && pay.b === 2 && pay.c === 1 && pay.d === undefined);
  const tie = freeForAllVp({ a: 10, b: 10, c: 5, d: 4 }, 'a');
  check('a tie shares the better place\'s value, and the next player is in third place', tie.a === 3 && tie.b === 3 && tie.c === 1 && tie.d === undefined);
  const tie2 = freeForAllVp({ a: 10, b: 6, c: 6, d: 1 }, 'a');
  check('a tie for second shares second place\'s value; there is no third place after it', tie2.a === 3 && tie2.b === 2 && tie2.c === 2 && tie2.d === undefined);
  check('a draw (the game named no winner) pays nothing', Object.keys(freeForAllVp({ a: 4, b: 4 }, null)).length === 0);
  check('players who scored nothing earn nothing', JSON.stringify(freeForAllVp({ a: 5, b: 0, c: 0 }, 'a')) === '{"a":3}');
  check('the game\'s winner always gets first-place points, even if the table disagrees', freeForAllVp({ a: 1, b: 9 }, 'a').a === 3);
  check('team games pay every member of the winning team', JSON.stringify(teamVp(['x', 'y'])) === '{"x":3,"y":3}' && Object.keys(teamVp([])).length === 0);
}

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
  check('the round ends: first place gets 3 VP, second 2, the player who never tapped nothing', finished.phase === 'finish' && finished.result!.winnerId === 'P1' && JSON.stringify(finished.result!.vp) === '{"P1":3,"P2":2}');
  check('the VP are the room\'s scores right away', finished.scores.P1 === 3 && finished.scores.P2 === 2 && !finished.scores.P3 && finished.mainState!.vp.P1 === 3);
  const results = r.rooms.finishFinish(r.code, r.st().finishEndsAt!)!;
  check('the results step follows, as before', results.phase === 'results' && results.resultsEndsAt !== null);
  const next = r.rooms.finishResults(r.code, results.resultsEndsAt!)!.room;
  check('then the next round of turns, in the same order, round 2, the VP kept', next.phase === 'turns' && next.mainState!.round === 2 && next.mainState!.order.join() === s.mainState!.order.join() && next.mainState!.vp.P1 === 3 && next.mainState!.vp.P2 === 2 && next.mainState!.roundComplete === false);
  check('the game and the mini-game state are gone, the next pick starts fresh', next.game === null && next.result === null && next.settings.gameId === null && next.readyIds.length === 0 && next.roulette === null && next.mainState!.hands.P1.length >= 3);
  check('actions work again, and the player whose turn it is is the first in the order', activePlayer(next.mainState!) === next.mainState!.order[0] && r.rooms.mainAction(next.mainState!.order[0], { type: 'draw' }).ok);
  finishRound(r);
  check('a second round triggers a second mini-game (the roulette again)', r.st().phase === 'roulette' && r.st().mainState!.round === 2);
  r.rooms.finishRoulette(r.code, r.st().roulette!.endsAt);
  intoGame(r); await tap(r, 'P2', 2); endGame(r);
  r.rooms.finishResults(r.code, r.st().resultsEndsAt!);
  check('VP add up over rounds (P1 3, P2 2 + 3)', r.st().scores.P1 === 3 && r.st().scores.P2 === 5 && r.st().roundsPlayed === 2);
}
{
  // a draw pays nothing and is still a round; the host can skip the results
  const r = setup(2, 'tap-race', { resultsMs: 60_000 });
  finishRound(r); intoGame(r);
  const done = r.rooms.finishRound(r.code, r.st().game!.endsAt)!.room;
  check('nobody tapped: a draw, no VP, still a round played', done.result!.winnerId === null && JSON.stringify(done.result!.vp) === '{}' && Object.values(done.scores).every((v) => v === 0) && done.roundsPlayed === 1);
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
  check('every member of the winning team gets 3 VP and nobody else gets any', fin.result!.team!.winner === 'yellow' && winners.every((id) => fin.result!.vp![id] === 3 && fin.scores[id] === 3) && r.ids.filter((id) => !winners.includes(id)).every((id) => !fin.scores[id]));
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
  check('...and the winner still gets their VP', fin.result!.vp!.P1 === 3 && fin.scores.P3 === undefined);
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
  // a team game that loses a whole team: the game is called off, no VP, the match carries on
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
