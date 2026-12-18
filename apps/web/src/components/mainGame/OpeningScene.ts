import {
  CatmullRomCurve3, Color, ConeGeometry, CylinderGeometry, DoubleSide, MathUtils, Mesh, MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera, PointLight, RingGeometry, Scene, SphereGeometry,
  Sprite, Vector3, WebGLRenderer,
} from 'three';
import { OPENING_FLY_SECONDS, OPENING_ORDER_SECONDS } from '@fgn/shared';
import { createNameTag, disposeNameTag } from '../labelTexture';
import { KitchenRoom } from '../kitchen/KitchenRoom';
import { RoundTable, TABLE_TOP, seat } from '../kitchen/RoundTable';

/**
 * THE OPENING SEQUENCE of the main game, in 3D (GAME_RULES-style notes in docs/reference/main-game.md): the camera flies through the kitchen to the round table, circles it while each place is
 * named in turn order, and settles behind the viewer's own place, where their bowl glows. It draws and decides nothing: where it is in the sequence comes from `elapsed()` (seconds since the
 * opening began, on the SERVER's clock, so every phone shows the same moment; negative before it begins, when it holds the first picture). The screen puts the words over it.
 */
export interface OpeningPlayer { id: string; name: string; color: string }

const ease = (k: number) => k * k * (3 - 2 * k);
const clamp01 = (k: number) => Math.min(1, Math.max(0, k));
const backOut = (k: number) => { const c = 1.9; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); }; // (overshoots a little, then settles)
const ORBIT = { r0: 15.5, h0: 9.6, r1: 13.5, h1: 8.2 };
const CENTER = new Vector3(0, TABLE_TOP + 0.3, 0);

export class OpeningScene {
  /** Seconds since the opening began on the server's clock (set by the screen). */
  elapsed: () => number = () => 0;
  private renderer: WebGLRenderer;
  private scene = new Scene();
  private camera = new PerspectiveCamera(52, 1, 0.1, 300);
  private kitchen = new KitchenRoom();
  private table: RoundTable;
  private tags: Sprite[] = [];
  private ring: Mesh;
  private extras: { dispose(): void }[] = [];
  private resizeObserver: ResizeObserver;
  private rafId = 0;
  private disposed = false;
  private mine: number;
  private flyPos: CatmullRomCurve3;
  private flyLook: CatmullRomCurve3;
  private orbitStart: number; // the angle the circling starts from: a quarter turn short of the viewer's own place
  private zoom = 1; // pulls the camera back on narrow (portrait) screens

  constructor(private container: HTMLElement, private players: OpeningPlayer[], selfId: string | null) {
    this.renderer = new WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.domElement.style.cssText = 'display:block;width:100%;height:100%';
    container.appendChild(this.renderer.domElement);
    this.scene.background = new Color('#2a1d2e');
    this.scene.add(this.kitchen.object);

    const n = players.length;
    this.mine = Math.max(0, players.findIndex((p) => p.id === selfId));
    this.table = new RoundTable(players.map((p) => p.color));
    this.scene.add(this.table.object);

    // the pendant lamp over the table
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

    // a name tag over each place (shown in turn order) and a glowing ring under the viewer's own bowl
    players.forEach((p, i) => {
      const tag = createNameTag(`${i + 1}. ${p.name}`, p.color);
      const s = seat(i, n);
      tag.position.set(s.x, TABLE_TOP + 2.7, s.z);
      tag.scale.set(0.001, 0.001, 1);
      this.scene.add(tag);
      this.tags.push(tag);
    });
    const me = seat(this.mine, n);
    const ringMat = new MeshBasicMaterial({ color: players[this.mine]?.color ?? '#ffffff', transparent: true, opacity: 0, side: DoubleSide, depthWrite: false });
    this.ring = new Mesh(new RingGeometry(0.95, 1.25, 32).rotateX(-Math.PI / 2), ringMat);
    this.ring.position.set(me.x, TABLE_TOP + 0.2, me.z);
    this.scene.add(this.ring);
    this.extras.push(this.ring.geometry, ringMat);

    // the camera's route: a fly-through of the kitchen that ends where the circling starts, and the circling ends behind the viewer's place
    this.orbitStart = me.angle - 1.6;
    const orbitPos = this.orbitPos(this.orbitStart, ORBIT.r0 * Math.min(1.3, 1 + (this.zoom - 1) * 0.8), ORBIT.h0);
    this.flyPos = new CatmullRomCurve3([new Vector3(-18, 9.5, 19), new Vector3(-6, 8.5, 15), new Vector3(8, 8, 16), orbitPos], false, 'catmullrom', 0.5); // (all inside the room: the cabinets start at 24)
    this.flyLook = new CatmullRomCurve3([new Vector3(-12, 6, -24), new Vector3(-6, 5.5, -10), new Vector3(0, 4.5, 0), CENTER.clone()], false, 'catmullrom', 0.5);

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.resize();
    this.rafId = requestAnimationFrame(this.frame);
  }

