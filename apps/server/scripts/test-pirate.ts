// Broadside Battle engine rules (no sockets). Run: npx tsx scripts/test-pirate.ts
import {
  AIM_PITCH_MAX, AIM_YAW_MAX, BALL_SPEED_H, SEA_DRIFT, SHIP_LANE, RELOAD_MS, WICK_MS, WHALE_TUNING, breachEvents, durationOf, launchOf, localToWorld, makeWhaleSchedule, shipPose, shotPoint, simulateShot,
  whalePointWorld, whalePose, whaleVisitAt, worldToLocal,
  type PirateBroadsideView, type TeamId, type V3,
} from '@fgn/shared';
import { createPirateBroadside } from '../src/games/pirateBroadside';
import { makeFixedWhaleSchedule, whaleSplashSeconds } from '@fgn/shared';
import { FAR_LANE, FOG_BANK_FROM, FOG_BANK_TO, NPC_SPEED, NPC_FOG_SPEED, NPC_KINDS, NPC_INNER_LANES, NPC_PHASE_SECONDS, NPC_SPAN, PVP_CLOSE_SECONDS, makeNpcSchedule, npcSailSeconds, npcPose, npcToLocal, npcToWorld, poolZ, shotsNeeded, type NpcShip } from '@fgn/shared';

