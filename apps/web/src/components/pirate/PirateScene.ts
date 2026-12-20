import { WhaleActor } from './WhaleActor';
import { GRAVITY, RAIL_Y, SEA_DRIFT, FAR_LANE, FOG_BANK_FROM, FOG_BANK_TO, NPC_KINDS, poolZ, PIRATE_SINK_SECONDS, PVP_CLOSE_SECONDS, WHALE_TUNING, breachEvents, npcPose, npcToWorld, whaleVisitAt, type NpcKind, type NpcShip, type PirateNpcView, TEAM_COLORS } from '@fgn/shared';
import {
  AdditiveBlending, BoxGeometry, Color, DirectionalLight, DoubleSide, Fog, Group, HemisphereLight, MathUtils, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry,
  Quaternion, Scene, ShaderMaterial, CanvasTexture, SRGBColorSpace, LineSegments, BufferGeometry as BG, Raycaster, CircleGeometry, Float32BufferAttribute, LineBasicMaterial, SphereGeometry, Sprite, SpriteMaterial, Texture, Vector3, WebGLRenderer, BackSide, CylinderGeometry, Object3D,
} from 'three';
import {
  DECK_Y, WICK_MS, RELOAD_MS, aimDir, enemyOf, pivotLocal, shipPose, shotPoint, sideOf, stationLocal,
  type PirateBroadsideView, type PiratePlayerView, type PirateShotView, type TeamId,
} from '@fgn/shared';
import type { BufferGeometry } from 'three';
import { audio } from '../../audio/spatialAudio';
import { createRoundClock } from '../../audio/roundClock';
import type { SoundFn } from '../../audio/snowSounds';
import { WHALE_CUES, type WhaleSoundId } from './whaleSoundCues';
import { cannonBoom, hitReceived, readyClang, reloadChain, seaSplash, shipHit, thunder, whaleBlocked, whaleAppears, whaleRumble, whaleSplash, whaleSpout, wickBurn, wickLight } from '../../audio/pirateSounds';
import { createNameTag, disposeNameTag } from '../labelTexture';
import { SparkSystem } from '../taprace/sparks';
import {
  MAST_HEIGHTS, MAST_XS, billowSail, buildBarrel, buildCarriage, buildDeck, buildFittings, buildRigging, buildFlag, buildJollyRoger, buildHull, buildBore, buildSail, makeSailTexture, makeSeaMaterial, makeSoftTexture,
  makeWakeTexture, makeWakeFadeTexture, waveFlag, buildWheel, WHEEL_RADIUS, type SailRig,
} from './PirateModels';

/** How a pirate is labelled. */
export interface CrewStyle { name: string; color: string }

const FOV_H = 72;
const EYE_BEHIND = 0.4; // how far behind the barrel's pivot the player's eyes are (it was 2.9 at first): this far forward the back of the cannon falls behind the camera and is cropped
const EYE_HEIGHT = 3.6; // how far above the deck the eyes are: high enough that the barrel sits low in the picture and does not hide the target
const TEAM_COLOR: Record<TeamId, string> = TEAM_COLORS; // (Team Pink and Team Mint: see packages/shared/src/teams.ts)
const CAM_FOLLOW_YAW = 0.7; // the view turns this much of the way with the cannon (the barrel then moves across the view)
const CAM_FOLLOW_PITCH = 0.45;
const BALL_POOL = 24;
// How far each kind of sound carries (see `playAt`): `ref` full volume inside, `rolloff` how fast it fades beyond, `floor` the least it ever fades to.
const EAR = {
  cannon: { ref: 10, rolloff: 0.6, floor: 0.2 }, // carries about twice as far as it did (the other ship's guns, 65 to 130 units off, are twice as loud): still faint beside your own and your crew's
  hit: { ref: 14, rolloff: 0.5, floor: 0.2 }, // a ball landing on a ship: close on your ship, far on the enemy's
  splash: { ref: 10, rolloff: 0.7, floor: 0.08 },
  whale: { ref: 25, rolloff: 0.35, floor: 0.6 }, // huge: heard clearly from either ship (its sounds are also twice as loud as they were)
  wick: { ref: 3, rolloff: 1.2, floor: 0 },
};
const BREACH = breachEvents(WHALE_TUNING); // (the moments of the big breach: the splash sound lands on `enter`)
const MUZZLE_SPARK_SHARE = 0.85; // the sparks of a cannon firing: 15% fewer than before
const BLAST_SCALE = 1.8; // (the sparks are 40% more and 50% bigger) // the flash, flame and sparks of a cannon firing: 80% more than at first. There is no muzzle smoke any more (the ball's own trail of smoke stays)
const WICK_AT_Z = 1.4; // the wick grows out of the top of the barrel about half way up what the player can see of it (the back of the cannon is cropped off the screen)
// The recoil: the whole cannon (the barrel on its wheeled carriage) rolls straight back along the deck by this share of the barrel's length, very fast, and then rolls forward to its firing place over the reload; the wheels turn as it goes.
const BARREL_FULL_LENGTH = 3.12;
const RECOIL_FRACTION = 0.4;
const RECOIL_SNAP_MS = 60;
// Screen shake: your own cannon firing, and (half as much) your ship being hit. Other cannons firing never shake your screen.
const SHAKE_FIRE = 0.455; // (0.35, then 30% stronger)
const SHAKE_HIT_RECEIVED = SHAKE_FIRE * 0.5;
const PUFF_POOL = 420;
// From the deck of their own ship the players see through its masts, yards and sails (so a mast never hides the target); the other ship is drawn solid.
const GHOST_RIGGING = 0.12;
const GHOST_SAILS = 0.22;
// The sparks (the same spark effect as Tap Race), fiery orange only.
const FIRE_COLORS: [number, number, number][] = [[1, 0.42, 0.04], [1, 0.52, 0.08], [1, 0.34, 0.02], [1, 0.6, 0.12]];
const SPLINTER_POOL = 800; // (70 at first, then 280: a hit throws out about 2.5 times as many splinters as that, a ship going down even more, and a busy fight has many in the air at once)

interface CannonVis {
  id: string; team: TeamId; slot: number; count: number;
  pivot: Group; // turns with the aim
  carriage: Group; wheels: Mesh[]; cord: Mesh; spark: Sprite; tag: Sprite;
  yaw: number; pitch: number; // what is drawn (smoothed for other people's cannons)
  litAt: number | null; lastBoomAt: number;
}
interface ShipVis { hull: Mesh; holes: Mesh[]; team: TeamId; group: Group; sails: SailRig[]; flag: ReturnType<typeof buildFlag>; cannons: Map<string, CannonVis>; wakeTextures: Texture[]; ghost: { rigging: MeshStandardMaterial; sails: MeshStandardMaterial[] } }
const NPC_COLORS: Record<NpcKind, string> = { small: '#4aa3df', medium: '#43b581', large: '#e55a4e' };
const NPC_SINK_MS = 2800; // a sunk merchant ship goes down over this long
interface NpcKit { hull: MeshStandardMaterial; deck: MeshStandardMaterial; fit: MeshStandardMaterial; rig: MeshStandardMaterial; geos: { hull: BufferGeometry; deck: BufferGeometry; fit: BufferGeometry; rig: BufferGeometry }; texture: CanvasTexture; color: string }
interface NpcActor { hull: Mesh; holes: Mesh[]; key: string; team: TeamId; npc: NpcShip; group: Group; sails: SailRig[]; flag: ReturnType<typeof buildFlag>; sunkFx: boolean; tag: Sprite | null; tagAge: number }
interface Splinter { mesh: Mesh; vel: Vector3; spin: Vector3; age: number; life: number; size: number }
interface Puff { sprite: Sprite; mat: SpriteMaterial; vel: Vector3; age: number; life: number; s0: number; s1: number; grav: number; drag: number; alpha: number }

const ease = (u: number) => u * u * (3 - 2 * u);
const v3 = (a: [number, number, number]) => new Vector3(a[0], a[1], a[2]);