  private orbitPos(angle: number, r: number, h: number) { return new Vector3(Math.cos(angle) * r, h, Math.sin(angle) * r); }

  private resize() {
    const w = Math.max(1, this.container.clientWidth), h = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.zoom = w / h < 1 ? 1 + (1 - w / h) * 0.9 : 1; // (a narrow screen: further back, so the whole table is in the picture)
    this.camera.fov = w / h < 1 ? Math.min(75, 52 + (1 - w / h) * 22) : 52;
    this.camera.updateProjectionMatrix();
  }

  private placeCamera(t: number) {
    const fly = OPENING_FLY_SECONDS, order = OPENING_ORDER_SECONDS;
    const pos = new Vector3(), look = new Vector3();
    if (t < fly) {
      const u = ease(clamp01(t / fly));
      this.flyPos.getPoint(u, pos);
      this.flyLook.getPoint(u, look);
    } else {
      const u = ease(clamp01((t - fly) / order)); // (the circling, then the settled view)
      const mine = seat(this.mine, this.players.length).angle;
      const back = Math.min(1.3, 1 + (this.zoom - 1) * 0.8); // (a narrow screen: a little further back, but never into the cabinets)
      pos.copy(this.orbitPos(MathUtils.lerp(this.orbitStart, mine, u), MathUtils.lerp(ORBIT.r0, ORBIT.r1, u) * back, MathUtils.lerp(ORBIT.h0, ORBIT.h1, u) * (0.9 + 0.1 * back)));
      if (t > fly + order) pos.y += Math.sin((t - fly - order) * 0.9) * 0.08; // (a slow breathing while it waits)
      look.set(0, CENTER.y - 2.6 * u, 0); // (the view tilts a little so the table sits in the upper part of the screen, above the recipe card)
    }
    this.camera.position.copy(pos);
    this.camera.lookAt(look);
  }

  private frame = () => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.frame);
    const t = this.elapsed();
    this.placeCamera(t);
    const n = this.players.length, fly = OPENING_FLY_SECONDS, order = OPENING_ORDER_SECONDS;
    // each place is named in turn order, one after the other, with a little pop
    this.tags.forEach((tag, i) => {
      const at = fly + 0.3 + (i * order * 0.7) / Math.max(1, n);
      const k = clamp01((t - at) / 0.55);
      const grow = k === 0 ? 0.001 : backOut(k);
      const small = n > 5 ? 0.72 : 1; // (a full table has many names: smaller ones, so they do not run into each other)
      tag.scale.set(5.4 * grow * small, 1.35 * grow * small, 1);
      const bowl = this.table.settings[i].bowl;
      bowl.scale.setScalar(1 + (k > 0 && k < 1 ? 0.35 * Math.sin(Math.PI * k) : 0));
    });
    // the viewer's own bowl glows once the recipe step is near
    const ringK = clamp01((t - (fly + order - 0.6)) / 0.6);
    (this.ring.material as MeshBasicMaterial).opacity = ringK * (0.55 + 0.35 * Math.sin(t * 3.2));
    this.ring.scale.setScalar(1 + 0.08 * Math.sin(t * 3.2));
    this.renderer.render(this.scene, this.camera);
  };

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    this.resizeObserver.disconnect();
    for (const tag of this.tags) disposeNameTag(tag);
    this.table.dispose();
    this.kitchen.dispose();
    for (const d of this.extras) d.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
