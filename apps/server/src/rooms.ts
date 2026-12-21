import { shiftTimes } from './games/shiftTime';
import { randomInt } from 'node:crypto';
import { hashPassword, verifyPassword } from './passwords';
import { avatarUrlFor, cleanDisplayName } from './profile';
import {
  PLAYER_COLORS,
  COUNTDOWN_SECONDS, FINISH_SECONDS, RANDOM_GAME, ROULETTE_SECONDS, GAME_INTRO_COUNT_SECONDS, GAME_INTRO_HOLD_SECONDS, ACTIVE_GAMES, GAMES, MAX_PLAYERS, RESULTS_SECONDS, ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH,
  FLAKE_SECONDS, FROG_SECONDS, GOAT_SECONDS, PIRATE_SECONDS, SHELTER_SECONDS, PENGUIN_SECONDS, SANTA_SECONDS, SNOWBALL_SECONDS, REVEAL_LEAD_MS, STARTING_MAX_MS, STARTING_MS, TAP_RACE_SECONDS, TUG_SECONDS, getGame,
  DEFAULT_ROOM_NAME, MAX_ROOMS, ROOM_NAME_MAX, ROOM_PASSWORD_MAX, type RoomListing,
  BRIEFING_SECONDS, MIN_MAIN_PLAYERS, WIN_SECONDS, OPENING_FLY_SECONDS, OPENING_LEAD_SECONDS, OPENING_ORDER_SECONDS, OPENING_RECIPE_MAX_SECONDS, ADVANTAGE_SECONDS, ADVANTAGE_USE_SECONDS, isStoredAdvantage, pickAdvantage, type AdvantageId, type MainGameAction, type RoomMode, type GameAction, type GameId, type GameView, type Player, type RoomError, type RoomPhase, type RoomSettings, type RoomState,
  type RoundResult, TEAM_IDS, TEAM_NAMES, isTeamId, type TeamId,
} from '@fgn/shared';
import { createAdoptionDay } from './games/adoptionDay';
import { createFrogClimb } from './games/frogClimb';
import { createMountainGoat } from './games/mountainGoat';
import { createPenguinLasso } from './games/penguinLasso';
import { createPirateBroadside } from './games/pirateBroadside';
import { createRoachHunt } from './games/roachHunt';
import { createSantaSack } from './games/santaSack';
import { createFishing } from './games/fishing';
import { createSnowflakeMatch } from './games/snowflakeMatch';
import { createSnowball } from './games/snowball';
import { createTapRace } from './games/tapRace';
import { createTugOfWar } from './games/tugOfWar';
import type { GameEngine } from './games/types';
import {
  activePlayer, applyAction, createMainGame, expireTurn, feasibleAdvantages, grantAdvantage, setPending, skipPending, removePlayer as removeFromMatch, restartTurnTimer, skipTurn, startNextRound, viewFor, type MainGameState,
} from './mainGame/engine';

/** What the server holds about a room's state: the room state phones get, plus the main game's whole state (hands and recipes of everyone), which `personalize` cuts down per player before anything is sent. */
export type ServerRoomState = RoomState & { mainState: MainGameState | null };

interface Room {
  mode: RoomMode; // 'main' (the real flow) or 'arcade' (the old flow, for tests and developing mini-games)
  main: MainGameState | null; // the main game's match (null in the lobby and in the arcade flow)
  openingEndsAt: number | null; // when the opening sequence before the first turn ends (at the latest)
  openingStartsAt: number | null;
  openingRecipeAt: number | null; // when the private recipe step starts
  openingAcked: Set<string>; // who pressed "Got it"
  winStartsAt: number | null; // the win sequence of the main game: when it started and when the leaderboard takes over
  winEndsAt: number | null;
  advantage: { kind: AdvantageId; winnerIds: string[]; stage: 'roulette' | 'use'; startsAt: number; endsAt: number } | null; // after a mini-game: the roulette that shows the winners' advantage, then (an instant one) the winner performing it
  briefingEndsAt: number | null; // when the pre-game step before a mini-game ends (everyone is then readied by itself)
  code: string;
  hostId: string;
  players: Map<string, Player>; // a Map keeps insertion order = join order
  colors: Map<string, string>; // each member's color (from PLAYER_COLORS), different for everyone; freed when they leave
  roster: Map<string, Player>; // EVERYONE who has joined this session, kept after they leave, so a departed player's wins can still crown them
  settings: RoomSettings;
  teams: Map<string, TeamId>; // every member's team (picked at random when they join; they may change it if the host allows)
  loneRound: boolean; // the teams were drawn for a one-against-all round and must be shuffled again afterwards
  loneTurns: Set<string>; // a one-against-all game: who has been the lone player since everyone last had a turn (so the turns go round fairly)
  ready: Set<string>;
  phase: RoomPhase;
  name: string; // what the room is called in the list
  passwordHash: string | null; // a salted hash of the room's password, or null for none (the password itself is never kept)
  badGuesses: number[]; // when wrong passwords were tried on this room (to slow down guessing)
  countdownEndsAt: number | null;
  offline: Set<string>; // players whose connection dropped: their seat is held (the server's timer removes them if they do not come back)
  nextGame: GameId | null; // main game: the mini-game the host chose for the next round (used once)
  roulette: { gameId: GameId; startsAt: number; endsAt: number } | null; // the Random tile's roulette step: the chosen game and when the spin ends
  teamCountdownEndsAt: number | null; // the team step: the host pressed Start and the countdown is running (they can cancel it)
  startingEndsAt: number | null; // when the MINIMUM time of the 'starting' (flash + loading) step is over (null once it has passed)
  startingDeadline: number | null; // the latest the 'starting' step can last: the round begins then even if some phone never reported it had loaded
  startingMinPassed: boolean; // the minimum time is over: from now on the round begins as soon as everyone has loaded
  loaded: Set<string>; // players whose phone reported (`player:loaded`) that the picked game is ready, this round
  wins: Record<string, number>; // rounds won this session, by player id (kept when a player leaves)
  sessionSaved: boolean; // this session's winner has already been handed out for saving (never save twice)
  // (playStartsAt: GO, when the start countdown ends and the round really begins.) Made when the 'starting' step begins, with a PROVISIONAL clock: phones build the game under the loading page meanwhile,
  // nothing moves and nobody can act, and when the step's wait is over (`beginPlay`) the whole state is moved so that GO is one reveal lead plus one intro from then.
  game: { engine: GameEngine; state: unknown; lastTickAt: number; playStartsAt: number } | null; // set while phase is 'starting', 'playing' or 'finish' (frozen in 'finish')
  revealAt: number | null; // when the loading page lifts on every phone (set when the round begins; see RoomState.revealAt)
  roundSeq: number; // counts the rounds this room has started (the screens' key: see RoomState.roundId)
  result: RoundResult | null; // set while phase is 'finish' or 'results'
  finishEndsAt: number | null; // when the "you won / you lost" sequence ends
  resultsEndsAt: number | null;
  roundsPlayed: number; // decided rounds
  sessionWinner: Player | null;
}

/** A decided round, for the caller to persist. Draws produce no record. */
export interface RoundRecord {
  roomCode: string;
  gameType: GameId;
  winner: Player;
}

/** A finished session, for the caller to persist. */
export interface SessionRecord {
  roomCode: string;
  winner: Player;
  winnerWins: number;
  roundsPlayed: number;
}

/** What a change produced: the new room state, plus records to persist if anything was decided. */
export interface Outcome {
  room: ServerRoomState;
  round?: RoundRecord;
  rounds?: RoundRecord[]; // a TEAM game's round: one record for every member of the winning team
  session?: SessionRecord;
}

export type Result = ({ ok: true } & Outcome) | { ok: false; error: RoomError };
const fail = (error: RoomError): Result => ({ ok: false, error });

/**
 * All room rules in one place, with no Socket.io in sight, so it is easy to reason about.
 * Rooms live only in memory: restart the server and they are gone (by design for now).
 * Timers are NOT in here either: this class only records *when* things end.
 */
export class RoomManager {
  private rooms = new Map<string, Room>();
  private roomOfPlayer = new Map<string, string>(); // playerId -> room code
  private forceRandom: GameId | null;
  private countdownMs: number;
  private rouletteMs: number; // how long the Random tile's roulette step lasts (0 in tests that shorten the countdown, unless they ask)
  private resultsMs: number;
  private introMsOverride: number | undefined; // set by tests: the in-game start countdown lasts this long for every game
  private startingMs: number; // how long the flash step before every round lasts AT LEAST (0 = none)
  private startingMaxMs: number; // the most it can last while waiting for slow phones to load
  private finishMsOverride: number | undefined; // set by tests: every game's finish sequence lasts this long
  private engines: Record<GameId, GameEngine>;
  private arcade: boolean; // the old flow (the host picks a mini-game, everyone readies up, it runs, back to the lobby): for tests and developing mini-games. Otherwise the main game runs.
  private miniGames: boolean; // main game: does a mini-game run after every round? (false only in tests of the turns themselves)
  private briefingMs: number; // how long the pre-game step lasts before everyone is readied by itself
  private openingRecipeAfterMs: number | undefined; // tests: when the recipe step starts, from the start of the opening (default: at once)
  private advantageMs: number; // how long the advantage roulette lasts (0 in tests that shorten the countdown, unless they ask: the advantage is still given)
  private winMs: number; // how long the win sequence lasts before the leaderboard (tests shorten it)
  private openingMs: number; // how long the opening sequence before the first turn lasts (0 in tests that shorten the countdown, unless they ask)

