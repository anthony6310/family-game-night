import {
  BoxGeometry, Color, CylinderGeometry, Group, MathUtils, Mesh, MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera, PointLight, RingGeometry, Scene, Vector3, WebGLRenderer, DoubleSide,
} from 'three';
import type { IngredientId, MainGameLogEntry } from '@fgn/shared';
import { KitchenRoom } from '../kitchen/KitchenRoom';
import { RoundTable, TABLE_TOP, seat } from '../kitchen/RoundTable';
import { IngredientFactory } from './IngredientMesh';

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

const BOWL_Y = TABLE_TOP + 0.2; // where the inside of a bowl starts
const DROP_SECONDS = 0.55;
const FLIGHT_SECONDS = 0.6;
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
  private flightMaterial = new MeshStandardMaterial({ color: '#d4453f', roughness: 0.6 });
  private extras: { dispose(): void }[] = [this.flightGeometry, this.flightMaterial];
  private state: TableState | null = null;
  private seenSeq = -1;
  private look = new Vector3(0, TABLE_TOP, 0);
  private lookBase = new Vector3(0, TABLE_TOP, 0);
  private resizeObserver: ResizeObserver;
  private rafId = 0;
  private disposed = false;
  private size = { w: 1, h: 1 };

  constructor(private container: HTMLElement, private players: TablePlayer[], selfId: string | null) {
    this.renderer = new WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.domElement.style.cssText = 'display:block;width:100%;height:100%';
    container.appendChild(this.renderer.domElement);
    this.scene.background = new Color('#2a1d2e');
    this.scene.add(this.kitchen.object);

    // Seat j is where the j-th player counting from the viewer sits; place 0 is the front.
    const n = (this.n = players.length);
    const me = Math.max(0, players.findIndex((p) => p.id === selfId));
    const colors: string[] = [];
    players.forEach((p, i) => { const s = (i - me + n) % n; this.seatOf.set(p.id, s); colors[s] = p.color; });
    this.table = new RoundTable(colors);
    this.table.cloche.visible = false; // (the win sequence brings it back)
    this.scene.add(this.table.object);

    const lamp = new PointLight('#ffe2b0', 60, 70, 1.1); // (no shade: the camera looks down from above)
    lamp.position.set(0, 10, 2);
    this.scene.add(lamp);

    // the turn ring
    const ringMat = new MeshBasicMaterial({ color: '#ffe27a', transparent: true, opacity: 0.9, side: DoubleSide, depthWrite: false });
    this.ring = new Mesh(new RingGeometry(1.62, 1.95, 40).rotateX(-Math.PI / 2), ringMat);
    this.ring.position.copy(this.ringPos);
    this.scene.add(this.ring);
    this.extras.push(this.ring.geometry, ringMat);

    // the deck (face down, red) and the discard pile (face up) in the middle of the table
    const redMat = new MeshStandardMaterial({ color: '#d4453f', roughness: 0.6 }), creamMat = new MeshStandardMaterial({ color: '#f8f1de', roughness: 0.7 });
    const cardGeometry = new BoxGeometry(1.0, 1, 1.4);
    this.extras.push(redMat, creamMat, cardGeometry);
    this.deckCards = new Mesh(cardGeometry, redMat);
    this.pileCards = new Mesh(cardGeometry, creamMat);
    this.deck.position.set(-1.25, TABLE_TOP, 0);
    this.pile.position.set(1.25, TABLE_TOP, 0);
    this.pile.rotation.y = 0.12;
    this.deck.add(this.deckCards);
    this.pile.add(this.pileCards);
    this.scene.add(this.deck, this.pile);
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.resize();
    this.rafId = requestAnimationFrame(this.frame);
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
        mesh.scale.setScalar(0.62);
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
      if (this.pileTop.item) this.scene.remove(this.pileTop.item.mesh);
      this.pileTop = { id: top, item: null };
      if (top) {
        const mesh = this.factory.make(top);
        mesh.scale.setScalar(0.5);
        mesh.rotation.y = 0.5;
        this.scene.add(mesh);
        const y = TABLE_TOP + this.pileCards.scale.y;
        this.pileTop.item = { mesh, at: first ? -10 : now(), x: 1.25, y, z: 0, from: 2.6 };
      }
    }
    // draws: a card flies from the deck to whoever drew it (the log tells who)
    const newest = next.log.length ? next.log[next.log.length - 1].seq : -1;
    if (!first) {
      for (const e of next.log) {
        if (e.seq > this.seenSeq && e.kind === 'draw' && this.seatOf.has(e.playerId)) {
          const mesh = new Mesh(this.flightGeometry, this.flightMaterial);
          this.scene.add(mesh);
          this.flights.push({ mesh, at: now(), from: new Vector3(-1.25, TABLE_TOP + 0.9, 0), to: this.bowlPoint(e.playerId, 0.4) });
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

  /** Where item `i` of a player's bowl sits (a ring of four round the middle, then one on top). */
  private slot(id: string, i: number) {
    const c = this.bowlPoint(id);
    if (i < 4) { const a = (i / 4) * Math.PI * 2 + 0.6; return { x: c.x + Math.cos(a) * 0.3, y: BOWL_Y + 0.02, z: c.z + Math.sin(a) * 0.3 }; }
    return { x: c.x, y: BOWL_Y + 0.38, z: c.z };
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
    const dist = Math.max(7.6 / tanH, (portrait ? 7.4 : 6.6) / tanV);
    const elev = MathUtils.degToRad(portrait ? 60 : 50);
    this.camera.position.set(0, TABLE_TOP + Math.sin(elev) * dist, Math.cos(elev) * dist);
    this.lookBase.set(0, TABLE_TOP, portrait ? dist * 0.1 : dist * 0.08);
  }

  private frame = () => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.frame);
    const t = now();
    // the camera glides a little toward whoever is acting
    const active = this.state?.activeId;
    const target = this.lookBase.clone();
    if (active && this.seatOf.has(active)) { const s = seat(this.seatOf.get(active)!, this.n); target.x += s.x * 0.12; target.z += s.z * 0.06; }
    this.look.lerp(target, 0.04);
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
    for (const b of this.bowls.values()) b.items.forEach(drop);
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
    this.table.dispose();
    this.kitchen.dispose();
    this.factory.dispose();
    for (const d of this.extras) d.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
