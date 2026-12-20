import {
  BoxGeometry, CanvasTexture, Color, PlaneGeometry, ConeGeometry, CylinderGeometry, Group, MathUtils, Mesh, MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera, PointLight, RingGeometry, Scene, SphereGeometry, Sprite, Vector3, WebGLRenderer, DoubleSide,
} from 'three';
import { OPENING_FLY_SECONDS, OPENING_ORDER_SECONDS, WIN_DISH_AT, WIN_SECONDS, WIN_SWIRL_AT, type IngredientId, type MainGameLogEntry, type RecipeId } from '@fgn/shared';
import { createNameTag, disposeNameTag } from '../labelTexture';
import { KitchenRoom } from '../kitchen/KitchenRoom';
import { RoundTable, TABLE_TOP, seat } from '../kitchen/RoundTable';
import { IngredientFactory } from './IngredientMesh';
import { buildDish, type Dish } from './DishMesh';
import { CARD_BACK_SVG, cardFaceSvg, svgTexture } from './cardArt';

/**
 * THE TABLE of the main game, in 3D: the kitchen and round table of the opening, one bowl per player holding the ingredients they have played, the deck and the discard pile in the middle, and a
 * ring under whoever's turn it is. It draws what the server sent and decides nothing. `setState` takes the newest picture (it animates the differences: an ingredient drops into its bowl, a
 * card flies from the deck to whoever drew); the screen puts names, hand and buttons over it in HTML, so `onProject` reports where each player's name and bowl are on the screen every frame.
 *
 * Seats: the viewer is always at the front (nearest the camera), the others follow in turn order round the table. The camera looks down at the table from the front and fits any phone shape.
 */
export interface TablePlayer { id: string; color: string }
export interface TableState { bowls: Record<string, readonly IngredientId[]>; deckCount: number; discard: readonly IngredientId[]; activeId: string | null; log: readonly MainGameLogEntry[] }
/** Where something is on the screen, in CSS pixels from the top left of the scene's container. */
export interface ScreenPoint { x: number; y: number }
/** The open trade table as this phone may see it: `left` and `right` are the two traders (the cards are null for everyone else, who only see the VP). */
export interface TableTrade { leftId: string; rightId: string; vp: [number, number]; cards: [readonly IngredientId[], readonly IngredientId[]] | null }

const BOWL_Y = TABLE_TOP + 0.11; // where the inside of a bowl starts
/** The win sequence: who won with which recipe, and `elapsed()` = seconds since it began on the SERVER's clock (so every phone shows the same moment). */
/** The opening sequence (the camera circles the table, each place is named in turn order, your own bowl glows) on the SAME scene and camera as the turns, so nothing cuts when the first turn starts. `elapsed()` = seconds since it began on the SERVER's clock. */
export interface TableOpening { elapsed: () => number; names: Record<string, string> }
const ORBIT_TURN = Math.PI * 2.3; // how far the camera travels round the table in the opening
const ORBIT_START = { r: 17, h: 10.4 };
export interface TableWin { winnerId: string; recipeId: RecipeId; elapsed: () => number }
const backOut = (k: number) => { const c = 1.7; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); };
const DECK_X = 1.95; // the deck and the discard pile stand either side of the centerpiece bowl
const DROP_SECONDS = 0.55;
const FLIGHT_SECONDS = 0.6;
const TRADE_X = 1.45; // how far from the middle each side of the trade table is
const ease = (k: number) => k * k * (3 - 2 * k);
const now = () => performance.now() / 1000;

interface Item { mesh: Group; at: number; x: number; y: number; z: number; from: number }
interface Flight { mesh: Mesh; at: number; from: Vector3; to: Vector3 }

