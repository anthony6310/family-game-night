import {
  NPC_KINDS, NPC_PHASE_SECONDS, PIRATE_SECONDS, RELOAD_MS, makeFixedWhaleSchedule, makeNpcSchedule, makeWhaleSchedule, npcPose, shotsNeeded, whaleSplashSeconds, WICK_MS, AIM_START, clampAim, enemyOf, launchOf, shipPose, simulateShot,
  type NpcShip, type PirateBroadsideView, type PirateNpcView, type PiratePlayerView, type PirateShotView, type TeamId, type V3, type WhaleSchedule,
} from '@fgn/shared';
import type { GameEngine, TeamContext } from './types';

/** Points a hit on the ENEMY ship is worth to the shooter's team, in the fight at the end (a hit on a merchant ship is 1, plus its sinking bonus). */
const ENEMY_HIT_POINTS = 2;

export interface PirateConfig {
  durationMs: number;
  /** The whale's three visits (seconds into the round): fixed for a test, or null for no whale. Left out, they are drawn at random for every game. */
  whale?: WhaleSchedule | null;
  /** The sailing phase (seconds): the ships are far apart and merchant ships sail between them, then the ships close in and fight. 0 = no merchant ships and no far phase (the older rules). */
  npcSeconds: number;
  /** The merchant ships: fixed for a test, or left out to draw them at random for every game. */
  npcs?: NpcShip[];
}
export const DEFAULT_PIRATE_CONFIG: PirateConfig = { durationMs: PIRATE_SECONDS * 1000, npcSeconds: NPC_PHASE_SECONDS };

interface Pirate {
  team: TeamId;
  slot: number; // their place along their ship's rail
  yaw: number;
  pitch: number;
  wickAt: number | null; // the wick was lit at this time (it burns WICK_MS)
  launchAt: number | null; // ...and the cannon fires at this time
  readyAt: number; // the cannon can be fired again from this time
  hits: number; // the points this cannon has earned (merchant ships it sank, hits it landed in the fight)
}
interface Shot {
  id: number;
  owner: string;
  team: TeamId;
  launchAt: number;
  endAt: number;
  p0: V3;
  v0: V3;
  hit: boolean;
  hitLocal: V3 | null;
  splash: V3 | null;
  blocked: V3 | null;
  npc: number | null; // the merchant ship it hit
  scored: boolean;
}
interface PirateState {
  startsAt: number;
  endsAt: number;
  teams: Record<string, TeamId>;
  crew: Record<TeamId, number>;
  players: Record<string, Pirate>;
  shots: Shot[];
  whale: WhaleSchedule | null;
  npcs: NpcShip[];
  npcState: Record<number, Record<TeamId, { hits: number; sunkAt: number | null; byWhale: boolean }>>; // each team's own copy of every merchant ship
  clearAt: number; // when (seconds into the round) the whale's splash sinks every merchant ship still afloat
  cleared: boolean;
  teamScore: Record<TeamId, number>;
  nextId: number;
  clock: number;
}

const round = (n: number, places = 3) => { const f = 10 ** places; return Math.round(n * f) / f; };
const round3 = (v: V3): V3 => [round(v[0]), round(v[1]), round(v[2])];

/**
 * THE ROUND IS IN TWO PARTS. The first `npcSeconds` (60): the player ships are far apart, each team has a lane of merchant ships between its ship and the whale's track (the same schedule in both lanes), and sinking one
 * scores for the team: every hit on one is worth 1 point, and the hit that SINKS it adds its points on top: (players in the team + 1) hits for a small one (+3), + 4 for a medium one (+8), + 12 for a large one (+15). They never shoot back, and each lane is out of the other team's range.
 * Then the merchant ships are gone, the player ships close in, and every hit on the enemy ship adds 2 points to the shooter's team (nothing is ever taken off a score).
 * PIRATE BROADSIDE: a team game (GAME_RULES.md #17). Two pirate ships rock on the sea; every player has their own cannon and aims it with the stick (the aim keeps working while the wick burns).
 * Fire lights the wick; WICK_MS later the cannon fires, and RELOAD_MS after that it can fire again. The ships' rocking is a pure function of the round's clock, so a whole shot (and whether it hits
 * the enemy ship) is worked out at the moment of launch; the hit scores when the ball arrives, wherever it lands: 2 points for the team in the fight, 1 on a merchant ship. The engine reports each player's hits; the room adds
 * them up per team and decides the winning team, so `getWinner` has no single winner to name. Only hits that arrive before the clock runs out count.
 */
