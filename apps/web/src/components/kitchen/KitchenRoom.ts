import {
  BoxGeometry, CanvasTexture, DirectionalLight, Group, HemisphereLight, Mesh, MeshStandardMaterial, PlaneGeometry, RepeatWrapping, SRGBColorSpace,
} from 'three';
import { WALL_HEIGHT, buildKitchenUnits, type Piece } from '../roach/RoachKitchen';

/**
 * THE KITCHEN of the main game (shared by the opening sequence now and the table scene later): the Retro Diner kitchen of Roach Rumble (its cabinets, sink, cooker and fridge from
 * `roach/RoachKitchen.ts`, built unchanged) in a smaller room, lit brightly and warmly (Roach Rumble's is dark). The units stand round the four walls; the floor and walls are drawn here
 * (the floor and splashback textures are copies of Roach Rumble's, which keeps that game's file untouched). Add `object` to a scene and call `dispose()` when done.
 */
export const KITCHEN_HALF = 24; // the playable floor is 48 by 48 (Roach Rumble's is 80 by 80); the cooker stands at x = -14 on the north wall (COOKER in the shared code)
/** The walls stand this far from the middle: just behind the deepest cabinets. */
const WALL = KITCHEN_HALF + 5;

function floorTexture(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) { g.fillStyle = (x + y) % 2 ? '#dcc9a1' : '#f8f4ea'; g.fillRect(x * 128, y * 128, 128, 128); } // (white and beige, like the diner)
  g.strokeStyle = 'rgba(120,100,70,0.35)'; g.lineWidth = 3;
  g.strokeRect(1.5, 1.5, 253, 253); g.beginPath(); g.moveTo(128, 0); g.lineTo(128, 256); g.moveTo(0, 128); g.lineTo(256, 128); g.stroke();
  const t = new CanvasTexture(c);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
function splashTexture(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.fillStyle = (x + y) % 2 ? '#f6b8c8' : '#fdeaf0'; g.fillRect(x * 64, y * 64, 64, 64); g.strokeStyle = '#e8a0b4'; g.lineWidth = 2; g.strokeRect(x * 64, y * 64, 64, 64); }
  const t = new CanvasTexture(c);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.colorSpace = SRGBColorSpace;
  return t;
}

export class KitchenRoom {
  readonly object = new Group();
  private disposables: { dispose(): void }[] = [];

  constructor() {
    const size = WALL * 2 + 6;
    const floorMap = floorTexture();
    floorMap.repeat.set(size / 4, size / 4);
    const floorMat = new MeshStandardMaterial({ map: floorMap, roughness: 0.6 });
    const floor = new Mesh(new PlaneGeometry(size, size).rotateX(-Math.PI / 2), floorMat);
    this.object.add(floor);
    this.disposables.push(floorMap, floorMat, floor.geometry);

    // Four walls (single-sided panels facing in) with the tiled splashback, the red stripe and the chrome cap above the cupboards: the same dressing as Roach Rumble's walls.
    const wallMat = new MeshStandardMaterial({ color: '#fbf1e2', roughness: 0.9, flatShading: true });
    const splash = splashTexture();
    splash.repeat.set((WALL * 2) / 4, 0.7);
    const tileMat = new MeshStandardMaterial({ map: splash, roughness: 0.5 });
    const redMat = new MeshStandardMaterial({ color: '#d4453f', roughness: 0.6 });
    const chromeMat = new MeshStandardMaterial({ color: '#e4e9ed', roughness: 0.4 });
    this.disposables.push(wallMat, tileMat, redMat, chromeMat, splash);
    const panel = (x: number, z: number, turn: number) => {
      const w = new Mesh(new PlaneGeometry(WALL * 2, WALL_HEIGHT), wallMat); w.position.set(x, WALL_HEIGHT / 2, z); w.rotation.y = turn;
      const t = new Mesh(new BoxGeometry(WALL * 2, 2.85, 0.15), tileMat); t.position.set(x, 5.075, z); t.rotation.y = turn; t.translateZ(0.075);
      const stripe = new Mesh(new BoxGeometry(WALL * 2, 0.8, 0.2), redMat); stripe.position.set(x, 10.8, z); stripe.rotation.y = turn; stripe.translateZ(0.1);
      const cap = new Mesh(new BoxGeometry(WALL * 2, 0.3, 0.45), chromeMat); cap.position.set(x, 11.6, z); cap.rotation.y = turn; cap.translateZ(0.22);
      this.object.add(w, t, stripe, cap);
      this.disposables.push(w.geometry, t.geometry, stripe.geometry, cap.geometry);
    };
    panel(0, -WALL, 0); panel(0, WALL, Math.PI); panel(WALL, 0, -Math.PI / 2); panel(-WALL, 0, Math.PI / 2);
    // A ceiling, so a camera looking up never sees the void.
    const ceiling = new Mesh(new PlaneGeometry(WALL * 2, WALL * 2).rotateX(Math.PI / 2), new MeshStandardMaterial({ color: '#f3e6d0', roughness: 1 }));
    ceiling.position.y = WALL_HEIGHT;
    this.object.add(ceiling);
    this.disposables.push(ceiling.geometry, ceiling.material as MeshStandardMaterial);

    // The cabinets, fridge, sink and cooker of Roach Rumble, round the walls.
    const pieces: Piece[] = buildKitchenUnits(KITCHEN_HALF);
    for (const piece of pieces) {
      this.object.add(piece.object);
      this.disposables.push(...piece.geometries, ...piece.materials);
    }

    // Light: a soft warm sky, and a sun-like key light from the window side.
    const hemi = new HemisphereLight('#fff3e0', '#9a8a74', 1.35);
    const sun = new DirectionalLight('#fff0d6', 1.4);
    sun.position.set(-14, 40, 20);
    this.object.add(hemi, sun);
  }

  dispose() {
    for (const d of this.disposables) d.dispose();
    this.disposables = [];
    this.object.clear();
  }
}