export class MainGameScene {
  /** Called every frame with the screen position of each player's name anchor (key = id) and bowl (key = `bowl:` + id). */
  onProject: (points: Record<string, ScreenPoint>) => void = () => undefined;
  private renderer: WebGLRenderer;
  private scene = new Scene();
  private camera = new PerspectiveCamera(48, 1, 0.1, 400);
  private kitchen = new KitchenRoom();
  private table: RoundTable;
  private factory = new IngredientFactory();
  private seatOf = new Map<string, number>();
  private n: number;
  private ring: Mesh;
  private ringPos = new Vector3(0, -50, 0);
  private ringTo = new Vector3(0, -50, 0);
  private bowls = new Map<string, { items: Item[]; kinds: IngredientId[] }>();
  private deck = new Group();
  private deckCards: Mesh;
  private pile = new Group();
  private pileCards: Mesh;
  private pileTop: { id: IngredientId | null; item: Item | null } = { id: null, item: null };
  private flights: Flight[] = [];
  private flightGeometry = new BoxGeometry(0.9, 0.04, 1.25);
  private backTexture = svgTexture(CARD_BACK_SVG);
  private faceTextures = new Map<IngredientId, CanvasTexture>();
  private faceGeometry = new PlaneGeometry(1.0, 1.4).rotateX(-Math.PI / 2);
  private edgeMaterial = new MeshStandardMaterial({ color: '#f8f1de', roughness: 0.7 });
  private backMaterial = new MeshStandardMaterial({ map: this.backTexture, roughness: 0.6 });
  /** A card seen from the side is cream; its two faces show the back (the top face of a box is material 2, the bottom 3). */
  private flightMaterial = [this.edgeMaterial, this.edgeMaterial, this.backMaterial, this.backMaterial, this.edgeMaterial, this.edgeMaterial];
  private extras: { dispose(): void }[] = [this.flightGeometry, this.backTexture, this.faceGeometry, this.edgeMaterial, this.backMaterial];
  private state: TableState | null = null;
  private seenSeq = -1;
  private look = new Vector3(0, TABLE_TOP, 0);
  private lookBase = new Vector3(0, TABLE_TOP, 0);
  private homePos = new Vector3();
  private tradePos = new Vector3();
  private tradeLook = new Vector3(0, TABLE_TOP, 0.6);
  private winPos = new Vector3();
  private winLook = new Vector3();
  private tradeGroup = new Group();
  private tradeOn = false;
  private win: TableWin | null = null;
  private opening: TableOpening | null = null;
  private tags: Sprite[] = [];
  private openRing: Mesh | null = null;
  private back = 1;
  private dish: Dish | null = null;
  private flash: Mesh;
  private flashLight = new PointLight('#fff2c0', 0, 30, 1.4);
  private sparkles: Mesh[] = [];
  private chipGeometry = new CylinderGeometry(0.34, 0.34, 0.1, 14);
  private chipMaterial = new MeshStandardMaterial({ color: '#f0b429', metalness: 0.4, roughness: 0.35 });
  private offerGeometry = new BoxGeometry(0.95, 0.05, 1.2);
  private offerMaterial = new MeshStandardMaterial({ color: '#f8f1de', roughness: 0.7 });
  private resizeObserver: ResizeObserver;
  private rafId = 0;
  private disposed = false;
  private size = { w: 1, h: 1 };