export function createPirateBroadside(options: Partial<PirateConfig> = {}): GameEngine<PirateState> {
  const cfg: PirateConfig = { ...DEFAULT_PIRATE_CONFIG, ...options };

  const totalsOf = (s: PirateState): Record<TeamId, number> => ({ ...s.teamScore });
  const teamSize = (s: PirateState, team: TeamId) => Object.values(s.players).filter((p) => p.team === team).length; // (the players in the team right now)
  const stateOf = (s: PirateState, id: number, team: TeamId) => s.npcState[id][team];

  return {
    id: 'pirate-broadside',

    init(playerIds, now, ctx?: TeamContext) {
      const teams: Record<string, TeamId> = {};
      playerIds.forEach((id, i) => { teams[id] = ctx?.teams[id] ?? (i % 2 === 0 ? 'yellow' : 'purple'); });
      const crew: Record<TeamId, number> = { yellow: 0, purple: 0 };
      const players: Record<string, Pirate> = {};
      for (const id of playerIds) {
        const team = teams[id];
        players[id] = { team, slot: crew[team]++, yaw: AIM_START.yaw, pitch: AIM_START.pitch, wickAt: null, launchAt: null, readyAt: 0, hits: 0 };
      }
      // The whale: with merchant ships it is always the peek at 15 s, the blow at 40 s and a big breach whose SPLASH lands one second before the fight begins: that splash sinks every merchant ship still afloat (for no points).
      const clearGoal = cfg.npcSeconds - 1;
      const whale = cfg.whale === undefined ? (cfg.npcSeconds > 0 ? makeFixedWhaleSchedule(clearGoal) : makeWhaleSchedule()) : cfg.whale;
      const clearAt = whale && cfg.npcSeconds > 0 ? whaleSplashSeconds(whale) : clearGoal;
      const npcs = cfg.npcSeconds > 0 ? (cfg.npcs ?? makeNpcSchedule(Math.random, clearAt)) : [];
      const npcState: PirateState['npcState'] = {};
      for (const n of npcs) npcState[n.id] = { yellow: { hits: 0, sunkAt: null, byWhale: false }, purple: { hits: 0, sunkAt: null, byWhale: false } };
      return { startsAt: now, endsAt: now + cfg.durationMs, teams, crew, players, shots: [], whale, npcs, npcState, clearAt, cleared: false, teamScore: { yellow: 0, purple: 0 }, nextId: 1, clock: now };
    },

    reduce(state, playerId, action, now) {
      const p = state.players[playerId];
      if (!p || now < state.startsAt || now >= state.endsAt) return state;
      if (action.type === 'aim') {
        if (!Number.isFinite(action.yaw) || !Number.isFinite(action.pitch)) return state; // never trust the payload
        const a = clampAim(action);
        p.yaw = a.yaw; p.pitch = a.pitch; // (the aim keeps working while the wick burns)
        return state;
      }
      if (action.type === 'fire') {
        if (p.wickAt !== null || now < p.readyAt) return state; // already burning, or still reloading
        p.wickAt = now;
        p.launchAt = now + WICK_MS;
        p.readyAt = p.launchAt + RELOAD_MS; // fire, 1 second of wick, BOOM, then 2 seconds before the next
        return state;
      }
      return state;
    },

    tick(state, _dt, now) {
      // The cannons whose wick has burnt down fire now, each at its own moment (so the result does not depend on the tick rate), using the aim they have at that moment.
      for (const [id, p] of Object.entries(state.players)) {
        if (p.launchAt === null || now < p.launchAt) continue;
        const at = p.launchAt;
        p.wickAt = null; p.launchAt = null;
        if (at >= state.endsAt) continue; // too late: the round is over
        const seconds = (at - state.startsAt) / 1000;
        const launch = launchOf(p.team, p.slot, state.crew[p.team], shipPose(p.team, seconds, cfg.npcSeconds), p.yaw, p.pitch);
        const npcs = state.npcs.map((npc) => ({ npc, sunkAt: stateOf(state, npc.id, p.team).sunkAt === null ? null : (stateOf(state, npc.id, p.team).sunkAt! - state.startsAt) / 1000 }));
        const result = simulateShot(launch, seconds, enemyOf(p.team), state.whale ? state.whale.breach : null, { npcs, farSeconds: cfg.npcSeconds, clearAt: state.clearAt }); // (the leaping whale blocks shots)
        state.shots.push({
          id: state.nextId++, owner: id, team: p.team, launchAt: at, endAt: at + Math.round(result.tau * 1000), p0: round3(launch.p0), v0: round3(launch.v0),
          hit: result.hit, hitLocal: result.hitLocal ? round3(result.hitLocal) : null, splash: result.splash ? round3(result.splash) : null, blocked: result.blocked ? round3(result.blocked) : null, npc: result.npcId ?? null, scored: false,
        });
      }
      // The whale's splash sinks every merchant ship still afloat (it only does its animation; the ships do their sinking): they sink where they are, and nobody scores for it.
      const clearMs = state.startsAt + state.clearAt * 1000;
      const clearSea = () => {
        if (state.cleared || cfg.npcSeconds <= 0) return;
        state.cleared = true;
        for (const n of state.npcs) for (const team of ['yellow', 'purple'] as const) {
          const st = stateOf(state, n.id, team);
          if (st.sunkAt === null && npcPose(n, team, state.clearAt).live) { st.sunkAt = clearMs; st.byWhale = true; }
        }
      };
      // Balls arrive in the order they land (not the order they were fired). A hit on a merchant ship is 1 point for the team and counts towards sinking it (the hit that sinks it adds the ship's points on top); a hit on the
      // enemy ship is worth ENEMY_HIT_POINTS (2) for the shooter's team. Only hits that arrive before the clock runs out count.
      for (const s of [...state.shots].sort((a, b) => a.endAt - b.endAt)) {
        if (s.scored || now < s.endAt) continue;
        if (s.endAt >= clearMs) clearSea(); // (a ball landing after the splash finds the ships already sunk)
        s.scored = true;
        const owner = state.players[s.owner];
        if (!s.hit || s.endAt > state.endsAt) continue;
        if (s.npc !== null) {
          const npc = state.npcs.find((n) => n.id === s.npc), st = npc && stateOf(state, npc.id, s.team);
          if (!npc || !st || st.sunkAt !== null) continue; // (already sunk: this ball just hits the wreck)
          st.hits++;
          state.teamScore[s.team] += 1; // (every hit on a merchant ship is a point...)
          if (owner) owner.hits += 1;
          if (st.hits >= shotsNeeded(npc.kind, teamSize(state, s.team))) { // ...and the hit that sinks it adds the ship's points on top
            st.sunkAt = s.endAt;
            state.teamScore[s.team] += NPC_KINDS[npc.kind].points;
            if (owner) owner.hits += NPC_KINDS[npc.kind].points;
          }
        } else {
          state.teamScore[s.team] += ENEMY_HIT_POINTS; // (a hit on the enemy ship in the fight: points for the team that landed it)
          if (owner) owner.hits += ENEMY_HIT_POINTS;
        }
      }
      if (now >= clearMs) clearSea();
      state.shots = state.shots.filter((s) => now - s.endAt < 3000); // (phones need a ball for a few seconds after it lands, for the splash)
      state.clock = now;
      return state;
    },

    isOver: (state, now) => now >= state.endsAt,

    getWinner: () => null, // (a team game: the room picks the winning team from the scores)

    scores: (state) => Object.fromEntries(Object.entries(state.players).map(([id, p]) => [id, p.hits])),

    teamScores: (state) => ({ ...state.teamScore }),

    removePlayer(state, playerId) {
      delete state.players[playerId]; // (their cannon goes quiet; a ball already in the air still lands)
      return state;
    },

    view(state): PirateBroadsideView {
      const players: Record<string, PiratePlayerView> = {};
      for (const [id, p] of Object.entries(state.players)) players[id] = { team: p.team, slot: p.slot, yaw: round(p.yaw), pitch: round(p.pitch), wickAt: p.wickAt, launchAt: p.launchAt, readyAt: p.readyAt, hits: p.hits };
      const npcs: PirateNpcView[] = state.npcs.map((n) => ({ ...n, state: { yellow: { hits: state.npcState[n.id].yellow.hits, need: shotsNeeded(n.kind, teamSize(state, 'yellow')), sunkAt: state.npcState[n.id].yellow.sunkAt, byWhale: state.npcState[n.id].yellow.byWhale }, purple: { hits: state.npcState[n.id].purple.hits, need: shotsNeeded(n.kind, teamSize(state, 'purple')), sunkAt: state.npcState[n.id].purple.sunkAt, byWhale: state.npcState[n.id].purple.byWhale } } }));
      const shots: PirateShotView[] = state.shots.map((s) => ({ id: s.id, owner: s.owner, team: s.team, launchAt: s.launchAt, endAt: s.endAt, p0: s.p0, v0: s.v0, hit: s.hit, hitLocal: s.hitLocal, splash: s.splash, blocked: s.blocked, npc: s.npc }));
      return { gameId: 'pirate-broadside', startsAt: state.startsAt, endsAt: state.endsAt, t: state.clock, teams: { ...state.teams }, totals: totalsOf(state), npcSeconds: cfg.npcSeconds, npcs, crew: { ...state.crew }, players, shots, whale: state.whale ? { ...state.whale } : null };
    },
  };
}
