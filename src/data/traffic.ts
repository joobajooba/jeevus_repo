/* Dummy traffic table for the Data Tables page. */
import { rng } from "./sample";

export interface TrafficRow {
  id: number;
  weekStart: Date;
  source: string;
  channel: string;
  sessions: number;
  conversions: number;
}

const SOURCES: [string, string][] = [
  ["(direct)", "Direct"],
  ["Google", "Organic Search"],
  ["Bing", "Organic Search"],
  ["DuckDuckGo", "Organic Search"],
  ["LinkedIn", "Social"],
  ["Newsletter", "Email"],
  ["Partner site", "Referral"],
  ["Google Ads", "Paid Search"],
];

const DAY = 86_400_000;

export const TRAFFIC: TrafficRow[] = (() => {
  const r = rng(99);
  const monday = new Date();
  monday.setHours(0, 0, 0, 0);
  monday.setTime(monday.getTime() - ((monday.getDay() + 6) % 7) * DAY);
  const rows: TrafficRow[] = [];
  for (let w = 0; w < 12; w++) {
    for (const [source, channel] of SOURCES) {
      const sessions = Math.round(800 + r() * 9000);
      rows.push({
        id: rows.length + 1,
        weekStart: new Date(monday.getTime() - w * 7 * DAY),
        source,
        channel,
        sessions,
        conversions: Math.round(sessions * (0.01 + r() * 0.05)),
      });
    }
  }
  return rows;
})();