  constructor(private container: HTMLElement, private players: TablePlayer[], selfId: string | null) {
    this.extras.push(this.chipGeometry, this.chipMaterial, this.offerGeometry, this.offerMaterial);
    this.renderer = new WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.domElement.style.cssText = 'display:block;width:100%;height:100%';
    container.appendChild(this.renderer.domElement);
    this.scene.background = new Color('#2a1018');
    this.scene.add(this.kitchen.object);

    // Seat j is where the j-th player counting from the viewer sits; place 0 is the front.
    const n = (this.n = players.length);
    const me = Math.max(0, players.findIndex((p) => p.id === selfId));
    const colors: string[] = [];
    players.forEach((p, i) => { const s = (i - me + n) % n; this.seatOf.set(p.id, s); colors[s] = p.color; });
    this.table = new RoundTable(colors);
    this.fillCenterpiece();
    this.scene.add(this.table.object);

    // the pendant lamp over the table (the same in the opening and the turns)
    const shadeMat = new MeshStandardMaterial({ color: '#d4453f', roughness: 0.5, side: DoubleSide });
    const shade = new Mesh(new ConeGeometry(2.4, 1.7, 24, 1, true), shadeMat);
    shade.position.y = 10.4;
    const cord = new Mesh(new CylinderGeometry(0.05, 0.05, 2.6, 6), new MeshStandardMaterial({ color: '#222' }));
    cord.position.y = 12.2 - 0.9;
    const bulb = new Mesh(new SphereGeometry(0.4, 12, 8), new MeshBasicMaterial({ color: '#fff1c4' }));
    bulb.position.y = 9.8;
    const lamp = new PointLight('#ffe2b0', 45, 46, 1.2);
    lamp.position.y = 9.4;
    this.scene.add(shade, cord, bulb, lamp);
    this.extras.push(shade.geometry, shadeMat, cord.geometry, cord.material as MeshStandardMaterial, bulb.geometry, bulb.material as MeshBasicMaterial);

    // the turn ring
    const ringMat = new MeshBasicMaterial({ color: '#ffe27a', transparent: true, opacity: 0.9, side: DoubleSide, depthWrite: false });
    this.ring = new Mesh(new RingGeometry(1.62, 1.95, 40).rotateX(-Math.PI / 2), ringMat);
    this.ring.position.copy(this.ringPos);
    this.scene.add(this.ring);
    this.extras.push(this.ring.geometry, ringMat);

    // the win: a ring of light that bursts when the dish appears, and sparkles that rise from it
    const flashMat = new MeshBasicMaterial({ color: '#fff2c0', transparent: true, opacity: 0, side: DoubleSide, depthWrite: false });
    this.flash = new Mesh(new RingGeometry(0.6, 0.9, 40).rotateX(-Math.PI / 2), flashMat);
    this.flash.visible = false;
    this.scene.add(this.flash, this.flashLight);
    this.extras.push(this.flash.geometry, flashMat);
    const sparkGeometry = new SphereGeometry(0.07, 6, 5), sparkMaterial = new MeshBasicMaterial({ color: '#ffe27a', transparent: true, opacity: 0 });
    this.extras.push(sparkGeometry, sparkMaterial);
    for (let i = 0; i < 24; i++) { const m = new Mesh(sparkGeometry, sparkMaterial.clone()); m.visible = false; this.sparkles.push(m); this.scene.add(m); this.extras.push(m.material as MeshBasicMaterial); }

    // the deck (face down, showing the card back) and the discard pile (its top card face up) in the middle of the table
    const cardGeometry = new BoxGeometry(1.0, 1, 1.4);
    this.extras.push(cardGeometry);
    this.deckCards = new Mesh(cardGeometry, this.flightMaterial);
    this.pileCards = new Mesh(cardGeometry, this.edgeMaterial);
    this.deck.position.set(-DECK_X, TABLE_TOP, 0);
    this.pile.position.set(DECK_X, TABLE_TOP, 0);
    this.pile.rotation.y = 0.12;
    this.deck.add(this.deckCards);
    this.pile.add(this.pileCards);
    this.scene.add(this.deck, this.pile, this.tradeGroup);
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.resize();
    this.rafId = requestAnimationFrame(this.frame);
  }

  /** The centerpiece: a heap of ingredients in the big bowl in the middle of the table. Decoration only. */
  private fillCenterpiece() {
    const kinds: IngredientId[] = ['tomato', 'lemon', 'onion', 'carrot', 'garlic', 'potato', 'chili', 'egg', 'basil', 'cheese', 'tomato', 'lemon', 'carrot'];
    kinds.forEach((id, i) => {
      // three rings of pieces that rest on the inside of the bowl (its floor rises .44 for each 1 of distance from the middle: see the profile in RoundTable), kept well inside the wall
      const ring = i < 7 ? 0.42 : i < 12 ? 0.2 : 0;
      const a = i * 2.4, y = (i < 7 ? 0 : i < 12 ? 0.2 : 0.4) + 0.1085 + 0.44 * ring + 0.03;
      const piece = this.factory.make(id);
      piece.scale.setScalar(0.5);
      piece.position.set(Math.cos(a) * ring, TABLE_TOP + y, Math.sin(a) * ring);
      piece.rotation.set(0, a * 1.7, (i % 3 - 1) * 0.12);
      this.table.centerpiece.add(piece);
    });
  }

  /** The world position of the middle of a player's bowl. */
  private bowlPoint(id: string, lift = 0) {
    const s = seat(this.seatOf.get(id) ?? 0, this.n);
    return new Vector3(s.x, BOWL_Y + lift, s.z);
  }

