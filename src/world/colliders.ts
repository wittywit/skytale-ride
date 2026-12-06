/** Round obstacles in a coarse spatial hash. Circles may carry an owner tag so a whole island can be removed. */
export interface Circle { x: number; z: number; r: number }

const CELL = 6;
const cells = new Map<number, Circle[]>();
const owned = new Map<number, number[]>();
const key = (cx: number, cz: number) => (cx + 4096) * 8192 + (cz + 4096);

export function addCircle(x: number, z: number, r: number, owner = 0): void {
  const k = key(Math.floor(x / CELL), Math.floor(z / CELL));
  let list = cells.get(k);
  if (!list) cells.set(k, (list = []));
  list.push({ x, z, r, owner } as Circle);
  if (owner) {
    let ks = owned.get(owner);
    if (!ks) owned.set(owner, (ks = []));
    ks.push(k);
  }
}

/** Drop every circle added with this owner tag. */
export function removeOwner(owner: number): void {
  const ks = owned.get(owner);
  if (!ks) return;
  for (const k of new Set(ks)) {
    const list = cells.get(k);
    if (!list) continue;
    const keep = list.filter((c) => (c as Circle & { owner?: number }).owner !== owner);
    if (keep.length) cells.set(k, keep); else cells.delete(k);
  }
  owned.delete(owner);
}

export function eachNear(x: number, z: number, fn: (c: Circle) => void): void {
  const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
  for (let ax = -1; ax <= 1; ax++) for (let az = -1; az <= 1; az++) cells.get(key(cx + ax, cz + az))?.forEach(fn);
}