  /** Durations are injectable so tests can run fast. */
  constructor(options: { countdownMs?: number; roundMs?: number; snowballMs?: number; resultsMs?: number; finishMs?: number; startingMs?: number; startingMaxMs?: number; introMs?: number; rouletteMs?: number; forceRandom?: GameId | null; arcade?: boolean; openingMs?: number; miniGames?: boolean; briefingMs?: number; openingRecipeAfterMs?: number; winMs?: number; advantageMs?: number } = {}) {
    this.advantageMs = options.advantageMs ?? (options.countdownMs !== undefined ? 0 : ADVANTAGE_SECONDS * 1000);
    this.winMs = options.winMs ?? (options.countdownMs !== undefined ? 0 : WIN_SECONDS * 1000); // (0: no win sequence, in tests that shorten the countdown, unless they ask)
    this.openingRecipeAfterMs = options.openingRecipeAfterMs;
    this.miniGames = options.miniGames ?? true;
    this.briefingMs = options.briefingMs ?? BRIEFING_SECONDS * 1000;
    this.arcade = options.arcade ?? false;
    this.openingMs = options.openingMs ?? (options.countdownMs !== undefined ? 0 : -1); // (-1: the real sequence; 0: none, in tests that shorten the countdown; otherwise a test's total length)
    this.forceRandom = options.forceRandom ?? null; // (only tests use this: it makes the Random tile land on one game, even a team game)
    this.countdownMs = options.countdownMs ?? COUNTDOWN_SECONDS * 1000;
    this.rouletteMs = options.rouletteMs ?? (options.countdownMs !== undefined ? 0 : ROULETTE_SECONDS * 1000);
    this.resultsMs = options.resultsMs ?? RESULTS_SECONDS * 1000;
    // The flash step lasts STARTING_MS, except in tests: a test that shortens the countdown wants fast rounds too, so it gets no flash step unless it asks for one.
    this.startingMs = options.startingMs ?? (options.countdownMs !== undefined ? 0 : STARTING_MS);
    this.startingMaxMs = options.startingMaxMs ?? STARTING_MAX_MS;
    // The in-game start countdown (GAME_INTRO_SECONDS, or the game's own): none in tests that shorten the countdown, unless they ask for one.
    this.introMsOverride = options.introMs ?? (options.countdownMs !== undefined ? 0 : undefined);
    this.finishMsOverride = options.finishMs;
    this.engines = {
      'pirate-broadside': createPirateBroadside({ durationMs: options.snowballMs ?? PIRATE_SECONDS * 1000 }),
      'roach-hunt': createRoachHunt({ durationMs: options.snowballMs }),
      'adoption-day': createAdoptionDay({ durationMs: options.snowballMs ?? SHELTER_SECONDS * 1000 }),
      'frog-climb': createFrogClimb({ durationMs: options.snowballMs ?? FROG_SECONDS * 1000 }),
      'mountain-goat': createMountainGoat({ durationMs: options.snowballMs ?? GOAT_SECONDS * 1000 }),
      'snowflake-match': createSnowflakeMatch({ durationMs: options.snowballMs ?? FLAKE_SECONDS * 1000 }),
      'tap-race': createTapRace(options.roundMs ?? TAP_RACE_SECONDS * 1000),
      'tug-of-war': createTugOfWar(options.roundMs ?? TUG_SECONDS * 1000),
      snowball: createSnowball({ durationMs: options.snowballMs ?? SNOWBALL_SECONDS * 1000 }),
      'santa-sack': createSantaSack({ durationMs: options.snowballMs ?? SANTA_SECONDS * 1000 }),
      'penguin-lasso': createPenguinLasso({ durationMs: options.snowballMs ?? PENGUIN_SECONDS * 1000 }),
      // (tests shorten the rise and the cast the same way they shorten the other games' rounds)
      fishing: createFishing(options.snowballMs !== undefined ? { ascentMs: options.snowballMs, castMs: Math.min(1000, options.snowballMs / 4) } : {}),
    };
  }

  create(host: Player, options: { name?: unknown; password?: unknown } = {}): Result {
    if (this.roomOfPlayer.has(host.id)) return fail('ALREADY_IN_ROOM');
    if (this.rooms.size >= MAX_ROOMS) return fail('TOO_MANY_ROOMS');
    const password = cleanPassword(options.password);
    if (password === false) return fail('INVALID_SETTING');
    const room: Room = {
      code: this.newCode(),
      name: cleanName(options.name),
      passwordHash: password ? hashPassword(password) : null,
      badGuesses: [],
      hostId: host.id,
      players: new Map([[host.id, host]]),
      colors: new Map([[host.id, PLAYER_COLORS[0]]]), // the host gets the first color
      roster: new Map([[host.id, host]]),
      settings: { gameId: null, random: true, teamSwap: !this.arcade }, // (in the main game players may pick their team in the pre-game step)
      teams: new Map(),
      loneTurns: new Set(),
      loneRound: false,
      ready: new Set(),
      phase: 'lobby',
      countdownEndsAt: null,
      offline: new Set(),
      nextGame: null,
      roulette: null,
      teamCountdownEndsAt: null,
      startingEndsAt: null,
      startingDeadline: null,
      startingMinPassed: false,
      loaded: new Set(),
      wins: {},
      sessionSaved: false,
      game: null,
      roundSeq: 0,
      revealAt: null,
      result: null,
      finishEndsAt: null,
      resultsEndsAt: null,
      roundsPlayed: 0,
      sessionWinner: null,
      main: null,
      openingEndsAt: null,
      openingStartsAt: null,
      openingRecipeAt: null,
      openingAcked: new Set(),
      winStartsAt: null,
      winEndsAt: null,
      advantage: null,
      briefingEndsAt: null,
      mode: this.arcade ? 'arcade' : 'main',
    };
    this.rooms.set(room.code, room);
    this.roomOfPlayer.set(host.id, room.code);
    this.assignTeam(room, host.id);
    return ok(room);
  }

  /**
   * Anyone can join (until the room holds MAX_PLAYERS people). Everyone in a room plays: there are no spectators. A round that is already running cannot be joined (`GAME_IN_PROGRESS`): the
   * newcomer waits for the lobby (a player who was already in the room comes back through `rejoin`, not through here).
   */
  join(rawCode: string, player: Player, password?: unknown): Result {
    if (this.roomOfPlayer.has(player.id)) return fail('ALREADY_IN_ROOM');
    const room = this.rooms.get(rawCode.trim().toUpperCase()); // codes are case-insensitive
    if (!room) return fail('ROOM_NOT_FOUND');
    if (room.players.size >= MAX_PLAYERS) return fail('ROOM_FULL');
    if (room.passwordHash) {
      // Whoever is guessing, only so many wrong guesses are allowed against one room in a minute (on top of the per-connection limit in sockets.ts).
      const now = Date.now();
      room.badGuesses = room.badGuesses.filter((t) => now - t < 60_000);
      if (room.badGuesses.length >= 12) return fail('TOO_MANY_ATTEMPTS');
      if (typeof password !== 'string' || password.length > ROOM_PASSWORD_MAX || !verifyPassword(password, room.passwordHash)) {
        room.badGuesses.push(now);
        return fail('WRONG_PASSWORD');
      }
    }
    if (!this.joinable(room)) return fail('GAME_IN_PROGRESS');
    room.players.set(player.id, player);
    room.roster.set(player.id, player);
    room.colors.set(player.id, this.freeColor(room)); // everyone starts with a color nobody has; they can change it
    this.roomOfPlayer.set(player.id, room.code);
    this.assignTeam(room, player.id);
    this.reconcile(room); // the newcomer isn't ready, so a running countdown is cancelled
    return ok(room);
  }

  /** Can someone join this room right now? Not while a round is running or while a match is (the leaderboard, between matches, is fine). */
  private joinable(room: Room): boolean {
    if (room.main !== null) return room.phase === 'leaderboard'; // (not during the win sequence: it is a few seconds)
    return room.phase === 'lobby' || room.phase === 'countdown' || room.phase === 'results' || room.phase === 'session-over';
  }

  /**
   * The rooms anyone can try to join, for the list. Only public things go in it: never the password, only whether there is one. Rooms that are
   * open to joining come first, then full ones; within each, the oldest first.
   */
  list(): RoomListing[] {
    const listings = [...this.rooms.values()].map((room): RoomListing => ({
      code: room.code,
      name: room.name,
      hasPassword: room.passwordHash !== null,
      hostName: room.players.get(room.hostId)?.name ?? '',
      members: room.players.size,
      capacity: MAX_PLAYERS,
      full: room.players.size >= MAX_PLAYERS,
      open: room.players.size < MAX_PLAYERS && this.joinable(room),
      gameName: this.arcade ? (getGame(room.settings.gameId)?.name ?? null) : 'Main game',
      phase: room.phase,
    }));
    return listings.sort((a, b) => Number(a.full) - Number(b.full)).slice(0, 100);
  }

