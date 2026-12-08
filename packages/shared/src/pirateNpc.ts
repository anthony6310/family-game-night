import type { TeamId } from './teams';
import type { V3 } from './pirate';

/**
 * Broadside Battle, the first 60 seconds: each team shoots at merchant ships that sail past ("NPC ships": they never shoot back) in a lane of their own between their ship and the whale's
 * track, and sinking one scores its points for the team. Then (the last 30 seconds) the ships close in and fight each other. Everything here is a pure function of the round's clock, so the
 * server and every phone agree on where every merchant ship is at every moment (nothing is streamed while they sail).
 *
 * THE TRACKS (z, with x along the ships): the yellow ship, yellow's lane of merchant ships, the whale (z = 0), purple's lane, the purple ship. Both teams get the SAME schedule of ships
 * (mirrored), so neither has an easier round, and each team can only reach its own lane (the other lane is out of cannon range).
 */
export const NPC_PHASE_SECONDS = 60; // the merchant ships sail for the first 60 seconds; the rest of the round is the fight between the ships
export const PVP_CLOSE_SECONDS = 4; // ...and the player ships close in on each other over the 4 seconds after that (it was 8: half the time)
export const FAR_LANE = 64; // while the merchant ships sail, each player ship is this far from the middle (z = -64 for yellow, +64 for purple): too far to hit the other ship, and a cannon's longest shot (about 77 units) cannot reach the other team's lane either
export const POOL_LANE = 36; // a team's lane of merchant ships runs this far from the middle (between its own ship and the whale): 28 from its own ship
export const NPC_PREROLL_MIN = 13; // the first merchant ship set out this long before the round began, or a little more (see makeNpcSchedule)
export const NPC_PREROLL_MAX = 17;
/** No merchant ship sets out between this many seconds before GO and GO: the opening sequence (GAME_INTRO_SECONDS, 5) plus the time a ship needs to sail out of the fog's edge (about 5.6 s), so nobody sees one appear. */
export const NPC_NO_SPAWN_BEFORE_GO = 5 + 6;
export const NPC_SPAN = 80; // a merchant ship sails in a straight line from x = -80 to x = +80: it sets out from deep inside one fog bank and sails into the one at the other end (see FOG_BANK_FROM)
/** Thick fog banks fill each lane from this far (x) out to the ends, both ways: a merchant ship comes out of one and sails into the other, so nobody sees one appear or vanish. */
export const FOG_BANK_FROM = 42;
export const FOG_BANK_TO = 130;

export type NpcKind = 'small' | 'medium' | 'large';
export interface NpcKindSpec {
  points: number; // what SINKING it is worth to the team, on top of the 1 point every hit on it scores
  extraShots: number; // it takes (players in the team + this) hits to sink it
  scale: number; // its size, against a player ship (all of its measurements are multiplied by this): the small and medium ones are 15% smaller than they first were (0.5 and 0.75); the large one is as it was
  masts: number[]; // where its masts stand (in a player ship's own measurements, before the scale): 1, 2 or 3 of them
  mastHeights: number[];
}
/**
 * How fast EVERY merchant ship sails while it is in view in the middle (units a second, the same way as the player ships' bows point; the same for every ship): 3.64, 30% slower than the medium ship's old 5.2, so the crews
 * have longer to line up their shots. Out in the fog banks (where nobody can see) it sails at NPC_FOG_SPEED, as fast as before.
 */
export const NPC_SPEED = 3.64;
export const NPC_FOG_SPEED = 6.76; // (5.2 x 1.3: the old base speed with its 30% speed-up, unchanged)
export const NPC_KINDS: Record<NpcKind, NpcKindSpec> = {
  small: { points: 3, extraShots: 2, scale: 0.425, masts: [0], mastHeights: [18] },
  medium: { points: 8, extraShots: 5, scale: 0.6375, masts: [-5.5, 5.5], mastHeights: [16.5, 17] },
  large: { points: 15, extraShots: 8, scale: 1.05, masts: [-9, 0, 9], mastHeights: [15.5, 18, 15.5] },
};
/** A ship sails FASTER (NPC_FOG_SPEED, this many times NPC_SPEED) while it is out in the fog banks (further than FOG_BANK_FROM from the middle, at either end), so it gets into view, and out of it, quickly. */
export const NPC_FOG_SPEEDUP = NPC_FOG_SPEED / NPC_SPEED;
/** How long a ship takes to sail the whole span (seconds): quickly through the first bank, steadily through the middle, quickly through the last bank. The same for every ship. */
export const npcSailSeconds = (_kind?: NpcKind): number => (2 * (NPC_SPAN - FOG_BANK_FROM)) / NPC_FOG_SPEED + (2 * FOG_BANK_FROM) / NPC_SPEED;
export const NPC_KIND_LIST: NpcKind[] = ['small', 'medium', 'large'];
/** How many hits sink a ship of this kind, for a team with `players` players in it right now. */
export const shotsNeeded = (kind: NpcKind, players: number): number => Math.max(1, players) + NPC_KINDS[kind].extraShots;

