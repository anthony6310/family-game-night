import { BoxGeometry, BufferGeometry, CylinderGeometry, Group, LatheGeometry, Mesh, MeshStandardMaterial, SphereGeometry, TorusGeometry, Vector2 } from 'three';
import type { RecipeId } from '@fgn/shared';

/**
 * THE FINISHED DISHES of the main game (shown when someone wins): one for each recipe, built from a few colored primitives (a recognizable first pass: layers and colors, not detailed models).
 * `buildDish(id)` returns a group about 1.8 units across standing on y = 0; `dispose()` frees its geometries and materials.
 */
export interface Dish { object: Group; dispose(): void }

const BOWL = [[0.001, 0], [0.5, 0.04], [0.82, 0.38], [0.95, 0.7], [0.88, 0.7], [0.76, 0.42], [0.001, 0.08]].map(([r, y]) => new Vector2(r, y));

export function buildDish(id: RecipeId): Dish {
  const object = new Group();
  const geometries: BufferGeometry[] = [];
  const materials = new Map<string, MeshStandardMaterial>();
  const mat = (color: string, rough = 0.6) => { const key = color + rough; let m = materials.get(key); if (!m) { m = new MeshStandardMaterial({ color, roughness: rough, flatShading: true }); materials.set(key, m); } return m; };
  const add = (g: BufferGeometry, color: string, x = 0, y = 0, z = 0, scale: [number, number, number] = [1, 1, 1], rot: [number, number, number] = [0, 0, 0]) => {
    geometries.push(g);
    const m = new Mesh(g, mat(color));
    m.position.set(x, y, z); m.scale.set(...scale); m.rotation.set(...rot);
    object.add(m);
    return m;
  };
  const cyl = (r: number, h: number, seg = 24) => new CylinderGeometry(r, r, h, seg);
  const ball = (r: number) => new SphereGeometry(r, 10, 8);
  const bowl = (color = '#f4f7fb') => add(new LatheGeometry(BOWL, 20), color);
  /** `n` pieces, each made by `make(i)` (a fixed pattern, so a dish always looks the same). */
  const scatter = (n: number, make: (i: number) => void) => { for (let i = 0; i < n; i++) make(i); };
  const spot = (i: number, n: number, r: number): [number, number] => { const a = i * 2.4 + 0.5, d = r * Math.sqrt((i + 0.5) / n); return [Math.cos(a) * d, Math.sin(a) * d]; };

  switch (id) {
    case 'margherita-pizza': {
      add(cyl(0.95, 0.1), '#e2ad5c', 0, 0.05);
      add(cyl(0.95, 0.04).translate(0, 0, 0), '#c98f3e', 0, 0.1, 0, [1.02, 0.6, 1.02]); // (the crust edge)
      add(cyl(0.78, 0.05), '#d8352a', 0, 0.12);
      scatter(7, (i) => { const [x, z] = spot(i, 7, 0.62); add(ball(0.2), '#fff1c2', x, 0.15, z, [1, 0.28, 1]); });
      scatter(5, (i) => { const [x, z] = spot(i + 3, 8, 0.6); add(ball(0.13), '#3f9a3a', x, 0.2, z, [1.3, 0.25, 0.8], [0, i, 0]); });
      break;
    }
    case 'lemon-cake': {
      add(cyl(0.8, 0.3), '#f6d36b', 0, 0.15);
      add(cyl(0.8, 0.05), '#fffaf0', 0, 0.2, 0, [1.04, 1, 1.04]);
      add(cyl(0.78, 0.2), '#f6d36b', 0, 0.45);
      add(cyl(0.82, 0.08), '#ffffff', 0, 0.6);
      add(new TorusGeometry(0.22, 0.05, 6, 16).rotateX(Math.PI / 2), '#e8bd1e', 0, 0.66);
      add(cyl(0.2, 0.06), '#ffe14a', 0, 0.66);
      add(ball(0.12), '#58b34a', 0.55, 0.65, 0.1, [1.4, 0.3, 0.8]);
      break;
    }
    case 'chicken-soup': {
      bowl();
      add(cyl(0.8, 0.03), '#e9a93f', 0, 0.55);
      scatter(5, (i) => { const [x, z] = spot(i, 5, 0.5); add(cyl(0.1, 0.07, 8), '#f08a2c', x, 0.6, z); });
      add(ball(0.26), '#c9783a', 0.2, 0.66, 0.1, [1.2, 0.8, 1]);
      add(ball(0.2), '#e6c27a', -0.3, 0.64, 0.25, [1, 0.7, 1]);
      add(ball(0.15), '#e9c6ee', -0.2, 0.62, -0.35, [1, 0.6, 1]);
      break;
    }
    case 'fried-rice': {
      bowl();
      add(ball(0.78), '#f4e7a8', 0, 0.45, 0, [1, 0.6, 1]);
      scatter(6, (i) => { const [x, z] = spot(i, 6, 0.5); add(new BoxGeometry(0.14, 0.14, 0.14), '#f08a2c', x, 0.8 - Math.hypot(x, z) * 0.3, z, [1, 1, 1], [0, i, 0]); });
      scatter(5, (i) => { const [x, z] = spot(i + 2, 7, 0.55); add(ball(0.09), '#4aa23e', x, 0.8 - Math.hypot(x, z) * 0.3, z); });
      add(new BoxGeometry(0.3, 0.1, 0.22), '#ffd84a', 0.15, 0.86, 0.15, [1, 1, 1], [0, 0.5, 0]);
      add(cyl(0.05, 0.4, 6), '#d8352a', -0.1, 0.88, 0.0, [1, 1, 1], [0, 0, 1.2]);
      break;
    }
    case 'tomato-soup': {
      bowl();
      add(cyl(0.8, 0.03), '#d94a32', 0, 0.55);
      add(new TorusGeometry(0.28, 0.05, 6, 16).rotateX(Math.PI / 2), '#fff5e6', 0, 0.58);
      add(ball(0.1), '#fff5e6', 0, 0.58, 0, [1, 0.5, 1]);
      add(ball(0.16), '#3f9a3a', 0.28, 0.62, 0.18, [1.4, 0.25, 0.9], [0, 0.6, 0]);
      add(ball(0.12), '#3f9a3a', 0.4, 0.61, 0.0, [1.4, 0.25, 0.9], [0, -0.4, 0]);
      break;
    }
    case 'cheesy-potato-bake': {
      add(new BoxGeometry(1.7, 0.4, 1.3), '#8e5a37', 0, 0.2);
      add(new BoxGeometry(1.5, 0.05, 1.1), '#f2b92a', 0, 0.42);
      scatter(6, (i) => { const [x, z] = spot(i, 6, 0.5); add(ball(0.14), '#c9781c', x * 1.2, 0.45, z * 0.9, [1.3, 0.4, 1]); });
      add(cyl(0.1, 0.08, 8), '#c39257', -0.6, 0.47, 0.4);
      add(ball(0.08), '#d8352a', 0.5, 0.47, 0.3);
      add(ball(0.08), '#d8352a', 0.3, 0.47, -0.4);
      break;
    }
    case 'cheese-omelette': {
      add(ball(0.9), '#ffd84a', 0, 0.12, 0, [1.05, 0.38, 0.62], [0, 0.3, 0]);
      add(new BoxGeometry(1.3, 0.05, 0.12), '#f2a900', 0, 0.38, 0, [1, 1, 1], [0, 0.3, 0]);
      add(ball(0.12), '#f2b92a', 0.5, 0.36, 0.12, [1.4, 0.4, 0.9]);
      add(ball(0.08), '#d8352a', -0.3, 0.42, 0.1);
      add(ball(0.08), '#d8352a', 0.1, 0.44, -0.05);
      add(ball(0.1), '#4aa23e', -0.5, 0.4, -0.05, [1.4, 0.3, 0.8]);
      break;
    }
    case 'spicy-chicken-rice': {
      bowl();
      add(ball(0.78), '#ffffff', 0, 0.45, 0, [1, 0.55, 1]);
      scatter(4, (i) => { const [x, z] = spot(i, 4, 0.45); add(ball(0.2), '#c0602a', x, 0.78, z, [1.1, 0.8, 1], [0, i, 0]); });
      scatter(5, (i) => { const [x, z] = spot(i + 1, 6, 0.55); add(cyl(0.06, 0.12, 8), '#d8352a', x, 0.76 - Math.hypot(x, z) * 0.2, z, [1, 1, 1], [1.2, i, 0]); });
      add(ball(0.07), '#4aa23e', 0.1, 0.9, -0.1);
      break;
    }
  }
  return { object, dispose() { for (const g of geometries) g.dispose(); for (const m of materials.values()) m.dispose(); object.clear(); } };
}
