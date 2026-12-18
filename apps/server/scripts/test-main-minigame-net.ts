/**
 * One round of the main game over real sockets, mini-game included:  npm run test:main-minigame-net -w @fgn/server
 * Turns -> roulette -> pre-game step -> countdown -> loading -> the game (Tap Race, forced) -> results with VP -> the next round of turns.
 */
import type { AddressInfo } from 'node:net';
import { io, type Socket } from 'socket.io-client';
import type { Ack, ClientToServerEvents, JoinResult, RoomPhase, RoomState, ServerToClientEvents } from '@fgn/shared';
import { createGameServer } from '../src/server';

type Client = Socket<ServerToClientEvents, ClientToServerEvents>;
let failures = 0;
const check = (name: string, ok: boolean) => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`); };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const httpServer = createGameServer('http://localhost:5173', {
  countdownMs: 60, openingMs: 60, rouletteMs: 150, briefingMs: 400, startingMs: 100, startingMaxMs: 300, introMs: 0, snowballMs: 2000, roundMs: 1500, finishMs: 60, resultsMs: 150, forceRandom: 'tap-race', reconnectGraceMs: 0,
});
await new Promise<void>((r) => httpServer.listen(0, r));
const serverUrl = `http://localhost:${(httpServer.address() as AddressInfo).port}`;

interface P { socket: Client; id: string; latest: RoomState | null; phases: RoomPhase[] }
const all: Client[] = [];
async function connect(name: string): Promise<P> {
  const socket: Client = io(serverUrl, { auth: { guestName: name }, transports: ['websocket'], reconnection: false });
  all.push(socket);
  const p: P = { socket, id: '', latest: null, phases: [] };
  socket.on('room:state', (s) => { p.latest = s; if (p.phases[p.phases.length - 1] !== s.phase) p.phases.push(s.phase); });
  await new Promise<void>((resolve, reject) => { socket.on('connect', resolve); socket.on('connect_error', reject); });
  return p;
}
const ack = (p: P, res: Ack<JoinResult>) => { if (res.ok) { p.id = res.data.playerId; p.latest = res.data.room; } return res; };
const until = async (p: P, test: (s: RoomState) => boolean, ms = 8000) => { for (let t = 0; t < ms; t += 20) { if (p.latest && test(p.latest)) return true; await sleep(20); } return false; };
const cmd = (emit: (r: (a: Ack<null>) => void) => void) => new Promise<Ack<null>>((r) => emit(r));

try {
  const a = await connect('Ann'), b = await connect('Bob');
  const made = await new Promise<Ack<JoinResult>>((r) => a.socket.emit('room:create', (res) => r(ack(a, res))));
  const code = made.ok ? made.data.room.code : '';
  await new Promise<Ack<JoinResult>>((r) => b.socket.emit('room:join', code, (res) => r(ack(b, res))));
  for (const p of [a, b]) await cmd((r) => p.socket.emit('player:ready', true, r));
  check('the match starts and the turns begin', await until(a, (s) => s.phase === 'turns'));
  // everyone takes a turn
  for (let i = 0; i < 2; i++) {
    await until(a, (s) => s.main?.activeId !== null && s.phase === 'turns');
    const who = [a, b].find((p) => p.id === a.latest!.main!.activeId)!;
    check(`turn ${i + 1}: the player ends their turn`, (await cmd((r) => who.socket.emit('main:action', { type: 'endTurn' }, r))).ok);
  }
  check('the round is complete: the roulette picks the (forced) mini-game for everyone', await until(a, (s) => s.phase === 'roulette' && s.roulette?.gameId === 'tap-race') && await until(b, (s) => s.phase === 'roulette'));
  check('...then the pre-game step, with a game and a timer', await until(a, (s) => s.phase === 'briefing' && s.briefingEndsAt !== null && s.settings.gameId === 'tap-race'));
  check('one player readies up and the other never does: the timer readies them and the countdown starts', (await cmd((r) => a.socket.emit('player:ready', true, r))).ok && await until(a, (s) => s.phase === 'countdown' && s.readyIds.length === 2));
  check('then the loading step and the game itself', await until(a, (s) => s.phase === 'playing' && s.game?.gameId === 'tap-race'));
  await sleep(500); // (no phone reports loaded here, so the loading step waited for its limit; the game only listens once the loading page has lifted and GO has come)
  // only Ann taps
  for (let i = 0; i < 5; i++) { a.socket.emit('game:action', { type: 'tap' }); await sleep(60); }
  check('the round ends on its timer and the winner gets 3 VP, in the result and in the scores', await until(a, (s) => s.phase === 'finish' && s.result?.vp?.[a.id] === 3) && a.latest!.scores[a.id] === 3 && !a.latest!.scores[b.id]);
  check('the results follow, and then the next round of turns', await until(a, (s) => s.phase === 'results') && await until(b, (s) => s.phase === 'turns' && s.main!.round === 2));
  check('the VP are kept: both players see everybody\'s VP in their main view', b.latest!.main!.players[a.id].vp === 3 && b.latest!.main!.players[b.id].vp === 0 && a.latest!.scores[a.id] === 3);
  check('the phases went in the expected order', a.phases.join('>').includes('turns>roulette>briefing>countdown>starting>playing>finish>results>turns'));
  check('the hands survived the mini-game', a.latest!.main!.you!.hand.length >= 3);
} finally {
  all.forEach((s) => s.close());
  httpServer.close();
}
console.log(failures === 0 ? '\nAll main game mini-game network checks passed.' : `\n${failures} check(s) FAILED.`);
process.exit(failures === 0 ? 0 : 1);