export class PirateScene {
  private renderer: WebGLRenderer;
  private scene = new Scene();
  private camera = new PerspectiveCamera(70, 1, 0.1, 900);
  private disposables: { dispose(): void }[] = [];
  private resizeObserver: ResizeObserver;
  private rafId = 0;
  private lastFrame = performance.now();
  private disposed = false;
  private time = 0;
  private latest: PirateBroadsideView | null = null;
  private ships = {} as Record<TeamId, ShipVis>;
  private sea: ShaderMaterial;
  private clouds: Group[] = [];
  private balls: Mesh[] = [];
  private puffs: Puff[] = [];
  private splinters: Splinter[] = [];
  private sparks = new SparkSystem(900);
  private seen = new Map<number, { fired: boolean; landed: boolean }>();
  private wickSeen = new Map<string, number>();
  private eyeId: string | null;
  private winner = { on: false, team: null as TeamId | null };
  private camSmooth = { pos: new Vector3(), quat: new Quaternion(), ready: false };
  private shake = 0;
  /** Review-page hooks: anything that wants a say each frame (returns a shake level), and a camera that replaces the game's. */
  frameHook: ((dt: number, time: number) => number | void) | null = null;
  cameraOverride: ((camera: PerspectiveCamera, shake: number) => void) | null = null;
  /** The whale's three visits are drawn from the view's schedule; the review page turns this off and drives its own. */
  whaleEnabled = true;
  private whale!: WhaleActor;
  private banks: { sprite: Sprite; mat: SpriteMaterial; x: number; y: number; z: number; phase: number; base: number }[] = []; // the thick fog banks at the ends of the merchant lanes
  private fog!: Fog; // the storm's mist: it is what hides the merchant ships' setting out (see updateFog)
  private hemi!: HemisphereLight;
  private skyUniforms = { uFlash: { value: 0 } };
  private flash = 0;
  private nextFlashAt = 6;
  private rain!: { lines: LineSegments; geo: BG; drops: Float32Array };
  private npcKits: Partial<Record<NpcKind, NpcKit>> = {};
  private npcActors = new Map<string, NpcActor>(); // the merchant ships in view, by `${team}:${id}`
  /** The winning sequence: the losing team's ship sinks from `startAt` (server ms). */
  private sink: { startAt: number; team: TeamId | null } | null = null;
  private sinkSplashAt = 0;
  private whaleHeard = new Set<string>(); // which of the whale's sounds have played
  get world() { return this.scene; }
  get cam() { return this.camera; }
  private clock = createRoundClock((sound, gain) => audio.playFlat(sound, gain));
  private soft = makeSoftTexture();
  private tmp = { v: new Vector3(), q: new Quaternion(), m: new Matrix4(), q2: new Quaternion(), look: new Matrix4() };

  /** Where the player's own cannon points, written by the aiming controls (the scene moves the barrel at once; the server's idea only follows). */
  aim = { yaw: 0, pitch: 0.4 };
  /** The start countdown's camera move, 0 (a view of both ships) .. 1 (the player's eyes). */
  introFactor: () => number = () => 1;
  serverNow: () => number = () => Date.now();

  constructor(private container: HTMLElement, private styles: Record<string, CrewStyle>, private selfId: string | null) {
    this.eyeId = selfId;
    this.renderer = new WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.appendChild(this.renderer.domElement);
    this.disposables.push(this.renderer, this.soft, this.holeGeo);
    this.sea = makeSeaMaterial();
    this.disposables.push(this.sea);
    this.buildWorld();
    this.ships.yellow = this.buildShip('yellow');
    this.ships.purple = this.buildShip('purple');
    this.whale = new WhaleActor(this.scene);
    this.buildRain();
    this.buildFogBanks();
    this.buildBalls();
    this.buildPuffs();
    this.buildSplinters();
    this.sparks.floorAt = () => -60; // (sparks just fall: nothing for them to bounce on)
    this.scene.add(this.sparks.object);
    this.disposables.push(this.sparks);
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.resize();
    this.rafId = requestAnimationFrame(this.frame);
  }

  // ---------- what React tells the scene ----------

  pushView(view: PirateBroadsideView) {
    this.latest = view;
    for (const team of ['yellow', 'purple'] as const) this.syncCannons(this.ships[team], view);
  }
  setSecondsLeft(secondsLeft: number) { this.clock.update(secondsLeft); }
  /** The winning sequence: from `startAt` (server ms) the losing team's ship sinks (null team: a draw, nobody sinks). Pass null to clear. */
  setSink(sink: { startAt: number; team: TeamId | null } | null) { this.sink = sink; }
  /** Whose cannon the camera looks along (a player: their own; a spectator: the one they follow), or at the end the winning ship (null team = a draw: both ships). */
  setCameraView(view: { targetId: string | null; winner?: boolean; winnerTeam?: TeamId | null }) {
    this.winner = { on: !!view.winner, team: view.winnerTeam ?? null };
    if (!view.winner) this.eyeId = view.targetId;
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    this.resizeObserver.disconnect();
    this.whale.dispose();
    for (const ship of Object.values(this.ships)) for (const c of ship.cannons.values()) disposeNameTag(c.tag);
    this.scene.traverse((o) => {
      const m = o as Mesh;
      if (m.geometry) m.geometry.dispose();
      const mat = m.material as unknown as { dispose?: () => void; map?: Texture | null } | undefined;
      if (mat) { mat.map?.dispose?.(); mat.dispose?.(); }
    });
    this.disposables.forEach((d) => d.dispose());
    this.renderer.domElement.remove();
  }

  // ---------- the world ----------

  private buildWorld() {
    // A STORM: a heavy grey sky, dark clouds, a mist that closes in (the merchant ships set out from inside it, so nobody sees one appear), rain and the odd flash of lightning.
    const sky = new Color('#8d9aa5');
    this.scene.background = sky;
    this.fog = new Fog(sky, 28, 100);
    this.scene.fog = this.fog;
    this.hemi = new HemisphereLight(0xe8eef4, 0x4f6a7c, 1.05);
    this.scene.add(this.hemi);
    const sun = new DirectionalLight(0xdfe8f0, 1.3);
    sun.position.set(60, 90, 40);
    this.scene.add(sun);
    // The sky: a dome that goes from deep blue overhead to pale at the horizon.
    const dome = new Mesh(new SphereGeometry(700, 24, 16), new ShaderMaterial({
      side: BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      uniforms: this.skyUniforms,
      fragmentShader: 'uniform float uFlash; varying vec3 vP; void main(){ float h = clamp(normalize(vP).y, 0.0, 1.0); vec3 c = mix(vec3(0.553,0.604,0.647), vec3(0.2,0.24,0.3), pow(h, 0.45)); c += uFlash * vec3(0.55,0.6,0.7); gl_FragColor = vec4(c, 1.0); }',
    }));
    this.scene.add(dome);
    // The sea.
    const sea = new Mesh(new PlaneGeometry(900, 900, 300, 300).rotateX(-Math.PI / 2), this.sea);
    sea.frustumCulled = false;
    this.scene.add(sea);
    // Clouds drifting past (towards the stern, like the sea): flat white puffs, part of the feeling of sailing.
    const cloudMat = new MeshBasicMaterial({ color: '#66707a', fog: false });
    this.disposables.push(cloudMat);
    const ball = new SphereGeometry(1, 8, 6);
    this.disposables.push(ball);
    for (let i = 0; i < 34; i++) {
      const cloud = new Group();
      const n = 4 + Math.floor(Math.random() * 3);
      for (let k = 0; k < n; k++) { const puff = new Mesh(ball, cloudMat); puff.scale.set(8 + Math.random() * 8, 3 + Math.random() * 2.5, 6 + Math.random() * 5); puff.position.set((k - n / 2) * 9, Math.random() * 2, (Math.random() - 0.5) * 6); cloud.add(puff); }
      cloud.position.set((Math.random() - 0.5) * 800, 55 + Math.random() * 40, (Math.random() - 0.5) * 700);
      this.scene.add(cloud);
      this.clouds.push(cloud);
    }
  }

  // ---------- the storm ----------

