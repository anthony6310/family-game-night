import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { io, type Socket } from 'socket.io-client';
import {
  avatarIdOfUrl, type Ack, type ClientToServerEvents, type CreateRoomOptions, type GameAction, type GameId, type JoinResult, type RoomError, type RoomListing, type RoomState,
  type MainGameAction, type ProfileChange, type ServerToClientEvents, type TeamId,
} from '@fgn/shared';
import { useAuth } from '../auth/AuthContext';
import { ClockSync } from '../lib/clockSync';
import { SERVER_URL } from '../lib/serverUrl';

type ClientSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

const GUEST_TOKEN_KEY = 'fgn.guestToken';
const PING_BURST = 5; // clock pings straight after connecting
const PING_EVERY_MS = 2000; // then one every 2 s (a few bytes)
const PING_TIMEOUT_MS = 3000;
const readGuestToken = () => { try { return localStorage.getItem(GUEST_TOKEN_KEY) ?? undefined; } catch { return undefined; } };

const ERROR_TEXT: Record<RoomError, string> = {
  ROOM_NOT_FOUND: 'That room is gone. Try another one.',
  WRONG_PASSWORD: 'Wrong password.',
  TOO_MANY_ATTEMPTS: 'Too many tries in a short time. Wait a minute and try again.',
  TOO_MANY_ROOMS: 'Too many rooms right now, or you made rooms too fast. Try again in a bit.',
  ROOM_FULL: 'That room is full.',
  COLOR_TAKEN: 'Someone else already has that color.',
  INVALID_COLOR: "That isn't one of the colors.",
  MATCH_OVER: 'The match is over.',
  ROUND_COMPLETE: 'Everyone has had a turn this round: wait for the next one.',
  NOT_A_PLAYER: "You're not in this match.",
  NOT_YOUR_TURN: "It isn't your turn.",
  ALREADY_DONE: 'You already did that this turn.',
  HAND_FULL: 'Your hand is full: play or discard a card first.',
  NOTHING_TO_DRAW: 'There is nothing left to draw.',
  NO_SUCH_CARD: "You don't have that card.",
  NOT_NEEDED: 'Your recipe does not need that ingredient (you can discard it).',
  NO_ADVANTAGE: 'You do not have that advantage.',
  BAD_TARGET: 'That is not possible with that player.',
  TRADE_OPEN: 'Finish or cancel the trade first.',
  NO_TRADE: 'There is no trade open.',
  NOT_IN_TRADE: 'You are not part of that trade.',
  EMPTY_TRADE: 'Put something on the table first.',
  PARTNER_HAND_FULL: 'The other hand would be over the limit after that trade.',
  BAD_ACTION: "That isn't something you can do.",
  NOT_EXPIRED: 'That turn has not run out yet.',
  INVALID_PROFILE: 'That name or picture is not allowed. Use a name with at least one letter and pick one of the pictures.',
  ALREADY_IN_ROOM: "You're already in a room (maybe in another tab).",
  GAME_IN_PROGRESS: 'That room is in the middle of a game. Try again when it is back in the lobby.',
  NOT_IN_ROOM: "You're not in a room.",
  NOT_HOST: 'Only the host can do that.',
  INVALID_SETTING: "That setting isn't allowed.",
  WRONG_PHASE: "That can't be changed right now.",
  NO_GAME_SELECTED: 'Wait for the host to pick a game.',
  TEAMS_LOCKED: 'The host has turned team swapping off.',
  NOT_A_TEAM_GAME: 'That is not a team game.',
  TEAMS_NOT_FILLED: 'Each team needs at least one player before the game can start.',
};