  /** Removes a player. `room` is null if the room is now empty and deleted. */
  leave(playerId: string): { code: string; room: ServerRoomState | null; session?: SessionRecord } | null {
    const code = this.roomOfPlayer.get(playerId);
    const room = code ? this.rooms.get(code) : undefined;
    if (!code || !room) return null;

    room.players.delete(playerId);
    room.ready.delete(playerId);
    room.colors.delete(playerId); // their color is free for someone else
    // NOTE: their wins (and roster entry) stay, so they can still be named the session winner.
    this.roomOfPlayer.delete(playerId);

    if (room.players.size === 0) {
      // Nobody is left: the room closes. If the host never ended the session properly, save its winner now.
      const session = this.saveWinner(room);
      this.rooms.delete(code);
      return { code, room: null, session };
    }
    // Host left: promote whoever has been here longest (first in the Map), so the room always has a host.
    if (room.hostId === playerId) room.hostId = room.players.keys().next().value!;

    room.offline.delete(playerId);
    room.teams.delete(playerId);
    // Between the countdown and the start (the roulette, the flash): too few players left means the round is called off.
    if ((room.phase === 'teams' || room.phase === 'roulette' || room.phase === 'starting') && (this.participants(room).length < this.minPlayers(room) || (this.isTeamGame(room) && !this.teamsFilled(room)))) this.abortRound(room);
    // Mid-round (or while the round is being loaded): the leaver forfeits. If too few players remain for the game, call the round off.
    if ((room.phase === 'playing' || room.phase === 'starting') && room.game) {
      room.game.state = room.game.engine.removePlayer(room.game.state, playerId);
      if (this.participants(room).length < this.minPlayers(room) || (this.isTeamGame(room) && !this.teamsFilled(room))) this.abortRound(room); // (a team with nobody left in it ends the round too)
    }
    if (room.main) this.afterMatchLeave(room, playerId);
    this.reconcile(room);
    return { code, room: toState(room) };
  }

  /**
   * Host ends the session (from the lobby): the player with the most wins, counting everyone who ever played
   * (even people who have since left), is crowned and saved. The room stays open on the winner screen.
   */
  endSession(playerId: string): Result {
    const room = this.roomFor(playerId);
    if (!room) return fail('NOT_IN_ROOM');
    if (room.hostId !== playerId) return fail('NOT_HOST');
    if (room.phase !== 'lobby') return fail('WRONG_PHASE'); // not mid-round or mid-countdown
    const session = this.saveWinner(room);
    room.phase = 'session-over';
    room.ready.clear();
    room.countdownEndsAt = null;
    return { ok: true, room: toState(room), session };
  }

  /** The host picks the game (any time between rounds). A real change resets everyone's Ready. */
  setSettings(playerId: string, change: { gameId?: string | null; teamSwap?: unknown; name?: unknown; password?: unknown }): Result {
    const room = this.roomFor(playerId);
    if (!room) return fail('NOT_IN_ROOM');
    if (room.hostId !== playerId) return fail('NOT_HOST');
    if (!this.arcade && change.gameId !== undefined) return fail('INVALID_SETTING'); // (the main game picks the mini-games itself)
    const teamStep = room.phase === 'teams'; // (the team step lets the host change only team swapping)
    if (room.phase !== 'lobby' && room.phase !== 'countdown' && !teamStep) return fail('WRONG_PHASE');
    if (teamStep && (change.gameId !== undefined || change.name !== undefined || change.password !== undefined)) return fail('WRONG_PHASE');

    if (change.teamSwap !== undefined) { // (team games: may players choose their team?)
      if (typeof change.teamSwap !== 'boolean') return fail('INVALID_SETTING');
      room.settings = { ...room.settings, teamSwap: change.teamSwap };
      if (teamStep) room.teamCountdownEndsAt = null;
    }
    // The room's name and password. (An empty name goes back to the default; an empty password, or null, removes it.)
    if (change.name !== undefined) room.name = cleanName(change.name);
    if (change.password !== undefined) {
      const password = change.password === null ? '' : cleanPassword(change.password);
      if (password === false) return fail('INVALID_SETTING');
      room.passwordHash = password ? hashPassword(password) : null;
      room.badGuesses = [];
    }
    if (change.gameId !== undefined) {
      if (change.gameId === RANDOM_GAME) {
        // The Random tile: no game is chosen yet. Once everyone is ready and the countdown ends, the server picks one and everyone watches the roulette (see finishCountdown).
        if (!room.settings.random || room.settings.gameId !== null) {
          room.settings = { ...room.settings, gameId: null, random: true };
          room.ready.clear(); this.reconcile(room);
        }
      } else {
        if (!GAMES.some((g) => g.id === change.gameId)) return fail('INVALID_SETTING');
        const changed = change.gameId !== room.settings.gameId;
        room.settings = { ...room.settings, gameId: change.gameId as GameId, random: false };
        if (changed) {
          room.ready.clear(); // everyone must agree to the NEW game
          this.reconcile(room); // cancels a countdown, since nobody is ready any more
        }
      }
    }
    return ok(room);
  }

  /**
   * Pick your color: one of PLAYER_COLORS that nobody else in the room has. It is your color in every game (colors are not chosen
   * per round any more). Lobby/countdown only, so it never changes under a round that is running.
   */
  setColor(playerId: string, color: string): Result {
    const room = this.roomFor(playerId);
    if (!room) return fail('NOT_IN_ROOM');
    if ((room.phase !== 'lobby' && room.phase !== 'countdown') || room.main) return fail('WRONG_PHASE'); // (not during a match)
    if (!(PLAYER_COLORS as readonly string[]).includes(color)) return fail('INVALID_COLOR');
    for (const [id, taken] of room.colors) if (taken === color && id !== playerId) return fail('COLOR_TAKEN');
    room.colors.set(playerId, color);
    return ok(room);
  }

  /**
   * Change your name and/or avatar (a preset). Lobby/countdown only, like the color, so nothing changes under a round that is running. Everyone sees it at once (the room state carries the players).
   * An empty name or an avatar that is not one of the presets is refused and nothing at all changes.
   */
  setProfile(playerId: string, change: { name?: unknown; avatar?: unknown }): Result {
    const room = this.roomFor(playerId);
    if (!room) return fail('NOT_IN_ROOM');
    if ((room.phase !== 'lobby' && room.phase !== 'countdown') || room.main) return fail('WRONG_PHASE'); // (not during a match)
    const current = room.players.get(playerId)!;
    const name = change.name === undefined ? current.name : cleanDisplayName(change.name);
    const avatarUrl = change.avatar === undefined ? current.avatarUrl : avatarUrlFor(change.avatar);
    if (name === null || avatarUrl === null) return fail('INVALID_PROFILE');
    const updated: Player = { ...current, name, avatarUrl };
    room.players.set(playerId, updated); // (setting an existing key keeps its place in the join order)
    room.roster.set(playerId, updated); // (so a session winner who later leaves still shows their latest name)
    return ok(room);
  }

  /** The first color in the list that nobody in the room has (a room never holds more people than there are colors). */
  private freeColor(room: Room): string {
    const used = new Set(room.colors.values());
    return PLAYER_COLORS.find((c) => !used.has(c)) ?? PLAYER_COLORS[0];
  }

  /**
   * A player's connection dropped (a refresh, a bad signal): they are NOT removed. Their seat, color and score are held (the server removes them with `leave` if they have not
   * come back after the grace period). Meanwhile: they are no longer ready (so a countdown they were holding up is cancelled), and in a round their character stands still (their steering
   * and sprint are let go) while the round carries on for everyone else. The host stays host until they actually leave.
   */
  setOffline(playerId: string): Result {
    const room = this.roomFor(playerId);
    if (!room) return fail('NOT_IN_ROOM');
    room.offline.add(playerId);
    room.ready.delete(playerId);
    if (room.phase === 'turns') this.settleTurns(room); // (an offline player's turn is passed so nobody waits for them)
    this.startIfAllAcked(room); // (the opening does not wait for someone who is offline)
    if (room.phase === 'playing' && room.game) { // (let go of the controls: no one should keep skating on their last steer)
      this.gameAction(playerId, { type: 'steer', x: 0, z: 0 });
      this.gameAction(playerId, { type: 'sprint', on: false });
    }
    this.reconcile(room);
    return ok(room);
  }