  setState(next: TableState) {
    const first = this.state === null;
    this.state = next;
    // bowls: add the ingredients that are new (they drop in); a bowl that is shorter (a new match) is simply rebuilt
    for (const p of this.players) {
      const want = next.bowls[p.id] ?? [];
      let bowl = this.bowls.get(p.id);
      if (!bowl) { bowl = { items: [], kinds: [] }; this.bowls.set(p.id, bowl); }
      if (want.length < bowl.kinds.length || want.some((k, i) => i < bowl!.kinds.length && bowl!.kinds[i] !== k)) {
        for (const it of bowl.items) this.scene.remove(it.mesh);
        bowl.items = []; bowl.kinds = [];
      }
      for (let i = bowl.kinds.length; i < want.length; i++) {
        const spot = this.slot(p.id, i);
        const mesh = this.factory.make(want[i]);
        mesh.scale.setScalar(0.45);
        mesh.rotation.y = i * 1.7;
        this.scene.add(mesh);
        bowl.items.push({ mesh, at: first ? -10 : now(), ...spot, from: 3.2 });
        bowl.kinds.push(want[i]);
      }
    }
    // the deck and the discard pile
    const deckLayers = next.deckCount === 0 ? 0 : Math.min(14, 1 + Math.ceil(next.deckCount / 5));
    this.deckCards.visible = deckLayers > 0;
    this.deckCards.scale.y = Math.max(0.01, deckLayers * 0.06);
    this.deckCards.position.y = this.deckCards.scale.y / 2;
    const pileLayers = next.discard.length === 0 ? 0 : Math.min(10, 1 + Math.ceil(next.discard.length / 3));
    this.pileCards.visible = pileLayers > 0;
    this.pileCards.scale.y = Math.max(0.01, pileLayers * 0.06);
    this.pileCards.position.y = this.pileCards.scale.y / 2;
    const top = next.discard.length ? next.discard[next.discard.length - 1] : null;
    if (top !== this.pileTop.id || (first && top)) {
      if (this.pileTop.item) { this.scene.remove(this.pileTop.item.mesh); this.pileTop.item.mesh.traverse((o) => { if (o instanceof Mesh) (o.material as MeshStandardMaterial).dispose(); }); }
      this.pileTop = { id: top, item: null };
      if (top) {
        let face = this.faceTextures.get(top);
        if (!face) { face = svgTexture(cardFaceSvg(top)); this.faceTextures.set(top, face); }
        const mesh = new Group();
        mesh.add(new Mesh(this.faceGeometry, new MeshStandardMaterial({ map: face, roughness: 0.6 })));
        mesh.rotation.y = 0.12;
        this.scene.add(mesh);
        const y = TABLE_TOP + this.pileCards.scale.y + 0.01;
        this.pileTop.item = { mesh, at: first ? -10 : now(), x: DECK_X, y, z: 0, from: 2.6 };
      }
    }
    // draws: a card flies from the deck to whoever drew it (the log tells who)
    const newest = next.log.length ? next.log[next.log.length - 1].seq : -1;
    if (!first) {
      for (const e of next.log) {
        if (e.seq > this.seenSeq && e.kind === 'draw' && this.seatOf.has(e.playerId)) {
          const mesh = new Mesh(this.flightGeometry, this.flightMaterial);
          this.scene.add(mesh);
          this.flights.push({ mesh, at: now(), from: new Vector3(-DECK_X, TABLE_TOP + 0.9, 0), to: this.bowlPoint(e.playerId, 0.4) });
        }
      }
    }
    this.seenSeq = Math.max(this.seenSeq, newest);
    // the ring goes to whoever is playing
    if (next.activeId && this.seatOf.has(next.activeId)) {
      const s = seat(this.seatOf.get(next.activeId)!, this.n);
      this.ringTo.set(s.x, TABLE_TOP + 0.09, s.z);
      if (this.ringPos.y < -10) this.ringPos.copy(this.ringTo);
      const color = this.players.find((p) => p.id === next.activeId)?.color ?? '#ffe27a';
      (this.ring.material as MeshBasicMaterial).color.set(color).lerp(new Color('#ffffff'), 0.25);
      this.ring.visible = true;
    } else this.ring.visible = false;
  }