interface RoomContextValue {
  /** The room I'm in, kept fresh by the server's `room:state` broadcasts. Null when not in one. */
  room: RoomState | null;
  /** My player id, to find "me" in room.players. */
  selfId: string | null;
  /** Each returns an error message to display, or null on success. */
  createRoom: (options?: CreateRoomOptions) => Promise<string | null>;
  /** Join a room from the list (its id), with its password if it has one. */
  joinRoom: (code: string, password?: string) => Promise<string | null>;
  /** The rooms that can be joined right now. */
  listRooms: () => Promise<{ rooms: RoomListing[] } | { error: string }>;
  /** Pick my color (one nobody else has). It is my color in every game. */
  setColor: (color: string) => Promise<string | null>;
  /** Change my name and/or avatar (a preset id). Lobby only. The browser keeps what the server accepted. */
  setProfile: (change: ProfileChange) => Promise<string | null>;
  /** Team games: pick my team (while the host allows it). */
  setTeam: (team: TeamId) => Promise<string | null>;
  /** The team step (the Random tile landed on a team game), host only: start the round. */
  startFromTeams: () => Promise<string | null>;
  /** The team step, host only: cancel the start countdown. */
  cancelTeamStart: () => Promise<string | null>;
  leaveRoom: () => void;
  /** The main game: do something on your turn (draw, play or discard a card, end the turn). */
  mainAction: (action: MainGameAction) => Promise<string | null>;
  /** The opening: "Got it", I have seen my recipe. */
  ackRecipe: () => Promise<string | null>;
  /** Host: remove another player from the room. */
  kick: (playerId: string) => Promise<string | null>;
  /** Host, on the leaderboard: start over in the same room. */
  newMatch: () => Promise<string | null>;
  setNextGame: (gameId: GameId | null) => Promise<string | null>;
  /** Host, step 1: lock in how many rounds the session lasts (once per session). */
  endSession: () => Promise<string | null>;
  /** Host, step 2: pick the game. */
  updateSettings: (change: { gameId?: GameId | 'random'; teamSwap?: boolean; name?: string; password?: string | null }) => Promise<string | null>;
  setReady: (ready: boolean) => Promise<string | null>;
  /** Tell the server the round's game is on this phone's screen and drawing smoothly (during the 'starting' step; the round's GO waits for every phone: GAME_RULES.md #8). */
  reportLoaded: () => Promise<string | null>;
  /** Host: end the current game and go back to the lobby. */
  returnToLobby: () => Promise<string | null>;
  /** Send an in-game action (a tap). Fire-and-forget: the server's count is what matters. */
  sendAction: (action: GameAction) => void;
  /** Host: start a fresh session in the same room (scores wiped), or close the room for everyone. */
  resetRoom: () => Promise<string | null>;
  closeRoom: () => Promise<string | null>;
  /** True while the page is finding out whether the player still has a seat in a room (right after a refresh): show a loading state, do not send them away yet. */
  restoring: boolean;
  /** One-off message to show on the Play page (e.g. "The host closed the room"). */
  notice: string | null;
  /** This tab was closed because the player took their seat in another tab: it stays quiet (no connection, no room list) until the player chooses to take the seat back with `takeOver`. */
  replaced: boolean;
  takeOver: () => void;
  clearNotice: () => void;
  /** The server's current time (ms), as this phone estimates it (see lib/clockSync.ts). */
  serverNow: () => number;
}

const RoomContext = createContext<RoomContextValue | null>(null);