/**
 * One merchant ship of the round. Both teams sail THE SAME SHIPS (the same kinds, in the same inner lanes), but each team's copy sets out at its own time, so the order differs: neither team can have an
 * easier round, and every ship is there for both.
 */
export interface NpcShip {
  id: number;
  kind: NpcKind;
  lane: number; // which inner lane of the main lane it sails in: its distance (z) from the middle of the lane, towards the middle of the sea (+) or towards its own ship (-): one of NPC_INNER_LANES
  spawnAt: Record<TeamId, number>; // seconds into the round that this team's copy sets out from x = -NPC_SPAN (hidden in the fog)
}
/** The inner lanes of a merchant lane: a ship sails in one of these, a different challenge each time (nearer to your ship is easier to reach than further). */
export const NPC_INNER_LANES = [-10, 0, 10];

/** The lane of a team's merchant ships: its z. */
export const poolZ = (team: TeamId): number => (team === 'yellow' ? -POOL_LANE : POOL_LANE);

export interface NpcPose { live: boolean; x: number; z: number; yaw: number }
/** Where a merchant ship is in a team's lane, `t` seconds into the round: it sails in a straight line along its inner lane (bow first, the same way as the player ships), `live` only while it is on the span (faster in the fog banks at the ends, see NPC_FOG_SPEEDUP). */
export function npcPose(npc: NpcShip, team: TeamId, t: number): NpcPose {
  const u = t - npc.spawnAt[team];
  const side = team === 'yellow' ? 1 : -1; // (mirrored: a positive lane is towards the middle of the sea for both teams)
  const fast = NPC_FOG_SPEED, ta = (NPC_SPAN - FOG_BANK_FROM) / fast, tm = (2 * FOG_BANK_FROM) / NPC_SPEED;
  const x = u < ta ? -NPC_SPAN + fast * u : u < ta + tm ? -FOG_BANK_FROM + NPC_SPEED * (u - ta) : FOG_BANK_FROM + fast * (u - ta - tm);
  return { live: u >= 0 && u <= npcSailSeconds(npc.kind), x, z: poolZ(team) + side * npc.lane, yaw: 0 };
}

/** A point in the world to the merchant ship's own frame (the player ship's measurements: divided by its scale), and back. */
export function npcToLocal(npc: NpcShip, team: TeamId, t: number, p: V3): V3 {
  const pose = npcPose(npc, team, t), s = NPC_KINDS[npc.kind].scale, c = Math.cos(pose.yaw), sn = Math.sin(pose.yaw);
  const dx = p[0] - pose.x, dz = p[2] - pose.z;
  return [(dx * c - dz * sn) / s, p[1] / s, (dx * sn + dz * c) / s];
}
export function npcToWorld(npc: NpcShip, team: TeamId, t: number, l: V3): V3 {
  const pose = npcPose(npc, team, t), s = NPC_KINDS[npc.kind].scale, c = Math.cos(pose.yaw), sn = Math.sin(pose.yaw);
  const x = l[0] * s, z = l[2] * s;
  return [pose.x + x * c + z * sn, l[1] * s, pose.z - x * sn + z * c];
}

/** What a ball can hit on a merchant ship, in its own frame: the hull and a tall thin box for each mast. */
export function npcBoxes(kind: NpcKind, hull: { min: V3; max: V3 }): { min: V3; max: V3 }[] {
  return [hull, ...NPC_KINDS[kind].masts.map((x) => ({ min: [x - 1, 5.8, -4.2] as V3, max: [x + 1.2, 15, 4.2] as V3 }))];
}