  /** Team games: a player picks their team (only while the host allows swapping). Changing teams drops everyone's Ready: the teams everyone agreed to have changed. */
  setTeam(playerId: string, team: unknown): Result {
    const room = this.roomFor(playerId);
    if (!room) return fail('NOT_IN_ROOM');
    if (room.phase !== 'lobby' && room.phase !== 'countdown' && room.phase !== 'teams' && room.phase !== 'briefing') return fail('WRONG_PHASE');
    if (!this.isTeamGame(room)) return fail('NOT_A_TEAM_GAME');
    if (!isTeamId(team)) return fail('INVALID_SETTING');
    if (!room.settings.teamSwap || this.isLoneGame(room)) return fail('TEAMS_LOCKED'); // (a one-against-all game draws its sides itself)
    if (room.teams.get(playerId) === team) return ok(room);
    if (room.phase === 'briefing' && this.teamMembers(room)[room.teams.get(playerId)!].length <= 1) return fail('TEAMS_NOT_FILLED'); // (a team cannot be left empty)
    room.teams.set(playerId, team);
    if (room.phase !== 'teams') { room.ready.clear(); this.reconcile(room); } // (a countdown is cancelled: nobody is ready any more; the team step has no Ready)
    else room.teamCountdownEndsAt = null; // (in the team step a change cancels its start countdown)
    return ok(room);
  }

  /** The player is back (their new connection asks to be put back in their room): the seat is theirs again. */
  rejoin(playerId: string): Result {
    const room = this.roomFor(playerId);
    if (!room) return fail('NOT_IN_ROOM');
    room.offline.delete(playerId);
    return ok(room);
  }

  /** The code of the room this player holds a seat in (or null). */
  seatCode(playerId: string): string | null { return this.roomOfPlayer.get(playerId) ?? null; }

  isOffline(playerId: string): boolean {
    return this.roomFor(playerId)?.offline.has(playerId) ?? false;
  }

  setReady(playerId: string, ready: boolean): Result {
    const room = this.roomFor(playerId);
    if (!room) return fail('NOT_IN_ROOM');
    if (room.phase !== 'lobby' && room.phase !== 'countdown' && room.phase !== 'briefing') return fail('WRONG_PHASE');
    if (this.arcade && !room.settings.gameId && !room.settings.random) return fail('NO_GAME_SELECTED'); // (the Random tile counts: the game is chosen when everyone is ready)

    if (ready) room.ready.add(playerId);
    else room.ready.delete(playerId);
    this.reconcile(room); // may start the countdown (last player readied) or cancel it
    return ok(room);
  }

  /**
   * Called by the timer when a countdown expires: the round starts NOW.
   * `expectedEndsAt` guards against a stale timer from a countdown that was cancelled and restarted.
   */
  finishCountdown(code: string, expectedEndsAt: number): ServerRoomState | null {
    const room = this.rooms.get(code);
    if (!room || room.phase !== 'countdown' || room.countdownEndsAt !== expectedEndsAt) return null;
    room.countdownEndsAt = null;
    if (!this.arcade) { if (this.miniEvent(room)) this.afterPicking(room); else this.beginMatch(room); return toState(room); } // (a mini-game's countdown or the match's own)
    // The Random tile: the server picks the game now (one that can be played with this many players), and everyone watches the roulette spin onto it.
    if (room.settings.random) {
      const pool = this.randomPool(room);
      const picked = pool[Math.floor(Math.random() * pool.length)].id as GameId;
      room.settings = { ...room.settings, gameId: picked };
      if (this.rouletteMs > 0) {
        room.phase = 'roulette';
        const startsAt = Date.now();
        room.roulette = { gameId: picked, startsAt, endsAt: startsAt + this.rouletteMs };
        return toState(room);
      }
      if (this.isTeamGame(room)) { this.toTeamStep(room); return toState(room); }
    }
    this.afterPicking(room);
    return toState(room);
  }

  /**
   * The Random tile landed on a TEAM game: the round PAUSES in its own step (phase 'teams') so the players can manage the teams (no Ready step: the HOST starts it).
   */
  private toTeamStep(room: Room) {
    room.phase = 'teams';
    room.ready.clear();
  }

  /**
   * Host only, in the team step: the teams are set, start the round. Each team needs a player. A simple countdown runs first (the host may cancel it, and any change to the teams
   * cancels it too, like a change in the lobby cancels the ready countdown); with no countdown configured (the tests) it starts at once.
   */
  startFromTeams(playerId: string): Result {
    const room = this.roomFor(playerId);
    if (!room) return fail('NOT_IN_ROOM');
    if (room.hostId !== playerId) return fail('NOT_HOST');
    if (room.phase !== 'teams') return fail('WRONG_PHASE');
    if (!this.teamsFilled(room) || this.participants(room).length < this.minPlayers(room)) return fail('TEAMS_NOT_FILLED');
    if (room.teamCountdownEndsAt !== null) return ok(room); // (already counting down)
    if (this.countdownMs <= 0) { this.afterPicking(room); return ok(room); }
    room.teamCountdownEndsAt = Date.now() + this.countdownMs;
    return ok(room);
  }

  /** The host cancels the team step's countdown (back to managing the teams). */
  cancelTeamStart(playerId: string): Result {
    const room = this.roomFor(playerId);
    if (!room) return fail('NOT_IN_ROOM');
    if (room.hostId !== playerId) return fail('NOT_HOST');
    if (room.phase !== 'teams') return fail('WRONG_PHASE');
    room.teamCountdownEndsAt = null;
    return ok(room);
  }

  /** The team step's countdown ended: the round starts. Same stale-timer guard as the other countdowns. */
  finishTeamCountdown(code: string, expectedEndsAt: number): ServerRoomState | null {
    const room = this.rooms.get(code);
    if (!room || room.phase !== 'teams' || room.teamCountdownEndsAt !== expectedEndsAt) return null;
    room.teamCountdownEndsAt = null;
    if (!this.teamsFilled(room)) return toState(room); // (a team emptied just now: stay in the step)
    this.afterPicking(room);
    return toState(room);
  }

  /** The games a Random pick may land on: every game this many players can play. */
  private randomPool(room: Room, withTeamGames = false) {
    const n = this.participants(room).length;
    if (this.forceRandom) { const forced = GAMES.filter((g) => g.id === this.forceRandom); if (forced.length) return forced; } // (tests only)
    const pool = ACTIVE_GAMES.filter((g) => (withTeamGames || !getGame(g.id)?.teams) && n >= g.minPlayers && n <= g.maxPlayers); // (the Random tile never picks a team game, or an archived one)
    return pool.length > 0 ? pool : ACTIVE_GAMES;
  }

  /** The roulette is over: carry on as a normal start. Same stale-timer guard as the countdown. */
  finishRoulette(code: string, expectedEndsAt: number): ServerRoomState | null {
    const room = this.rooms.get(code);
    if (!room || room.phase !== 'roulette' || room.roulette?.endsAt !== expectedEndsAt) return null;
    room.roulette = null;
    if (!this.arcade) { this.toBriefing(room); return toState(room); }
    if (this.isTeamGame(room)) this.toTeamStep(room);
    else this.afterPicking(room);
    return toState(room);
  }

  /** The game is known (picked by the host, or by the roulette): the flash step and the round follow. */
  private afterPicking(room: Room) {
    this.beginStarting(room);
  }

  /**
   * The flash step (see START_FLASH_* in config.ts), which is also the LOADING step (GAME_RULES.md #8). Phones flash and fade to a loading page, and the round is CREATED now, with a provisional
   * clock (its GO the latest it could be), so every phone gets the real game and builds it on its own screen under the page. The step lasts at least `startingMs`, then until every phone has
   * reported (`setLoaded`) that the game is on its screen and drawing smoothly, but never longer than `startingMaxMs` (a stuck phone cannot hold the room). Then `beginPlay` sets the real clock.
   * With no flash time configured (the tests turn it off) the round simply starts.
   */
  private beginStarting(room: Room) {
    if (this.startingMs <= 0) { this.createRound(room, Date.now() + this.introMsFor(room)); room.phase = 'playing'; room.revealAt = Date.now(); return; }
    const now = Date.now();
    room.phase = 'starting';
    room.startingEndsAt = now + this.startingMs;
    room.startingDeadline = now + Math.max(this.startingMs, this.startingMaxMs);
    room.startingMinPassed = false;
    room.loaded.clear();
    this.createRound(room, room.startingDeadline + REVEAL_LEAD_MS + this.introMsFor(room)); // (provisional: moved forward by `beginPlay`)
  }

  /** The minimum time of the flash step is over. The round begins now if everyone has loaded; otherwise it waits (for `setLoaded`, or for the deadline). Returns the new state only if the round began. Same stale-timer guard as the countdown. */
  finishStarting(code: string, expectedEndsAt: number): ServerRoomState | null {
    const room = this.rooms.get(code);
    if (!room || room.phase !== 'starting' || room.startingEndsAt !== expectedEndsAt) return null;
    room.startingEndsAt = null;
    room.startingMinPassed = true;
    return this.startIfLoaded(room) ? toState(room) : null;
  }

  /** The safety net: the deadline passed with some phone still not ready, so the round begins anyway. Same stale-timer guard. */
  forceStarting(code: string, expectedDeadline: number): ServerRoomState | null {
    const room = this.rooms.get(code);
    if (!room || room.phase !== 'starting' || room.startingDeadline !== expectedDeadline) return null;
    this.beginPlay(room);
    return toState(room);
  }