  /**
   * The SECOND fog, for the merchant ships: a thick bank at each end of each lane (from FOG_BANK_FROM out to FOG_BANK_TO either way), made of many big soft puffs. A merchant ship sets out from deep inside
   * the bank at one end, comes out of it, sails along its lane and goes into the bank at the other end, so nobody ever sees one appear or vanish. The banks drift a little, and thin away when the fight begins.
   */
  private buildFogBanks() {
    const mat0 = (opacity: number) => new SpriteMaterial({ map: this.soft, color: '#b4bec6', transparent: true, depthWrite: false, opacity });
    for (const team of ['yellow', 'purple'] as const) for (const end of [-1, 1]) {
      for (let i = 0; i < 56; i++) {
        const mat = mat0(0.92);
        const sprite = new Sprite(mat);
        const x = end * (FOG_BANK_FROM + 14 + Math.random() * (FOG_BANK_TO - FOG_BANK_FROM - 14)), z = poolZ(team) + (Math.random() - 0.5) * 48, y = 2 + Math.random() * 24; // (wide enough to cover all three inner lanes)
        sprite.position.set(x, y, z);
        sprite.scale.setScalar(26 + Math.random() * 20);
        this.scene.add(sprite);
        this.banks.push({ sprite, mat, x, y, z, phase: Math.random() * 6.28, base: 0.9 });
      }
      // the front of the bank: a few more along its inner edge, so the edge is thick too
      for (let i = 0; i < 8; i++) {
        const mat = mat0(0.9);
        const sprite = new Sprite(mat);
        const x = end * (FOG_BANK_FROM + 6 + Math.random() * 8), z = poolZ(team) + (Math.random() - 0.5) * 44, y = 3 + Math.random() * 18;
        sprite.position.set(x, y, z);
        sprite.scale.setScalar(24 + Math.random() * 12);
        this.scene.add(sprite);
        this.banks.push({ sprite, mat, x, y, z, phase: Math.random() * 6.28, base: 0.85 });
      }
    }
  }
  private updateFogBanks(view: PirateBroadsideView, t: number) {
    // They thin away over a few seconds once the fight begins (the merchant ships are gone by then).
    const gone = view.npcSeconds > 0 ? MathUtils.clamp((t - view.npcSeconds) / 4, 0, 1) : 1;
    const arrived = this.introFactor() < 1 ? ease(MathUtils.clamp(this.introFactor() * 1.4 - 0.4, 0, 1)) : 1; // (they are not there in the opening view from outside the lanes: they would block it)
    for (const b of this.banks) {
      b.sprite.visible = gone < 1;
      if (!b.sprite.visible) continue;
      b.sprite.position.set(b.x + Math.sin(this.time * 0.15 + b.phase) * 3, b.y + Math.sin(this.time * 0.3 + b.phase) * 0.8, b.z);
      b.mat.opacity = b.base * (1 - gone) * arrived;
    }
  }

