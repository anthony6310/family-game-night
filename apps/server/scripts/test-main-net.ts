/**
 * The main game over real sockets, with scripted players:  npm run test:main-net -w @fgn/server
 * Lobby, countdown, opening, turns, privacy of what each socket is sent, a whole match to the leaderboard, a new game, a host kick, Leave, and a dropped connection that comes back.
 */
import type { AddressInfo } from 'node:net';
import { io, type Socket } from 'socket.io-client';
import { HAND_LIMIT, getRecipe, type Ack, type ClientToServerEvents, type JoinResult, type MainGameAction, type RoomState, type ServerToClientEvents } from '@fgn/shared';
import { createGameServer } from '../src/server';

type Client = Socket<ServerToClientEvents, ClientToServerEvents>;
let failures = 0;
const check = (name: string, ok: boolean) => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`); };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const httpServer = createGameServer('http://localhost:5173', { countdownMs: 50, openingMs: 3000, reconnectGraceMs: 3000, miniGames: false });
await new Promise<void>((r) => httpServer.listen(0, r));
const serverUrl = `http://localhost:${(httpServer.address() as AddressInfo).port}`;

interface P { name: string; socket: Client; id: string; token: string; latest: RoomState | null; kicked: boolean; states: RoomState[] }
const all: Client[] = [];
function connect(name: string, token?: string): Promise<P> {
  const socket: Client = io(serverUrl, { auth: { guestName: name, guestToken: token }, transports: ['websocket'], reconnection: false });
  all.push(socket);
  const p: P = { name, socket, id: '', token: token ?? '', latest: null, kicked: false, states: [] };
  socket.on('guest:token', (t) => { p.token = t; });
  socket.on('room:state', (s) => { p.latest = s; p.states.push(s); });
  socket.on('room:kicked', () => { p.kicked = true; p.latest = null; });
  return new Promise((resolve, reject) => { socket.on('connect', () => resolve(p)); socket.on('connect_error', reject); });
}
const ack = (p: P, res: Ack<JoinResult>) => { if (res.ok) { p.id = res.data.playerId; p.latest = res.data.room; } return res; };
const create = (p: P) => new Promise<Ack<JoinResult>>((r) => p.socket.emit('room:create', (res) => r(ack(p, res))));
const join = (p: P, code: string) => new Promise<Ack<JoinResult>>((r) => p.socket.emit('room:join', code, (res) => r(ack(p, res))));
const rejoin = (p: P) => new Promise<Ack<JoinResult>>((r) => p.socket.emit('room:rejoin', (res) => r(ack(p, res))));
const cmd = (emit: (r: (a: Ack<null>) => void) => void) => new Promise<Ack<null>>((r) => emit(r));
const act = (p: P, action: MainGameAction) => cmd((r) => p.socket.emit('main:action', action, r));
const errorOf = (a: Ack<null>) => (a.ok ? 'none' : a.error);
const until = async (p: P, test: (s: RoomState) => boolean, ms = 5000) => { for (let t = 0; t < ms; t += 20) { if (p.latest && test(p.latest)) return true; await sleep(20); } return false; };

/** One scripted turn for the player whose turn it is, using only what THEIR socket was sent (like a real phone). */
async function takeTurn(p: P) {
  for (let i = 0; i < 6; i++) {
    const m = p.latest?.main;
    if (!m || m.activeId !== p.id) return;
    if (m.ap < 1) break;
    const recipe = getRecipe(m.you!.recipe);
    const have = new Set(m.players[p.id].bowl);
    const useful = m.you!.hand.find((c) => (recipe.ingredients as readonly string[]).includes(c.ingredient) && !have.has(c.ingredient));
    const move: MainGameAction = useful ? { type: 'play', cardId: useful.id } : m.you!.hand.length < HAND_LIMIT && m.deckCount + m.discard.length > 0 ? { type: 'draw' } : { type: 'discard', cardId: m.you!.hand[0].id };
    const before = JSON.stringify(m.you!.hand) + m.ap;
    if (!(await act(p, move)).ok) break;
    await until(p, (s) => JSON.stringify(s.main?.you?.hand) + s.main?.ap !== before || s.phase !== 'turns', 500);
    if (p.latest?.phase !== 'turns') return;
  }
  if (p.latest?.main?.activeId === p.id) await act(p, { type: 'endTurn' });
}