  /** A phone reports that the round's game is on its screen and drawing smoothly. Anyone in the room may report; a report outside the 'starting' step is simply refused. */
  setLoaded(playerId: string): Result {
    const room = this.roomFor(playerId);
    if (!room) return fail('NOT_IN_ROOM');
    if (room.phase !== 'starting') return fail('WRONG_PHASE');
    room.loaded.add(playerId);
    this.startIfLoaded(room);
    return ok(room);
  }

  /** Once the minimum time is over, the round begins as soon as everyone still connected has reported (returns true if it just began). (Someone whose connection dropped is not waited for.) */
  private startIfLoaded(room: Room): boolean {
    if (room.phase !== 'starting' || !room.startingMinPassed) return false;
    if (![...room.players.keys()].every((id) => room.offline.has(id) || room.loaded.has(id))) return false;
    this.beginPlay(room);
    return true;
  }

  private clearStarting(room: Room) {
    room.startingEndsAt = null;
    room.startingDeadline = null;
    room.startingMinPassed = false;
    room.loaded.clear();
  }

  /** How long the in-game start lasts for this room's game: the still buffer, then the 3, 2, 1 (or the game's own opening). */
  private introMsFor(room: Room): number {
    return this.introMsOverride ?? (GAME_INTRO_HOLD_SECONDS + (getGame(room.settings.gameId)?.introSeconds ?? GAME_INTRO_COUNT_SECONDS)) * 1000; // (every game gets the static buffer; then the usual 3, 2, 1, or none for a game with its own opening)
  }

  /** Makes the round's game, with its GO (the moment the round's own clock starts: every time in the engine's state counts from it) at `playStartsAt`. The lone player, if any, is drawn now. */
  private createRound(room: Room, playStartsAt: number) {
    const engine = this.engines[room.settings.gameId!];
    room.countdownEndsAt = null;
    if (this.isLoneGame(room)) this.pickLone(room);
    room.roundSeq++;
    room.game = { engine, state: engine.init(this.participants(room), playStartsAt, { teams: Object.fromEntries(room.teams) }), lastTickAt: playStartsAt, playStartsAt };
  }

  /**
   * The wait is over: the round begins. ONE moment is announced to every phone, `revealAt` (REVEAL_LEAD_MS from now, so the message is there before it), when each phone lifts its loading page
   * by the server's clock; GO is one intro after it. The game was made with a provisional clock, so its whole state is moved in time to match (exactly as if it had been made now).
   */
  private beginPlay(room: Room) {
    const game = room.game;
    if (room.phase !== 'starting' || !game) return;
    const revealAt = Date.now() + REVEAL_LEAD_MS;
    const playStartsAt = revealAt + this.introMsFor(room);
    game.state = shiftTimes(game.state, playStartsAt - game.playStartsAt);
    game.playStartsAt = playStartsAt;
    game.lastTickAt = playStartsAt;
    room.phase = 'playing';
    room.revealAt = revealAt;
    this.clearStarting(room);
  }

  /** A phone sent an in-game action (e.g. a tap). Returns null if it was ignored entirely. */
  gameAction(playerId: string, action: GameAction): Outcome | null {
    const room = this.roomFor(playerId);
    if (!room || room.phase !== 'playing' || !room.game) return null;
    const now = Date.now();
    if (now < room.game.playStartsAt) return null; // the start countdown is still running: no one can act yet
    room.game.state = room.game.engine.reduce(room.game.state, playerId, action, now);
    // Some games end early (first to N); Tap Race just waits for its timer.
    if (room.game.engine.isOver(room.game.state, now)) return this.endRound(room);
    return { room: toState(room) };
  }

  /**
   * Advances every running round whose game has continuous movement (an engine with `tick`).
   * Called ~40 times a second. For each such room it reports either the fresh `view` to stream to
   * phones, or the `ended` outcome if the round just finished.
   */
  tick(now: number): { code: string; view?: GameView; ended?: Outcome }[] {
    const results: { code: string; view?: GameView; ended?: Outcome }[] = [];
    for (const room of this.rooms.values()) {
      const game = room.game;
      if (room.phase !== 'playing' || !game?.engine.tick || now < game.playStartsAt) continue; // (nothing moves during the start countdown)
      // Real elapsed time, capped so a stalled server can't make balls teleport.
      const dt = Math.min(0.1, Math.max(0, (now - game.lastTickAt) / 1000));
      game.lastTickAt = now;
      game.state = game.engine.tick(game.state, dt, now);
      if (game.engine.isOver(game.state, now)) results.push({ code: room.code, ended: this.endRound(room) });
      else results.push({ code: room.code, view: game.engine.view(game.state) });
    }
    return results;
  }

  /** True while this room's round is driven by the tick loop (so it streams snapshots itself). */
  isTicking(code: string): boolean {
    return Boolean(this.rooms.get(code)?.game?.engine.tick);
  }

  /** Round timer fired. Same stale-timer guard as the countdown. */
  finishRound(code: string, expectedEndsAt: number): Outcome | null {
    const room = this.rooms.get(code);
    if (!room || room.phase !== 'playing' || !room.game) return null;
    if (room.game.engine.view(room.game.state).endsAt !== expectedEndsAt) return null;
    return this.endRound(room);
  }

  /** Finish sequence over: show the round summary screen. Same stale-timer guard as the countdown. */
  finishFinish(code: string, expectedEndsAt: number): ServerRoomState | null {
    const room = this.rooms.get(code);
    if (!room || room.phase !== 'finish' || room.finishEndsAt !== expectedEndsAt) return null;
    room.phase = 'results';
    room.finishEndsAt = null;
    room.game = null;
    room.resultsEndsAt = Date.now() + this.resultsMs;
    return toState(room);
  }

  /** Results timer fired: move on to the next round, a tie-breaker, or the end of the session. */
  finishResults(code: string, expectedEndsAt: number): Outcome | null {
    const room = this.rooms.get(code);
    if (!room || room.phase !== 'results' || room.resultsEndsAt !== expectedEndsAt) return null;
    return this.advanceAfterResults(room);
  }

  /** Current state of a room (used for batched broadcasts), or null if it no longer exists. */
  stateOf(code: string): ServerRoomState | null {
    const room = this.rooms.get(code);
    return room ? toState(room) : null;
  }

  /** Host ends a running round early (it doesn't count), or skips the results screen. */
  returnToLobby(playerId: string): Result {
    const room = this.roomFor(playerId);
    if (!room) return fail('NOT_IN_ROOM');
    if (room.hostId !== playerId) return fail('NOT_HOST');
    if (room.phase === 'results') return { ok: true, ...this.advanceAfterResults(room) };
    if (room.main) { this.endMatch(room); return ok(room); } // (the host ends the match early, whatever it is doing)
    if (room.phase === 'playing' || room.phase === 'teams' || room.phase === 'roulette' || room.phase === 'starting') {
      this.abortRound(room);
      return ok(room);
    }
    return fail('WRONG_PHASE');
  }

  /** Host starts a fresh session in the same room: scores wiped, settings kept. */
  reset(playerId: string): Result {
    const room = this.roomFor(playerId);
    if (!room) return fail('NOT_IN_ROOM');
    if (room.hostId !== playerId) return fail('NOT_HOST');
    if (room.phase !== 'lobby' && room.phase !== 'session-over') return fail('WRONG_PHASE');
    room.wins = {};
    room.roundsPlayed = 0;
    room.sessionWinner = null;
    room.sessionSaved = false;
    room.roster = new Map(room.players); // the new session starts with whoever is here now
    this.toLobby(room);
    return ok(room);
  }

  /** Host closes the room. Returns the code so the caller can disband the Socket.io group. */
  close(playerId: string): { ok: true; code: string; session?: SessionRecord } | { ok: false; error: RoomError } {
    const room = this.roomFor(playerId);
    if (!room) return { ok: false, error: 'NOT_IN_ROOM' };
    if (room.hostId !== playerId) return { ok: false, error: 'NOT_HOST' };
    if (room.phase !== 'lobby' && room.phase !== 'session-over' && room.phase !== 'leaderboard') return { ok: false, error: 'WRONG_PHASE' };
    const session = this.saveWinner(room); // closing straight from the lobby still saves the session
    for (const id of room.players.keys()) this.roomOfPlayer.delete(id);
    this.rooms.delete(room.code);
    return { ok: true, code: room.code, session };
  }

  // ---------- the main game ----------

  /** The lobby countdown ended: the match is made (everyone gets a recipe and a hand, the turn order is drawn) and the opening sequence plays before the first turn. */
  private beginMatch(room: Room) {
    const now = Date.now();
    room.ready.clear();
    room.wins = {};
    room.roundsPlayed = 0;
    room.roundSeq++;
    room.main = createMainGame(this.participants(room), now);
    if (this.openingMs === 0) { this.startTurns(room); return; }
    room.phase = 'opening';
    room.openingAcked.clear();
    if (this.openingMs < 0) { // the real sequence: a short lead, the fly-through, the turn order, then the private recipe step (until everyone has seen it, or the safety limit)
      room.openingStartsAt = now + OPENING_LEAD_SECONDS * 1000;
      room.openingRecipeAt = room.openingStartsAt + (OPENING_FLY_SECONDS + OPENING_ORDER_SECONDS) * 1000;
      room.openingEndsAt = room.openingRecipeAt + OPENING_RECIPE_MAX_SECONDS * 1000;
    } else { // (tests: a compressed sequence)
      room.openingStartsAt = now;
      room.openingRecipeAt = now + (this.openingRecipeAfterMs ?? 0);
      room.openingEndsAt = now + this.openingMs;
    }
  }