const rand = (a: number, b: number, r: () => number) => a + r() * (b - a);
const shuffled = <T,>(list: T[], r: () => number): T[] => { const out = [...list]; for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; } return out; };
export const NPC_LAST_SPAWN_BEFORE_CLEAR = 1; // ships keep setting out at their usual pace; only the last second before the whale's splash has none (so a spawn never races the splash)
export const NPC_LARGE_LATEST_BEFORE_CLEAR = 20; // the large ship sets out at least this long before it (so it has time to be shot at)
/**
 * The merchant ships of a round, set out right up to the whale's splash (`clearAt`, seconds): that splash sinks every one still afloat (for no points), so ships can keep coming until the last moment and the sea
 * is clear for the fight. A ship every 9 to 14 seconds (about six in all), and EXACTLY ONE is a large ship (never none, never two); the rest are small or medium. Every ship sails in one of three inner lanes.
 * Both teams sail the same ships, but each team's copy sets out at its own time (the kinds are dealt out to the set-off times again for the second team), so the order differs.
 * The first ship has already set out BEFORE the round begins (NPC_PREROLL_MIN..MAX seconds before GO), so there is no waiting for it. Drawn fresh for every game and sent to the phones in the view.
 */
export function makeNpcSchedule(r: () => number = Math.random, clearAt: number = NPC_PHASE_SECONDS - 1): NpcShip[] {
  const times: number[] = [];
  for (let t = -rand(NPC_PREROLL_MIN, NPC_PREROLL_MAX, r); t <= clearAt - NPC_LAST_SPAWN_BEFORE_CLEAR; t += rand(9, 14, r)) {
    // No ship may set out in view of the opening sequence: one that is due while the intro plays (or too late before it to have reached the fog's edge) waits for GO, when the fog banks are up.
    if (t > -NPC_NO_SPAWN_BEFORE_GO && t < 0) t = 0;
    times.push(Math.round(t * 100) / 100);
  }
  const fits = (kind: NpcKind, t: number) => kind !== 'large' || t <= clearAt - NPC_LARGE_LATEST_BEFORE_CLEAR;
  const largeSlots = times.map((t, i) => (fits('large', t) ? i : -1)).filter((i) => i >= 0);
  if (largeSlots.length === 0) return [];
  const kinds: NpcKind[] = times.map(() => (r() < 0.5 ? 'medium' : 'small'));
  kinds[largeSlots[Math.floor(r() * largeSlots.length)]] = 'large';
  // The second team's order: the same kinds dealt to the same times again (the large one only where it fits), so it is a different order.
  let dealt = kinds;
  for (let tries = 0; tries < 200; tries++) {
    const shuffle = shuffled(kinds, r);
    if (shuffle.every((k, i) => fits(k, times[i])) && shuffle.some((k, i) => k !== kinds[i])) { dealt = shuffle; break; }
  }
  // Pair each ship (as the first team sees it) with the time the second team's copy of it sets out: ships of the same kind swap places in turn.
  const free = dealt.map((k, i) => ({ k, i }));
  const ships: NpcShip[] = kinds.map((kind, i) => {
    const j = free.findIndex((f) => f.k === kind);
    const other = free.splice(j, 1)[0].i;
    return { id: i + 1, kind, lane: 0, spawnAt: { yellow: times[i], purple: times[other] } };
  });
  // The inner lanes: a ship takes a lane that no other ship is sailing in at the same time (for either team), if there is one.
  const spans = (n: NpcShip, team: TeamId) => [n.spawnAt[team], n.spawnAt[team] + npcSailSeconds(n.kind)] as const;
  const overlaps = (a: NpcShip, b: NpcShip) => (['yellow', 'purple'] as const).some((team) => { const [a0, a1] = spans(a, team), [b0, b1] = spans(b, team); return a0 < b1 && b0 < a1; });
  ships.forEach((ship, i) => {
    const options = shuffled(NPC_INNER_LANES, r);
    const busy = (lane: number) => ships.slice(0, i).filter((o) => o.lane === lane && overlaps(o, ship)).length;
    ship.lane = options.reduce((best, lane) => (busy(lane) < busy(best) ? lane : best), options[0]);
  });
  return ships;
}
