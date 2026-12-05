import type { LandmarkId } from '../types';
import type { Env } from './env';
import { clamp } from './util';

/** What a tap does, chosen from the weather and the time of day. Pure, so it can be tested. */
export interface Reactions {
  house: 'lamp' | 'chimney' | 'puff';
  windmill: 'spin' | 'wobble';
  well: 'draw' | 'splash' | 'frozen';
  tree: 'apple' | 'leaves' | 'snowfall' | 'fireflies' | 'drips';
  observatory: 'stargaze' | 'shrug' | 'spin';
  keeper: 'wave' | 'yawn' | 'twirl' | 'stamp' | 'fan';
}

type Sky = Pick<Env, 'night' | 'cloud' | 'rain' | 'snow' | 'snowCover' | 'storm' | 'fog' | 'cold' | 'hot' | 'windKmh' | 'tempC'>;

const rules: { [K in LandmarkId]: (e: Sky) => Reactions[K] } = {
  house: (e) => (e.night > 0.5 ? 'lamp' : e.cold > 0.5 ? 'chimney' : 'puff'),
  windmill: (e) => (e.storm > 0.4 ? 'wobble' : 'spin'),
  well: (e) => (e.tempC <= 0 || e.snowCover > 0.4 ? 'frozen' : e.rain > 0.15 ? 'splash' : 'draw'),
  tree: (e) => {
    const fair = clamp(1 - e.rain * 2 - e.snow * 2 - e.fog - e.storm, 0, 1);
    if (e.snowCover > 0.25 || e.snow > 0.3) return 'snowfall';
    if (e.windKmh >= 25 || e.storm > 0.4) return 'leaves';
    if (e.rain > 0.15) return 'drips';
    if (e.night > 0.6 && fair > 0.4) return 'fireflies';
    return 'apple';
  },
  observatory: (e) => (e.night <= 0.5 ? 'spin' : e.cloud < 0.5 && e.rain < 0.15 && e.fog < 0.4 ? 'stargaze' : 'shrug'),
  keeper: (e) =>
    e.rain > 0.15 || e.storm > 0.3 ? 'twirl' : e.cold > 0.5 ? 'stamp' : e.hot > 0.5 ? 'fan' : e.night > 0.6 ? 'yawn' : 'wave',
};

export function reactionFor<K extends LandmarkId>(id: K, e: Sky): Reactions[K] {
  return rules[id](e) as Reactions[K];
}
