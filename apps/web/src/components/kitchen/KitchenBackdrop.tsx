import { useEffect, useRef, useSyncExternalStore } from 'react';
import { AmbientLight, Color, ConeGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera, PointLight, Scene, SphereGeometry, Vector3, WebGLRenderer } from 'three';
import type { IngredientId } from '@fgn/shared';
import { IngredientFactory } from '../mainGame/IngredientMesh';
import { KitchenRoom } from './KitchenRoom';
import { RoundTable, TABLE_TOP } from './RoundTable';

/**
 * The background of every menu screen: the kitchen and the round table, seen from a camera that circles it very slowly. It is only decoration: a canvas behind the page (a tint over it keeps the text readable, see
 * `.kitchen-backdrop` in styles.css). It stops drawing while a game screen is up (those have their own 3D scene: see `useHideBackdrop`), while the tab is hidden, and when the player asks for less motion (it then stays still).
 */
const SECONDS_PER_TURN = 150; // one full circle of the table
const FRAME_MS = 1000 / 30;    // drawn at 30 frames a second: it is a backdrop, and phones should stay cool
const SEATS = ['#e8742a', '#2f80e8', '#3fae6a', '#e0508a'];
const FOODS: IngredientId[] = ['tomato', 'lemon', 'onion', 'carrot', 'garlic', 'potato', 'chili', 'egg', 'basil', 'cheese', 'tomato', 'lemon', 'carrot'];

class BackdropScene {
  private renderer = new WebGLRenderer({ antialias: false, alpha: false });
  private scene = new Scene();
  private camera = new PerspectiveCamera(50, 1, 0.1, 400);
  private kitchen = new KitchenRoom();
  private table = new RoundTable(SEATS);
  private factory = new IngredientFactory();
  private lampParts: { dispose(): void }[] = [];
  private raf = 0;
  private last = 0;
  private t = 0;
  private disposed = false;
  private look = new Vector3(0, TABLE_TOP + 0.6, 0);
  private still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  private ro: ResizeObserver;

  constructor(private container: HTMLElement) {
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    this.renderer.domElement.style.cssText = 'display:block;width:100%;height:100%';
    container.appendChild(this.renderer.domElement);
    this.scene.background = new Color('#2a1018');
    this.scene.add(this.kitchen.object, this.table.object);
    FOODS.forEach((id, i) => {
      const ring = i < 7 ? 0.42 : i < 12 ? 0.2 : 0, a = i * 2.4;
      const piece = this.factory.make(id);
      piece.scale.setScalar(0.5);
      piece.position.set(Math.cos(a) * ring, TABLE_TOP + (i < 7 ? 0 : i < 12 ? 0.2 : 0.4) + 0.1085 + 0.44 * ring + 0.03, Math.sin(a) * ring);
      piece.rotation.set(0, a * 1.7, (i % 3 - 1) * 0.12);
      this.table.centerpiece.add(piece);
    });
    // the pendant lamp over the table, as in the game
    const shadeMat = new MeshStandardMaterial({ color: '#d4453f', roughness: 0.5, side: DoubleSide }), cordMat = new MeshStandardMaterial({ color: '#222' }), bulbMat = new MeshBasicMaterial({ color: '#fff1c4' });
    const shade = new Mesh(new ConeGeometry(2.4, 1.7, 24, 1, true), shadeMat); shade.position.y = 10.4;
    const cord = new Mesh(new CylinderGeometry(0.05, 0.05, 2.6, 6), cordMat); cord.position.y = 11.3;
    const bulb = new Mesh(new SphereGeometry(0.4, 12, 8), bulbMat); bulb.position.y = 9.8;
    const lamp = new PointLight('#ffe2b0', 45, 46, 1.2); lamp.position.y = 9.4;
    const g = new Group(); g.add(shade, cord, bulb, lamp);
    this.scene.add(g, new AmbientLight('#ffffff', 0.5));
    this.lampParts.push(shade.geometry, cord.geometry, bulb.geometry, shadeMat, cordMat, bulbMat);
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(container);
    this.resize();
    this.place();
    this.renderer.render(this.scene, this.camera);
    this.raf = requestAnimationFrame(this.frame);
  }

  private resize() {
    const w = Math.max(1, this.container.clientWidth), h = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.fov = w / h < 1 ? 62 : 48; // (wider on a tall phone screen, so the table still fits)
    this.camera.updateProjectionMatrix();
  }

  private place() {
    const a = (this.t / SECONDS_PER_TURN) * Math.PI * 2, r = 15, h = 8.6 + Math.sin(a * 2) * 0.5;
    this.camera.position.set(Math.cos(a) * r, h, Math.sin(a) * r);
    this.camera.lookAt(this.look);
  }

  private frame = (ms: number) => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.frame);
    if (document.hidden || ms - this.last < FRAME_MS) return;
    if (this.last && !this.still) this.t += Math.min(0.1, (ms - this.last) / 1000);
    this.last = ms;
    if (this.still && this.t > 0) return;
    this.place();
    this.renderer.render(this.scene, this.camera);
  };

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.table.dispose();
    this.kitchen.dispose();
    this.factory.dispose();
    for (const d of this.lampParts) d.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}

// Which screens ask for the backdrop to go away (a game screen with its own 3D scene).
let hiders = 0;
const listeners = new Set<() => void>();
const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
/** Call from a screen that draws its own full-screen scene: the backdrop is taken down while it is mounted with `hide` true. */
export function useHideBackdrop(hide: boolean) {
  useEffect(() => {
    if (!hide) return;
    hiders++; listeners.forEach((f) => f());
    return () => { hiders--; listeners.forEach((f) => f()); };
  }, [hide]);
}

export function KitchenBackdrop() {
  const hidden = useSyncExternalStore(subscribe, () => hiders > 0);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (hidden || !ref.current) return;
    let scene: BackdropScene | null = null;
    try { scene = new BackdropScene(ref.current); } catch { /* no WebGL: the page keeps its plain gradient */ }
    return () => scene?.dispose();
  }, [hidden]);
  useEffect(() => { // (the menu screens style their text for the backdrop only while it is up)
    document.body.classList.toggle('has-backdrop', !hidden);
    return () => document.body.classList.remove('has-backdrop');
  }, [hidden]);
  return hidden ? null : <div className="kitchen-backdrop" ref={ref} aria-hidden="true" />;
}
