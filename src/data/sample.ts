/*
 * Sample data so the dashboard can be judged before real data is wired in.
 * Deterministic (seeded), so the same filters always give the same numbers.
 * Replace getDashboardData() with an API call later; keep the return shape.
 */

export const RANGES = [7, 14, 30] as const;
export type RangeDays = (typeof RANGES)[number];

export const REGIONS = ["Americas", "Europe", "Asia Pacific", "Africa & Middle East"] as const;
export type Region = (typeof REGIONS)[number];

export interface Filters {
  range: RangeDays;
  regions: Region[];
}

export const DEFAULT_FILTERS: Filters = { range: 14, regions: [...REGIONS] };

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
const rng = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/** A smooth-ish daily series of `n` points. */
const series = (seed: number, n: number, base: number, swing: number) => {
  const r = rng(seed);
  let v = base;
  return Array.from({ length: n }, () => (v = Math.max(base * 0.4, v + (r() - 0.45) * swing)));
};

export interface Kpi {
  label: string;
  value: string;
  delta: number; // percent vs previous period
  spark: number[];
}

export interface DayPoint {
  date: Date;
  value: number;
}

export interface CountryPoint {
  name: string;
  region: Region;
  value: number;
}

export interface DashboardData {
  kpis: Kpi[];
  daily: DayPoint[];
  countries: CountryPoint[];
}

const num = new Intl.NumberFormat("en-US");
const pct = new Intl.NumberFormat("en-US", { style: "percent", maximumFractionDigits: 1 });

export function getDashboardData({ range, regions }: Filters): DashboardData {
  const share =
    COUNTRIES.filter((c) => regions.includes(c.region)).reduce((s, c) => s + c.weight, 0) / TOTAL_WEIGHT;

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const daily = series(7, range, 12000, 2600).map((v, i) => ({
    date: new Date(today.getTime() - (range - 1 - i) * 86_400_000),
    value: Math.round(v * share),
  }));
  const sessions = daily.reduce((s, d) => s + d.value, 0);
  const visitors = Math.round(sessions * 0.62);
  const converting = Math.round(sessions * 0.031);
  const minutes = 6 + (range % 5) * 0.4;

  const sparks = [11, 23, 37, 41].map((seed) => series(seed, range, 50, 14));
  const deltaOf = (s: number[]) => (s[s.length - 1] - s[0]) / s[0];

  return {
    kpis: [
      { label: "Unique Visitors", value: num.format(visitors), delta: deltaOf(sparks[0]), spark: sparks[0] },
      { label: "Total Sessions", value: num.format(sessions), delta: deltaOf(sparks[1]), spark: sparks[1] },
      {
        label: "Session Duration",
        value: `${Math.floor(minutes)}m ${Math.round((minutes % 1) * 60)}s`,
        delta: deltaOf(sparks[2]),
        spark: sparks[2],
      },
      { label: "Converting Sessions", value: num.format(converting), delta: deltaOf(sparks[3]), spark: sparks[3] },
    ],
    daily,
    countries: COUNTRIES.filter((c) => regions.includes(c.region)).map((c) => ({
      name: c.name,
      region: c.region,
      value: Math.round((sessions * c.weight) / TOTAL_WEIGHT),
    })),
  };
}

export const formatNumber = (v: number) => num.format(v);
export const formatPercent = (v: number) => pct.format(v);
export const formatCompact = (v: number) =>
  new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(v);
export const formatDay = (d: Date) => new Intl.DateTimeFormat("en-US", { day: "numeric", month: "short" }).format(d);