  private startTurns(room: Room) {
    room.phase = 'turns';
    room.openingEndsAt = null;
    room.openingStartsAt = null;
    room.openingRecipeAt = null;
    room.openingAcked.clear();
    room.main = restartTurnTimer(room.main!, Date.now());
    this.settleTurns(room);
  }

  /** The opening sequence is over: the first turn starts. Same stale-timer guard as the countdown. */
  finishOpening(code: string, expectedEndsAt: number): ServerRoomState | null {
    const room = this.rooms.get(code);
    if (!room || room.phase !== 'opening' || room.openingEndsAt !== expectedEndsAt) return null;
    this.startTurns(room);
    return toState(room);
  }

  /**
   * "Got it": the player has seen their private recipe. Only once the recipe step has started. When every player who is still connected has, the first turn starts at once (otherwise it starts when
   * the safety limit runs out). Asking twice is harmless.
   */
  ackRecipe(playerId: string): Result {
    const room = this.roomFor(playerId);
    if (!room) return fail('NOT_IN_ROOM');
    if (room.phase !== 'opening' || room.openingRecipeAt === null || Date.now() < room.openingRecipeAt) return fail('WRONG_PHASE');
    room.openingAcked.add(playerId);
    this.startIfAllAcked(room);
    return ok(room);
  }

  /** In the opening's recipe step: begin the turns once everybody who is still here (not offline) has pressed "Got it". */
  private startIfAllAcked(room: Room) {
    if (room.phase !== 'opening' || room.openingRecipeAt === null || Date.now() < room.openingRecipeAt) return;
    const waiting = [...room.players.keys()].filter((id) => !room.offline.has(id) && !room.openingAcked.has(id));
    if (waiting.length === 0 && room.players.size > room.offline.size) this.startTurns(room);
  }

  /** A player does something on their turn (draw, play, discard, end the turn). The engine decides; its reason for refusing becomes the error. */
  mainAction(playerId: string, action: MainGameAction): Result {
    const room = this.roomFor(playerId);
    if (!room) return fail('NOT_IN_ROOM');
    const performing = room.phase === 'advantage' && room.advantage?.stage === 'use'; // (the winner performs an instant advantage between the mini-game and the turns)
    if (!room.main || (room.phase !== 'turns' && !performing)) return fail('WRONG_PHASE');
    const result = applyAction(room.main, playerId, action, Date.now());
    if (result.error) return fail(result.error);
    room.main = result.state;
    if (performing) { if (!room.main.pending) this.endAdvantage(room); return ok(room); } // (done: the turns start, beginning with the winner)
    this.afterMainChange(room);
    return ok(room);
  }

  /** The active player's turn ran out (the turn timer fired): they draw a card if they can and the turn passes. Same stale-timer guard as the countdown. */
  expireMainTurn(code: string, expectedEndsAt: number): ServerRoomState | null {
    const room = this.rooms.get(code);
    if (!room || room.phase !== 'turns' || !room.main || room.main.turnEndsAt !== expectedEndsAt) return null;
    room.main = expireTurn(room.main, Math.max(Date.now(), expectedEndsAt));
    this.afterMainChange(room);
    return toState(room);
  }

  /** The win sequence is over: the leaderboard. Same stale-timer guard as the other timers. */
  finishWin(code: string, expectedEndsAt: number): ServerRoomState | null {
    const room = this.rooms.get(code);
    if (!room || room.phase !== 'win' || room.winEndsAt !== expectedEndsAt) return null;
    this.finishWinNow(room);
    return toState(room);
  }

  private finishWinNow(room: Room) {
    room.phase = 'leaderboard';
    room.winEndsAt = null;
  }

  /** Someone completed their recipe: the match is over (the leaderboard). Otherwise turns and rounds carry on. */
  private afterMainChange(room: Room) {
    if (room.main!.winnerId !== null) { // someone completed their recipe: the win sequence, then the leaderboard
      room.phase = 'win';
      room.winStartsAt = Date.now();
      room.winEndsAt = room.winStartsAt + this.winMs;
      if (this.winMs <= 0) this.finishWinNow(room);
      return;
    }
    this.settleTurns(room);
  }

  /**
   * Keeps the turns moving. A completed round starts the next one (MVP 5 puts a mini-game here), and the turn of a player whose phone is offline is passed at once, so nobody waits for
   * them (they keep their seat and cards; after the grace period they leave like anyone). Bounded, so a room where everyone is offline cannot loop.
   */
  private settleTurns(room: Room) {
    let skips = 0;
    for (let guard = 0; guard < 4 * Math.max(1, room.main!.order.length); guard++) {
      const main = room.main!;
      if (main.winnerId !== null) return;
      if (main.roundComplete) {
        if (this.miniGames) { this.beginMiniGame(room); return; } // (everyone has had a turn: a random mini-game)
        room.main = startNextRound(main, Date.now()); room.roundsPlayed++; continue;
      }
      const who = activePlayer(main);
      if (who !== null && room.offline.has(who) && skips < main.order.length) { room.main = skipTurn(main, Date.now()); skips++; continue; }
      return;
    }
  }

  /** Is a mini-game of the main game under way (everyone has had their turn and the game has not finished)? */
  private miniEvent(room: Room): boolean {
    return room.main !== null && room.main.roundComplete && room.main.winnerId === null;
  }

  /**
   * Everyone has had a turn: a random mini-game, any that fits the number of players (team games too). The roulette (the existing wheel) shows which; then the pre-game step. With no roulette
   * time (tests) it goes straight to the pre-game step.
   */
  private beginMiniGame(room: Room) {
    const pool = this.randomPool(room, true);
    const chosen = room.nextGame && pool.some((g) => g.id === room.nextGame) ? room.nextGame : null; // (the host's pick, if it still fits the players)
    room.nextGame = null;
    const picked = chosen ?? (pool[Math.floor(Math.random() * pool.length)].id as GameId);
    room.settings = { ...room.settings, gameId: picked };
    room.ready.clear();
    if (this.rouletteMs > 0) {
      const startsAt = Date.now();
      room.phase = 'roulette';
      room.roulette = { gameId: picked, startsAt, endsAt: startsAt + this.rouletteMs };
      return;
    }
    this.toBriefing(room);
  }

  /**
   * The pre-game step: the game's description and how to play, and for a team game the teams (shared out evenly at random now; players may change sides while a team keeps a member). Everyone
   * readies up, or `briefingMs` readies them. Then the usual countdown, loading step and game.
   */
  private toBriefing(room: Room) {
    if (this.isTeamGame(room) && !this.isLoneGame(room)) { room.teams.clear(); for (const id of room.players.keys()) this.assignTeam(room, id); } // (a one-against-all game draws its sides when the round is made)
    room.ready.clear();
    room.phase = 'briefing';
    room.briefingEndsAt = Date.now() + this.briefingMs;
  }

  /** The pre-game step ran out of time: everyone who has not readied up is readied, and the countdown starts. Same stale-timer guard as the countdown. */
  finishBriefing(code: string, expectedEndsAt: number): ServerRoomState | null {
    const room = this.rooms.get(code);
    if (!room || room.phase !== 'briefing' || room.briefingEndsAt !== expectedEndsAt) return null;
    room.briefingEndsAt = null;
    for (const id of room.players.keys()) room.ready.add(id);
    this.reconcile(room);
    return toState(room);
  }

  /**
   * The results of a mini-game are done. Its winner (every member of the winning team) gets an advantage, picked at random from the ones that can be done right now (only a stored kind after a team game),
   * and a roulette shows it to everyone (phase 'advantage'). A stored one (extra draw / discard) is in the winner's pool at once; an instant one is performed by the winner when the roulette is over
   * (stage 'use'). Then the next round of turns starts WITH THE WINNER (`endAdvantage`). A draw gives nothing and the round just carries on.
   */
  private afterMiniGame(room: Room) {
    const result = room.result;
    const team = Boolean(result?.team);
    const winners = (team ? (result!.team!.winner ? result!.team!.members[result!.team!.winner] : []) : result?.winnerId ? [result.winnerId] : []).filter((id) => room.main!.order.includes(id));
    if (winners.length === 0) { this.skipMiniGame(room); return; }
    const kind = pickAdvantage(Math.random, team, feasibleAdvantages(room.main!, winners[0]));
    room.main = grantAdvantage(room.main!, winners, kind);
    const startsAt = Date.now();
    room.advantage = { kind, winnerIds: winners, stage: 'roulette', startsAt, endsAt: startsAt + this.advantageMs };
    if (this.advantageMs <= 0) { this.endAdvantage(room); return; } // (tests that shorten the countdown: the stored advantage is in the pool, an instant one is not performed)
    room.phase = 'advantage';
    room.game = null;
    room.resultsEndsAt = null;
  }

