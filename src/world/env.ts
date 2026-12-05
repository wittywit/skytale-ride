/** Smoothed world state that every module reads each frame. All 0..1 unless noted. */
export interface Env {
  hour: number;       // 0..24, eased along the shortest way round the clock
  night: number;      // 1 at full night
  day: number;        // 1 at full day (sun well up)
  cloud: number;
  grey: number;       // overcast tint of the sky
  rain: number;       // rain intensity (drizzle, rain or storm)
  drizzle: number;    // 1 = drops are short and slow
  snow: number;       // snowfall intensity
  snowCover: number;  // settled snow
  storm: number;
  fog: number;
  wet: number;
  windKmh: number;
  windX: number;      // unit vector the wind blows towards (world x)
  windZ: number;      // (world z)
  windStr: number;    // 0.05..1.2
  tempC: number;
  hot: number;        // 1 at 30 °C and above
  cold: number;       // 1 below 8 °C or while snowing
  reduced: boolean;   // prefers-reduced-motion
  flash: number;      // lightning flash, set by weather
}

export function makeEnv(): Env {
  return {
    hour: 12, night: 0, day: 1, cloud: 0.2, grey: 0, rain: 0, drizzle: 0, snow: 0, snowCover: 0,
    storm: 0, fog: 0, wet: 0, windKmh: 8, windX: 1, windZ: 0, windStr: 0.2, tempC: 18, hot: 0, cold: 0,
    reduced: false, flash: 0,
  };
}