  /** Starts (or, with null, ends) the opening sequence on this scene: the deck and discard pile are hidden, the camera follows the opening route (it ends exactly on the home view), each place is named in turn order. */
  setOpening(opening: TableOpening | null) {
    for (const tag of this.tags) { this.scene.remove(tag); disposeNameTag(tag); }
    this.tags = [];
    if (this.openRing) { this.scene.remove(this.openRing); this.openRing = null; }
    for (const s of this.table.settings) s.bowl.scale.setScalar(1);
    this.opening = opening;
    this.deck.visible = this.pile.visible = !opening && !this.tradeOn;
    if (!opening) return;
    this.players.forEach((p, i) => {
      const tag = createNameTag(`${i + 1}. ${opening.names[p.id] ?? '?'}`, p.color);
      const s = seat(this.seatOf.get(p.id) ?? 0, this.n);
      tag.position.set(s.x, TABLE_TOP + 2.7, s.z);
      tag.scale.set(0.001, 0.001, 1);
      this.scene.add(tag);
      this.tags.push(tag);
    });
    const me = seat(0, this.n);
    const ringMat = new MeshBasicMaterial({ color: this.players.find((p) => this.seatOf.get(p.id) === 0)?.color ?? '#ffffff', transparent: true, opacity: 0, side: DoubleSide, depthWrite: false });
    const geometry = new RingGeometry(0.95, 1.25, 32).rotateX(-Math.PI / 2);
    this.openRing = new Mesh(geometry, ringMat);
    this.openRing.position.set(me.x, TABLE_TOP + 0.2, me.z);
    this.scene.add(this.openRing);
    this.extras.push(geometry, ringMat);
  }

  /** The opening at second `t`: one continuous shot round the table that comes to rest on the home view, and the names popping up in turn order. */
  private openingFrame(opening: TableOpening, t: number) {
    const fly = OPENING_FLY_SECONDS, order = OPENING_ORDER_SECONDS, total = fly + order;
    const u = ease(MathUtils.clamp(t / total, 0, 1));
    const angle = Math.PI / 2 - ORBIT_TURN * (1 - u);
    const r = MathUtils.lerp(ORBIT_START.r * this.back, this.homePos.z, u), h = MathUtils.lerp(ORBIT_START.h, this.homePos.y, u);
    this.camera.position.set(Math.cos(angle) * r, h + (t > total ? Math.sin((t - total) * 0.9) * 0.08 : 0), Math.sin(angle) * r);
    this.look.set(0, MathUtils.lerp(TABLE_TOP + 0.3, this.lookBase.y, ease(MathUtils.clamp((t / total - 0.5) / 0.5, 0, 1))), 0);
    this.camera.lookAt(this.look);
    const small = this.n > 5 ? 0.72 : 1; // (a full table has many names: smaller ones, so they do not run into each other)
    this.players.forEach((p, i) => {
      const k = MathUtils.clamp((t - (fly + 0.3 + (i * order * 0.7) / Math.max(1, this.n))) / 0.55, 0, 1);
      const grow = k === 0 ? 0.001 : backOut(k);
      const near = this.seatOf.get(p.id) === 0 ? 0.5 : 1; // (your own tag is right in front of the camera: smaller)
      this.tags[i]?.scale.set(5.4 * grow * small * near, 1.35 * grow * small * near, 1);
      this.table.settings[this.seatOf.get(p.id) ?? 0].bowl.scale.setScalar(1 + (k > 0 && k < 1 ? 0.35 * Math.sin(Math.PI * k) : 0));
    });
    if (this.openRing) {
      const ringK = MathUtils.clamp((t - (total - 0.6)) / 0.6, 0, 1);
      (this.openRing.material as MeshBasicMaterial).opacity = ringK * (0.55 + 0.35 * Math.sin(t * 3.2));
      this.openRing.scale.setScalar(1 + 0.08 * Math.sin(t * 3.2));
    }
  }

