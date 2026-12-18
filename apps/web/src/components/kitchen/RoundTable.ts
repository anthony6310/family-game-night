import {
  BufferGeometry, CylinderGeometry, Group, LatheGeometry, Mesh, MeshStandardMaterial, SphereGeometry, Vector2,
} from 'three';

/**
 * THE ROUND TABLE of the main game (the opening sequence now, the table scene later): a chrome-footed diner table in the colors of the Roach Rumble kitchen, with one PLACE SETTING for each
 * player (a mat in the player's color, a plate, a bowl: the bowl is where their played ingredients will go) seated evenly round it, and a silver cloche in the middle (the dish is revealed under it
 * when someone wins). `seat(i, n)` says where place i of n is; every part is built here from primitives.
 */
export const TABLE_RADIUS = 6.4;
export const TABLE_TOP = 3.5; // the height of the table top (the cabinets' worktops are 3.4)
const SETTING_RADIUS = 4.2; // how far from the middle the place settings sit

export interface Seat { x: number; z: number; angle: number }
/** Where place `i` of `n` is. Place 0 is at the front (towards a camera on the +z side) and the rest follow round clockwise seen from above. */
export function seat(i: number, n: number, radius = SETTING_RADIUS): Seat {
  const angle = Math.PI / 2 + (i / n) * Math.PI * 2;
  return { x: Math.cos(angle) * radius, z: Math.sin(angle) * radius, angle };
}

export interface PlaceSetting { object: Group; bowl: Mesh; plate: Mesh }

export class RoundTable {
  readonly object = new Group();
  readonly settings: PlaceSetting[] = [];
  readonly cloche = new Group();
  private geometries: BufferGeometry[] = [];
  private materials: MeshStandardMaterial[] = [];

  private mat(color: string, extra: { metalness?: number; roughness?: number } = {}) {
    const m = new MeshStandardMaterial({ color, roughness: extra.roughness ?? 0.55, metalness: extra.metalness ?? 0, flatShading: true });
    this.materials.push(m);
    return m;
  }
  private mesh(geometry: BufferGeometry, material: MeshStandardMaterial, x = 0, y = 0, z = 0, parent: Group = this.object) {
    this.geometries.push(geometry);
    const m = new Mesh(geometry, material);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  }

  /** `colors[i]` is the color of place i (the player's own color). */
  constructor(colors: string[]) {
    const cream = this.mat('#f3ead6'), chrome = this.mat('#e4e9ed', { metalness: 0.5, roughness: 0.3 }), red = this.mat('#d4453f');
    // the table: a cream top with a chrome rim and a red band, on a chrome pedestal and a red foot
    this.mesh(new CylinderGeometry(TABLE_RADIUS, TABLE_RADIUS, 0.4, 40), cream, 0, TABLE_TOP - 0.2);
    this.mesh(new CylinderGeometry(TABLE_RADIUS + 0.12, TABLE_RADIUS + 0.12, 0.16, 40), chrome, 0, TABLE_TOP - 0.2);
    this.mesh(new CylinderGeometry(TABLE_RADIUS - 0.05, TABLE_RADIUS - 0.05, 0.22, 40), red, 0, TABLE_TOP - 0.55);
    this.mesh(new CylinderGeometry(0.7, 0.9, TABLE_TOP - 0.6, 16), chrome, 0, (TABLE_TOP - 0.6) / 2);
    this.mesh(new CylinderGeometry(2.6, 2.8, 0.3, 24), red, 0, 0.15);

    // the cloche in the middle: a silver dome on a small plate
    const silver = this.mat('#cfd6de', { metalness: 0.8, roughness: 0.25 });
    this.mesh(new CylinderGeometry(1.5, 1.6, 0.1, 24), cream, 0, TABLE_TOP + 0.05, 0, this.cloche);
    this.mesh(new SphereGeometry(1.25, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), silver, 0, TABLE_TOP + 0.1, 0, this.cloche);
    this.mesh(new SphereGeometry(0.2, 10, 8), chrome, 0, TABLE_TOP + 1.42, 0, this.cloche);
    this.object.add(this.cloche);

    // the place settings
    const n = colors.length;
    const bowlProfile = [[0.001, 0], [0.34, 0.03], [0.56, 0.26], [0.66, 0.5], [0.6, 0.5], [0.52, 0.3], [0.001, 0.07]].map(([r, y]) => new Vector2(r, y));
    for (let i = 0; i < n; i++) {
      const s = seat(i, n);
      const g = new Group();
      g.position.set(s.x, TABLE_TOP, s.z);
      g.rotation.y = -s.angle + Math.PI / 2; // (turned so its mat faces the middle)
      const mat = this.mesh(new CylinderGeometry(1.5, 1.5, 0.05, 24), this.mat(colors[i], { roughness: 0.8 }), 0, 0.03, 0, g);
      void mat;
      const plate = this.mesh(new CylinderGeometry(1.0, 0.85, 0.09, 24), this.mat('#ffffff'), 0, 0.1, 0, g);
      const bowl = this.mesh(new LatheGeometry(bowlProfile, 18), this.mat('#e9eef5'), 0, 0.15, 0, g);
      this.mesh(new CylinderGeometry(0.05, 0.05, 1.1, 6).rotateX(Math.PI / 2), chrome, -1.25, 0.1, 0, g); // a knife and a fork either side of the plate
      this.mesh(new CylinderGeometry(0.05, 0.05, 1.0, 6).rotateX(Math.PI / 2), chrome, 1.25, 0.1, 0, g);
      this.object.add(g);
      this.settings.push({ object: g, bowl, plate });
    }
  }

  dispose() {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
    this.geometries = [];
    this.materials = [];
    this.object.clear();
  }
}