  /** Rain: streaks that fall in a box round the camera (wrapping, so it rains wherever you look). */
  private buildRain() {
    const N = 900;
    const geo = new BG();
    const drops = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) { drops[i * 3] = (Math.random() - 0.5) * 90; drops[i * 3 + 1] = Math.random() * 50; drops[i * 3 + 2] = (Math.random() - 0.5) * 90; }
    geo.setAttribute('position', new Float32BufferAttribute(new Float32Array(N * 6), 3));
    const mat = new LineBasicMaterial({ color: '#cdd8df', transparent: true, opacity: 0.32, fog: false, depthWrite: false });
    const lines = new LineSegments(geo, mat);
    lines.frustumCulled = false;
    this.scene.add(lines);
    this.disposables.push(geo, mat);
    this.rain = { lines, geo, drops };
  }
  private updateRain(dt: number) {
    const { geo, drops } = this.rain, pos = geo.getAttribute('position') as Float32BufferAttribute, c = this.camera.position;
    for (let i = 0; i < drops.length / 3; i++) {
      drops[i * 3 + 1] -= 46 * dt; drops[i * 3] -= 9 * dt; // (it falls, blown a little towards the stern)
      if (drops[i * 3 + 1] < 0) { drops[i * 3 + 1] += 50; drops[i * 3] = (Math.random() - 0.5) * 90; drops[i * 3 + 2] = (Math.random() - 0.5) * 90; }
      const x = c.x + drops[i * 3], y = c.y - 18 + drops[i * 3 + 1], z = c.z + drops[i * 3 + 2];
      pos.setXYZ(i * 2, x, y, z); pos.setXYZ(i * 2 + 1, x + 0.18, y + 1.5, z);
    }
    pos.needsUpdate = true;
  }
  /** A flash of lightning on cue (the whale's splash): one bright flash and a quick second flicker. Only a picture, there is no bolt. */
  /** The thunder that goes with a flash: it starts at once (a few hundredths of a second after it, so it lands with the flash), the same in both ears (the sky has no one place). */
  private thunderClap(delaySeconds: number) { audio.playFlat(thunder, 0.9, delaySeconds); }
  private strike() {
    this.flash = 1.3;
    this.thunderClap(0.04);
    this.nextFlashAt = Math.max(this.nextFlashAt, 4); // (no random flash right on top of it)
    setTimeout(() => { this.flash = Math.max(this.flash, 0.9); }, 130);
  }
  /** The odd flash of lightning (now and then, twice in a flicker): the sky and the light jump bright for a moment. Only a picture. */
  private updateLightning(dt: number) {
    this.nextFlashAt -= dt;
    if (this.nextFlashAt <= 0) { this.flash = 1; this.thunderClap(0.04); this.nextFlashAt = 7 + Math.random() * 9; if (Math.random() < 0.5) setTimeout(() => { this.flash = Math.max(this.flash, 0.7); }, 140); }
    this.flash = Math.max(0, this.flash - dt * 5);
    this.skyUniforms.uFlash.value = this.flash * 0.7;
    this.hemi.intensity = 1.05 + this.flash * 1.6;
  }
  /**
   * The mist: thick enough that the far ends of the merchant ships' lanes (95 either way along the lane, 100 from a cannon) are lost in it, so a ship sails out of the mist and back into it and is never
   * seen to appear. It thins once the fight begins (the ships close in on each other) and opens right out for the opening view and the winning sequence, when the camera is far away.
   */
  private updateFog(view: PirateBroadsideView, t: number, dt: number) {
    let near = 28, far = 100;
    if (view.npcSeconds <= 0) far = 170;
    else if (t > view.npcSeconds) { const u = MathUtils.clamp((t - view.npcSeconds) / (PVP_CLOSE_SECONDS + 4), 0, 1); far = 100 + 80 * ease(u); } // (the mist lifts for the fight)
    if (this.winner.on) { near = 80; far = 360; }
    else if (this.introFactor() < 1) { const e = ease(this.introFactor()); near = 100 + (near - 100) * e; far = 420 + (far - 420) * e; }
    const k = 1 - Math.exp(-4 * dt);
    this.fog.near += (near - this.fog.near) * k; this.fog.far += (far - this.fog.far) * k;
    this.sea.uniforms.uFogNear.value = this.fog.near; this.sea.uniforms.uFogFar.value = this.fog.far;
  }

  // ---------- a ship ----------

  private buildShip(team: TeamId): ShipVis {
    const color = TEAM_COLOR[team];
    const group = new Group();
    group.rotation.order = 'YZX'; // (the same order as the shared maths: roll first, then pitch, then yaw)
    const track = <T extends { dispose(): void }>(t: T) => { this.disposables.push(t); return t; };
    const hull = new Mesh(track(buildHull(color)), track(new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.85, side: DoubleSide })));
    const deckBuilt = buildDeck();
    const deck = new Mesh(track(deckBuilt.geometry), track(new MeshStandardMaterial({ map: track(deckBuilt.texture), roughness: 0.9 })));
    const fittings = new Mesh(track(buildFittings(team, color)), track(new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.85 })));
    const riggingMat = track(new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.85 }));
    const rigging = new Mesh(track(buildRigging()), riggingMat);
    group.add(hull, deck, fittings, rigging);
    const sailTexture = track(makeSailTexture(color));
    const sails: SailRig[] = [];
    MAST_XS.forEach((x, i) => {
      const lower = buildSail(sailTexture, x + 0.2, 7.3, 4.7, i * 1.7 + (team === 'yellow' ? 0 : 1));
      const upper = buildSail(sailTexture, x + 0.2, 12.5, MAST_HEIGHTS[i] - 0.9 - 12.5, i * 1.7 + 0.9 + (team === 'yellow' ? 0 : 1));
      for (const s of [lower, upper]) { group.add(s.mesh); sails.push(s); track(s.geometry); }
    });
    const flag = buildJollyRoger(color); // (the player ships fly the Jolly Roger; the merchant ships a plain pennant)
    flag.mesh.position.set(0.2, MAST_HEIGHTS[1] - 1.0, 0);
    group.add(flag.mesh);
    track(flag.geometry);
    // Foam streaming along each side of the hull, towards the stern.
    const wakeTexture = track(makeWakeTexture());
    const wakeMat = track(new MeshBasicMaterial({ map: wakeTexture, alphaMap: track(makeWakeFadeTexture()), transparent: true, depthWrite: false, opacity: 0.8, blending: AdditiveBlending }));
    const wakeLength = 34 * 1.5; // from the bow to half a ship's length beyond the stern
    const wakeGeo = track(new PlaneGeometry(wakeLength, 3.2));
    for (const s of [-1, 1]) {
      const wake = new Mesh(wakeGeo, wakeMat);
      wake.rotation.x = -Math.PI / 2;
      wake.position.set(17 - wakeLength / 2, 0.3, s * (4.7 + 1.1));
      group.add(wake);
    }
    // (the wakes live in the ship's group so they rock with it; the water is never far from the hull)
    this.scene.add(group);
    return { hull, holes: [], team, group, sails, flag, cannons: new Map(), wakeTextures: [wakeTexture], ghost: { rigging: riggingMat, sails: sails.map((s) => s.mesh.material as MeshStandardMaterial) } };
  }

  private cannonGeos: ReturnType<typeof this.makeCannonGeos> | null = null;
  private makeCannonGeos() {
    const barrel = buildBarrel(), carriage = buildCarriage(), bore = buildBore(), wheel = buildWheel();
    this.disposables.push(barrel, carriage, bore, wheel);
    return { barrel, carriage, bore, wheel, boreMat: new MeshBasicMaterial({ color: '#050506' }), ironMat: new MeshStandardMaterial({ color: '#2a2d33', roughness: 0.45, metalness: 0.55, flatShading: true }), woodMat: new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.85 }) };
  }

  /** One cannon per pirate on this ship (made when they appear, removed when they leave). */
  private syncCannons(ship: ShipVis, view: PirateBroadsideView) {
    if (!this.cannonGeos) { this.cannonGeos = this.makeCannonGeos(); this.disposables.push(this.cannonGeos.ironMat, this.cannonGeos.woodMat, this.cannonGeos.boreMat); }
    const geos = this.cannonGeos;
    const here = Object.entries(view.players).filter(([, p]) => p.team === ship.team);
    for (const [id, p] of here) {
      if (ship.cannons.has(id)) continue;
      const side = sideOf(ship.team);
      const count = view.crew[ship.team];
      const station = stationLocal(ship.team, p.slot, count);
      const pivotAt = pivotLocal(ship.team, p.slot, count);
      const carriage = new Group(); // the wooden carriage and its four wheels: it rolls back when the cannon fires
      carriage.position.set(station[0], station[1], station[2]);
      carriage.rotation.y = side === 1 ? 0 : Math.PI;
      carriage.add(new Mesh(geos.carriage, geos.woodMat));
      const wheels: Mesh[] = [];
      for (const wx of [-0.82, 0.82]) for (const wz of [-0.6, 1.2]) {
        const wheel = new Mesh(geos.wheel, geos.woodMat);
        wheel.position.set(wx, WHEEL_RADIUS, wz);
        carriage.add(wheel); wheels.push(wheel);
      }
      const pivot = new Group();
      pivot.position.set(pivotAt[0], pivotAt[1], pivotAt[2]);
      const barrel = new Mesh(geos.barrel, geos.ironMat);
      pivot.add(barrel);
      pivot.add(new Mesh(geos.bore, geos.boreMat)); // the dark inside of the muzzle
      const cord = new Mesh(new CylinderGeometry(0.025, 0.025, 1, 6).translate(0, 0.5, 0), new MeshBasicMaterial({ color: '#d8b878' }));
      const cordDir = new Vector3(0, 0.95, -0.3).normalize();
      cord.position.set(0, 0.43, WICK_AT_Z);
      cord.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), cordDir);
      pivot.add(cord);
      const spark = new Sprite(new SpriteMaterial({ map: this.soft, color: '#ff9a2e', blending: AdditiveBlending, transparent: true, depthWrite: false }));
      spark.visible = false;
      pivot.add(spark);
      const style = this.styles[id] ?? { name: '?', color: TEAM_COLOR[ship.team] };
      const tag = createNameTag(style.name, TEAM_COLOR[ship.team]);
      tag.scale.set(3.2, 0.8, 1);
      tag.position.set(pivotAt[0], pivotAt[1] + 1.9, pivotAt[2] - side * 0.6);
      ship.group.add(carriage, pivot, tag);
      ship.cannons.set(id, { id, team: ship.team, slot: p.slot, count, pivot, carriage, wheels, cord, spark, tag, yaw: p.yaw, pitch: p.pitch, litAt: null, lastBoomAt: -1e9 });
    }
    for (const [id, c] of ship.cannons) {
      if (id in view.players) continue;
      ship.group.remove(c.carriage, c.pivot, c.tag);
      disposeNameTag(c.tag);
      ship.cannons.delete(id);
    }
  }

  // ---------- cannonballs and effects ----------

  private buildBalls() {
    const geo = new SphereGeometry(0.5, 12, 10);
    const mat = new MeshStandardMaterial({ color: '#1b1d22', roughness: 0.4, metalness: 0.5 });
    this.disposables.push(geo, mat);
    for (let i = 0; i < BALL_POOL; i++) { const b = new Mesh(geo, mat); b.visible = false; this.scene.add(b); this.balls.push(b); }
  }
  private buildPuffs() {
    for (let i = 0; i < PUFF_POOL; i++) {
      const mat = new SpriteMaterial({ map: this.soft, transparent: true, depthWrite: false });
      const sprite = new Sprite(mat);
      sprite.visible = false;
      this.scene.add(sprite);
      this.puffs.push({ sprite, mat, vel: new Vector3(), age: 99, life: 1, s0: 1, s1: 1, grav: 0, drag: 0, alpha: 1 });
    }
  }
  /** Wood splinters: thin, sharp shards (some long like torn planks, some short) in raw and dark wood colors, that tumble as they fly. */
  private buildSplinters() {
    const shard = new BoxGeometry(0.07, 0.05, 0.75).translate(0, 0, 0);
    const chunk = new BoxGeometry(0.16, 0.09, 0.4);
    const plank = new BoxGeometry(0.13, 0.07, 1.5); // (a long torn plank)
    const colors = ['#c79a63', '#a87a48', '#6b4426', '#8a5a35', '#d8b27a'];
    const mats = colors.map((color) => new MeshStandardMaterial({ color, roughness: 0.9, flatShading: true, fog: false })); // (no mist on them: a hit on a far ship still shows its splinters)
    this.disposables.push(shard, chunk, plank, ...mats);
    for (let i = 0; i < SPLINTER_POOL; i++) {
      const mesh = new Mesh(i % 7 === 0 ? plank : i % 4 === 0 ? chunk : shard, mats[i % mats.length]);
      mesh.visible = false;
      this.scene.add(mesh);
      this.splinters.push({ mesh, vel: new Vector3(), spin: new Vector3(), age: 99, life: 1, size: 1 });
    }
  }
  private splinter(at: Vector3, vel: Vector3, boost = 1) {
    // A free one (its life is over), or, when every one is in the air, the one nearest the end of its life: a hit always gets its burst.
    let sp = this.splinters.find((q) => q.age >= q.life);
    if (!sp) { sp = this.splinters[0]; for (const q of this.splinters) if (q.age / q.life > sp.age / sp.life) sp = q; }
    sp.age = 0; sp.life = this.rand(0.9, 1.6) * Math.min(1.5, 0.8 + boost * 0.2); sp.size = this.rand(0.7, 1.5) * boost;
    sp.vel.copy(vel);
    sp.spin.set(this.rand(-14, 14), this.rand(-14, 14), this.rand(-14, 14));
    sp.mesh.position.copy(at);
    sp.mesh.rotation.set(this.rand(0, 6), this.rand(0, 6), this.rand(0, 6));
    sp.mesh.scale.setScalar(sp.size);
    sp.mesh.visible = true;
  }
  private updateSplinters(dt: number) {
    for (const sp of this.splinters) {
      if (!sp.mesh.visible) continue;
      sp.age += dt;
      if (sp.age >= sp.life) { sp.mesh.visible = false; continue; }
      sp.vel.y -= 16 * dt;
      sp.mesh.position.addScaledVector(sp.vel, dt);
      sp.mesh.rotation.x += sp.spin.x * dt; sp.mesh.rotation.y += sp.spin.y * dt; sp.mesh.rotation.z += sp.spin.z * dt;
      const u = sp.age / sp.life;
      sp.mesh.scale.setScalar(sp.size * (u < 0.7 ? 1 : (1 - u) / 0.3)); // (they shrink away at the end)
      if (sp.mesh.position.y < 0.1) { sp.mesh.visible = false; sp.age = sp.life; } // (into the sea: it is free again for the next hit. Leaving its age short of its life lost it for good)
    }
  }

  private puff(pos: Vector3, vel: Vector3, o: { life: number; s0: number; s1: number; color: string; additive?: boolean; grav?: number; drag?: number; alpha?: number }) {
    const p = this.puffs.find((q) => q.age >= q.life);
    if (!p) return;
    p.age = 0; p.life = o.life; p.s0 = o.s0; p.s1 = o.s1; p.grav = o.grav ?? 0; p.drag = o.drag ?? 0; p.alpha = o.alpha ?? 1;
    p.vel.copy(vel);
    p.mat.color.set(o.color);
    p.mat.blending = o.additive ? AdditiveBlending : 1;
    p.mat.needsUpdate = true;
    p.sprite.position.copy(pos);
    p.sprite.visible = true;
  }
  private updatePuffs(dt: number) {
    for (const p of this.puffs) {
      if (!p.sprite.visible) continue;
      p.age += dt;
      if (p.age >= p.life) { p.sprite.visible = false; continue; }
      const u = p.age / p.life;
      p.vel.y -= p.grav * dt;
      p.vel.multiplyScalar(Math.max(0, 1 - p.drag * dt));
      p.sprite.position.addScaledVector(p.vel, dt);
      p.sprite.scale.setScalar(p.s0 + (p.s1 - p.s0) * u);
      p.mat.opacity = p.alpha * (1 - u) * Math.min(1, u * 8 + 0.2);
    }
  }
  private rand(a: number, b: number) { return a + Math.random() * (b - a); }

  /** How far back the barrel is (0 = in its firing place, 1 = at full recoil), `ageMs` after the shot: it snaps back very fast, then eases home over the 2 second reload. */
  private recoilAmount(ageMs: number): number {
    if (ageMs < 0) return 0;
    if (ageMs < RECOIL_SNAP_MS) return ageMs / RECOIL_SNAP_MS;
    const u = (ageMs - RECOIL_SNAP_MS) / RELOAD_MS;
    return u >= 1 ? 0 : 1 - ease(u);
  }

  private splash(at: Vector3) {
    for (let i = 0; i < 18; i++) this.puff(at, new Vector3(this.rand(-3, 3), this.rand(5, 10), this.rand(-3, 3)), { life: this.rand(0.8, 1.3), s0: 0.8, s1: 1.8, color: '#eaf6ff', grav: 16, alpha: 0.9 });
    for (let i = 0; i < 6; i++) this.puff(at, new Vector3(this.rand(-1.5, 1.5), this.rand(0.5, 2), this.rand(-1.5, 1.5)), { life: 1.2, s0: 1.5, s1: 5, color: '#f4fbff', alpha: 0.55, drag: 1.5 });
  }
  /** A hit: a flash, wood splinters and smoke. `wood` scales the splinters (a hit on a ship throws out far more than the spray of a ball on the whale). */
  /** How many splinters a hit throws, before the `wood` scale (a hit on a ship is 2.6 x this, a ship sinking 3.5 x this). Public so the tuning page can change it live. */
  splinterBase = 10;
  private hitBurst(at: Vector3, wood = 1) {
    this.puff(at, new Vector3(), { life: 0.25, s0: 3, s1: 7, color: '#ffd27a', additive: true });
    // Wood splinters fly out of the hit, some further and faster than others. A hit far away (the other ship in the fight) throws bigger, faster pieces, so they can still be seen from there.
    const far = MathUtils.clamp(at.distanceTo(this.camera.position) / 22, 1, 4);
    for (let i = 0; i < Math.round(this.splinterBase * wood); i++) this.splinter(at, new Vector3(this.rand(-9, 9), this.rand(1.5, 12), this.rand(-9, 9)).multiplyScalar((i % 3 === 0 ? 1.3 : 1) * Math.sqrt(far)), far);
    for (let i = 0; i < 6; i++) this.puff(at, new Vector3(this.rand(-1.5, 1.5), this.rand(1, 3), this.rand(-1.5, 1.5)), { life: this.rand(1.2, 1.9), s0: 1.6, s1: 5, color: '#6b6e75', alpha: 0.7, drag: 0.8 });
  }
  /** Throw some sparks (the Tap Race spark effect, fiery orange only) from a point: `count` is per second for a steady source, called once per frame with a share of it. */
  private throwSparks(at: Vector3, dirSpeed: number, spread: number, scale: number) {
    const n = Math.random() < 0.6 ? 1 : 2;
    for (let i = 0; i < n; i++) {
      const [r, g, b] = FIRE_COLORS[Math.floor(Math.random() * FIRE_COLORS.length)];
      // (small: the wick is close to the player's eyes, so a spark only needs to be a few millimetres of core and a short streak)
      this.sparks.emit(at.x, at.y, at.z, this.rand(-spread, spread), this.rand(0.6, spread + 0.8), this.rand(-spread, spread), this.rand(0.008, 0.016) * 1.5 * scale, this.rand(0.3, 0.6), r, g, b, true, 0.16 * 1.5); // (50% bigger than at first)
    }
    void dirSpeed;
  }

  /** The cannon fires: fire pours out of the end of the barrel (80% bigger and more of it than at first, and with no smoke): a flash, a jet of flame, a spray of fiery sparks and a heavy plume of smoke. */
  private muzzleBlast(at: Vector3, dir: Vector3) {
    const K = BLAST_SCALE;
    this.puff(at, dir.clone().multiplyScalar(2), { life: 0.14, s0: 2 * K, s1: 4.2 * K, color: '#ffe9a8', additive: true, alpha: 0.8 });
    for (let i = 0; i < Math.round(16 * K); i++) this.puff(at.clone().addScaledVector(dir, this.rand(0, 0.8 * K)), dir.clone().multiplyScalar(this.rand(9, 20) * 1.4).add(new Vector3(this.rand(-1.2, 1.2) * K, this.rand(-0.6, 1.6) * K, this.rand(-1.2, 1.2) * K)), { life: this.rand(0.1, 0.26) * 1.4, s0: this.rand(1.6, 2.6) * K, s1: 0.5 * K, color: i % 2 ? '#ff8a1c' : '#ffd45a', additive: true, drag: 3 });
    for (let i = 0; i < Math.round(24 * K * 1.4 * MUZZLE_SPARK_SHARE); i++) { // (40% more sparks, then 15% fewer)
      const [r, g, b] = FIRE_COLORS[Math.floor(Math.random() * FIRE_COLORS.length)];
      const v = dir.clone().multiplyScalar(this.rand(7, 20)).add(new Vector3(this.rand(-5, 5), this.rand(-1, 5), this.rand(-5, 5)));
      this.sparks.emit(at.x, at.y, at.z, v.x, v.y, v.z, this.rand(0.05, 0.1) * 1.5, this.rand(0.4, 0.9), r, g, b, true, 0.8 * 1.5); // (50% bigger)
    }
  }

  // ---------- per frame ----------

  private resize() {
    const w = this.container.clientWidth || 1, h = this.container.clientHeight || 1;
    this.renderer.setSize(w, h);
    const aspect = w / h;
    this.camera.fov = MathUtils.clamp(MathUtils.radToDeg(2 * Math.atan(Math.tan(MathUtils.degToRad(FOV_H) / 2) / aspect)), 50, 100);
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  private frame = () => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.frame);
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.lastFrame) / 1000);
    this.lastFrame = now;
    this.time += dt;
    const hook = this.frameHook?.(dt, this.time);
    if (typeof hook === 'number') this.shake = Math.max(this.shake, hook);
    this.update(dt);
    this.cameraOverride?.(this.camera, this.shake);
    this.renderer.render(this.scene, this.camera);
  };

  private update(dt: number) {
    const view = this.latest;
    this.sea.uniforms.uTime.value = this.time;
    this.sea.uniforms.uFog.value.set('#8d9aa5');
    this.updateLightning(dt);
    for (const c of this.clouds) { c.position.x -= 5 * dt; if (c.position.x < -420) c.position.x += 840; } // (clouds stream past too)
    if (!view) return;
    const t = (this.serverNow() - view.startsAt) / 1000; // the round's clock: the ships' rocking is a function of it
    for (const team of ['yellow', 'purple'] as const) this.poseShip(this.ships[team], t, view);
    for (const team of ['yellow', 'purple'] as const) this.ships[team].group.updateMatrixWorld(true);
    this.updateNpcs(view, t, dt);
    this.updateSink(dt);
    this.updateFog(view, t, dt);
    this.updateFogBanks(view, t);
    this.updateCannons(view, dt);
    this.updateShots(view, dt);
    this.updatePuffs(dt);
    this.updateSplinters(dt);
    this.sparks.update(dt);
    this.updateGhosts();
    this.updateWhale(view, t);
    this.updateCamera(view, dt);
    this.updateRain(dt);
  }

  /** How far down the sinking sequence is for this ship (0 = afloat .. 1 = under): only the LOSING team's ship, once the winning sequence has begun. */
  private sinkOf(team: TeamId): number {
    if (!this.sink || this.sink.team !== team) return 0;
    const p = MathUtils.clamp((this.serverNow() - this.sink.startAt) / (PIRATE_SINK_SECONDS * 1000), 0, 1);
    return p * p;
  }
  private poseShip(ship: ShipVis, t: number, view: PirateBroadsideView) {
    const pose = shipPose(ship.team, t, view.npcSeconds);
    const side = sideOf(ship.team);
    const sunk = this.sinkOf(ship.team);
    ship.group.position.set(0, pose.heave - 26 * sunk, -side * pose.lane); // (the ships drift closer and further apart; a ship that is sinking goes down)
    ship.group.rotation.set(pose.roll + side * 0.9 * sunk, pose.yaw, pose.pitch + 0.45 * sunk); // (order YZX; a sinking ship heels over and goes down stern first)
    for (const s of ship.sails) billowSail(s, this.time);
    waveFlag(ship.flag, this.time);
    for (const tex of ship.wakeTextures) tex.offset.x = (this.time * 0.3) % 1; // the foam streams towards the stern (about 15 units a second)
  }

  /** The cannons: the barrel follows its aim, the wick burns visibly (shrinking with a spark at its end), and the barrel kicks back when it fires. */
  private updateCannons(view: PirateBroadsideView, dt: number) {
    const now = this.serverNow();
    for (const ship of Object.values(this.ships)) {
      for (const [id, c] of ship.cannons) {
        const p = view.players[id];
        if (!p) continue;
        if (id === this.selfId) { c.yaw = this.aim.yaw; c.pitch = this.aim.pitch; }
        else { const k = Math.min(1, 12 * dt); c.yaw += (p.yaw - c.yaw) * k; c.pitch += (p.pitch - c.pitch) * k; }
        const dir = aimDir(ship.team, c.yaw, c.pitch);
        const d = this.tmp.v.set(dir[0], dir[1], dir[2]);
        c.pivot.quaternion.setFromRotationMatrix(this.tmp.look.lookAt(d, new Vector3(0, 0, 0), new Vector3(0, 1, 0))); // (the barrel's z points along the aim and its up stays up: it never rolls, so the wick is always on top)
        const base = pivotLocal(ship.team, c.slot, c.count);
        // The whole cannon rolls back along the deck (away from the way it fires), the wheels turning backwards as it goes and forwards as it comes home.
        const back = this.recoilAmount(now - c.lastBoomAt) * RECOIL_FRACTION * BARREL_FULL_LENGTH;
        const side = sideOf(ship.team);
        c.pivot.position.set(base[0], base[1], base[2] - side * back);
        const st = stationLocal(ship.team, c.slot, c.count);
        c.carriage.position.set(st[0], st[1], st[2] - side * back);
        for (const w of c.wheels) w.rotation.x = -back / WHEEL_RADIUS;
        c.tag.visible = id !== this.eyeId;
        // the wick
        const lit = p.wickAt !== null;
        const cordLen = 0.39;
        if (lit) {
          const rem = 1 - MathUtils.clamp((now - p.wickAt!) / WICK_MS, 0, 1);
          c.cord.visible = rem > 0.02;
          c.cord.scale.y = cordLen * rem;
          const tip = new Vector3(0, 0.43, WICK_AT_Z).addScaledVector(new Vector3(0, 0.95, -0.3).normalize(), cordLen * rem);
          c.spark.visible = true;
          c.spark.position.copy(tip);
          c.spark.scale.setScalar(0.25 + 0.09 * Math.sin(this.time * 40 + c.slot) + 0.03 * Math.random());
          const w = c.pivot.localToWorld(tip.clone());
          this.throwSparks(w, 0, 1.6, 1 + Math.random() * 0.4); // sparks fly off the burning end, all fiery orange
          if (c.litAt !== p.wickAt) { c.litAt = p.wickAt; if (now - p.wickAt! < 400) { this.playAt(wickLight, w, { gain: 0.5, ...EAR.wick }); if (id === this.eyeId) audio.playFlat(wickBurn, 0.35); } }
        } else {
          c.spark.visible = false;
          c.cord.visible = now >= p.readyAt; // used up while reloading, a fresh one when ready
          c.cord.scale.y = cordLen;
          c.litAt = null;
        }
      }
    }
  }

  /** The whale's visits (peek, then blow, then the big breach), at the times the server drew for this round. Its leap shakes the screen. */
  private updateWhale(view: PirateBroadsideView, t: number) {
    const visit = this.whaleEnabled ? whaleVisitAt(view.whale, t) : null;
    if (!visit) { this.whale.hide(); return; }
    const shake = this.whale.update(visit.kind, visit.t, WHALE_TUNING, this.camera, this.renderer.domElement.height);
    this.whaleSounds(visit.kind, visit.t); // (after the whale has moved, so its sounds start from where it is)
    this.shake = Math.max(this.shake, shake);
  }

  /** The whale's sounds, each played once as its moment arrives (never for someone who joins late: a moment more than a second old is skipped). */
  private whaleSounds(kind: 'peek' | 'blow' | 'breach', t: number) {
    const sounds: Record<WhaleSoundId, SoundFn> = { rumble: whaleRumble, appears: whaleAppears, spout: whaleSpout, splash: whaleSplash };
    for (const cue of WHALE_CUES[kind]) {
      const key = kind + ':' + cue.sound; // (a sound plays once per visit; the cues are set on the whale sound timing page, see whaleSoundCues.ts)
      if (!cue.on || t < cue.at || t > cue.at + 1 || this.whaleHeard.has(key)) continue;
      this.whaleHeard.add(key);
      this.playAt(sounds[cue.sound], this.whale.group.position, { gain: cue.gain, ...EAR.whale }); // (it comes from the whale, where it is at that moment)
    }
    // The lightning is tied to the moment of impact itself (the whale coming back down), not to the splash sound's cue, so moving or switching off that sound never moves the flash.
    if (kind === 'breach' && t >= BREACH.enter && t <= BREACH.enter + 1 && !this.whaleHeard.has('breach:strike')) { this.whaleHeard.add('breach:strike'); this.strike(); }
  }

  // ---------- the merchant ships ----------

  /** The shared pieces of one kind of merchant ship (the player ship's own models, with 1, 2 or 3 masts): built once, and every ship of the kind shares them. */
  private npcKit(kind: NpcKind): NpcKit {
    let kit = this.npcKits[kind];
    if (kit) return kit;
    const color = NPC_COLORS[kind], spec = NPC_KINDS[kind];
    const deckBuilt = buildDeck();
    const geos = { hull: buildHull(color), deck: deckBuilt.geometry, fit: buildFittings('yellow', color), rig: buildRigging(spec.masts, spec.mastHeights) };
    const texture = makeSailTexture(color);
    kit = {
      geos, texture, color,
      hull: new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.85, side: DoubleSide }),
      deck: new MeshStandardMaterial({ map: deckBuilt.texture, roughness: 0.9 }),
      fit: new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.85 }),
      rig: new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.85 }),
    };
    this.disposables.push(...Object.values(geos), texture, deckBuilt.texture, kit.hull, kit.deck, kit.fit, kit.rig);
    this.npcKits[kind] = kit;
    return kit;
  }
  private makeNpc(npc: NpcShip, team: TeamId): NpcActor {
    const kit = this.npcKit(npc.kind), spec = NPC_KINDS[npc.kind];
    const group = new Group();
    group.rotation.order = 'YZX';
    group.scale.setScalar(spec.scale);
    const hull = new Mesh(kit.geos.hull, kit.hull);
    group.add(hull, new Mesh(kit.geos.deck, kit.deck), new Mesh(kit.geos.fit, kit.fit), new Mesh(kit.geos.rig, kit.rig));
    const sails: SailRig[] = [];
    spec.masts.forEach((x, i) => {
      const lower = buildSail(kit.texture, x + 0.2, 7.3, 4.7, i * 1.7 + npc.id);
      const upper = buildSail(kit.texture, x + 0.2, 12.5, spec.mastHeights[i] - 0.9 - 12.5, i * 1.7 + 0.9 + npc.id);
      for (const sl of [lower, upper]) { group.add(sl.mesh); sails.push(sl); }
    });
    const flag = buildFlag(kit.color);
    flag.mesh.position.set(spec.masts[0] + 0.2, spec.mastHeights[0] + 0.2, 0);
    group.add(flag.mesh);
    this.scene.add(group);
    return { hull, holes: [], key: `${team}:${npc.id}`, team, npc, group, sails, flag, sunkFx: false, tag: null, tagAge: 0 };
  }
  private removeNpc(a: NpcActor) {
    this.scene.remove(a.group);
    for (const sl of a.sails) { sl.geometry.dispose(); (sl.mesh.material as MeshStandardMaterial).dispose(); }
    a.flag.geometry.dispose(); (a.flag.mesh.material as MeshStandardMaterial).dispose();
    if (a.tag) { this.scene.remove(a.tag); disposeNameTag(a.tag); }
    this.npcActors.delete(a.key);
  }
  /** The merchant ships sail by in each team's lane (where they are is a function of the clock); one that has been sunk goes down over a few seconds, with a splash and the points it earned floating up. */
  private updateNpcs(view: PirateBroadsideView, t: number, dt: number) {
    const now = this.serverNow();
    const seen = new Set<string>();
    for (const n of view.npcs) for (const team of ['yellow', 'purple'] as const) {
      const pose = npcPose(n, team, t), st = n.state[team];
      const sunkP = st.sunkAt === null ? 0 : (now - st.sunkAt) / NPC_SINK_MS;
      if (!pose.live || sunkP >= 1) continue;
      const key = `${team}:${n.id}`;
      seen.add(key);
      let a = this.npcActors.get(key);
      if (!a) { a = this.makeNpc(n, team); this.npcActors.set(key, a); }
      const e = Math.max(0, sunkP) ** 2;
      const rock = 0.04 * Math.sin(this.time * 1.1 + n.id * 1.7) * (1 - e), pitch = 0.03 * Math.sin(this.time * 0.8 + n.id);
      a.group.position.set(pose.x, 0.25 * Math.sin(this.time * 1.3 + n.id) - 14 * e, pose.z);
      a.group.rotation.set(rock + 0.8 * e, pose.yaw, pitch + 0.3 * e); // (order YZX)
      for (const sl of a.sails) billowSail(sl, this.time);
      waveFlag(a.flag, this.time);
      if (st.sunkAt !== null && !a.sunkFx) {
        a.sunkFx = true;
        if (now - st.sunkAt < 1500) { // (not for someone who joins later)
          const at = new Vector3(pose.x, 1, pose.z);
          this.splash(at); this.hitBurst(at.clone().setY(4), st.byWhale ? 0 : 3.5); // (a ship the whale sank breaks up in spray; one the crews sank splinters)
          if (!st.byWhale) this.playAt(whaleSplash, at, { gain: 0.5, ...EAR.splash, strength: 0.5 });
          if (!st.byWhale) {
          const points = NPC_KINDS[n.kind].points;
          a.tag = createNameTag(`+${points}`, TEAM_COLOR[team]);
          a.tag.scale.set(6, 1.5, 1);
          a.tag.position.set(pose.x, 9, pose.z);
          this.scene.add(a.tag);
          }
        }
      }
      if (a.tag) { a.tagAge += dt; a.tag.position.y = 9 + a.tagAge * 3; (a.tag.material as SpriteMaterial).opacity = Math.max(0, 1 - Math.max(0, a.tagAge - 1.5) / 1.5); }
    }
    for (const [key, a] of [...this.npcActors]) if (!seen.has(key)) this.removeNpc(a);
  }
  /** The winning sequence: the losing ship goes down in a boil of spray and bubbles, with a big splash as the masts go under. */
  private updateSink(dt: number) {
    if (!this.sink || !this.sink.team) return;
    const p = MathUtils.clamp((this.serverNow() - this.sink.startAt) / (PIRATE_SINK_SECONDS * 1000), 0, 1);
    if (p <= 0 || p >= 1) return;
    const ship = this.ships[this.sink.team];
    this.sinkSplashAt -= dt;
    if (this.sinkSplashAt <= 0) {
      this.sinkSplashAt = 0.28;
      const world = ship.group.localToWorld(new Vector3(this.rand(-14, 14), 0, this.rand(-4, 4)));
      world.y = 0.3;
      this.splash(world);
      if (p > 0.15 && p < 0.9) this.puff(world, new Vector3(this.rand(-1, 1), this.rand(2, 4), this.rand(-1, 1)), { life: 1.6, s0: 2, s1: 7, color: '#dfeaf2', alpha: 0.6, drag: 1.5 });
    }
  }

  private updateShots(view: PirateBroadsideView, dt: number) {
    const now = this.serverNow();
    const myTeam = this.eyeId ? view.players[this.eyeId]?.team ?? null : null;
    let ball = 0;
    for (const s of view.shots) {
      let st = this.seen.get(s.id);
      if (!st) { st = { fired: false, landed: false }; this.seen.set(s.id, st); }
      const tau = (now - s.launchAt) / 1000;
      const dur = (s.endAt - s.launchAt) / 1000;
      if (!st.fired && now >= s.launchAt) {
        st.fired = true;
        const c = this.ships[s.team].cannons.get(s.owner);
        if (c) c.lastBoomAt = s.launchAt;
        if (now - s.launchAt < 800) this.fireEffects(s, c, myTeam);
      }
      if (tau >= 0 && tau < dur && ball < this.balls.length) {
        const b = this.balls[ball++];
        const p = shotPoint(s, tau);
        b.position.set(p[0], p[1], p[2]);
        b.visible = true;
        if (Math.random() < dt * 22) this.puff(b.position, new Vector3(this.rand(-0.3, 0.3), this.rand(0, 0.4), this.rand(-0.3, 0.3)), { life: 0.9, s0: 0.5, s1: 1.4, color: '#c9ccd2', alpha: 0.45 });
      }
      if (!st.landed && now >= s.endAt) {
        st.landed = true;
        if (now - s.endAt < 800) this.landEffects(s, myTeam);
      }
    }
    for (; ball < this.balls.length; ball++) this.balls[ball].visible = false;
    if (this.seen.size > 80) for (const id of [...this.seen.keys()].slice(0, 40)) this.seen.delete(id);
    this.shake *= Math.exp(-5 * dt);
  }

  /**
   * WHERE A SOUND COMES FROM. The listener is the camera (the cannon you are on), looking the way it looks: a sound is quieter the further its SOURCE is from the camera (`(ref / distance) ^ rolloff`,
   * never below `floor`, and full inside `ref`) and sits in the ear on its side. A cannon you fire is a couple of units away (full), the other ship's is far (faint), a ball landing on your own ship is close
   * (loud) and one landing on the enemy's is far (softer); the whale is far from both ships but has a high floor, so it is clearly heard from either ship and still comes from its direction.
   */
  private playAt(sound: SoundFn, source: Vector3, o: { gain: number; ref: number; rolloff: number; floor: number; delay?: number; strength?: number }) {
    const to = source.clone().sub(this.camera.position), d = to.length();
    const level = Math.max(o.floor, d <= o.ref ? 1 : Math.pow(o.ref / d, o.rolloff));
    const right = new Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion);
    const pan = d < 1 ? 0 : MathUtils.clamp(to.divideScalar(d).dot(right) * 1.1, -0.85, 0.85);
    audio.playPanned(sound, o.gain * level, pan, o.delay ?? 0, o.strength ?? 1);
  }
  private fireEffects(s: PirateShotView, c: CannonVis | undefined, myTeam: TeamId | null) {
    const at = v3(s.p0);
    const dir = new Vector3(s.v0[0], s.v0[1], s.v0[2]).normalize();
    this.muzzleBlast(at, dir);
    const mine = s.owner === this.eyeId;
    this.playAt(cannonBoom, at, { gain: 0.9, ...EAR.cannon }); // (from the muzzle: yours is right here, the crew's a little way off, the other ship's far away)
    if (mine) {
      this.shake = Math.max(this.shake, SHAKE_FIRE); // (only your own cannon shakes your screen)
      audio.playFlat(reloadChain, 0.5, 0.5); // the reload starts once the boom has died down...
      audio.playFlat(readyClang, 0.55, Math.max(0.1, (s.launchAt + RELOAD_MS - this.serverNow()) / 1000)); // ...and the clang says the cannon is ready (as the FIRE button turns green)
    }
    void c;
  }

  private landEffects(s: PirateShotView, myTeam: TeamId | null) {
    if (s.hit && s.hitLocal && s.npc !== null) { // a merchant ship in the shooter's lane
      const actor = this.npcActors.get(`${s.team}:${s.npc}`);
      if (actor) { actor.group.updateMatrixWorld(true); const at = actor.group.localToWorld(v3(s.hitLocal)); this.hitBurst(at, 2.6); this.addHole(actor.group, actor.hull, actor.holes, at, s, s.hitLocal[1]); this.playAt(shipHit, at, { gain: 0.8, ...EAR.hit }); }
    } else if (s.hit && s.hitLocal) {
      const enemy = this.ships[enemyOf(s.team)];
      enemy.group.updateMatrixWorld(true);
      const at = enemy.group.localToWorld(v3(s.hitLocal));
      this.hitBurst(at, 2.6);
      this.addHole(enemy.group, enemy.hull, enemy.holes, at, s, s.hitLocal[1]);
      const onMyShip = myTeam !== null && enemyOf(s.team) === myTeam;
      this.playAt(onMyShip ? hitReceived : shipHit, at, { gain: onMyShip ? 1 : 0.9, ...EAR.hit }); // (a ball landing on your own ship has its own, more dramatic sound; both come from where the ball landed)
      if (onMyShip) this.shake = Math.max(this.shake, SHAKE_HIT_RECEIVED); // (a hit on your ship: half the shake of firing your own cannon)
    } else if (s.blocked) { // it struck the leaping whale: a burst of spray where it hit
      this.hitBurst(v3(s.blocked), 0); // (the whale: spray and smoke only, no wood)
      this.playAt(whaleBlocked, v3(s.blocked), { gain: 1.2, ...EAR.whale });
    } else if (s.splash) {
      this.splash(v3(s.splash));
      this.playAt(seaSplash, v3(s.splash), { gain: 0.6, ...EAR.splash });
    }
  }

  private holeGeo = new CircleGeometry(0.62, 14);
  private holeMat: MeshBasicMaterial | null = null;
  private raycaster = new Raycaster();
  /** The hole a cannonball leaves: a dark ragged sticker on the HULL where it went in (never on a mast, sail, cannon or the rail). It stays for the rest of the round. */
  private holeMaterial(): MeshBasicMaterial {
    if (this.holeMat) return this.holeMat;
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d')!;
    const ragged = (radius: number, fill: string, jag: number) => {
      g.beginPath();
      for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, r = radius * (1 - jag * (i % 2 ? 0.5 : 0) - Math.random() * jag * 0.5); g.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r); }
      g.closePath(); g.fillStyle = fill; g.fill();
    };
    ragged(60, '#b98a55', 0.35); // the raw, splintered wood round the edge
    ragged(46, '#4a2c16', 0.25);
    ragged(34, '#0c0704', 0.2); // and the dark hole itself
    const texture = new CanvasTexture(c); texture.colorSpace = SRGBColorSpace;
    this.disposables.push(texture);
    this.holeMat = new MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    this.disposables.push(this.holeMat);
    return this.holeMat;
  }
  private addHole(group: Group, hull: Mesh, holes: Mesh[], hitWorld: Vector3, s: PirateShotView, hitLocalY: number) {
    if (hitLocalY > RAIL_Y + 0.6) return; // (it struck a mast or a sail, not the hull)
    const tau = (s.endAt - s.launchAt) / 1000;
    const dir = new Vector3(s.v0[0] + SEA_DRIFT * tau, s.v0[1] - GRAVITY * tau, s.v0[2]).normalize(); // (the way the ball was going as it arrived)
    group.updateMatrixWorld(true);
    this.raycaster.set(hitWorld.clone().addScaledVector(dir, -5), dir);
    this.raycaster.far = 14;
    const hit = this.raycaster.intersectObject(hull, false)[0];
    if (!hit || !hit.face) return;
    const local = group.worldToLocal(hit.point.clone());
    if (local.y > RAIL_Y - 0.9 || local.y < 0.4) return; // (not on the rail, and not under the waterline)
    const normal = hit.face.normal.clone();
    const dirLocal = dir.clone().transformDirection(group.matrixWorld.clone().invert());
    if (normal.dot(dirLocal) > 0) normal.negate();
    const hole = new Mesh(this.holeGeo, this.holeMaterial());
    hole.position.copy(local).addScaledVector(normal, 0.05);
    hole.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), normal);
    hole.rotateZ(Math.random() * Math.PI * 2);
    hole.scale.setScalar(0.8 + Math.random() * 0.5);
    group.add(hole);
    holes.push(hole);
    if (holes.length > 40) group.remove(holes.shift()!); // (the oldest are patched up: no more than 40 on a ship)
  }

  /** The people on a ship see through its masts, yards and sails (while looking out of their own cannon); the ship across the water is always solid. */
  private updateGhosts() {
    const view = this.latest;
    const eyeTeam = view && this.eyeId ? view.players[this.eyeId]?.team ?? null : null;
    const looking = !this.winner.on ? ease(MathUtils.clamp((this.introFactor() - 0.6) / 0.4, 0, 1)) : 0; // (not while the camera is still out over the sea, or at the end)
    for (const ship of Object.values(this.ships)) {
      const mine = eyeTeam === ship.team ? looking : 0;
      const set = (m: MeshStandardMaterial, ghost: number) => {
        const opacity = 1 + (ghost - 1) * mine;
        const transparent = opacity < 0.999;
        if (m.transparent !== transparent) { m.transparent = transparent; m.needsUpdate = true; }
        m.opacity = opacity; m.depthWrite = !transparent;
      };
      set(ship.ghost.rigging, GHOST_RIGGING);
      for (const m of ship.ghost.sails) set(m, GHOST_SAILS);
    }
  }

  // ---------- the camera ----------

  private overviewPose(): { pos: Vector3; quat: Quaternion } {
    const far = this.latest && this.latest.npcSeconds > 0; // (with the ships far apart, the overview is from further back)
    const pos = far ? new Vector3(-(FAR_LANE * 2 + 18), 38, 0) : new Vector3(-58, 22, 0);
    const m = new Matrix4().lookAt(pos, new Vector3(0, 6, 0), new Vector3(0, 1, 0));
    return { pos, quat: new Quaternion().setFromRotationMatrix(m) };
  }

  /** The eyes of the cannon being followed: behind the barrel, on the ship, so they rock with it. The view turns part of the way with the aim. */
  private eyePose(view: PirateBroadsideView): { pos: Vector3; quat: Quaternion } | null {
    const p: PiratePlayerView | undefined = this.eyeId ? view.players[this.eyeId] : undefined;
    if (!p) return null;
    const ship = this.ships[p.team];
    const c = this.eyeId ? ship.cannons.get(this.eyeId) : undefined;
    const aim = c ?? p;
    const side = sideOf(p.team);
    const st = stationLocal(p.team, p.slot, view.crew[p.team]);
    const eye = new Vector3(st[0], DECK_Y + EYE_HEIGHT, st[2] - side * EYE_BEHIND); // (forward of where it was, so the back of the cannon falls behind the camera and is cropped)
    const d = aimDir(p.team, aim.yaw * CAM_FOLLOW_YAW, aim.pitch * CAM_FOLLOW_PITCH - 0.12);
    const look = new Matrix4().lookAt(eye, eye.clone().add(new Vector3(d[0], d[1], d[2])), new Vector3(0, 1, 0));
    const local = new Quaternion().setFromRotationMatrix(look);
    return { pos: ship.group.localToWorld(eye.clone()), quat: ship.group.quaternion.clone().multiply(local) };
  }

  private updateCamera(view: PirateBroadsideView, dt: number) {
    const eye = this.eyePose(view);
    const intro = this.introFactor();
    let pos: Vector3, quat: Quaternion;
    let smooth = false;
    if (this.winner.on) {
      // The winner moment: the camera glides to the outer side of the winning ship (so you see its flag and sails), or, on a draw, pulls back to see both ships.
      if (this.winner.team) {
        const side = sideOf(this.winner.team);
        const lane = shipPose(this.winner.team, (this.serverNow() - view.startsAt) / 1000, view.npcSeconds).lane;
        pos = new Vector3(-64, 22, -side * lane * 0.7); // (from in front of both ships, a little to the winner's side: the winning ship stands in the foreground and the losing ship goes down across the water from it)
        quat = new Quaternion().setFromRotationMatrix(new Matrix4().lookAt(pos, new Vector3(0, 3, side * lane * 0.15), new Vector3(0, 1, 0)));
      } else { const o = this.overviewPose(); pos = o.pos; quat = o.quat; }
      smooth = true;
    } else if (eye && intro < 1) {
      const o = this.overviewPose(), u = ease(intro);
      pos = o.pos.clone().lerp(eye.pos, u);
      quat = o.quat.clone().slerp(eye.quat, u);
    } else if (eye) { pos = eye.pos; quat = eye.quat; }
    else { const o = this.overviewPose(); pos = o.pos; quat = o.quat; }

    if (smooth) {
      const s = this.camSmooth;
      if (!s.ready) { s.pos.copy(this.camera.position); s.quat.copy(this.camera.quaternion); s.ready = true; }
      const k = 1 - Math.exp(-2.4 * dt);
      s.pos.lerp(pos, k); s.quat.slerp(quat, k);
      this.camera.position.copy(s.pos); this.camera.quaternion.copy(s.quat);
    } else {
      this.camera.position.copy(pos); this.camera.quaternion.copy(quat);
      if (this.shake > 0.01) { // a shake when your cannon fires or your ship is hit
        const sh = this.shake * 0.02;
        this.camera.rotateX((Math.random() - 0.5) * sh); this.camera.rotateY((Math.random() - 0.5) * sh); this.camera.rotateZ((Math.random() - 0.5) * sh * 0.6);
        this.camera.position.x += (Math.random() - 0.5) * this.shake * 0.12; this.camera.position.y += (Math.random() - 0.5) * this.shake * 0.12;
      }
    }
  }
}

void RELOAD_MS; void Object3D;
