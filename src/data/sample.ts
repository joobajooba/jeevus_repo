/*
 * Shared bits for the seeded sample data: regions, dashboard filters and a
 * small seeded PRNG (so the same data comes back on every load).
 */

/** Bar chart range, in weeks. */
export const RANGES = [4, 8, 12] as const;
export type RangeWeeks = (typeof RANGES)[number];

export const REGIONS = ["Americas", "Europe", "Asia Pacific", "Africa & Middle East"] as const;
export type Region = (typeof REGIONS)[number];

export interface Filters {
  range: RangeWeeks;
  regions: Region[];
}

export const DEFAULT_FILTERS: Filters = { range: 8, regions: [...REGIONS] };

/** Small seeded PRNG (mulberry32). */
export const rng = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
