/**
 * Exercises rooms end to end with real socket clients against an in-process server:
 *   npm run test:rooms -w @fgn/server
 * Covers: handshake identity (name, avatar, signed token, bad input), create+join, live updates,
 * host reassignment, the 8-player cap, and room cleanup. (There are no accounts: every player is identified by a signed token.)
 */
import type { AddressInfo } from 'node:net';
import { io, type Socket } from 'socket.io-client';
import { AVATARS, type Ack, type ClientToServerEvents, type JoinResult, type RoomState, type ServerToClientEvents } from '@fgn/shared';
import { createGameServer } from '../src/server';

type Client = Socket<ServerToClientEvents, ClientToServerEvents>;
let failures = 0;
const check = (name: string, ok: boolean) => {
  if (!ok) failures++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`);
};

// ---- tiny helpers ----
const httpServer = createGameServer('http://localhost:5173', { reconnectGraceMs: 0 }); // (closing a connection means "leave" here: no grace period, see test-reconnect.ts for the real one)
await new Promise<void>((r) => httpServer.listen(0, r)); // port 0 = pick any free port
const serverUrl = `http://localhost:${(httpServer.address() as AddressInfo).port}`;

const connect = (auth: object) =>
  new Promise<Client>((resolve, reject) => {
    const s: Client = io(serverUrl, { auth, transports: ['websocket'], reconnection: false });
    s.on('connect', () => resolve(s));
    s.on('connect_error', (e) => { s.close(); reject(e); });
  });
const rejected = (auth: object) => connect(auth).then((s) => { s.close(); return false; }, () => true);
const create = (s: Client) => new Promise<Ack<JoinResult>>((r) => s.emit('room:create', r));
const join = (s: Client, code: string) => new Promise<Ack<JoinResult>>((r) => s.emit('room:join', code, r));
const nextState = (s: Client) => new Promise<RoomState>((r) => s.once('room:state', r));
const guest = (name: string) => connect({ guestName: name });

// Connects as a player and also returns the signed identity token the server hands out (a browser keeps it, so a refresh is the same player).
async function withToken(auth: object) {
  const s: Client = io(serverUrl, { auth, transports: ['websocket'], reconnection: false });
  const token = new Promise<string>((r) => s.once('guest:token', r));
  await new Promise<void>((resolve, reject) => { s.on('connect', resolve); s.on('connect_error', reject); });
  return { socket: s, token: await token };
}

const sockets: Client[] = [];
try {
  // ---- handshake ----
  check('empty guest name is rejected', await rejected({ guestName: '   ' }));
  check('a name that is not text is rejected', await rejected({ guestName: 42 }));
  check('a name made only of invisible characters is rejected', await rejected({ guestName: '\u200B\u202E \u0007' }));
  check('a missing name is rejected', await rejected({}));

  // ---- create + join ----
  const host = await guest('Host'); sockets.push(host);
  const made = await create(host);
  const code = made.ok ? made.data.room.code : '';
  check('create returns a 4-char code with the creator as host', made.ok && /^[A-Z2-9]{4}$/.test(code) && made.data.room.hostId === made.data.playerId);
  check('creating a second room while in one is rejected', (await create(host)).ok === false);

  check('joining an unknown code fails', (await join(await guest('Lost').then((s) => (sockets.push(s), s)), 'ZZZZ')).ok === false);

  const bob = await guest('Bob'); sockets.push(bob);
  const hostUpdate = nextState(host);
  const bobJoin = await join(bob, code.toLowerCase()); // lowercase on purpose: codes are case-insensitive
  check('guest joins using a lowercase code', bobJoin.ok && bobJoin.data.room.players.length === 2);
  check('host is notified live when someone joins', (await hostUpdate).players.length === 2);

  // ---- identity: the server cleans the name, checks the avatar, and a signed token keeps a player the same player ----
  const tidy = await withToken({ guestName: '  \u202EAda\u0007   Lovelace and a very long surname indeed ', avatar: 'fox' }); sockets.push(tidy.socket);
  const tidyJoin = await create(tidy.socket);
  const tidyPlayer = tidyJoin.ok ? tidyJoin.data.room.players.find((p) => p.id === tidyJoin.data.playerId) : undefined;
  check('a name is cleaned (control and direction characters removed, spaces tidied, cut to 20)', tidyPlayer?.name === 'Ada Lovelace and a v');
  check('a valid avatar id gives that preset picture', tidyPlayer?.avatarUrl === '/avatars/fox.svg');
  const oddAuth = await withToken({ guestName: 'Odd', avatar: '/avatars/../../etc/passwd' }); sockets.push(oddAuth.socket);
  const oddJoin = await create(oddAuth.socket);
  const oddPlayer = oddJoin.ok ? oddJoin.data.room.players.find((p) => p.id === oddJoin.data.playerId) : undefined;
  check('an avatar that is not a preset is replaced by a preset (never used as a picture address)', Boolean(oddPlayer?.avatarUrl && AVATARS.some((a) => a.url === oddPlayer.avatarUrl)));
  const forged = await withToken({ guestName: 'Forger', guestToken: 'guest_00000000-0000-0000-0000-000000000000.nope' }); sockets.push(forged.socket);
  check('a forged identity token is ignored: the player gets a fresh identity', forged.token.startsWith('guest_') && !forged.token.startsWith('guest_00000000'));

  const ada = await withToken({ guestName: 'Ada', avatar: 'owl' }); sockets.push(ada.socket);
  const adaJoin = await join(ada.socket, code);
  const adaId = adaJoin.ok ? adaJoin.data.playerId : '';
  check('the identity token names the player: it starts with their id', ada.token.startsWith(adaId));
  const adaTab2 = await withToken({ guestName: 'Ada', avatar: 'owl', guestToken: ada.token }); sockets.push(adaTab2.socket);
  const tab2Join = await join(adaTab2.socket, code);
  const count = (r: typeof tab2Join) => (r.ok ? r.data.room.players.length : -1);
  check('the same player in a second tab does not join twice: it takes its own seat back (one player, one seat)', tab2Join.ok && tab2Join.data.playerId === adaId && tab2Join.data.room.players.filter((p) => p.id === adaId).length === 1 && count(tab2Join) === 3);
  await new Promise((r) => setTimeout(r, 100));
  // The real proof: with the second tab holding the seat, Ada must still be in the room (once).
  const probe = await guest('Probe'); sockets.push(probe);
  const probeJoin = await join(probe, code);
  check('the second tab keeps the player in the room', probeJoin.ok && probeJoin.data.room.players.some((p) => p.id === adaId));

  // ---- cap of 8 ----
  for (let i = 5; i <= 8; i++) { // Host, Bob, Ada, Probe are in; four more makes 8
    const s = await guest(`P${i}`); sockets.push(s);
    await join(s, code);
  }
  const ninth = await guest('Ninth'); sockets.push(ninth);
  const full = await join(ninth, code);
  check('9th person is let in, but as a watcher (all 8 playing slots are taken)', full.ok && full.data.room.watchingIds.includes(full.data.playerId) && full.data.room.watchingIds.length === 1);

  // ---- host reassignment ----
  await new Promise((r) => setTimeout(r, 150)); // let the 9th person's join broadcast arrive first, so we catch the NEXT state
  let after: RoomState | undefined;
  bob.on('room:state', (state) => { after = state; }); // (the host's connection dropping is first shown as "reconnecting", then, with no grace period here, they are gone: take the last state)
  host.close(); // the host disconnects
  await new Promise((r) => setTimeout(r, 300));
  check('host leaving promotes the longest-present player', bobJoin.ok && after?.hostId === bobJoin.data.playerId && after.players.length === 8); // 7 players + the watcher

  // ---- cleanup of empty rooms ----
  const solo = await guest('Solo'); sockets.push(solo);
  const soloRoom = await create(solo);
  solo.emit('room:leave');
  await new Promise((r) => setTimeout(r, 100));
  const late = await guest('Late'); sockets.push(late);
  check('empty rooms are deleted', soloRoom.ok && (await join(late, soloRoom.data.room.code)).ok === false);
} finally {
  sockets.forEach((s) => s.close());
  httpServer.close();
}
console.log(failures === 0 ? '\nAll room checks passed.' : `\n${failures} check(s) FAILED.`);
process.exit(failures === 0 ? 0 : 1);
