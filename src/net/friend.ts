/** The other rider in the scene: bike and rider mesh, a name tag, and the small picture-in-picture view. */
import * as THREE from 'three';
import { makeRider } from '../ride/mode';
import type { Rider } from '../ride/rider';
import { heightAt } from '../world/ground';
import type { Look } from './look';
import type { RiderState } from './coop';

function tagTexture(name: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 320; c.height = 84;
  const g = c.getContext('2d')!;
  g.fillStyle = 'rgba(251,243,223,0.94)';
  g.beginPath(); g.roundRect(4, 4, 312, 76, 38); g.fill();
  g.font = "700 42px Poppins, 'Helvetica Neue', Helvetica, Arial, sans-serif";
  g.fillStyle = '#243b39'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(name, 160, 44, 288);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildFriend(scene: THREE.Scene, mat: THREE.Material, renderer: THREE.WebGLRenderer, canvas: HTMLCanvasElement) {
  let rider: Rider | null = null;
  let tag: THREE.Sprite | null = null;
  let pose: RiderState | null = null;
  const cam = new THREE.PerspectiveCamera(62, 1.4, 0.08, 420);
  const pip = document.getElementById('pip')!;
  const pipName = document.getElementById('pip-name')!;

  function clear(): void {
    if (rider) {
      scene.remove(rider.root); rider.dispose?.();
      rider.root.traverse((o) => { (o as THREE.Mesh).geometry?.dispose(); });
      rider = null;
    }
    if (tag) { scene.remove(tag); tag.material.map?.dispose(); tag.material.dispose(); tag = null; }
  }

  return {
    get pose() { return pose; },
    show(look: Look): void {
      clear();
      rider = makeRider(mat, look);
      scene.add(rider.root);
      tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: tagTexture(look.name), transparent: true, fog: false, depthWrite: false }));
      tag.scale.set(0.55, 0.144, 1);
      tag.renderOrder = 10;
      scene.add(tag);
      pipName.textContent = look.name;
      pip.hidden = false;
    },
    hide(): void { clear(); pose = null; pip.hidden = true; },
    update(time: number, dt: number, s: RiderState | null, reduced: boolean, night: number): void {
      pose = s;
      if (!rider || !tag) return;
      const vis = !!s; rider.root.visible = vis; tag.visible = vis;
      if (!s) return;
      const y = heightAt(s.x, s.z) + 0.035;
      rider.root.position.set(s.x, y, s.z);
      rider.root.rotation.y = s.heading;
      rider.update(time, dt, { speed: s.speed, steer: s.steer, slope: s.slope, pedalling: s.pedalling, reduced, night });
      tag.position.set(s.x, y + 1.15, s.z);
    },
    /** Draw the friend's close third-person view into the corner frame. */
    renderPip(): void {
      const s = pose;
      if (!s || !rider || pip.hidden) return;
      const r = pip.getBoundingClientRect(), cr = canvas.getBoundingClientRect();
      if (r.width < 20) return;
      const x = r.left - cr.left, y = cr.bottom - r.bottom, w = r.width, h = r.height;
      const fx = Math.sin(s.heading), fz = Math.cos(s.heading), gy = heightAt(s.x, s.z);
      cam.aspect = w / h;
      cam.updateProjectionMatrix();
      cam.position.set(s.x - fx * 2.1, Math.max(gy + 1.05, heightAt(s.x - fx * 2.1, s.z - fz * 2.1) + 0.4), s.z - fz * 2.1);
      cam.lookAt(s.x + fx * 1.4, gy + 0.5, s.z + fz * 1.4);
      renderer.setScissorTest(true);
      renderer.setViewport(x, y, w, h);
      renderer.setScissor(x, y, w, h);
      renderer.render(scene, cam);
      renderer.setScissorTest(false);
      renderer.setViewport(0, 0, cr.width, cr.height);
    },
  };
}
export type Friend3D = ReturnType<typeof buildFriend>;