  /** The roulette is over: an instant advantage is now the winner's to perform (a stealRandom just happens); anything else, or a winner who is not there, goes straight to the turns. */
  private finishAdvantageStage(room: Room) {
    const adv = room.advantage!;
    const winner = adv.winnerIds[0];
    if (!isStoredAdvantage(adv.kind) && room.main!.order.includes(winner) && !room.offline.has(winner)) {
      room.main = setPending(room.main!, winner, adv.kind);
      if (adv.kind === 'stealRandom') room.main = applyAction(room.main, winner, { type: 'useAdvantage', advantage: 'stealRandom' }, Date.now()).state;
      if (room.main.pending) {
        const now = Date.now();
        room.phase = 'advantage';
        room.game = null;
        room.resultsEndsAt = null;
        room.advantage = { ...adv, stage: 'use', startsAt: now, endsAt: now + ADVANTAGE_USE_SECONDS * 1000 };
        return;
      }
    }
    this.endAdvantage(room);
  }

  /** The advantage step is over (performed, forfeited or nothing to do): the next round of turns, starting with the winner. */
  private endAdvantage(room: Room) {
    const first = room.main!.order.find((id) => room.advantage?.winnerIds.includes(id)); // (the winner; of a winning team the one who comes first in the cycle)
    room.main = skipPending(room.main!);
    room.advantage = null;
    this.skipMiniGame(room, first);
  }

  /** A timer of the advantage step fired (the roulette ended, or the winner took too long to perform it). Same stale-timer guard as the other steps. */
  finishAdvantage(code: string, expectedEndsAt: number): ServerRoomState | null {
    const room = this.rooms.get(code);
    if (!room || room.phase !== 'advantage' || room.advantage?.endsAt !== expectedEndsAt || !room.main) return null;
    if (room.advantage.stage === 'roulette') this.finishAdvantageStage(room); else this.endAdvantage(room);
    return toState(room);
  }

  /** The mini-game is over (or was called off): the match carries on with the next round of turns, in the same order. */
  private skipMiniGame(room: Room, firstId?: string) {
    this.toLobby(room, true);
    room.main = startNextRound(room.main!, Date.now(), firstId);
    this.settleTurns(room);
  }

  /** A player left while a match was running: their cards go to the discard pile and the turns carry on; too few players left ends the match. */
  private afterMatchLeave(room: Room, playerId: string) {
    room.openingAcked.delete(playerId);
    room.main = removeFromMatch(room.main!, playerId, Date.now());
    if (room.phase === 'leaderboard' || room.phase === 'win') return; // (the match is already won: nothing to settle)
    if (room.players.size < MIN_MAIN_PLAYERS) { this.endMatch(room); return; }
    if (room.phase === 'turns') this.settleTurns(room);
    this.startIfAllAcked(room); // (the opening was waiting for the one who left)
  }

  /** The match is over for good (too few players, the host ended it, or a new game): back to the lobby, with nothing remembered. */
  private endMatch(room: Room) {
    room.wins = {};
    room.roundsPlayed = 0;
    room.nextGame = null;
    room.main = null; // (so that the round below is not just "skipped": the match is gone)
    this.toLobby(room);
    this.reconcile(room);
  }

  /** Host only, in the main game: choose the next mini-game (null = random). It must be an active game that fits the number of players. */
  setNextGame(playerId: string, gameId: unknown): Result {
    const room = this.roomFor(playerId);
    if (!room) return fail('NOT_IN_ROOM');
    if (room.hostId !== playerId) return fail('NOT_HOST');
    if (!room.main) return fail('WRONG_PHASE');
    if (gameId !== null && !this.randomPool(room, true).some((g) => g.id === gameId)) return fail('INVALID_SETTING');
    room.nextGame = (gameId as GameId | null);
    return ok(room);
  }

  /** Host only, on the leaderboard: a new game (back to the lobby, the match forgotten). */
  newMatch(playerId: string): Result {
    const room = this.roomFor(playerId);
    if (!room) return fail('NOT_IN_ROOM');
    if (room.hostId !== playerId) return fail('NOT_HOST');
    if (room.phase !== 'leaderboard') return fail('WRONG_PHASE');
    this.endMatch(room);
    return ok(room);
  }

  /** Can the host remove this player? (The sockets layer does the removing: it also has to take the player's connection out of the room.) */
  canKick(hostId: string, targetId: string): { ok: true } | { ok: false; error: RoomError } {
    const room = this.roomFor(hostId);
    if (!room) return { ok: false, error: 'NOT_IN_ROOM' };
    if (room.hostId !== hostId) return { ok: false, error: 'NOT_HOST' };
    if (targetId === hostId || typeof targetId !== 'string' || !room.players.has(targetId)) return { ok: false, error: 'INVALID_SETTING' };
    return { ok: true };
  }

  // ---------- internals ----------

  private endRound(room: Room): Outcome {
    const { engine, state } = room.game!;
    const scores = engine.scores(state);
    if (this.isTeamGame(room)) return this.endTeamRound(room, scores);
    const winnerId = engine.getWinner(state);
    room.roundsPlayed++; // every round counts, draws included (nobody is forced to replay: the players can just pick the game again)
    if (winnerId) room.wins[winnerId] = (room.wins[winnerId] ?? 0) + 1; // (the tally of won games; in the main game it is only shown at the end, and the winner also gets an advantage after the results)
    const winner = winnerId ? (room.players.get(winnerId) ?? null) : null;
    room.result = { winnerId, winner, scores, team: null };
    // The result is decided NOW, but players first get the short winner sequence over the frozen game
    // (input is ignored in this phase). `game` stays so phones can keep drawing the final moment; the summary comes next.
    room.phase = 'finish';
    room.finishEndsAt = Date.now() + this.finishMsFor(room);
    room.resultsEndsAt = null;
    return {
      room: toState(room),
      round: winner ? { roomCode: room.code, gameType: room.settings.gameId!, winner } : undefined,
    };
  }

  /**
   * The end of a TEAM game's round (GAME_RULES.md #17): each team's total is the sum of its players' scores; the higher total wins (equal = a draw), and EVERY member of the
   * winning team gets a victory point. One record is made for each winning member.
   */
  private endTeamRound(room: Room, scores: Record<string, number>): Outcome {
    const members = this.teamMembers(room);
    const totals = { yellow: 0, purple: 0 };
    for (const t of TEAM_IDS) for (const id of members[t]) totals[t] += scores[id] ?? 0;
    const own = room.game!.engine.teamScores?.(room.game!.state);
    if (own) for (const t of TEAM_IDS) totals[t] = own[t] ?? totals[t]; // (the game keeps its own team totals)
    const winnerTeam: TeamId | null = totals.yellow > totals.purple ? 'yellow' : totals.purple > totals.yellow ? 'purple' : null;
    room.roundsPlayed++;
    const winners = winnerTeam ? members[winnerTeam] : [];
    for (const id of winners) room.wins[id] = (room.wins[id] ?? 0) + 1;
    room.result = { winnerId: null, winner: null, scores, team: { winner: winnerTeam, totals, members, names: { ...(getGame(room.settings.gameId)?.teamNames ?? TEAM_NAMES) } } };
    room.phase = 'finish';
    room.finishEndsAt = Date.now() + this.finishMsFor(room);
    room.resultsEndsAt = null;
    const rounds = winners.map((id) => room.players.get(id)).filter((p): p is Player => Boolean(p)).map((winner) => ({ roomCode: room.code, gameType: room.settings.gameId!, winner }));
    return { room: toState(room), rounds };
  }

  /** Leaves the results screen: back to the lobby for the next round. The session carries on until the host ends it. */
  private advanceAfterResults(room: Room): Outcome {
    if (room.main) this.afterMiniGame(room); // (the results are done: the winners get their advantage, then the next round of turns)
    else this.toLobby(room);
    return { room: toState(room) };
  }

  /**
   * Crowns the session's winner: whoever has the most wins among EVERYONE who played this session, including players
   * who have left. A tie goes to whoever joined first. Returns the record to persist (once per session), or nothing
   * if nobody won a round.
   */
  private saveWinner(room: Room): SessionRecord | undefined {
    if (room.sessionSaved) return undefined;
    let winner: Player | null = null;
    let best = 0;
    for (const [id, player] of room.roster) {
      const wins = room.wins[id] ?? 0;
      if (wins > best) { best = wins; winner = player; }
    }
    room.sessionSaved = true;
    room.sessionWinner = winner;
    if (!winner) return undefined;
    return { roomCode: room.code, winner, winnerWins: best, roundsPlayed: room.roundsPlayed };
  }

  private abortRound(room: Room) {
    if (room.main) { this.skipMiniGame(room); return; } // (in the main game a called-off mini-game just does not happen: no points, the next round of turns)
    this.toLobby(room);
    this.reconcile(room);
  }