  /** The win sequence (or null to end it): the camera goes to the winner's bowl, the bowl swirls and turns into the finished dish. */
  setWin(win: TableWin | null) {
    if (this.dish) { this.scene.remove(this.dish.object); this.dish.dispose(); this.dish = null; }
    this.win = win;
    this.ring.visible = !win && !!this.state?.activeId;
    this.flash.visible = false;
    this.flashLight.intensity = 0;
    for (const m of this.sparkles) m.visible = false;
    if (!win) return;
    this.dish = buildDish(win.recipeId);
    const b = this.bowlPoint(win.winnerId);
    this.dish.object.position.set(b.x, TABLE_TOP + 0.06, b.z);
    this.dish.object.visible = false;
    this.scene.add(this.dish.object);
  }

  /** The win sequence at second `t`: where the camera wants to be, and the swirl / dish / burst. */
  private winFrame(win: TableWin, t: number) {
    const id = win.winnerId, seatIndex = this.seatOf.get(id) ?? 0, s = seat(seatIndex, this.n);
    const b = this.bowlPoint(id), bowlMesh = this.table.settings[seatIndex].bowl, items = this.bowls.get(id)?.items ?? [];
    const swirl = MathUtils.clamp((t - WIN_SWIRL_AT) / (WIN_DISH_AT - WIN_SWIRL_AT), 0, 1);
    const tau = Math.max(0, t - WIN_SWIRL_AT);
    const dishOn = t >= WIN_DISH_AT;
    // the swirl: the bowl shakes and spins faster and faster while the ingredients orbit above it, spiralling out and then in
    if (t >= WIN_SWIRL_AT && !dishOn) {
      const spin = 1.5 * tau + 1.1 * tau * tau;
      bowlMesh.rotation.y = spin * 0.6;
      bowlMesh.position.x = Math.sin(t * 38) * 0.03 * swirl; bowlMesh.position.z = Math.cos(t * 31) * 0.03 * swirl;
      const radius = swirl < 0.75 ? 0.25 + 1.0 * ease(swirl / 0.75) : 1.25 - 1.1 * ease((swirl - 0.75) / 0.25);
      items.forEach((it, i) => {
        const a = (i / Math.max(1, items.length)) * Math.PI * 2 + spin;
        it.mesh.position.set(b.x + Math.cos(a) * radius, b.y + 0.4 + 1.5 * Math.sin(Math.PI * Math.min(1, swirl * 1.15)) + 0.2 * Math.sin(a * 3 + t * 8), b.z + Math.sin(a) * radius);
        it.mesh.rotation.y = a * 2; it.mesh.scale.setScalar(0.45 * (1 + 0.15 * swirl));
      });
    } else {
      bowlMesh.position.x = bowlMesh.position.z = 0;
    }
    if (dishOn) {
      bowlMesh.visible = false;
      for (const it of items) it.mesh.visible = false;
      const k = MathUtils.clamp((t - WIN_DISH_AT) / 0.7, 0, 1);
      if (this.dish) { this.dish.object.visible = true; this.dish.object.scale.setScalar(Math.max(0.01, 1.5 * backOut(k))); this.dish.object.rotation.y = (t - WIN_DISH_AT) * 0.5; }
      // a burst of light as it appears, then sparkles rising from it
      const burst = MathUtils.clamp((t - WIN_DISH_AT) / 1.2, 0, 1);
      this.flash.visible = burst < 1;
      this.flash.position.set(b.x, TABLE_TOP + 0.2, b.z);
      this.flash.scale.setScalar(1 + 5 * burst);
      (this.flash.material as MeshBasicMaterial).opacity = 0.9 * (1 - burst);
      this.flashLight.position.set(b.x, TABLE_TOP + 2, b.z);
      this.flashLight.intensity = 60 * (1 - burst);
      this.sparkles.forEach((m, i) => {
        const age = ((t - WIN_DISH_AT) * 0.35 + i / this.sparkles.length) % 1;
        const a = i * 2.4;
        m.visible = true;
        m.position.set(b.x + Math.cos(a) * (0.4 + age * 1.3), TABLE_TOP + 0.5 + age * 3, b.z + Math.sin(a) * (0.4 + age * 1.3));
        (m.material as MeshBasicMaterial).opacity = Math.sin(Math.PI * age);
      });
    } else {
      bowlMesh.visible = true;
      if (this.dish) this.dish.object.visible = false;
    }
    // the camera: out and over to the winner's bowl; for the leaderboard it settles a little lower so the dish sits in the top of the screen
    const out = Math.hypot(s.x, s.z) || 1, dx = s.x / out, dz = s.z / out;
    const settle = MathUtils.clamp((t - WIN_SECONDS) / 1.2, 0, 1);
    const pull = (this.size.w / this.size.h < 0.9 ? 1.25 : 1);
    this.winPos.set(s.x + dx * 5.4 * pull, TABLE_TOP + 4.8 * pull, s.z + dz * 5.4 * pull);
    this.winLook.set(s.x, TABLE_TOP + 0.5 - 1.7 * ease(settle), s.z);
  }

