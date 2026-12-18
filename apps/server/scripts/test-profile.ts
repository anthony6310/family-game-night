/**
 * Name and avatar editing in the lobby (MVP 1), with real socket clients against an in-process server:
 *   npm run test:profile -w @fgn/server
 * Covers: changing the name / the avatar / both, what others see, what is refused (and that a refusal changes nothing), the lobby-only rule, and that colors are untouched.
 */
import type { AddressInfo } from 'node:net';
import { io, type Socket } from 'socket.io-client';
import type { Ack, ClientToServerEvents, JoinResult, RoomState, ServerToClientEvents } from '@fgn/shared';
import { createGameServer } from '../src/server';

type Client = Socket<ServerToClientEvents, ClientToServerEvents>;
let failures = 0;
const check = (name: string, ok: boolean) => {
  if (!ok) failures++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`);
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const httpServer = createGameServer('http://localhost:5173', { arcade: true, countdownMs: 50, roundMs: 5000, finishMs: 50, resultsMs: 60_000, reconnectGraceMs: 0 });
await new Promise<void>((r) => httpServer.listen(0, r));
const serverUrl = `http://localhost:${(httpServer.address() as AddressInfo).port}`;

interface P { socket: Client; id: string; latest: RoomState | null }
const all: Client[] = [];
async function player(name: string, avatar = 'fox'): Promise<P> {
  const socket: Client = io(serverUrl, { auth: { guestName: name, avatar }, transports: ['websocket'], reconnection: false });
  all.push(socket);
  await new Promise<void>((resolve, reject) => { socket.on('connect', resolve); socket.on('connect_error', reject); });
  const p: P = { socket, id: '', latest: null };
  socket.on('room:state', (s) => { p.latest = s; });
  return p;
}
const ack = (p: P, res: Ack<JoinResult>) => { if (res.ok) { p.id = res.data.playerId; p.latest = res.data.room; } return res; };
const create = (p: P) => new Promise<Ack<JoinResult>>((r) => p.socket.emit('room:create', (res) => r(ack(p, res))));
const join = (p: P, code: string) => new Promise<Ack<JoinResult>>((r) => p.socket.emit('room:join', code, (res) => r(ack(p, res))));
const profile = (p: P, change: object) => new Promise<Ack<null>>((r) => p.socket.emit('player:profile', change as never, r));
const cmd = (emit: (r: (a: Ack<null>) => void) => void) => new Promise<Ack<null>>((r) => emit(r));
const seen = (viewer: P, id: string) => viewer.latest?.players.find((x) => x.id === id);

try {
  const host = await player('Host');
  const bob = await player('Bob', 'panda');
  const made = await create(host);
  const code = made.ok ? made.data.room.code : '';
  await join(bob, code);
  await sleep(50);
  const colorBefore = host.latest!.colors[bob.id];

  check('a player starts with the name and avatar they connected with', seen(host, bob.id)?.name === 'Bob' && seen(host, bob.id)?.avatarUrl === '/avatars/panda.svg');

  const renamed = await profile(bob, { name: '  Robert   the  Great ' });
  await sleep(50);
  check('changing the name is accepted, cleaned, and seen by the others at once', renamed.ok && seen(host, bob.id)?.name === 'Robert the Great');
  check('...and the avatar did not change', seen(host, bob.id)?.avatarUrl === '/avatars/panda.svg');

  const reAvatar = await profile(bob, { avatar: 'cat' });
  await sleep(50);
  check('changing only the avatar works', reAvatar.ok && seen(host, bob.id)?.avatarUrl === '/avatars/cat.svg' && seen(host, bob.id)?.name === 'Robert the Great');

  const both = await profile(bob, { name: 'Bobby', avatar: 'robot' });
  await sleep(50);
  check('changing both at once works', both.ok && seen(host, bob.id)?.name === 'Bobby' && seen(host, bob.id)?.avatarUrl === '/avatars/robot.svg');
  check('a profile change keeps the player\'s place in the join order and their color', host.latest!.players.map((p) => p.id).join() === [host.id, bob.id].join() && host.latest!.colors[bob.id] === colorBefore);

  const bad = [
    ['an empty name', { name: '' }], ['a name of only spaces and invisible characters', { name: ' ​‮ ' }], ['a name that is not text', { name: 7 }],
    ['an avatar that is not a preset', { avatar: '/avatars/fox.svg' }], ['an avatar made of a path trick', { avatar: '../secret' }], ['a good name with a bad avatar', { name: 'Fine', avatar: 'nope' }],
  ] as const;
  for (const [label, change] of bad) {
    const res = await profile(bob, change);
    await sleep(30);
    check(`${label} is refused and changes nothing`, !res.ok && res.error === 'INVALID_PROFILE' && seen(host, bob.id)?.name === 'Bobby' && seen(host, bob.id)?.avatarUrl === '/avatars/robot.svg');
  }
  const none = await profile(bob, {});
  check('a change with nothing in it is harmless', none.ok && seen(host, bob.id)?.name === 'Bobby');
  const junk = await new Promise<Ack<null>>((r) => bob.socket.emit('player:profile', 'not an object' as never, r));
  check('a payload that is not an object is harmless', junk.ok);

  // The lobby-only rule: once a round is running nobody can change their name.
  await cmd((r) => host.socket.emit('room:settings', { gameId: 'tap-race' }, r));
  await cmd((r) => host.socket.emit('player:ready', true, r));
  await cmd((r) => bob.socket.emit('player:ready', true, r));
  for (let i = 0; i < 60 && bob.latest?.phase !== 'playing'; i++) await sleep(50);
  check('the round started (setup for the next check)', bob.latest?.phase === 'playing');
  const late = await profile(bob, { name: 'Sneaky' });
  check('during a round the profile cannot be changed', !late.ok && late.error === 'WRONG_PHASE' && seen(host, bob.id)?.name === 'Bobby');

  const stranger = await player('Stranger');
  const outside = await profile(stranger, { name: 'Nobody' });
  check('someone who is not in a room cannot use it', !outside.ok && outside.error === 'NOT_IN_ROOM');
} finally {
  all.forEach((s) => s.close());
  httpServer.close();
}
console.log(failures === 0 ? '\nAll profile checks passed.' : `\n${failures} check(s) FAILED.`);
process.exit(failures === 0 ? 0 : 1);
