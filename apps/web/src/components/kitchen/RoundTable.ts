import {
  BufferGeometry, CylinderGeometry, Group, LatheGeometry, Mesh, MeshStandardMaterial, Vector2,
} from 'three';

/**
 * THE ROUND TABLE of the main game (the opening sequence now, the table scene later): a chrome-footed diner table in the colors of the Roach Rumble kitchen, with one PLACE SETTING for each
 * player (a mat in the player's color with a bowl on it: the bowl is where their played ingredients go) seated evenly round it, and a decorative bowl in the middle (`centerpiece`, which the scene fills with ingredients). `seat(i, n)` says where place i of n is; every part is built here from primitives.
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
  /** The decorative bowl of ingredients in the middle of the table (the scene fills it; it does nothing in the game). */
  readonly centerpiece = new Group();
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

    // the centerpiece: a big bowl in the middle (the scene piles ingredients in it)
    const bowlProfile = [[0.001, 0], [0.34, 0.03], [0.56, 0.26], [0.66, 0.5], [0.6, 0.5], [0.52, 0.3], [0.001, 0.07]].map(([r, y]) => new Vector2(r, y));
    const big = this.mesh(new LatheGeometry(bowlProfile, 24), this.mat('#e9eef5'), 0, TABLE_TOP, 0, this.centerpiece);
    big.scale.setScalar(1.55);
    this.object.add(this.centerpiece);

    // the place settings
    const n = colors.length;
    for (let i = 0; i < n; i++) {
      const s = seat(i, n);
      const g = new Group();
      g.position.set(s.x, TABLE_TOP, s.z);
      g.rotation.y = -s.angle + Math.PI / 2; // (turned so its mat faces the middle)
      const mat = this.mesh(new CylinderGeometry(1.5, 1.5, 0.05, 24), this.mat(colors[i], { roughness: 0.8 }), 0, 0.03, 0, g);
      const plate = mat; // (no plate: the bowl stands on the place mat)
      const bowl = this.mesh(new LatheGeometry(bowlProfile, 18), this.mat('#e9eef5'), 0, 0.06, 0, g);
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