  private toLobby(room: Room, keepMatch = false) {
    room.phase = keepMatch ? 'turns' : 'lobby'; // (keepMatch: a mini-game of the main game is over: the match carries on with the next round of turns)
    if (!keepMatch) room.main = null;
    room.openingEndsAt = null;
    room.openingStartsAt = null;
    room.openingRecipeAt = null;
    room.openingAcked.clear();
    room.winStartsAt = null;
    room.advantage = null;
    room.winEndsAt = null;
    room.briefingEndsAt = null;
    if (room.loneRound) { // the one-against-all sides were for that round only: shuffle everyone onto balanced random teams again for the next team game
      room.loneRound = false;
      room.teams.clear();
      for (const id of room.players.keys()) this.assignTeam(room, id);
    }
    room.game = null;
    room.result = null;
    room.finishEndsAt = null;
    room.resultsEndsAt = null;
    room.countdownEndsAt = null;
    this.clearStarting(room);
    room.revealAt = null;
    room.roulette = null;
    room.teamCountdownEndsAt = null;
    if (room.settings.random || keepMatch) room.settings = { ...room.settings, gameId: null }; // (the Random tile stays chosen: the next round rolls again)
    room.ready.clear();
  }

  /** How long this room's end-of-round sequence lasts: the game's own length if it has one (Tap Race), else the usual one. */
  private finishMsFor(room: Room): number {
    return this.finishMsOverride ?? (getGame(room.settings.gameId)?.finishSeconds ?? FINISH_SECONDS) * 1000;
  }

  /** A new member gets a random team, but the smaller one if the teams are uneven (the first members are shared out evenly; after that people may swap, if the host allows). */
  private assignTeam(room: Room, playerId: string) {
    const count = (t: TeamId) => this.participants(room).filter((id) => id !== playerId && room.teams.get(id) === t).length;
    const [a, b] = [count('yellow'), count('purple')];
    room.teams.set(playerId, a < b ? 'yellow' : b < a ? 'purple' : TEAM_IDS[randomInt(2)]);
  }

  /** The players (not watchers) on each team. */
  private teamMembers(room: Room): Record<TeamId, string[]> {
    const members: Record<TeamId, string[]> = { yellow: [], purple: [] };
    for (const id of this.participants(room)) { const t = room.teams.get(id); if (t) members[t].push(id); }
    return members;
  }

  /** A one-against-all game (Roach Rumble): each round one random player is the lone team (purple) and everyone else is the other (yellow). */
  private isLoneGame(room: Room): boolean {
    return getGame(room.settings.gameId)?.lone === true;
  }

  /** Has this round's lone player been picked yet? (When the round is made, at the start of the 'starting' step; before that, any two players will do.) */
  private loneDrawn(room: Room): boolean {
    return room.loneRound;
  }

  /**
   * Picks the lone player for the round at random, fairly: nobody is picked twice until everyone has had a turn. The lone one is purple, everyone else yellow
   * (for this round only: the teams are drawn afresh when the round ends, see `toLobby`).
   */
  private pickLone(room: Room) {
    const ids = this.participants(room);
    let candidates = ids.filter((id) => !room.loneTurns.has(id));
    if (candidates.length === 0) { room.loneTurns.clear(); candidates = ids; }
    const lone = candidates[randomInt(candidates.length)];
    room.loneTurns.add(lone);
    for (const id of ids) room.teams.set(id, id === lone ? 'purple' : 'yellow');
    room.loneRound = true;
  }

  /** A team game needs at least one player on EACH team. */
  private teamsFilled(room: Room): boolean {
    if (this.isLoneGame(room) && !this.loneDrawn(room)) return this.participants(room).length >= 2; // (the lone player is picked when the round starts)
    const m = this.teamMembers(room);
    return m.yellow.length > 0 && m.purple.length > 0;
  }

  private isTeamGame(room: Room): boolean {
    return getGame(room.settings.gameId)?.teams === true;
  }

  private participants(room: Room): string[] {
    return [...room.players.keys()]; // (everyone in the room plays)
  }

  private minPlayers(room: Room): number {
    return getGame(room.settings.gameId)?.minPlayers ?? 1;
  }

  /**
   * The one place that decides whether a countdown should be running:
   * a game is chosen, enough players take part, and EVERY player is ready.
   */
  private reconcile(room: Room) {
    const game = getGame(room.settings.gameId);
    const ids = this.participants(room);
    const randomOk = room.settings.random && ids.length >= Math.min(...ACTIVE_GAMES.filter((g) => !getGame(g.id)?.teams).map((g) => g.minPlayers)); // (the Random tile: any game that fits will do)
    // EVERYONE has to be ready.
    const everyoneReady = [...room.players.keys()].every((id) => room.ready.has(id));
    const mini = this.miniEvent(room); // (a mini-game of the main game: it waits in the 'briefing' step, not in the lobby)
    const canStart = mini ? Boolean(game) && ids.length >= game!.minPlayers && (!game!.teams || this.teamsFilled(room)) && everyoneReady
      : !this.arcade ? ids.length >= MIN_MAIN_PLAYERS && everyoneReady : (randomOk || (Boolean(game) && ids.length >= game!.minPlayers && (!game!.teams || this.teamsFilled(room)))) && everyoneReady; // (a team game also needs a player on each team)
    const waiting = mini ? 'briefing' : 'lobby';

    if (room.phase === waiting && canStart) {
      room.phase = 'countdown';
      room.countdownEndsAt = Date.now() + this.countdownMs;
    } else if (room.phase === 'countdown' && !canStart) {
      room.phase = waiting;
      room.countdownEndsAt = null;
    }
    if (room.phase === 'starting') this.startIfLoaded(room); // (someone who has not loaded dropped or left: the rest need not wait for them)
  }

  private roomFor(playerId: string): Room | undefined {
    const code = this.roomOfPlayer.get(playerId);
    return code ? this.rooms.get(code) : undefined;
  }

  private newCode(): string {
    for (;;) {
      let code = '';
      for (let i = 0; i < ROOM_CODE_LENGTH; i++) code += ROOM_CODE_ALPHABET[randomInt(ROOM_CODE_ALPHABET.length)];
      if (!this.rooms.has(code)) return code; // retry on the (rare) collision
    }
  }
}

const ok = (room: Room): Result => ({ ok: true, room: toState(room) });

function toState(room: Room): ServerRoomState {
  return {
    mode: room.mode,
    main: null, // (the per-player view: filled in by `personalize`)
    mainState: room.main,
    openingEndsAt: room.openingEndsAt,
    winStartsAt: room.winStartsAt,
    winEndsAt: room.winEndsAt,
    openingStartsAt: room.openingStartsAt,
    openingRecipeAt: room.openingRecipeAt,
    openingAckedIds: [...room.openingAcked],
    briefingEndsAt: room.briefingEndsAt,
    code: room.code,
    name: room.name,
    hasPassword: room.passwordHash !== null,
    hostId: room.hostId,
    players: [...room.players.values()],
    colors: Object.fromEntries(room.colors),
    offlineIds: [...room.offline],
    nextGame: room.nextGame,
    roulette: room.roulette,
    teamCountdownEndsAt: room.teamCountdownEndsAt,
    startingEndsAt: room.startingEndsAt,
    startingDeadline: room.startingDeadline,
    revealAt: room.revealAt,
    roundId: room.roundSeq,
    settings: { ...room.settings },
    teams: Object.fromEntries(room.teams),
    readyIds: [...room.ready],
    phase: room.phase,
    countdownEndsAt: room.countdownEndsAt,
    scores: { ...room.wins },
    advantage: room.advantage,
    game: room.game ? room.game.engine.view(room.game.state) : null,
    result: room.result,
    roundsPlayed: room.roundsPlayed,
    sessionWinner: room.sessionWinner,
    finishEndsAt: room.finishEndsAt,
    resultsEndsAt: room.resultsEndsAt,
    serverTime: Date.now(), // stamped at send time; phones use it to correct for clock differences
  };
}

/**
 * The privacy hook: every phone gets its OWN copy of the room state, cut down to what that player may see. The main game's whole state (everyone's hand and recipe) is only ever in the server's
 * `mainState`; here it becomes this player's `main` view (their own hand and recipe, everyone's bowls) and `mainState` is dropped, so nothing else of it leaves the server.
 */
export function personalize(state: ServerRoomState, playerId: string): RoomState {
  const { mainState, ...rest } = state;
  return { ...rest, main: mainState ? viewFor(mainState, playerId) : null };
}


/**
 * A room name from whatever a phone sent: only text, with control characters and the invisible direction-changing ones removed (so a name can't
 * be hidden or flipped), whitespace tidied, cut to ROOM_NAME_MAX. Nothing usable left (or not text at all) means the default name. (Names are
 * always drawn as plain text, never as markup.)
 */
export function cleanName(raw: unknown): string {
  if (typeof raw !== 'string') return DEFAULT_ROOM_NAME;
  const name = raw
    .replace(/[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, ROOM_NAME_MAX)
    .trim();
  return name || DEFAULT_ROOM_NAME;
}

/** A password from whatever a phone sent: '' (none), the text, or false if it isn't text or is too long. */
function cleanPassword(raw: unknown): string | false {
  if (raw === undefined || raw === null) return '';
  if (typeof raw !== 'string' || raw.length > ROOM_PASSWORD_MAX) return false;
  return raw;
}
