/** Small north-up map: road, lakes, places and the rider. */
import { LAKES, SLOTS, road } from '../world/terrain';
import type { LandmarkId } from '../types';

const SPAN = 138; // world units from centre to map edge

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

  return {
    draw(x: number, z: number, heading: number, found: Set<LandmarkId>) {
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
      g.save();
      g.translate(px(x), px(z));
      g.rotate(Math.PI - heading);
      g.beginPath();
      g.moveTo(0, -17);
      g.lineTo(12, 13);
      g.lineTo(0, 7);
      g.lineTo(-12, 13);
      g.closePath();
      g.fillStyle = '#c9472f';
      g.strokeStyle = '#ffffff';
      g.lineWidth = 4;
      g.stroke();
      g.fill();
      g.restore();
    },
  };
}
