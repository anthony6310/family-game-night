/**
 * An instant advantage over real sockets:  npm run test:main-advantage-net -w @fgn/server
 * A round of turns -> Tap Race -> the winner's roulette -> the winner steals a card from the other player -> the turns start with the winner.
 */
import type { AddressInfo } from 'node:net';
import { io, type Socket } from 'socket.io-client';
import type { Ack, ClientToServerEvents, JoinResult, RoomState, ServerToClientEvents } from '@fgn/shared';
import { createGameServer } from '../src/server';

type Client = Socket<ServerToClientEvents, ClientToServerEvents>;
let failures = 0;
const check = (name: string, ok: boolean) => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`); };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const httpServer = createGameServer('http://localhost:5173', {
  countdownMs: 60, openingMs: 60, rouletteMs: 100, briefingMs: 300, startingMs: 100, startingMaxMs: 300, introMs: 0, snowballMs: 2000, roundMs: 1200, finishMs: 60, resultsMs: 100, advantageMs: 300, forceRandom: 'tap-race', reconnectGraceMs: 0,
});
await new Promise<void>((r) => httpServer.listen(0, r));
const serverUrl = `http://localhost:${(httpServer.address() as AddressInfo).port}`;
interface P { socket: Client; id: string; latest: RoomState | null }
const all: Client[] = [];
async function connect(name: string): Promise<P> {
  const socket: Client = io(serverUrl, { auth: { guestName: name }, transports: ['websocket'], reconnection: false });
  all.push(socket);
  const p: P = { socket, id: '', latest: null };
  socket.on('room:state', (s) => { p.latest = s; });
  await new Promise<void>((resolve, reject) => { socket.on('connect', resolve); socket.on('connect_error', reject); });
  return p;
}
const ack = (p: P, res: Ack<JoinResult>) => { if (res.ok) { p.id = res.data.playerId; p.latest = res.data.room; } return res; };
const until = async (p: P, test: (s: RoomState) => boolean, ms = 8000) => { for (let t = 0; t < ms; t += 20) { if (p.latest && test(p.latest)) return true; await sleep(20); } return false; };
const cmd = (emit: (r: (a: Ack<null>) => void) => void) => new Promise<Ack<null>>((r) => emit(r));
const realRandom = Math.random;

try {
  const a = await connect('Ann'), b = await connect('Bob');
  const made = await new Promise<Ack<JoinResult>>((r) => a.socket.emit('room:create', (res) => r(ack(a, res))));
  const code = made.ok ? made.data.room.code : '';
  await new Promise<Ack<JoinResult>>((r) => b.socket.emit('room:join', code, (res) => r(ack(b, res))));
  for (const p of [a, b]) await cmd((r) => p.socket.emit('player:ready', true, r));
  await until(a, (s) => s.phase === 'turns');
  for (let i = 0; i < 2; i++) {
    await until(a, (s) => s.main?.activeId !== null && s.phase === 'turns');
    const who = [a, b].find((p) => p.id === a.latest!.main!.activeId)!;
    await cmd((r) => who.socket.emit('main:action', { type: 'endTurn' }, r));
    await sleep(30);
  }
  await until(a, (s) => s.phase === 'briefing');
  for (const p of [a, b]) await cmd((r) => p.socket.emit('player:ready', true, r));
  await until(a, (s) => s.phase === 'playing');
  await sleep(500);
  Math.random = () => 0.7; // (the advantage picked when the results are done: "steal from a player")
  for (let i = 0; i < 5; i++) { b.socket.emit('game:action', { type: 'tap' }); await sleep(60); }
  check('the roulette shows the winner (Bob) a steal-from-a-player advantage', await until(a, (s) => s.phase === 'advantage' && s.advantage?.stage === 'roulette') && a.latest!.advantage!.winnerIds.join() === b.id && a.latest!.advantage!.kind === 'stealChosen');
  Math.random = realRandom;
  check('when it ends the winner is asked to perform it (everyone sees what is pending)', await until(b, (s) => s.advantage?.stage === 'use' && s.main?.pending?.playerId === b.id) && a.latest!.main!.pending?.advantage === 'stealChosen');
  const handBefore = b.latest!.main!.you!.hand.length, theirBefore = a.latest!.main!.you!.hand.length;
  const res = await cmd((r) => b.socket.emit('main:action', { type: 'useAdvantage', advantage: 'stealChosen', targetId: a.id }, r));
  check('Bob steals a card from Ann: accepted', res.ok);
  check('the turns start with Bob; he has one more card and Ann one fewer', await until(a, (s) => s.phase === 'turns' && s.main?.activeId === b.id && s.advantage === null) && await until(b, (s) => s.main!.you!.hand.length === handBefore + 1) && a.latest!.main!.you!.hand.length === theirBefore - 1 && a.latest!.main!.pending === null);
} finally {
  Math.random = realRandom;
  for (const s of all) s.close();
  httpServer.close();
}
console.log(failures === 0 ? '\nAll advantage network checks passed.' : `\n${failures} check(s) FAILED.`);
process.exit(failures === 0 ? 0 : 1);
