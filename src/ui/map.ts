/** Small north-up map: road, lakes, places and the rider. */
import { LAKES, SLOTS, allBridges, allIslands, road } from '../world/ground';
import type { LandmarkId } from '../types';

const SPAN = 138; // world units from centre to map edge

export interface Mate { x: number; z: number; heading: number; name: string }

export function buildMap(canvas: HTMLCanvasElement) {
  const SIZE = 320;
  canvas.width = canvas.height = SIZE;
  const g = canvas.getContext('2d')!;
  const bg = document.createElement('canvas');
  bg.width = bg.height = SIZE;
  const b = bg.getContext('2d')!;
  const px = (x: number) => SIZE / 2 + (x / SPAN) * (SIZE / 2);
  b.fillStyle = '#dfe8c8';
  b.fillRect(0, 0, SIZE, SIZE);
  b.fillStyle = '#8cc4c8';
  for (const l of LAKES) {
    b.beginPath();
    b.arc(px(l.x), px(l.z), (l.r / SPAN) * (SIZE / 2), 0, Math.PI * 2);
    b.fill();
  }
  b.beginPath();
  road.forEach((p, i) => (i ? b.lineTo(px(p.x), px(p.z)) : b.moveTo(px(p.x), px(p.z))));
  b.closePath();
  b.lineJoin = 'round';
  b.strokeStyle = '#b89862';
  b.lineWidth = 9;
  b.stroke();
  b.strokeStyle = '#fbf3df';
  b.lineWidth = 4;
  b.stroke();

  function arrow(ax: number, ay: number, heading: number, fill: string): void {
    g.save();
    g.translate(ax, ay);
    g.rotate(Math.PI - heading);
    g.beginPath();
    g.moveTo(0, -17); g.lineTo(12, 13); g.lineTo(0, 7); g.lineTo(-12, 13);
    g.closePath();
    g.fillStyle = fill;
    g.strokeStyle = '#ffffff';
    g.lineWidth = 4;
    g.stroke();
    g.fill();
    g.restore();
  }
  function mates(at: (v: number, w: number) => [number, number], list: readonly Mate[]): void {
    for (const o of list) {
      let [ax, ay] = at(o.x, o.z);
      ax = Math.min(SIZE - 16, Math.max(16, ax)); ay = Math.min(SIZE - 16, Math.max(16, ay));
      arrow(ax, ay, o.heading, '#3b64a8');
      g.font = "700 22px Poppins, 'Helvetica Neue', Helvetica, sans-serif";
      g.textAlign = 'center';
      g.lineWidth = 5; g.strokeStyle = '#ffffff'; g.fillStyle = '#243b39';
      const ty = ay > 40 ? ay - 24 : ay + 38;
      g.strokeText(o.name, ax, ty); g.fillText(o.name, ax, ty);
    }
  }

  return {
    draw(x: number, z: number, heading: number, found: Set<LandmarkId>, others: readonly Mate[] = []) {
      const off = Math.hypot(x, z) > SPAN * 0.95;
      if (off) {
        // away from the valley: a local view centred on the rider, islands and bridges only
        const S = 1.6; // pixels per world unit
        g.fillStyle = '#bfe0e6';
        g.fillRect(0, 0, SIZE, SIZE);
        const lx = (wx: number) => SIZE / 2 + (wx - x) * S;
        const lz = (wz: number) => SIZE / 2 + (wz - z) * S;
        g.fillStyle = '#dfe8c8';
        g.strokeStyle = '#b89862';
        g.lineWidth = 3;
        for (const i of allIslands()) {
          if (i.index === 0) continue;
          g.beginPath();
          g.arc(lx(i.ox), lz(i.oz), i.radius * S, 0, Math.PI * 2);
          g.fill();
        }
        g.lineWidth = 5;
        g.strokeStyle = '#8a6a44';
        for (const b of allBridges()) {
          g.beginPath();
          g.moveTo(lx(b.x0), lz(b.z0));
          g.lineTo(lx(b.x1), lz(b.z1));
          g.stroke();
        }
        mates((wx, wz) => [lx(wx), lz(wz)], others);
        arrow(SIZE / 2, SIZE / 2, heading, '#c9472f');
        return;
      }
      g.drawImage(bg, 0, 0);
      for (const [id, s] of Object.entries(SLOTS) as [LandmarkId, { x: number; z: number }][]) {
        if (id === 'keeper') continue;
        g.beginPath();
        g.arc(px(s.x), px(s.z), 10, 0, Math.PI * 2);
        g.fillStyle = found.has(id) ? '#2f7f7a' : '#ffffff';
        g.fill();
        g.lineWidth = 4;
        g.strokeStyle = '#2f7f7a';
        g.stroke();
      }
      mates((wx, wz) => [px(wx), px(wz)], others);
      arrow(px(x), px(z), heading, '#c9472f');
    },
  };
}
