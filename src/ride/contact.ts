/**
 * Road adhesion: a soft contact shadow glued under the wheels plus dust kicked up behind the rear tyre.
 * Lives in world space, driven from main.ts each frame.
 */
import * as THREE from 'three';
import { clamp } from '../world/util';

function blobTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(0.5, 'rgba(255,255,255,0.55)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export interface Contact {
  update(o: { x: number; y: number; z: number; heading: number; slope: number; speed: number; dt: number; reduced: boolean; grass: boolean; dust: THREE.ColorRepresentation }): void;
  dispose(): void;
}

/** length and width in world units; rear is how far behind the centre the rear tyre touches. */
export function buildContact(scene: THREE.Scene, length: number, width: number, rear: number, tyres?: { front: number; back: number; w: number }): Contact {
  const tex = blobTexture();

  const group = new THREE.Group();
  group.rotation.order = 'YXZ';
  const shadowMat = new THREE.MeshBasicMaterial({ map: tex, color: '#10140f', transparent: true, opacity: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(width, length), shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.renderOrder = 1;
  group.add(shadow);
  // motorbike: a tight dark patch under each tyre so the rubber reads as touching the ground
  const tyreMat = new THREE.MeshBasicMaterial({ map: tex, color: '#0b0d09', transparent: true, opacity: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  const tyreGeo = new THREE.PlaneGeometry(tyres ? tyres.w : 0, tyres ? tyres.w * 2.6 : 0);
  if (tyres) {
    for (const zz of [tyres.front, -tyres.back]) {
      const t = new THREE.Mesh(tyreGeo, tyreMat);
      t.rotation.x = -Math.PI / 2;
      t.position.set(0, 0.004, zz);
      t.renderOrder = 2;
      group.add(t);
    }
  }
  scene.add(group);

  const N = 72;
  const dustMat = new THREE.SpriteMaterial({ map: tex, color: '#cdb98f', transparent: true, opacity: 0, depthWrite: false });
  const puffs = Array.from({ length: N }, () => {
    const s = new THREE.Sprite(dustMat.clone());
    s.visible = false;
    scene.add(s);
    return { s, age: 1, life: 1, vx: 0, vy: 0, vz: 0, size: 0.2 };
  });
  let next = 0, acc = 0, g = 0;

  return {
    update({ x, y, z, heading, slope, speed, dt, reduced, grass, dust }) {
      // on grass the oval fades almost away: the field shadow looked like a dark patch
      g += ((grass ? 1 : 0) - g) * (1 - Math.exp(-dt * 6));
      group.position.set(x, y + 0.012, z);
      group.rotation.y = heading;
      group.rotation.x = -Math.atan(slope);
      // tighter and darker when moving, a touch softer when stopped
      shadowMat.opacity = (0.72 + clamp(speed / 6, 0, 1) * 0.12) * (1 - 0.8 * g) * (tyres ? 0.5 : 1);
      tyreMat.opacity = 0.9 * (1 - 0.55 * g);

      const sin = Math.sin(heading), cos = Math.cos(heading);
      if (speed > 1.2) {
        acc += dt * (8 + speed * 3) * (reduced ? 0.4 : 1);
        while (acc >= 1) {
          acc -= 1;
          const p = puffs[next++ % N];
          const side = (Math.random() - 0.5) * width * 0.6;
          p.s.position.set(x - sin * rear + cos * side, y + 0.1, z - cos * rear - sin * side);
          p.age = 0;
          p.life = 0.9 + Math.random() * 0.6;
          p.size = 0.3 + Math.random() * 0.2;
          p.vx = -sin * speed * 0.18 + (Math.random() - 0.5) * 0.25;
          p.vz = -cos * speed * 0.18 + (Math.random() - 0.5) * 0.25;
          p.vy = 0.12 + Math.random() * 0.14;
          p.s.visible = true;
          (p.s.material as THREE.SpriteMaterial).color.set(dust);
        }
      }
      for (const p of puffs) {
        if (p.age >= p.life) { p.s.visible = false; continue; }
        p.age += dt;
        const k = clamp(p.age / p.life, 0, 1);
        p.s.position.x += p.vx * dt;
        p.s.position.y += p.vy * dt;
        p.s.position.z += p.vz * dt;
        p.vy *= 0.97;
        p.s.scale.setScalar(p.size * (1 + k * 3.2));
        (p.s.material as THREE.SpriteMaterial).opacity = 0.7 * (1 - k) * Math.min(1, k * 8) * clamp(speed / 3, 0.5, 1);
      }
    },
    dispose() {
      scene.remove(group);
      shadow.geometry.dispose(); shadowMat.dispose(); tyreGeo.dispose(); tyreMat.dispose();
      for (const p of puffs) { scene.remove(p.s); (p.s.material as THREE.Material).dispose(); }
      dustMat.dispose(); tex.dispose();
    },
  };
}