export function RoomProvider({ children }: { children: ReactNode }) {
  const { guestName, avatar, setGuestName, setAvatar } = useAuth();
  const socketRef = useRef<ClientSocket | null>(null);
  const guestNameRef = useRef(guestName);
  guestNameRef.current = guestName;
  const avatarRef = useRef(avatar);
  avatarRef.current = avatar;
  const [room, setRoom] = useState<RoomState | null>(null);
  // serverTime - localTime. Phone clocks can be seconds off, so everything timed across phones (countdowns, the loading page lifting, GO) is drawn on the SERVER's clock and every
  // phone sees the same zero. It is measured by pinging the server (and from the stamp on every message), and smoothed so it never jumps: see lib/clockSync.ts.
  const clock = useRef(new ClockSync());
  const applyState = useCallback((state: RoomState) => {
    clock.current.update(state.serverTime);
    setRoom(state);
  }, []);
  const [selfId, setSelfId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(true); // (until we know whether a refreshed page still has a seat)
  const [replaced, setReplaced] = useState(false);
  const replacedRef = useRef(false); // the same, readable inside the socket callbacks
  const inRoomRef = useRef(false); // true once we hold a seat: a reconnect then asks for it back

  const disconnect = useCallback(() => {
    socketRef.current?.disconnect();
    socketRef.current = null;
    setRoom(null);
    setSelfId(null);
  }, []);

  // If the player logs out / leaves as guest, drop the connection.
  const hasIdentity = Boolean(guestName);
  useEffect(() => {
    if (!hasIdentity) disconnect();
  }, [hasIdentity, disconnect]);

  // What the server accepted is what this browser remembers: when the room shows me with a different name or picture (I changed it in the lobby, possibly in another tab), keep it for next time.
  const me = room?.players.find((p) => p.id === selfId);
  useEffect(() => {
    if (!me) return;
    if (me.name !== guestNameRef.current) setGuestName(me.name);
    const id = avatarIdOfUrl(me.avatarUrl);
    if (id && id !== avatarRef.current) setAvatar(id);
  }, [me?.name, me?.avatarUrl]); // eslint-disable-line react-hooks/exhaustive-deps

  // The socket is created lazily on first use and reused afterwards.
  function getSocket(): ClientSocket {
    if (!socketRef.current) {
      const socket: ClientSocket = io(SERVER_URL, {
        autoConnect: false,
        // `auth` as a function runs on every (re)connect, so it always sends the current name and avatar, and the signed identity token.
        auth: (send) => send({ guestName: guestNameRef.current ?? '', avatar: avatarRef.current, guestToken: readGuestToken() }),
      });
      socket.on('room:state', applyState); // the server is the source of truth: just mirror it
      // Continuous games (Snowball) stream their state here many times a second. Merge it into the room.
      socket.on('game:view', (view, serverTime) => {
        clock.current.update(serverTime);
        setRoom((prev) => (prev && prev.phase === 'playing' ? { ...prev, game: view, serverTime } : prev));
      });
      socket.on('room:kicked', () => {
        inRoomRef.current = false;
        setRoom(null);
        setSelfId(null);
        setNotice('The host removed you from the room.');
      });
      socket.on('room:closed', () => {
        setRoom(null);
        setSelfId(null);
        setNotice('The room was closed.');
      });
      // A guest's signed identity: kept, so after a refresh the server knows it is the same guest.
      socket.on('guest:token', (token) => { try { localStorage.setItem(GUEST_TOKEN_KEY, token); } catch { /* (private mode: a refresh then makes a new guest) */ } });
      // Another connection of ours took over (a second tab): this one stops, and says why.
      socket.on('session:replaced', () => {
        inRoomRef.current = false;
        replacedRef.current = true; setReplaced(true);
        socket.disconnect(); socketRef.current = null; // (the dead connection is dropped, not kept: nothing in this tab reconnects by itself, so the two tabs can never fight over the seat)
        setRoom(null);
        setSelfId(null);
        setNotice('You joined from another tab or window, so this one was closed.');
      });
      // A dropped connection (a bad signal, or a refresh): the server holds the seat for a while. Keep showing the room; the connection comes back by itself and asks for the seat back (below).
      socket.on('disconnect', (reason) => {
        if (reason === 'io server disconnect' || reason === 'io client disconnect') { inRoomRef.current = false; setRoom(null); setSelfId(null); }
      });
      // Every (re)connection while we hold a seat: ask for it back and take the fresh state.
      socket.on('connect', () => { if (inRoomRef.current) rejoin(socket, true); });
      // Clock sync: a few pings straight after every (re)connection, then one every PING_EVERY_MS for as long as this connection is the current one.
      const ping = () => {
        if (!socket.connected) return;
        const sentAt = Date.now();
        socket.timeout(PING_TIMEOUT_MS).emit('clock:ping', (err, serverTime) => { if (!err && typeof serverTime === 'number') clock.current.ping(sentAt, serverTime); }); // (an old server never answers: the timeout drops it)
      };
      socket.on('connect', () => { for (let i = 0; i < PING_BURST; i++) setTimeout(ping, i * 150); });
      const pinger = window.setInterval(() => { if (socketRef.current !== socket) window.clearInterval(pinger); else ping(); }, PING_EVERY_MS);
      socketRef.current = socket;
    }
    return socketRef.current;
  }

  // Asks the server to put us back in the room we were in. `known`: we were showing a room when the connection dropped (so if the seat is gone, say so).
  function rejoin(socket: ClientSocket, known: boolean) {
    socket.emit('room:rejoin', (res) => {
      if (res.ok) {
        inRoomRef.current = true;
        applyState(res.data.room);
        setSelfId(res.data.playerId);
      } else {
        inRoomRef.current = false;
        if (known) { setRoom(null); setSelfId(null); setNotice('You were away too long, so you were removed from the room.'); }
        else { socketRef.current?.disconnect(); socketRef.current = null; } // (nothing to restore: do not hold a connection for nothing)
      }
      setRestoring(false);
    });
  }

  // Right after a refresh: if the server is still holding our seat, take it back (and land in the room). Nothing is shown as "leaving".
  const triedRestore = useRef(false);
  useEffect(() => {
    if (!hasIdentity || triedRestore.current || socketRef.current || replacedRef.current) { setRestoring(false); return; } // (nobody to restore, or a connection already exists: a room was made or joined)
    triedRestore.current = true;
    const socket = getSocket();
    const giveUp = () => { socket.off('connect_error', giveUp); disconnect(); setRestoring(false); };
    socket.once('connect_error', giveUp);
    socket.once('connect', () => socket.off('connect_error', giveUp));
    rejoin(socket, false);
    socket.connect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasIdentity]);

  // Sends one room request. Resolves with an error message, or null on success.
  function request(send: (socket: ClientSocket, ack: (res: Ack<JoinResult>) => void) => void): Promise<string | null> {
    return new Promise((resolve) => {
      replacedRef.current = false; setReplaced(false); // (creating or joining a room is the player choosing this tab)
      const socket = getSocket();
      // A rejected handshake (bad token, empty name) surfaces as `connect_error`, not as an ack.
      const onConnectError = (err: Error) => {
        disconnect();
        resolve(err.message);
      };
      socket.once('connect_error', onConnectError);
      send(socket, (res) => {
        socket.off('connect_error', onConnectError);
        if (!res.ok) return resolve(ERROR_TEXT[res.error]);
        inRoomRef.current = true;
        applyState(res.data.room);
        setSelfId(res.data.playerId);
        resolve(null);
      });
      socket.connect(); // emits above are buffered until the connection is open
    });
  }

  // Sends a command on the existing connection; resolves with an error message or null.
  function command(send: (socket: ClientSocket, ack: (res: Ack<null>) => void) => void): Promise<string | null> {
    const socket = socketRef.current;
    if (!socket) return Promise.resolve('Not connected.');
    return new Promise((resolve) => send(socket, (res) => resolve(res.ok ? null : ERROR_TEXT[res.error])));
  }

  const value: RoomContextValue = {
    room,
    selfId,
    createRoom: (options) => request((s, ack) => (options ? s.emit('room:create', options, ack) : s.emit('room:create', ack))),
    joinRoom: (code, password) => request((s, ack) => s.emit('room:join', password ? { code, password } : code, ack)),
    listRooms: () => new Promise((resolve) => {
      if (replacedRef.current) return resolve({ rooms: [] }); // (a closed tab does not reconnect just to refresh a list)
      const socket = getSocket(); // (the connection is made if there isn't one yet: being logged in is all it takes to see the list)
      const onConnectError = (err: Error) => { disconnect(); resolve({ error: err.message }); };
      socket.once('connect_error', onConnectError);
      socket.emit('rooms:list', (res) => {
        socket.off('connect_error', onConnectError);
        resolve(res.ok ? { rooms: res.data } : { error: ERROR_TEXT[res.error] });
      });
      socket.connect();
    }),
    mainAction: (action) => command((s, ack) => s.emit('main:action', action, ack)),
    ackRecipe: () => command((s, ack) => s.emit('main:ack-recipe', ack)),
    kick: (playerId) => command((s, ack) => s.emit('room:kick', playerId, ack)),
    newMatch: () => command((s, ack) => s.emit('main:new-game', ack)),
    setNextGame: (gameId) => command((s, ack) => s.emit('main:set-next-game', gameId, ack)),
    setColor: (color) => command((s, ack) => s.emit('player:color', color, ack)),
    setProfile: (change) => command((s, ack) => s.emit('player:profile', change, ack)),
    setTeam: (team) => command((s, ack) => s.emit('player:team', team, ack)),
    startFromTeams: () => command((s, ack) => s.emit('room:start-teams', ack)),
    cancelTeamStart: () => command((s, ack) => s.emit('room:cancel-start', ack)),
    endSession: () => command((s, ack) => s.emit('session:end', ack)),
    updateSettings: (change) => command((s, ack) => s.emit('room:settings', change, ack)),
    setReady: (ready) => command((s, ack) => s.emit('player:ready', ready, ack)),
    reportLoaded: () => command((s, ack) => s.emit('player:loaded', ack)),
    returnToLobby: () => command((s, ack) => s.emit('room:return-to-lobby', ack)),
    sendAction: (action) => socketRef.current?.emit('game:action', action),
    resetRoom: () => command((s, ack) => s.emit('room:reset', ack)),
    closeRoom: () => command((s, ack) => s.emit('room:close', ack)),
    restoring,
    notice,
    replaced,
    takeOver: () => {
      replacedRef.current = false; setReplaced(false); setNotice(null);
      const socket = getSocket();
      socket.once('connect_error', () => { disconnect(); });
      rejoin(socket, false); // (asks for the seat back; if there is none, the connection is dropped again)
      socket.connect();
    },
    clearNotice: () => setNotice(null),
    serverNow: () => Date.now() + clock.current.offset,
    leaveRoom: () => {
      inRoomRef.current = false;
      socketRef.current?.emit('room:leave');
      setRoom(null);
      setSelfId(null);
    },
  };
  return <RoomContext.Provider value={value}>{children}</RoomContext.Provider>;
}

export function useRoom(): RoomContextValue {
  const ctx = useContext(RoomContext);
  if (!ctx) throw new Error('useRoom must be used inside <RoomProvider>');
  return ctx;
}
