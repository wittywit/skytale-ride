/** Round obstacles in a coarse spatial hash. */
export interface Circle { x: number; z: number; r: number }

const CELL = 6;
const cells = new Map<number, Circle[]>();
const key = (cx: number, cz: number) => (cx + 512) * 1024 + (cz + 512);

export function addCircle(x: number, z: number, r: number): void {
  const k = key(Math.floor(x / CELL), Math.floor(z / CELL));
  let list = cells.get(k);
  if (!list) cells.set(k, (list = []));
  list.push({ x, z, r });
}

export function eachNear(x: number, z: number, fn: (c: Circle) => void): void {
  const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
  for (let ax = -1; ax <= 1; ax++) for (let az = -1; az <= 1; az++) cells.get(key(cx + ax, cz + az))?.forEach(fn);
}
