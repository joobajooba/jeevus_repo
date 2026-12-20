/*
 * Sample data so the dashboard can be judged before real data is wired in.
 * Deterministic (seeded), so the same filters always give the same numbers.
 * Replace getDashboardData() with an API call later; keep the return shape.
 */

import { formatNumber } from "./format";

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

/** Country names match the world-atlas TopoJSON `properties.name`. */
const COUNTRIES: { name: string; region: Region; weight: number }[] = [
  { name: "United States of America", region: "Americas", weight: 100 },
  { name: "Canada", region: "Americas", weight: 28 },
  { name: "Brazil", region: "Americas", weight: 34 },
  { name: "Mexico", region: "Americas", weight: 22 },
  { name: "Argentina", region: "Americas", weight: 12 },
  { name: "Colombia", region: "Americas", weight: 9 },
  { name: "Chile", region: "Americas", weight: 7 },
  { name: "United Kingdom", region: "Europe", weight: 46 },
  { name: "Germany", region: "Europe", weight: 41 },
  { name: "France", region: "Europe", weight: 33 },
  { name: "Spain", region: "Europe", weight: 21 },
  { name: "Italy", region: "Europe", weight: 19 },
  { name: "Netherlands", region: "Europe", weight: 15 },
  { name: "Sweden", region: "Europe", weight: 10 },
  { name: "Poland", region: "Europe", weight: 11 },
  { name: "Turkey", region: "Europe", weight: 8 },
  { name: "Japan", region: "Asia Pacific", weight: 38 },
  { name: "India", region: "Asia Pacific", weight: 44 },
  { name: "China", region: "Asia Pacific", weight: 30 },
  { name: "Australia", region: "Asia Pacific", weight: 26 },
  { name: "South Korea", region: "Asia Pacific", weight: 17 },
  { name: "Indonesia", region: "Asia Pacific", weight: 13 },
  { name: "New Zealand", region: "Asia Pacific", weight: 6 },
  { name: "South Africa", region: "Africa & Middle East", weight: 12 },
  { name: "Nigeria", region: "Africa & Middle East", weight: 10 },
  { name: "Egypt", region: "Africa & Middle East", weight: 8 },
  { name: "Kenya", region: "Africa & Middle East", weight: 5 },
  { name: "Saudi Arabia", region: "Africa & Middle East", weight: 9 },
  { name: "United Arab Emirates", region: "Africa & Middle East", weight: 11 },
];

const TOTAL_WEIGHT = COUNTRIES.reduce((s, c) => s + c.weight, 0);

/** Small seeded PRNG (mulberry32). */
export const rng = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/** A smooth-ish series of `n` points. */
const series = (seed: number, n: number, base: number, swing: number) => {
  const r = rng(seed);
  let v = base;
  return Array.from({ length: n }, () => (v = Math.max(base * 0.4, v + (r() - 0.45) * swing)));
};

const sum = (a: number[]) => a.reduce((s, v) => s + v, 0);
const DAY = 86_400_000;

export interface Kpi {
  label: string;
  value: string;
  /** This week vs the previous week, as a fraction. */
  delta: number;
  /** Daily values over the last two weeks. */
  spark: number[];
}

export interface WeekPoint {
  /** Monday of the ISO week. */
  start: Date;
  value: number;
}

export interface CountryPoint {
  name: string;
  region: Region;
  value: number;
}

export interface DashboardData {
  kpis: Kpi[];
  weekly: WeekPoint[];
  countries: CountryPoint[];
}

export function getDashboardData({ range, regions }: Filters): DashboardData {
  const share =
    COUNTRIES.filter((c) => regions.includes(c.region)).reduce((s, c) => s + c.weight, 0) / TOTAL_WEIGHT;

  const monday = new Date();
  monday.setHours(0, 0, 0, 0);
  monday.setTime(monday.getTime() - ((monday.getDay() + 6) % 7) * DAY);
  const weekly = series(7, range, 80_000, 16_000).map((v, i) => ({
    start: new Date(monday.getTime() - (range - 1 - i) * 7 * DAY),
    value: Math.round(v * share),
  }));

  // KPIs: daily values for the last 14 days; this week vs previous week.
  const metric = (seed: number, base: number) => {
    const daily = series(seed, 14, base * share, base * share * 0.25);
    const prev = sum(daily.slice(0, 7));
    const cur = sum(daily.slice(7));
    return { daily, cur, delta: (cur - prev) / prev };
  };
  const visitors = metric(11, 7000);
  const sessions = metric(23, 11500);
  const duration = metric(37, 400); // seconds per session
  const converting = metric(41, 360);
  const secs = Math.round(duration.cur / 7);

  return {
    kpis: [
      { label: "Unique Visitors", value: formatNumber(Math.round(visitors.cur)), delta: visitors.delta, spark: visitors.daily },
      { label: "Total Sessions", value: formatNumber(Math.round(sessions.cur)), delta: sessions.delta, spark: sessions.daily },
      { label: "Session Duration", value: `${Math.floor(secs / 60)}m ${secs % 60}s`, delta: duration.delta, spark: duration.daily },
      { label: "Converting Sessions", value: formatNumber(Math.round(converting.cur)), delta: converting.delta, spark: converting.daily },
    ],
    weekly,
    countries: COUNTRIES.filter((c) => regions.includes(c.region)).map((c) => ({
      name: c.name,
      region: c.region,
      value: Math.round((sum(weekly.map((w) => w.value)) * c.weight) / (TOTAL_WEIGHT * share)),
    })),
  };
}