try {
  const [a, b, c] = [await connect('Ann'), await connect('Bob'), await connect('Cy')];
  const made = await create(a);
  const code = made.ok ? made.data.room.code : '';
  await join(b, code); await join(c, code);
  await sleep(80);
  check('a room made now is the main game: no mini-game to pick', made.ok && made.data.room.mode === 'main');
  check('...and the host cannot pick one', errorOf(await cmd((r) => a.socket.emit('room:settings', { gameId: 'tap-race' }, r))) === 'INVALID_SETTING');

  // ---- lobby -> countdown -> opening -> turns ----
  for (const p of [a, b, c]) await cmd((r) => p.socket.emit('player:ready', true, r));
  check('everyone ready: the countdown, then the opening', await until(a, (s) => s.phase === 'opening') && a.latest!.openingEndsAt !== null && a.latest!.main !== null);
  const ackOf = (p: P) => cmd((r) => p.socket.emit('main:ack-recipe', r));
  check('"Got it": one player says it and everybody is told, the opening goes on', (await ackOf(a)).ok && await until(c, (s) => s.openingAckedIds.includes(a.id) && s.phase === 'opening'));
  check('a stranger-to-the-opening (not in a room) is refused', errorOf(await new Promise<Ack<null>>((r) => { void connect('Lost').then((x) => x.socket.emit('main:ack-recipe', r)); })) === 'NOT_IN_ROOM');
  await ackOf(b);
  check('the moment the last player says it the first turn starts (no waiting for the timer)', (await ackOf(c)).ok && await until(a, (s) => s.phase === 'turns', 1000) && await until(c, (s) => s.phase === 'turns', 1000));

  // ---- privacy: what each socket was ever sent ----
  const ps = [a, b, c];
  const mains = (p: P) => p.states.map((s) => s.main).filter((m): m is NonNullable<typeof m> => m !== null);
  const recipeOf = (p: P) => p.latest!.main!.you!.recipe;
  check('every player is sent their own hand (3 cards) and recipe', ps.every((p) => p.latest!.main!.you!.hand.length === 3 && typeof recipeOf(p) === 'string'));
  check('every player has a DIFFERENT recipe', new Set(ps.map(recipeOf)).size === 3);
  check('no socket was ever sent the server-side state or another player\'s hand', ps.every((p) => p.states.every((s) => !('mainState' in s)) && ps.filter((q) => q !== p).every((q) => !JSON.stringify(p.states).includes(JSON.stringify(q.latest!.main!.you!.hand)))));
  check('no socket was sent another player\'s recipe before the end', ps.every((p) => ps.filter((q) => q !== p && recipeOf(q) !== recipeOf(p)).every((q) => !JSON.stringify(mains(p)).includes(recipeOf(q)))));
  check('everyone sees the same turn order and whose turn it is', new Set(ps.map((p) => JSON.stringify([p.latest!.main!.order, p.latest!.main!.activeId]))).size === 1);

  // ---- acting ----
  const activeId = a.latest!.main!.activeId!;
  const active = ps.find((p) => p.id === activeId)!, idle = ps.find((p) => p.id !== activeId)!;
  check('acting out of turn is refused with a reason', errorOf(await act(idle, { type: 'draw' })) === 'NOT_YOUR_TURN');
  check('garbage is refused and does not crash anything', errorOf(await act(active, { type: 'nope' } as never)) === 'BAD_ACTION' && errorOf(await new Promise<Ack<null>>((r) => active.socket.emit('main:action', null as never, r))) === 'BAD_ACTION');
  check('the active player draws, and everyone sees one more card in their hand', (await act(active, { type: 'draw' })).ok && await until(idle, (s) => s.main!.players[activeId].handCount === 4) && active.latest!.main!.you!.hand.length === 4 && active.latest!.main!.ap === 1);

  // ---- the shop and a trade over sockets ----
  const third = ps.find((p) => p !== active && p !== idle)!;
  check('the shop needs VP: with none the purchase is refused', errorOf(await act(active, { type: 'shop', item: 'extraAction' })) === 'NOT_ENOUGH_VP');
  check('a trade opens for the two of them and everyone is told (with no cards for the third)', (await act(active, { type: 'tradeOpen', partnerId: idle.id })).ok && await until(third, (s) => s.main!.trade !== null) && third.latest!.main!.trade!.cards === null && idle.latest!.main!.trade!.cards !== null);
  const give = active.latest!.main!.you!.hand[0], get = idle.latest!.main!.you!.hand[0];
  check('both put a card on the table and both see both sides, the third sees none', (await act(active, { type: 'tradeOffer', cardIds: [give.id], vp: 0 })).ok && (await act(idle, { type: 'tradeOffer', cardIds: [get.id], vp: 0 })).ok
    && await until(active, (s) => s.main!.trade!.cards![idle.id]?.length === 1) && idle.latest!.main!.trade!.cards![active.id].length === 1 && !JSON.stringify(third.latest!.main).includes(`"id":${give.id},"ingredient"`) && !JSON.stringify(third.states.map((s) => s.main?.trade)).includes('"ingredient"'));
  check('the third player cannot accept or edit it', errorOf(await act(third, { type: 'tradeAccept' })) === 'NOT_IN_TRADE');
  check('both accept: the cards change hands and the active player pays an action point', (await act(active, { type: 'tradeAccept' })).ok && (await act(idle, { type: 'tradeAccept' })).ok && await until(active, (s) => s.main!.trade === null)
    && active.latest!.main!.you!.hand.some((c) => c.id === get.id) && idle.latest!.main!.you!.hand.some((c) => c.id === give.id) && active.latest!.main!.ap === 0);
  await act(active, { type: 'endTurn' });
  await until(idle, (s) => s.main!.activeId !== activeId);

  // ---- a whole match, played only from what each socket sees ----
  let steps = 0;
  while (a.latest?.phase === 'turns' && steps++ < 600) {
    const who = ps.find((p) => p.id === a.latest!.main!.activeId);
    if (who) await takeTurn(who);
    else await sleep(10);
    await sleep(5);
  }
  check('the match reaches the leaderboard with a winner', await until(a, (s) => s.phase === 'leaderboard' && s.main!.winnerId !== null) && await until(c, (s) => s.phase === 'leaderboard'));
  const winner = a.latest!.main!.winnerId!;
  check('now everyone is sent every recipe', ps.every((p) => p.latest!.main!.recipes !== null && Object.keys(p.latest!.main!.recipes!).length === 3 && p.latest!.main!.recipes![winner] !== undefined));
  check('the winner has every ingredient of their recipe in their bowl', getRecipe(a.latest!.main!.recipes![winner]).ingredients.every((i) => a.latest!.main!.players[winner].bowl.includes(i)));
  check('nobody can act on the leaderboard', errorOf(await act(a, { type: 'draw' })) === 'WRONG_PHASE');
  check('only the host can start a new game', errorOf(await cmd((r) => b.socket.emit('main:new-game', r))) === 'NOT_HOST');
  check('the host starts a new game: back to the lobby, nothing remembered', (await cmd((r) => a.socket.emit('main:new-game', r))).ok && await until(c, (s) => s.phase === 'lobby' && s.main === null && s.readyIds.length === 0));

  // ---- second match: kick, leave, drop and come back ----
  for (const p of ps) await cmd((r) => p.socket.emit('player:ready', true, r));
  check('a new match starts', await until(a, (s) => s.phase === 'turns'));
  const handBefore = JSON.stringify(b.latest!.main!.you!.hand);
  const bToken = b.token;
  b.socket.close(); // (a dropped connection, not a leave)
  check('a dropped connection is not a leave: the seat is held and the others see it', await until(a, (s) => s.offlineIds.includes(b.id) && s.players.length === 3));
  const b2 = await connect('Bob', bToken);
  const back = await rejoin(b2);
  check('...and coming back (same identity token) restores the seat and the same hand', back.ok && back.data.playerId === b.id && JSON.stringify(back.data.room.main!.you!.hand) === handBefore);
  b2.id = b.id; b2.latest = back.ok ? back.data.room : null; ps[1] = b2;

  check('a player who is not the host cannot kick', errorOf(await cmd((r) => c.socket.emit('room:kick', a.id, r))) === 'NOT_HOST');
  check('the host cannot kick themselves', errorOf(await cmd((r) => a.socket.emit('room:kick', a.id, r))) === 'INVALID_SETTING');
  check('the host kicks a player: they are told, and the others see them gone', (await cmd((r) => a.socket.emit('room:kick', c.id, r))).ok && await until(a, (s) => s.players.length === 2 && !s.players.some((p) => p.id === c.id)) && (await until(c, () => c.kicked, 1000) || c.kicked));
  check('the match carries on with the two who are left', a.latest!.phase === 'turns' && a.latest!.main!.order.length === 2 && a.latest!.main!.discard.length >= 3);
  check('a kicked player is out of the room (their actions are refused)', errorOf(await act(c, { type: 'draw' })) === 'NOT_IN_ROOM');
  check('...and cannot rejoin a match that is running', errorOf(await join(c, code) as Ack<null>) === 'GAME_IN_PROGRESS');
  await new Promise<void>((r) => { b2.socket.emit('room:leave'); r(); });
  check('a player leaving with 2 in the match ends it: the host is back in the lobby alone', await until(a, (s) => s.phase === 'lobby' && s.players.length === 1 && s.main === null));
  check('a kicked player can join again once the room is in the lobby', (await join(c, code)).ok && await until(a, (s) => s.players.length === 2));
} finally {
  all.forEach((s) => s.close());
  httpServer.close();
}
console.log(failures === 0 ? '\nAll main game network checks passed.' : `\n${failures} check(s) FAILED.`);
process.exit(failures === 0 ? 0 : 1);