  /** The open trade table (or null when there is none): the camera moves in over the middle, the two offers are laid out on their sides, with chips for the VP. */
  setTrade(trade: TableTrade | null) {
    this.tradeOn = trade !== null;
    this.deck.visible = this.pile.visible = !trade && !this.opening;
    this.table.centerpiece.visible = !trade; // (the offers lie where it stands)
    this.tradeGroup.clear();
    if (!trade) return;
    // `left` is laid out on the left of the table and `right` on the right (the screen gives the viewer the right side when they are one of the two)
    const sides: [number, number][] = [[-TRADE_X, 0], [TRADE_X, 1]];
    for (const [x, k] of sides) {
      const cards = trade.cards?.[k] ?? [];
      cards.forEach((ing, i) => {
        const col = i % 2, row = Math.floor(i / 2);
        const cx = x + (col === 0 ? -0.5 : 0.5), cz = -1.2 + row * 1.2;
        const plate = new Mesh(this.offerGeometry, this.offerMaterial);
        plate.position.set(cx, TABLE_TOP + 0.03, cz);
        const piece = this.factory.make(ing);
        piece.scale.setScalar(0.5);
        piece.position.set(cx, TABLE_TOP + 0.06, cz);
        piece.rotation.y = i * 1.3;
        this.tradeGroup.add(plate, piece);
      });
      for (let i = 0; i < Math.min(trade.vp[k], 14); i++) {
        const chip = new Mesh(this.chipGeometry, this.chipMaterial);
        chip.position.set(x + (i >= 7 ? 0.4 : -0.4), TABLE_TOP + 0.05 + (i % 7) * 0.11, 1.2); // (two stacks of up to 7 chips in front of the offer)
        this.tradeGroup.add(chip);
      }
    }
  }

  /** Where item `i` of a player's bowl sits (a ring of four round the middle, resting on the inside of the bowl, then the rest in a heap on top). */
  private slot(id: string, i: number) {
    const c = this.bowlPoint(id);
    const ring = 0.17; // (the bowl's floor is at TABLE_TOP + .13 in the middle and rises .44 for each 1 of distance: see RoundTable)
    if (i < 4) { const a = (i / 4) * Math.PI * 2 + 0.6; return { x: c.x + Math.cos(a) * ring, y: TABLE_TOP + 0.13 + 0.44 * ring + 0.02, z: c.z + Math.sin(a) * ring }; }
    return { x: c.x, y: TABLE_TOP + 0.5, z: c.z };
  }

  private resize() {
    const w = Math.max(1, this.container.clientWidth), h = Math.max(1, this.container.clientHeight);
    this.size = { w, h };
    this.renderer.setSize(w, h, false);
    const aspect = w / h;
    this.camera.aspect = aspect;
    this.camera.fov = 48;
    this.camera.updateProjectionMatrix();
    // Fit: the table (about 15 wide, 12 deep) must be in the picture whatever the shape. A tall phone is limited by its width, a wide one by its height, and the hand overlay takes the
    // lower part of a tall screen, so the table is lifted into the upper part by looking a little in front of it.
    // A wide, short screen has the hand panel down the right side (the same test as the stylesheet's): the table is fitted into and shifted to the left half.
    const side = h <= 520 && aspect > 1;
    if (side) this.camera.setViewOffset(w, h, w * 0.26, 0, w, h); else this.camera.clearViewOffset();
    const tanV = Math.tan(MathUtils.degToRad(this.camera.fov / 2)), tanH = tanV * aspect * (side ? 0.5 : 1);
    const portrait = aspect < 0.9;
    // HOME VIEW: the same seated, over-the-shoulder shot the opening ends on (setOpening), so the picture does not jump when the first turn starts.
    const back = Math.min(1.3, 1 + ((portrait ? 1 + (1 - aspect) * 0.9 : 1) - 1) * 0.8); // (a narrow screen sits a little further back)
    this.back = back;
    this.homePos.set(0, 6.9 * (0.9 + 0.1 * back), 9.6 * back);
    this.lookBase.set(0, TABLE_TOP + 0.3 - 2.3, 0);
    // the trade view: in close over the middle of the table, where the two offers are
    const close = Math.max(6.4 / tanH, 4.2 / tanV);
    const tElev = MathUtils.degToRad(portrait ? 62 : 54);
    this.tradePos.set(0, TABLE_TOP + Math.sin(tElev) * close, Math.cos(tElev) * close + 0.6);
    this.tradeLook.set(0, TABLE_TOP, portrait ? close * 0.17 : close * 0.08); // (looking in front of the middle lifts it into the part of the screen the trade panel leaves free)
    if (this.camera.position.lengthSq() === 0) this.camera.position.copy(this.homePos);
  }

