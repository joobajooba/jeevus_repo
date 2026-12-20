/* Number and date formatters. Dates are UK style; weeks are ISO week-year. */

const num = new Intl.NumberFormat("en-GB");
const pct = new Intl.NumberFormat("en-GB", { style: "percent", maximumFractionDigits: 1 });
const compact = new Intl.NumberFormat("en-GB", { notation: "compact", maximumFractionDigits: 1 });
const shortDate = new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "2-digit", year: "numeric" });

export const formatNumber = (v: number) => num.format(v);
export const formatPercent = (v: number) => pct.format(v);
const gbp = new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP", minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const formatCurrency = (v: number) => gbp.format(v);
export const formatCompact = (v: number) => compact.format(v);

/** Short date (dd/mm/yyyy), or "N/A" when there is no date. */
export const formatShortDate = (d: Date | null) => (d ? shortDate.format(d) : "N/A");

/** ISO 8601 week-numbering year and week of a date. */
export function isoWeek(date: Date) {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const day = d.getUTCDay() || 7; // Mon = 1 … Sun = 7
  d.setUTCDate(d.getUTCDate() + 4 - day); // Thursday of this week decides the year
  const year = d.getUTCFullYear();
  const week = Math.ceil(((d.getTime() - Date.UTC(year, 0, 1)) / 86_400_000 + 1) / 7);
  return { year, week };
}

/** ISO week-year as YYWW, e.g. week 42 of 2026 → "2642". */
export function formatIsoWeek(date: Date) {
  const { year, week } = isoWeek(date);
  return `${String(year % 100).padStart(2, "0")}${String(week).padStart(2, "0")}`;
}
