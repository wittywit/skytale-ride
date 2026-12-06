import * as THREE from 'three';
import { SEA } from './ground';
import { waterMaterial } from './water';

/** One big water disc at sea level that follows the rider so it never ends. */
export function buildSea(): { mesh: THREE.Mesh; follow(x: number, z: number): void } {
  const geo = new THREE.CircleGeometry(600, 48);
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, waterMaterial(0.96, 0.2));
  mesh.position.y = SEA;
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  return { mesh, follow: (x, z) => mesh.position.set(x, SEA, z) };
}
