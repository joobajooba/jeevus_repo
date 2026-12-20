/*
 * Analytical Dashboard numbers, all counted from the Product Sales table rows
 * (PURCHASES). A sale is a New Subscription or a Renewal; cancellations are
 * counted on their own. Filters: the region list and the week range.
 */
import { formatIsoWeek } from "./format";
import { PURCHASES, type Purchase } from "./purchases";
import { REGIONS, type Filters, type Region } from "./sample";

const DAY = 86_400_000;

const mondayOf = (d: Date) => {
  const m = new Date(d);
  m.setHours(0, 0, 0, 0);
  m.setDate(m.getDate() - ((m.getDay() + 6) % 7));
  return m;
};

const isSale = (p: Purchase) => p.type !== "Cancellation";

/** World-atlas names for the countries our users list differently. */
const MAP_NAME: Record<string, string> = { "United States": "United States of America" };

export interface SalesWeek {
  /** ISO week label, e.g. "2651". */
  label: string;
  basic: number;
  premium: number;
}

export interface SalesKpi {
  label: string;
  value: number;
  /** This week minus last week. */
  change: number;
  /** As a fraction of last week; null when last week was 0. */
  delta: number | null;
  /** True when a rise is good news (false for cancellations). */
  upIsGood: boolean;
  /** One value per week shown, oldest first. */
  spark: number[];
}

export interface SalesDashboard {
  kpis: SalesKpi[];
  weeks: SalesWeek[];
  /** Weeks asked for but older than the table's 500 rows reach. */
  missingWeeks: number;
  countries: { name: string; region: Region; value: number }[];
  regions: { region: Region; value: number }[];
}

export function getSalesDashboard({ range, regions }: Filters): SalesDashboard {
  // Only weeks the table covers in full: the oldest row's week may be cut off.
  const oldest = Math.min(...PURCHASES.map((p) => p.date.getTime()));
  const oldestMonday = mondayOf(new Date(oldest));
  const firstFull = oldest === oldestMonday.getTime() ? oldestMonday : new Date(oldestMonday.getTime() + 7 * DAY);
  const thisMonday = mondayOf(new Date());

  const starts: Date[] = [];
  for (let i = range - 1; i >= 0; i--) {
    const d = new Date(thisMonday);
    d.setDate(d.getDate() - 7 * i);
    if (d >= firstFull) starts.push(d);
  }

  const rows = PURCHASES.filter((p) => regions.includes(p.region));
  const inWeek = (start: Date) => {
    const end = start.getTime() + 7 * DAY;
    return rows.filter((p) => p.date.getTime() >= start.getTime() && p.date.getTime() < end);
  };
  const perWeek = starts.map((s) => {
    const r = inWeek(s);
    return {
      label: formatIsoWeek(s),
      basic: r.filter((p) => isSale(p) && p.tier === "Basic").length,
      premium: r.filter((p) => isSale(p) && p.tier === "Premium").length,
      cancellations: r.filter((p) => !isSale(p)).length,
    };
  });

  const kpi = (label: string, pick: (w: (typeof perWeek)[number]) => number, upIsGood = true): SalesKpi => {
    const spark = perWeek.map(pick);
    const cur = spark.at(-1) ?? 0;
    const prev = spark.at(-2) ?? 0;
    return { label, value: cur, change: cur - prev, delta: prev ? (cur - prev) / prev : null, upIsGood, spark };
  };

  // The map and region totals count sales in the weeks shown.
  const from = starts[0]?.getTime() ?? thisMonday.getTime();
  const sales = rows.filter((p) => isSale(p) && p.date.getTime() >= from);
  const byCountry = new Map<string, { name: string; region: Region; value: number }>();
  for (const p of sales) {
    const name = MAP_NAME[p.location] ?? p.location;
    const c = byCountry.get(name) ?? { name, region: p.region, value: 0 };
    c.value++;
    byCountry.set(name, c);
  }

  return {
    kpis: [
      kpi("Total Sales", (w) => w.basic + w.premium),
      kpi("Total Basic Sales", (w) => w.basic),
      kpi("Total Premium Sales", (w) => w.premium),
      kpi("Total Subscription Cancellations", (w) => w.cancellations, false),
    ],
    weeks: perWeek.map(({ label, basic, premium }) => ({ label, basic, premium })),
    missingWeeks: range - starts.length,
    countries: [...byCountry.values()],
    regions: REGIONS.filter((r) => regions.includes(r)).map((region) => ({
      region,
      value: sales.filter((p) => p.region === region).length,
    })),
  };
}