  private frame = () => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.frame);
    const t = now();
    // the camera glides a little toward whoever is acting
    const active = this.state?.activeId;
    const target = this.lookBase.clone();
    if (active && this.seatOf.has(active)) { const s = seat(this.seatOf.get(active)!, this.n); target.x += s.x * 0.12; target.z += s.z * 0.06; }
    if (this.opening) { this.openingFrame(this.opening, this.opening.elapsed()); this.renderer.render(this.scene, this.camera); this.project(); return; }
    if (this.win) this.winFrame(this.win, this.win.elapsed());
    if (this.tradeOn) { target.copy(this.tradeLook); }
    if (this.win) target.copy(this.winLook);
    this.camera.position.lerp(this.win ? this.winPos : this.tradeOn ? this.tradePos : this.homePos, this.win ? 0.05 : 0.07);
    this.look.lerp(target, this.win ? 0.06 : this.tradeOn ? 0.09 : 0.04);
    this.camera.lookAt(this.look);
    // the ring follows the active player and pulses
    this.ringPos.lerp(this.ringTo, 0.18);
    this.ring.position.copy(this.ringPos);
    this.ring.scale.setScalar(1 + 0.05 * Math.sin(t * 4));
    // ingredients dropping in
    const drop = (it: Item) => {
      const k = Math.min(1, (t - it.at) / DROP_SECONDS);
      it.mesh.position.set(it.x, it.y + (1 - ease(k)) * it.from, it.z);
    };
    for (const [id, b] of this.bowls) if (!(this.win && id === this.win.winnerId && this.win.elapsed() >= WIN_SWIRL_AT)) b.items.forEach(drop);
    if (this.pileTop.item) drop(this.pileTop.item);
    // cards flying from the deck
    this.flights = this.flights.filter((f) => {
      const k = (t - f.at) / FLIGHT_SECONDS;
      if (k >= 1) { this.scene.remove(f.mesh); return false; }
      const e = ease(Math.max(0, k));
      f.mesh.position.lerpVectors(f.from, f.to, e);
      f.mesh.position.y += Math.sin(Math.PI * e) * 2.2;
      f.mesh.rotation.y = e * 2.4;
      f.mesh.scale.setScalar(1 - 0.5 * e);
      return true;
    });
    this.renderer.render(this.scene, this.camera);
    this.project();
  };

  private project() {
    const out: Record<string, ScreenPoint> = {};
    const v = new Vector3();
    const put = (key: string, p: Vector3) => {
      v.copy(p).project(this.camera);
      out[key] = { x: (v.x * 0.5 + 0.5) * this.size.w, y: (-v.y * 0.5 + 0.5) * this.size.h };
    };
    for (const p of this.players) {
      const s = seat(this.seatOf.get(p.id) ?? 0, this.n);
      put(p.id, new Vector3(s.x, TABLE_TOP + 2.1, s.z));
      put(`bowl:${p.id}`, new Vector3(s.x, BOWL_Y + 0.2, s.z));
    }
    this.onProject(out);
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    this.resizeObserver.disconnect();
    this.dish?.dispose();
    this.table.dispose();
    this.kitchen.dispose();
    this.factory.dispose();
    for (const t of this.faceTextures.values()) t.dispose();
    for (const d of this.extras) d.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
