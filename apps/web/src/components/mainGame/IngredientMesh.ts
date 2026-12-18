import { BoxGeometry, BufferGeometry, ConeGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial, SphereGeometry } from 'three';
import type { IngredientId } from '@fgn/shared';

/**
 * The 3D ingredients of the main game (the bowls and the discard pile): each is a few low-poly primitives in flat colors, about one unit across, standing on y = 0. One factory per scene shares
 * its geometries and materials between every piece it makes; `dispose()` frees them (the pieces themselves hold nothing else).
 */
type Part = { g: () => BufferGeometry; key: string; color: string; pos?: [number, number, number]; scale?: [number, number, number]; rot?: [number, number, number] };

const sphere = (r = 0.5): Pick<Part, 'g' | 'key'> => ({ g: () => new SphereGeometry(r, 10, 8), key: `s${r}` });
const box = (x: number, y: number, z: number): Pick<Part, 'g' | 'key'> => ({ g: () => new BoxGeometry(x, y, z), key: `b${x},${y},${z}` });
const cone = (r: number, h: number): Pick<Part, 'g' | 'key'> => ({ g: () => new ConeGeometry(r, h, 8), key: `c${r},${h}` });
const cyl = (r: number, h: number, seg = 10): Pick<Part, 'g' | 'key'> => ({ g: () => new CylinderGeometry(r, r, h, seg), key: `y${r},${h},${seg}` });

const GREEN = '#4c9a3f';
const SHAPES: Record<IngredientId, Part[]> = {
  flour: [{ ...box(0.72, 0.95, 0.46), color: '#f4e6c8', pos: [0, 0.48, 0] }, { ...box(0.4, 0.3, 0.48), color: '#e86a5e', pos: [0, 0.5, 0] }],
  egg: [{ ...sphere(0.5), color: '#fbf3e2', pos: [0, 0.52, 0], scale: [0.78, 1, 0.78] }],
  butter: [{ ...box(0.95, 0.42, 0.55), color: '#ffe27a', pos: [0, 0.21, 0] }, { ...box(0.95, 0.05, 0.57), color: '#fff3b0', pos: [0, 0.44, 0] }],
  sugar: [{ ...box(0.5, 0.5, 0.5), color: '#ffffff', pos: [-0.25, 0.25, 0.08], rot: [0, 0.3, 0] }, { ...box(0.48, 0.48, 0.48), color: '#eef4fb', pos: [0.28, 0.24, -0.1], rot: [0, -0.4, 0] }, { ...box(0.4, 0.4, 0.4), color: '#ffffff', pos: [0.02, 0.68, 0], rot: [0, 0.8, 0] }],
  milk: [{ ...box(0.55, 0.8, 0.55), color: '#ffffff', pos: [0, 0.4, 0] }, { ...cone(0.4, 0.3), color: '#6b9bd6', pos: [0, 0.95, 0], rot: [0, Math.PI / 4, 0] }, { ...box(0.57, 0.2, 0.57), color: '#6b9bd6', pos: [0, 0.4, 0] }],
  tomato: [{ ...sphere(0.5), color: '#e04a3a', pos: [0, 0.45, 0], scale: [1, 0.88, 1] }, { ...sphere(0.2), color: GREEN, pos: [0, 0.88, 0], scale: [1.3, 0.4, 1.3] }],
  cheese: [{ ...cyl(0.62, 0.42, 3), color: '#ffd54a', pos: [0, 0.21, 0], rot: [0, 0.5, 0] }, { ...sphere(0.09), color: '#f2b92a', pos: [0.1, 0.43, 0.05] }],
  basil: [{ ...sphere(0.4), color: '#58b34a', pos: [-0.2, 0.2, 0], scale: [1, 0.35, 0.7], rot: [0, 0.4, 0] }, { ...sphere(0.4), color: '#6ac75b', pos: [0.2, 0.3, 0.05], scale: [1, 0.35, 0.7], rot: [0, -0.6, 0.2] }, { ...sphere(0.35), color: '#4aa23e', pos: [0, 0.45, -0.1], scale: [1, 0.35, 0.7], rot: [0, 1.2, 0] }],
  onion: [{ ...sphere(0.5), color: '#e9c6ee', pos: [0, 0.45, 0] }, { ...cone(0.14, 0.4), color: '#9fc46a', pos: [0, 1.0, 0] }],
  garlic: [{ ...sphere(0.46), color: '#f7f1e1', pos: [0, 0.42, 0], scale: [1, 0.9, 1] }, { ...cone(0.1, 0.38), color: '#e0d6b8', pos: [0, 0.95, 0] }],
  potato: [{ ...sphere(0.5), color: '#c39257', pos: [0, 0.34, 0], scale: [1.15, 0.7, 0.8], rot: [0, 0.5, 0] }],
  carrot: [{ ...cone(0.24, 1.1), color: '#f08a2c', pos: [0, 0.26, 0], rot: [0, 0, Math.PI / 2 + 0.2] }, { ...sphere(0.18), color: GREEN, pos: [-0.62, 0.38, 0], scale: [1, 0.6, 1] }],
  chicken: [{ ...sphere(0.5), color: '#c9783a', pos: [-0.1, 0.4, 0], scale: [1, 0.85, 0.85] }, { ...cyl(0.07, 0.6, 6), color: '#f3ead6', pos: [0.5, 0.32, 0], rot: [0, 0, Math.PI / 2 - 0.4] }, { ...sphere(0.11), color: '#f3ead6', pos: [0.78, 0.18, 0.06] }],
  rice: [{ ...sphere(0.6), color: '#ffffff', pos: [0, 0.05, 0], scale: [1, 0.6, 1] }, { ...sphere(0.08), color: '#e5ecf5', pos: [0.2, 0.36, 0.1] }, { ...sphere(0.08), color: '#e5ecf5', pos: [-0.15, 0.34, -0.1] }],
  chili: [{ ...cone(0.17, 1.0), color: '#d8352a', pos: [0.05, 0.25, 0], rot: [0, 0, Math.PI / 2 + 0.5] }, { ...sphere(0.13), color: GREEN, pos: [-0.45, 0.5, 0] }],
  lemon: [{ ...sphere(0.5), color: '#ffe14a', pos: [0, 0.42, 0], scale: [1.15, 0.85, 0.85] }, { ...sphere(0.1), color: '#e8c52e', pos: [0.58, 0.42, 0] }],
};

export class IngredientFactory {
  private geometries = new Map<string, BufferGeometry>();
  private materials = new Map<string, MeshStandardMaterial>();

  /** A fresh piece of `id` (add it to a scene; it needs no cleanup of its own). */
  make(id: IngredientId): Group {
    const group = new Group();
    for (const part of SHAPES[id]) {
      let geometry = this.geometries.get(part.key);
      if (!geometry) { geometry = part.g(); this.geometries.set(part.key, geometry); }
      let material = this.materials.get(part.color);
      if (!material) { material = new MeshStandardMaterial({ color: part.color, roughness: 0.65, flatShading: true }); this.materials.set(part.color, material); }
      const mesh = new Mesh(geometry, material);
      if (part.pos) mesh.position.set(...part.pos);
      if (part.scale) mesh.scale.set(...part.scale);
      if (part.rot) mesh.rotation.set(...part.rot);
      group.add(mesh);
    }
    return group;
  }

  dispose() {
    for (const g of this.geometries.values()) g.dispose();
    for (const m of this.materials.values()) m.dispose();
    this.geometries.clear();
    this.materials.clear();
  }
}
