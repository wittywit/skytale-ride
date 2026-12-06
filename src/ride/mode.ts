/** Ride modes. Room code KTM3 is reserved: everyone in it rides the KTM 390 Adventure. */
import * as THREE from 'three';
import { buildRider } from './rider';
import { buildKtmRider } from './ktm';
import type { Rider } from './rider';
import type { Look } from '../net/look';

export const KTM_ROOM = 'KTM3';
export const KTM_SEED = 7;
export const cleanRoom = (s: string): string => s.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
export const KTM = cleanRoom(new URLSearchParams(location.search).get('room') ?? '') === KTM_ROOM;

export function makeRider(mat: THREE.Material, look?: Look): Rider {
  return KTM ? buildKtmRider(mat, look) : buildRider(mat, look);
}