let failed = 0;
const check = (name: string, ok: boolean) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`); if (!ok) failed++; };
const T0 = 1_000_000;
const eng = createPirateBroadside({ durationMs: 60_000, whale: null, npcSeconds: 0 }); // (the rules below are tested without the whale; the whale has its own checks at the end)
type S = ReturnType<typeof eng.init>;
const teams = { a: 'yellow', b: 'purple', c: 'yellow', d: 'purple', e: 'yellow' } as Record<string, TeamId>;
const ctx = { teams };
const fresh = (ids = ['a', 'b'], c = ctx): S => eng.init(ids, T0, c);
function run(s: S, from: number, ms: number, step = 25): number {
  let t = from;
  for (let i = 0; i < ms / step; i++) { t += step; eng.tick!(s, step / 1000, t); }
  return t;
}
const view = (s: S) => eng.view(s) as PirateBroadsideView;

// ----- the ships rock, within limits, and the pull and flight times are as designed -----
let maxRoll = 0, maxPitch = 0, minHeave = 9, maxHeave = -9;
for (let t = 0; t < 120; t += 0.05) for (const team of ['yellow', 'purple'] as const) { const p = shipPose(team, t); maxRoll = Math.max(maxRoll, Math.abs(p.roll)); maxPitch = Math.max(maxPitch, Math.abs(p.pitch)); minHeave = Math.min(minHeave, p.heave); maxHeave = Math.max(maxHeave, p.heave); }
check('the ships roll a few degrees and pitch less, and heave on the swell', maxRoll > 0.05 && maxRoll < 0.11 && maxPitch > 0.03 && maxPitch < 0.07 && maxHeave - minHeave > 0.5);
check('the two ships do not rock in step', Math.abs(shipPose('yellow', 3).roll - shipPose('purple', 3).roll) > 0.01);
const p0 = localToWorld('yellow', shipPose('yellow', 4), [3, 2, 1]);
const back = worldToLocal('yellow', shipPose('yellow', 4), p0);
check('a point turned into the world and back is where it began', Math.hypot(back[0] - 3, back[1] - 2, back[2] - 1) < 1e-9);
const straight = launchOf('yellow', 0, 1, shipPose('yellow', 0), 0, 0.4);
const bent = shotPoint(straight, 2)[0] - (straight.p0[0] + straight.v0[0] * 2);
check('a shot is pulled towards the STERN as it flies, so it has to be led', Math.abs(bent - 0.5 * SEA_DRIFT * 4) < 1e-9 && bent < -1);
check('every shot has the same speed across the water, whatever the angle', [0.1, 0.3, 0.5, 0.7].every((pitch) => { const l = launchOf('yellow', 0, 1, shipPose('yellow', 3), 0.1, pitch); return Math.abs(Math.hypot(l.v0[0], l.v0[2]) - BALL_SPEED_H) < 1e-9; }));
const reach = (pitch: number) => { const l = launchOf('yellow', 0, 1, shipPose('yellow', 0), 0, pitch); const r = simulateShot(l, 0, 'purple'); const e = shotPoint(l, r.tau); return { tau: r.tau, dist: Math.hypot(e[0] - l.p0[0], e[2] - l.p0[2]) }; };
check('...so a ball takes longer only because it goes further (time is about the distance over the speed, at any angle)', [0.2, 0.35, 0.5, 0.65].every((pitch) => { const r = reach(pitch); return Math.abs(r.dist / r.tau - BALL_SPEED_H) < 3; }));
let minLane = 99, maxLane = 0; const crossings: number[] = [];
let above = shipPose('yellow', 0).lane > SHIP_LANE;
for (let t = 0; t < 400; t += 0.1) { const l = shipPose('yellow', t).lane; minLane = Math.min(minLane, l); maxLane = Math.max(maxLane, l); if ((l > SHIP_LANE) !== above) { above = !above; crossings.push(t); } }
check('the ships swing closer and further apart, a gap of about 20 to 54 (never touching)', minLane > 12 && minLane < 17 && maxLane > 29 && maxLane < 34);
const swings = crossings.length > 3 ? (crossings[crossings.length - 1] - crossings[0]) / (crossings.length - 1) * 2 : 0;
check('...about every 30 seconds, give or take (and not on a fixed pattern)', swings > 18 && swings < 42);
const flight = (pitch: number) => simulateShot(launchOf('yellow', 0, 1, shipPose('yellow', 0), 0, pitch), 0, 'purple').tau;
check('a shot at the usual angles takes about 1 to 3 seconds to land', flight(0.3) > 0.9 && flight(0.4) > 1.2 && flight(0.4) < 2.4 && flight(0.7) < 3.6);

// ----- teams and crews -----
let s = fresh(['a', 'b', 'c', 'd', 'e']);
check('players are on the teams the room set, in slots along their own ship', view(s).players.a.team === 'yellow' && view(s).players.c.slot === 1 && view(s).players.e.slot === 2 && view(s).players.b.slot === 0 && view(s).crew.yellow === 3 && view(s).crew.purple === 2);
check('without a team context the players alternate between the ships', Object.values(view(eng.init(['x', 'y', 'z'], T0)).players).map((p) => p.team).join() === 'yellow,purple,yellow');

// ----- the cannon: fire, 1 second of wick, boom, 2 seconds, again -----
s = fresh();
eng.reduce(s, 'a', { type: 'fire' }, T0 - 500);
check('no firing before the start', view(s).players.a.wickAt === null);
eng.reduce(s, 'a', { type: 'fire' }, T0 + 1000);
let v = view(s).players.a;
check('fire lights the wick now and sets the boom for 0.7 seconds later and the next shot 1.7 seconds after that', v.wickAt === T0 + 1000 && v.launchAt === T0 + 1000 + WICK_MS && v.readyAt === T0 + 1000 + WICK_MS + RELOAD_MS);
let t = run(s, T0 + 1000, WICK_MS - 100);
check('nothing flies while the wick burns', view(s).shots.length === 0 && view(s).players.a.wickAt !== null);
eng.reduce(s, 'a', { type: 'fire' }, t);
check('pressing fire while the wick burns changes nothing', view(s).players.a.launchAt === T0 + 1000 + WICK_MS);
t = run(s, t, 200);
check('BOOM: the ball launches at exactly the moment the wick ran out', view(s).shots.length === 1 && view(s).shots[0].launchAt === T0 + 1000 + WICK_MS && view(s).players.a.wickAt === null);
eng.reduce(s, 'a', { type: 'fire' }, t);
check('it cannot fire again during the 2 second wait', view(s).players.a.wickAt === null);
t = run(s, t, RELOAD_MS - 300);
eng.reduce(s, 'a', { type: 'fire' }, T0 + 1000 + WICK_MS + RELOAD_MS - 20);
check('...not even a moment before it is ready', view(s).players.a.wickAt === null);
eng.reduce(s, 'a', { type: 'fire' }, T0 + 1000 + WICK_MS + RELOAD_MS + 10);
check('...but 1.7 seconds after the boom it can fire again', view(s).players.a.wickAt === T0 + 1000 + WICK_MS + RELOAD_MS + 10);
check('the other cannon is not held up by it', (() => { eng.reduce(s, 'b', { type: 'fire' }, T0 + 5000); return view(s).players.b.wickAt === T0 + 5000; })());

// ----- aiming never stops, even while the wick burns -----
s = fresh();
eng.reduce(s, 'a', { type: 'aim', yaw: 0.1, pitch: 0.3 }, T0 + 100);
eng.reduce(s, 'a', { type: 'fire' }, T0 + 200);
eng.reduce(s, 'a', { type: 'aim', yaw: -0.2, pitch: 0.55 }, T0 + 500);
check('aiming while the wick burns works', view(s).players.a.yaw === -0.2 && view(s).players.a.pitch === 0.55);
run(s, T0 + 200, 1100);
const shot = view(s).shots[0];
const expected = launchOf('yellow', 0, 1, shipPose('yellow', (200 + WICK_MS) / 1000), -0.2, 0.55);
check('the shot goes where the cannon pointed at the moment of the boom (the aim made during the burn)', !!shot && Math.hypot(shot.v0[0] - expected.v0[0], shot.v0[1] - expected.v0[1], shot.v0[2] - expected.v0[2]) < 0.01);
eng.reduce(s, 'a', { type: 'aim', yaw: 9, pitch: -9 }, T0 + 2000);
check('the aim is held inside the cannon\'s arc', view(s).players.a.yaw === AIM_YAW_MAX && view(s).players.a.pitch < 0.1);
eng.reduce(s, 'a', { type: 'aim', yaw: 0, pitch: 99 }, T0 + 2100);
check('...up to its highest angle', view(s).players.a.pitch === AIM_PITCH_MAX);
eng.reduce(s, 'a', { type: 'aim', yaw: NaN, pitch: 0.2 }, T0 + 2200);
check('a bad aim value is ignored', view(s).players.a.pitch === AIM_PITCH_MAX);
eng.reduce(s, 'zzz', { type: 'fire' }, T0 + 2300);
check('actions from a non-player are ignored', Object.keys(view(s).players).length === 2);

// ----- the result does not depend on how often the server ticks -----
const slow = fresh(), quick = fresh();
for (const e of [slow, quick]) { eng.reduce(e, 'a', { type: 'aim', yaw: 0.05, pitch: 0.4 }, T0 + 50); eng.reduce(e, 'a', { type: 'fire' }, T0 + 123); }
run(slow, T0 + 123, 3000, 100); run(quick, T0 + 123, 3000, 10);
check('the same shot at 10 and at 100 ticks a second', JSON.stringify(view(slow).shots[0]) === JSON.stringify(view(quick).shots[0]) && !!view(slow).shots[0]);

// ----- hits: they score for the team when the ball arrives, wherever they land -----
/** An aim that hits the enemy ship when fired by cannon `a` at time `fireMs`, found by trying them. */
function findHit(fireMs: number): { yaw: number; pitch: number } | null {
  for (let yaw = -0.5; yaw <= 0.5; yaw += 0.04) for (let pitch = 0.2; pitch <= 0.7; pitch += 0.02) {
    const seconds = (fireMs - T0) / 1000;
    if (simulateShot(launchOf('yellow', 0, 1, shipPose('yellow', seconds), yaw, pitch), seconds, 'purple').hit) return { yaw, pitch };
  }
  return null;
}
const fireAt = T0 + 2000 + WICK_MS;
const aimHit = findHit(fireAt);
check('some aims hit the enemy ship', aimHit !== null);
let tries = 0, hits = 0;
for (let yaw = -0.5; yaw <= 0.5; yaw += 0.05) for (let pitch = 0.1; pitch <= 0.7; pitch += 0.04) { tries++; const sec = 5; if (simulateShot(launchOf('yellow', 0, 1, shipPose('yellow', sec), yaw, pitch), sec, 'purple').hit) hits++; }
check('...but not all of them (the rocking, the pull and the range matter): between 5% and 60% of a spread of aims hit', hits / tries > 0.05 && hits / tries < 0.6);
s = fresh(['a', 'b'], { teams: { a: 'yellow', b: 'purple' } });
eng.reduce(s, 'a', { type: 'aim', yaw: aimHit!.yaw, pitch: aimHit!.pitch }, T0 + 100);
eng.reduce(s, 'a', { type: 'fire' }, T0 + 2000);
t = run(s, T0 + 2000, WICK_MS + 50);
const flying = view(s).shots[0];
check('the ball is in the air and has not scored yet', !!flying && flying.hit && view(s).players.a.hits === 0 && view(s).totals.yellow === 0);
t = run(s, t, Math.floor((flying.endAt - t - 30) / 25) * 25);
check('...it has still not scored just before it lands', view(s).players.a.hits === 0);
t = run(s, t, 100);
check('...it counts the moment it lands: one hit for the cannon (and, with no points to take off yet, the team totals stay 0)', view(s).players.a.hits === 1 && view(s).totals.yellow === 0 && view(s).totals.purple === 0 && eng.scores(s).a === 1);
check('a hit on a ship is a hit wherever it lands (the view says where, in the ship\'s own frame)', !!flying.hitLocal && Math.abs(flying.hitLocal[0]) < 19);
// a miss scores nothing
s = fresh();
eng.reduce(s, 'a', { type: 'aim', yaw: 0, pitch: 0.05 }, T0 + 100);
eng.reduce(s, 'a', { type: 'fire' }, T0 + 2000);
run(s, T0 + 2000, 6000);
check('a miss lands in the sea and scores nothing', view(s).players.a.hits === 0 && view(s).totals.yellow === 0);
// the round's end
s = fresh(['a', 'b']);
const lateFire = T0 + 60_000 - 500;
eng.reduce(s, 'a', { type: 'aim', yaw: 0, pitch: 0.4 }, T0 + 100);
eng.reduce(s, 'a', { type: 'fire' }, lateFire);
run(s, lateFire, 2000);
check('a cannon whose wick runs out after the clock has ended never fires', view(s).shots.length === 0 && eng.isOver(s, T0 + 60_000));
eng.reduce(s, 'b', { type: 'fire' }, T0 + 60_001);
check('no firing after the end', view(s).players.b.wickAt === null);
check('there is no single winner (the room picks the winning team); the scores are each player\'s hits', eng.getWinner(s) === null && eng.scores(s).a === 0);
eng.removePlayer(s, 'a');
check('a player who leaves goes quiet but the ship keeps its crew slots', view(s).players.a === undefined && view(s).crew.yellow === 1);


// ---- the whale: three visits in a fixed order at random times, and the leap blocks cannonballs
{
  const T = WHALE_TUNING;
  let ok = true, minGap = 99;
  for (let i = 0; i < 2000; i++) {
    const w = makeWhaleSchedule();
    const inWin = w.peek >= 15 && w.peek <= 30 && w.blow >= 35 && w.blow <= 55 && w.breach >= 65 && w.breach <= 75;
    const gap1 = w.blow - (w.peek + durationOf('peek', T)), gap2 = w.breach - (w.blow + durationOf('blow', T));
    minGap = Math.min(minGap, gap1, gap2);
    if (!inWin || w.peek >= w.blow || w.blow >= w.breach || w.breach + durationOf('breach', T) > 90) ok = false;
  }
  check('the whale comes three times in order, each inside its window (15-30s, 35-55s, 65-75s), never back to back, and is done before the round ends', ok && minGap >= 3 - 1e-9);
  const draws = new Set(Array.from({ length: 50 }, () => makeWhaleSchedule().peek));
  check('every game draws different times', draws.size > 30);
  const eng2 = createPirateBroadside({ durationMs: 90_000, npcSeconds: 0 });
  const v2 = eng2.view(eng2.init(['a', 'b'], 0, { teams: { a: 'yellow', b: 'purple' } })) as PirateBroadsideView;
  check('the view tells the phones when the visits start', !!v2.whale && v2.whale.peek >= 15 && v2.whale.breach <= 75);
  const none = createPirateBroadside({ durationMs: 90_000, whale: null, npcSeconds: 0 });
  check('a round can have no whale', (none.view(none.init(['a'], 0)) as PirateBroadsideView).whale === null);
  check('the right visit is on at the right time', whaleVisitAt({ peek: 20, blow: 40, breach: 70 }, 22)?.kind === 'peek' && whaleVisitAt({ peek: 20, blow: 40, breach: 70 }, 45)?.kind === 'blow' && whaleVisitAt({ peek: 20, blow: 40, breach: 70 }, 75)?.kind === 'breach' && whaleVisitAt({ peek: 20, blow: 40, breach: 70 }, 33) === null);

  // a ball aimed through the middle of the whale at the top of its leap
  const ev = breachEvents(T), start = 70, apexT = ev.apexAt;
  const centre = whalePointWorld(whalePose('breach', apexT, T), [0, 0, 0]);
  const tauHit = 1.0;
  const v0: V3 = [0, 0, 22];
  const off = shotPoint({ p0: [0, 0, 0], v0 } as never, tauHit);
  const launch = { p0: [centre[0] - off[0], centre[1] - off[1], centre[2] - off[2]] as V3, v0 };
  const through = simulateShot(launch as never, start + apexT - tauHit, 'purple', start);
  check('a ball flying into the leaping whale is stopped by it: it is blocked, it does not hit the ship, and it is gone about when it reaches the whale', !!through.blocked && !through.hit && !through.splash && Math.abs(through.tau - tauHit) < 0.6);
  const same = simulateShot(launch as never, start + apexT - tauHit, 'purple', null);
  check('the same ball with no whale is not blocked', same.blocked === null);
  const before = simulateShot(launch as never, start - 20, 'purple', start);
  check('...nor when the whale is not there yet (it blocks only while it is out of the water)', before.blocked === null);
  const wide = simulateShot({ ...launch, p0: [launch.p0[0] + 40, launch.p0[1], launch.p0[2]] } as never, start + apexT - tauHit, 'purple', start);
  check('a ball far from the whale (past its nose) flies on', wide.blocked === null);
}

// ================= the merchant ships (the first 60 seconds) and the fight (the last 30) =================
{
  const ships = makeNpcSchedule();
  const teams2 = ['yellow', 'purple'] as const;
  const sorted = (team: 'yellow' | 'purple') => ships.map((n) => n.spawnAt[team]).sort((a, b) => a - b);
  check('no merchant ship sets out while the opening sequence is on screen (nothing between 11 seconds before GO and GO), so none appears in view', Array.from({ length: 300 }, () => makeNpcSchedule(Math.random)).every((sch) => sch.every((n) => teams2.every((t) => n.spawnAt[t] <= -11 || n.spawnAt[t] >= 0))));
  check('the schedule has a handful of ships (not a crowd), one every 9 to 14 seconds for each team, the last one setting out at most a second before the whale\'s splash (none in that last second), so ships keep coming right up to it', ships.length >= 4 && ships.length <= 12 && ships.every((n) => teams2.every((t) => n.spawnAt[t] <= 59 - 1 + 1e-9)) && teams2.every((t) => sorted(t).every((x, i, a) => i === 0 || x - a[i - 1] >= 8.99)) && teams2.every((t) => sorted(t)[sorted(t).length - 1] > 59 - 1 - 14.01));
  let oneLarge = true, smallSeen = false, mediumSeen = false, lanesOk = true, sameSet = true, reordered = 0, games = 300;
  for (let g = 0; g < games; g++) {
    const sch = makeNpcSchedule();
    oneLarge &&= sch.filter((n) => n.kind === 'large').length === 1;
    smallSeen ||= sch.some((n) => n.kind === 'small'); mediumSeen ||= sch.some((n) => n.kind === 'medium');
    lanesOk &&= sch.every((n) => NPC_INNER_LANES.includes(n.lane));
    sameSet &&= JSON.stringify([...sch].map((n) => n.spawnAt.yellow).sort()) === JSON.stringify([...sch].map((n) => n.spawnAt.purple).sort()); // (both teams use the same set-off times for the same ships)
    if (sch.some((n) => n.spawnAt.yellow !== n.spawnAt.purple)) reordered++;
  }
  let preOk = true, firstX = 0;
  for (let g = 0; g < games; g++) {
    const sch = makeNpcSchedule();
    const first = [...sch].sort((a, b) => a.spawnAt.yellow - b.spawnAt.yellow)[0];
    // already set out before the round (13 to 17 s before GO) for both teams, and (at the start of the opening view, 5 s before GO) already out of the fog bank
    for (const team of ['yellow', 'purple'] as const) { const early = [...sch].sort((a, b) => a.spawnAt[team] - b.spawnAt[team])[0]; preOk &&= early.spawnAt[team] <= -12.99 && npcPose(early, team, -5).x > -FOG_BANK_FROM && npcPose(early, team, 0).x > -FOG_BANK_FROM + 10; firstX += npcPose(early, team, 0).x; }
    void first;
  }
  check(`there is no dead time at the start: the first ship of each team set out before the round and is already in view (about ${(firstX / games / 2).toFixed(0)} units along its lane) at GO`, preOk);
  check('every round has exactly ONE large ship (never none, never two); small and medium ones are as many as fit', oneLarge && smallSeen && mediumSeen);
  check('every ship sails in one of the three inner lanes, and the lanes are all used over many games', lanesOk && new Set(Array.from({ length: 100 }, () => makeNpcSchedule()).flatMap((x) => x.map((n) => n.lane))).size === 3);
  check('both teams sail the same ships (a ship is one list entry with a set-off time for each team), the set-off times being the same set, and the order is different for the two teams in most games', sameSet && reordered > games * 0.6);
  check('the small and medium ships are 15% smaller than they were (0.5 and 0.75), the large one as it was', NPC_KINDS.small.scale <= 0.5 * 0.85 + 1e-9 && NPC_KINDS.medium.scale <= 0.75 * 0.85 + 1e-9 && NPC_KINDS.large.scale === 1.05);
  check('the kinds are worth 3, 8 and 15 points, with 1, 2 and 3 masts, and each bigger than the one before', NPC_KINDS.small.points === 3 && NPC_KINDS.medium.points === 8 && NPC_KINDS.large.points === 15 && NPC_KINDS.small.masts.length === 1 && NPC_KINDS.medium.masts.length === 2 && NPC_KINDS.large.masts.length === 3 && NPC_KINDS.small.scale < NPC_KINDS.medium.scale && NPC_KINDS.medium.scale < NPC_KINDS.large.scale);
  check('the hits to sink one are (players in the team + 2) for a small ship, (+ 5) for a medium one and (+ 8) for a large one', shotsNeeded('small', 3) === 5 && shotsNeeded('medium', 3) === 8 && shotsNeeded('large', 3) === 11 && shotsNeeded('small', 1) === 3 && shotsNeeded('large', 4) === 12);
  check('every merchant ship sails at the same speed (the same 3.64 in view, 30% slower than the old 5.2), whatever its size, and it takes them all the same time to cross', Math.abs(NPC_SPEED - 5.2 * 0.7) < 1e-9 && npcSailSeconds('small') === npcSailSeconds('medium') && npcSailSeconds('medium') === npcSailSeconds('large') && Math.abs(npcSailSeconds('large') - (76 / 6.76 + 84 / 3.64)) < 1e-9);
  const n: NpcShip = { id: 1, kind: 'medium', lane: 0, spawnAt: { yellow: 10, purple: 10 } };
  const sail = npcSailSeconds('medium');
  check('a ship sails the whole span in a straight line, bow first the way the player ships point, and is not there before or after', npcPose(n, 'yellow', 9.9).live === false && Math.abs(npcPose(n, 'yellow', 10).x + NPC_SPAN) < 1e-9 && Math.abs(npcPose(n, 'yellow', 10 + sail).x - NPC_SPAN) < 1e-9 && npcPose(n, 'yellow', 10 + sail + 0.1).live === false && npcPose(n, 'yellow', 20).x > npcPose(n, 'yellow', 15).x);
  let zs = new Set<number>(); for (let t = 10; t <= 10 + sail; t += 0.5) zs.add(npcPose(n, 'yellow', t).z);
  const spd = (t: number) => (npcPose(n, 'yellow', t + 0.01).x - npcPose(n, 'yellow', t).x) / 0.01;
  const tIn = 10 + (NPC_SPAN - FOG_BANK_FROM) / NPC_FOG_SPEED;
  check('every ship sails at 6.76 out in the fog banks (at either end) and at 3.64 in the middle, in view', Math.abs(spd(10.5) - NPC_FOG_SPEED) < 1e-6 && Math.abs(spd(tIn + 1) - NPC_SPEED) < 1e-6 && Math.abs(spd(10 + sail - 0.5) - NPC_FOG_SPEED) < 1e-6 && Math.abs(npcPose(n, 'yellow', tIn).x + FOG_BANK_FROM) < 1e-6);
  check('...with no jump in position where the speed changes (the position is still a pure function of the clock)', Math.abs(npcPose(n, 'yellow', tIn - 1e-6).x - npcPose(n, 'yellow', tIn + 1e-6).x) < 1e-4);
  check('it does not zig-zag: it stays in the middle of its lane the whole way, with its bow straight ahead', zs.size === 1 && npcPose(n, 'yellow', 20).z === -36 && npcPose(n, 'yellow', 20).yaw === 0);
  const inner: NpcShip = { ...n, lane: 10 };
  check('an inner lane of +10 is 10 nearer the middle of the sea for both teams (yellow -26, purple +26), a lane of -10 is nearer its own ship', npcPose(inner, 'yellow', 20).z === -26 && npcPose(inner, 'purple', 20).z === 26 && npcPose({ ...n, lane: -10 }, 'yellow', 20).z === -46);
  check('the two teams get the same ship in mirrored lanes (yellow in the north, purple in the south)', npcPose(n, 'yellow', 15).z < 0 && npcPose(n, 'purple', 15).z > 0 && Math.abs(npcPose(n, 'yellow', 15).z + npcPose(n, 'purple', 15).z) < 1e-9 && npcPose(n, 'yellow', 15).x === npcPose(n, 'purple', 15).x);
  check('it sets out and ends deep inside the fog banks at the ends of the lane (a whole large ship is still inside one at the start)', NPC_SPAN > FOG_BANK_FROM + 30 && NPC_SPAN < FOG_BANK_TO - 20);
  const w0 = npcToWorld(n, 'purple', 14, [3, 2, 1]), b0 = npcToLocal(n, 'purple', 14, w0);
  check('a point turned into the world and back, on a merchant ship, is where it began', Math.hypot(b0[0] - 3, b0[1] - 2, b0[2] - 1) < 1e-9);
}
{
  const lane = (t: number) => shipPose('yellow', t, NPC_PHASE_SECONDS).lane;
  let farOk = true; for (let t = 0; t <= NPC_PHASE_SECONDS; t += 0.5) farOk &&= Math.abs(lane(t) - FAR_LANE) < 1.6;
  check('for the first 60 seconds the ships are far apart (about 64 each side of the middle)', farOk);
  let steady = true, prev = lane(NPC_PHASE_SECONDS); for (let t = NPC_PHASE_SECONDS; t <= NPC_PHASE_SECONDS + PVP_CLOSE_SECONDS; t += 0.25) { const l = lane(t); steady &&= l <= prev + 0.7; prev = l; }
  check('then they close in on each other over 4 seconds, into the usual swinging gap', steady && Math.abs(lane(NPC_PHASE_SECONDS + PVP_CLOSE_SECONDS) - shipPose('yellow', NPC_PHASE_SECONDS + PVP_CLOSE_SECONDS).lane) < 1e-9 && Math.abs(lane(75) - shipPose('yellow', 75).lane) < 1e-9);
  check('with no sailing phase the ships swing as before (the older rules)', shipPose('purple', 3, 0).lane === shipPose('purple', 3).lane);
}
{
  // out of range: from the far phase no aim of a yellow cannon reaches the purple ship or the purple lane
  let reached = false;
  for (let yaw = -0.55; yaw <= 0.55; yaw += 0.05) for (let pitch = 0.02; pitch <= 0.7; pitch += 0.04) for (const sec of [3, 10, 20, 40]) {
    const l = launchOf('yellow', 0, 1, shipPose('yellow', sec, NPC_PHASE_SECONDS), yaw, pitch);
    const r = simulateShot(l, sec, 'purple', null, { npcs: [], farSeconds: NPC_PHASE_SECONDS });
    if (r.hit) reached = true;
    const e = shotPoint(l, r.tau);
    if (e[2] > poolZ('purple') - 12) reached = true; // (it would have to land in or beyond purple's lane)
  }
  check('in the first 60 seconds nothing yellow fires can reach the purple ship or purple\'s lane (and the other way round)', !reached);
}
{
  // sinking: the right number of hits, scored for the team at the moment of the last one; the fight takes points off the team that is hit
  const npc: NpcShip = { id: 1, kind: 'small', lane: 0, spawnAt: { yellow: 2, purple: 2 } };
  const savedExtra = NPC_KINDS.small.extraShots; NPC_KINDS.small.extraShots = 1; // (these checks follow one small ship with the hit counts of a small ship that needs players + 1: the real numbers are checked above)
  const e2 = createPirateBroadside({ durationMs: 90_000, whale: null, npcs: [npc] });
  const sv = (st: ReturnType<typeof e2.init>) => e2.view(st) as PirateBroadsideView;
  let st = e2.init(['a', 'c', 'b'], T0, { teams: { a: 'yellow', c: 'yellow', b: 'purple' } }); // yellow: 2 players, purple: 1
  check('the view lists the merchant ships with what each team needs: (its players + 1) hits for a small one', sv(st).npcs.length === 1 && sv(st).npcs[0].state.yellow.need === 3 && sv(st).npcs[0].state.purple.need === 2 && sv(st).npcSeconds === NPC_PHASE_SECONDS);
  const launchAtSec = 12;
  let aim: { yaw: number; pitch: number } | null = null;
  outer: for (let yaw = -0.5; yaw <= 0.5; yaw += 0.02) for (let pitch = 0.1; pitch <= 0.7; pitch += 0.02) {
    const l = launchOf('yellow', 0, 2, shipPose('yellow', launchAtSec, NPC_PHASE_SECONDS), yaw, pitch);
    const r = simulateShot(l, launchAtSec, 'purple', null, { npcs: [{ npc, sunkAt: null }], farSeconds: NPC_PHASE_SECONDS });
    if (r.hit && r.npcId === 1) { aim = { yaw, pitch }; break outer; }
  }
  check('some aim of a yellow cannon hits a merchant ship in its lane', aim !== null);
  if (aim) {
    const fireAt = T0 + launchAtSec * 1000 - WICK_MS;
    e2.reduce(st, 'a', { type: 'aim', yaw: aim.yaw, pitch: aim.pitch }, fireAt - 50);
    e2.reduce(st, 'a', { type: 'fire' }, fireAt);
    let tt = fireAt; for (let i = 0; i < 400 && !(sv(st).shots.some((x) => x.npc === 1) && tt > fireAt + WICK_MS + 4000); i++) { tt += 25; e2.tick!(st, 0.025, tt); if (sv(st).npcs[0].state.yellow.hits > 0) break; }
    const sh = sv(st).shots.find((x) => x.npc === 1);
    check('the shot is a hit on the merchant ship (the view says which, and where on it)', !!sh && sh.hit && !!sh.hitLocal);
    check('one hit counts towards sinking it, and scores 1 point', sv(st).npcs[0].state.yellow.hits === 1 && sv(st).totals.yellow === 1 && sv(st).npcs[0].state.purple.hits === 0);
  }
  st = e2.init(['a', 'c', 'b'], T0, { teams: { a: 'yellow', c: 'yellow', b: 'purple' } });
  const fake = (owner: string, team: TeamId, npcId: number | null, endAt: number) => ({ id: Math.floor(Math.random() * 1e6), owner, team, launchAt: endAt - 1000, endAt, p0: [0, 0, 0] as V3, v0: [0, 0, 0] as V3, hit: true, hitLocal: [0, 0, 0] as V3, splash: null, blocked: null, npc: npcId, scored: false });
  const push = (...shots: ReturnType<typeof fake>[]) => (st as unknown as { shots: unknown[] }).shots.push(...shots);
  push(fake('a', 'yellow', 1, T0 + 5000), fake('c', 'yellow', 1, T0 + 5100));
  e2.tick!(st, 0.025, T0 + 5150);
  check('two hits on a small ship (yellow has 2 players: it needs 3) do not sink it: 1 point each', sv(st).npcs[0].state.yellow.hits === 2 && sv(st).totals.yellow === 2 && sv(st).npcs[0].state.yellow.sunkAt === null);
  push(fake('c', 'yellow', 1, T0 + 5200), fake('a', 'yellow', 1, T0 + 5300));
  e2.tick!(st, 0.025, T0 + 5400);
  check('the third hit sinks it: its 1 point plus the 3 for sinking (6 in all for the team), the cannon that landed it has 1 + 4 = 5, and the time it sank is kept', sv(st).npcs[0].state.yellow.sunkAt === T0 + 5200 && sv(st).totals.yellow === 6 && sv(st).players.c.hits === 5 && sv(st).players.a.hits === 1 && sv(st).totals.purple === 0);
  check('...a ball that arrives after it has sunk hits the wreck and scores nothing more; purple\'s own copy of the ship is untouched', sv(st).npcs[0].state.yellow.hits === 3 && sv(st).totals.yellow === 6 && sv(st).npcs[0].state.purple.sunkAt === null);
  check('the room is told the team totals (not just the sum of the players)', e2.teamScores!(st).yellow === 6 && e2.teamScores!(st).purple === 0);
  push(fake('b', 'purple', null, T0 + 6000), fake('b', 'purple', null, T0 + 6100));
  e2.tick!(st, 0.025, T0 + 6200);
  check('a hit on the enemy ship takes a point off the enemy team\'s score (6 - 2 = 4) and counts for the cannon', sv(st).totals.yellow === 4 && sv(st).totals.purple === 0 && sv(st).players.b.hits === 2);
  NPC_KINDS.small.extraShots = savedExtra;
  push(fake('b', 'purple', null, T0 + 6300), fake('b', 'purple', null, T0 + 6400));
  e2.tick!(st, 0.025, T0 + 6500);
  push(fake('b', 'purple', null, T0 + 6500), fake('b', 'purple', null, T0 + 6600), fake('b', 'purple', null, T0 + 6700), fake('b', 'purple', null, T0 + 6800), fake('b', 'purple', null, T0 + 6900));
  e2.tick!(st, 0.025, T0 + 7000);
  check('...and a team\'s score never goes below 0', sv(st).totals.yellow === 0);
}

// ================= the whale sinks the merchant ships that are left =================
{
  const w = makeFixedWhaleSchedule(NPC_PHASE_SECONDS - 1);
  check('with merchant ships the whale is always the peek at 15 s, the blow at 40 s, and the big breach at 52 to 55 s, with its splash exactly one second before the fight begins', w.peek === 15 && w.blow === 40 && w.breach >= 52 && w.breach <= 55 && Math.abs(whaleSplashSeconds(w) - (NPC_PHASE_SECONDS - 1)) < 0.01 && w.breach > w.blow + durationOf('blow', WHALE_TUNING) + 2.9);
  const a: NpcShip = { id: 1, kind: 'medium', lane: 0, spawnAt: { yellow: 40, purple: 40 } }; // afloat at the splash (59 s)
  const b: NpcShip = { id: 2, kind: 'small', lane: 10, spawnAt: { yellow: -14, purple: -14 } }; // long gone by then
  const e3 = createPirateBroadside({ durationMs: 90_000, npcs: [a, b] });
  const st3 = e3.init(['x', 'y'], T0, { teams: { x: 'yellow', y: 'purple' } });
  const v3 = (q: typeof st3) => e3.view(q) as PirateBroadsideView;
  check('the room\'s whale is the fixed one, and the splash is the moment the sea is cleared', v3(st3).whale!.peek === 15 && v3(st3).whale!.blow === 40 && Math.abs(whaleSplashSeconds(v3(st3).whale!) - 59) < 0.01);
  let tt3 = T0; while (tt3 < T0 + 58_950) { tt3 += 25; e3.tick!(st3, 0.025, tt3); }
  check('just before the splash the ship that is afloat is afloat', v3(st3).npcs[0].state.yellow.sunkAt === null);
  for (let i = 0; i < 6; i++) { tt3 += 25; e3.tick!(st3, 0.025, tt3); }
  const sunk = v3(st3).npcs[0].state;
  check('at the splash every merchant ship still afloat sinks, for both teams, at that moment, marked as the whale\'s doing', sunk.yellow.sunkAt === T0 + 59_000 && sunk.purple.sunkAt === T0 + 59_000 && sunk.yellow.byWhale && sunk.purple.byWhale);
  check('...and nobody scores for it (no points for either team), and a ship that had already sailed away is untouched', v3(st3).totals.yellow === 0 && v3(st3).totals.purple === 0 && v3(st3).npcs[1].state.yellow.sunkAt === null && v3(st3).players.x.hits === 0);
  // a ball that would land on a ship after the splash finds the sea clear (the ship is gone)
  let aim: { yaw: number; pitch: number } | null = null;
  const at = 52;
  outer: for (let yaw = -0.7; yaw <= 0.7; yaw += 0.02) for (let pitch = 0.1; pitch <= 0.7; pitch += 0.02) {
    const r = simulateShot(launchOf('yellow', 0, 1, shipPose('yellow', at, NPC_PHASE_SECONDS), yaw, pitch), at, 'purple', null, { npcs: [{ npc: a, sunkAt: null }], farSeconds: NPC_PHASE_SECONDS, clearAt: 59 });
    if (r.hit && r.npcId === 2 - 1) { aim = { yaw, pitch }; break outer; }
  }
  check('some aim hits the ship that is afloat before the splash', aim !== null);
  if (aim) {
    const l2 = launchOf('yellow', 0, 1, shipPose('yellow', at, NPC_PHASE_SECONDS), aim.yaw, aim.pitch);
    const early = simulateShot(l2, at, 'purple', null, { npcs: [{ npc: a, sunkAt: null }], farSeconds: NPC_PHASE_SECONDS, clearAt: at + 0.2 });
    check('...but the same ball, if the splash comes first (it lands after the sea is cleared), passes through where the ship was', !early.hit);
  }
}

console.log(failed === 0 ? '\nAll Broadside Battle engine checks passed.' : `\n${failed} check(s) FAILED.`);
process.exit(failed === 0 ? 0 : 1);
