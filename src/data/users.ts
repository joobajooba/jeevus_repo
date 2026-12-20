/* Dummy users for the Audience table (seeded, so it's the same every load). */
import { REGIONS, rng, type Region } from "./sample";

export const TIERS = ["N/A", "Basic", "Premium"] as const;
export type Tier = (typeof TIERS)[number];

export interface User {
  id: number;
  region: Region;
  /** Country, always inside `region`. */
  location: string;
  firstName: string;
  lastName: string;
  email: string;
  age: number;
  tier: Tier;
  accountCreated: Date | null;
  memberSince: Date | null;
}

const FIRST = ["Aria", "Thomas", "Ethan", "Ariana", "Maya", "Liam", "Noah", "Olivia", "Amara", "Kenji", "Sofia", "Lucas", "Priya", "Mateo", "Chloe", "Omar", "Zara", "Hugo", "Leah", "Ivan", "Nia", "Felix", "Isla", "Ravi", "Elena", "Kofi", "Mei", "Jonas", "Lara", "Diego"];
const LAST = ["Bailey", "Garcia", "Hernandez", "Baker", "Patel", "Nguyen", "Smith", "Okafor", "Tanaka", "Rossi", "Müller", "Silva", "Khan", "Dubois", "Kowalski", "Haddad", "Andersson", "Mensah", "Kim", "Lopez", "Novak", "Walsh", "Ito", "Costa", "Fischer", "Ahmed", "Moreau", "Clarke", "Reyes", "Chen"];

const LOCATIONS: Record<Region, string[]> = {
  Americas: ["United States", "Canada", "Brazil", "Mexico", "Argentina", "Colombia", "Chile"],
  Europe: ["United Kingdom", "Germany", "France", "Spain", "Italy", "Netherlands", "Sweden", "Poland", "Ireland"],
  "Asia Pacific": ["Japan", "India", "Australia", "South Korea", "Singapore", "Indonesia", "New Zealand"],
  "Africa & Middle East": ["South Africa", "Nigeria", "Egypt", "Kenya", "Saudi Arabia", "United Arab Emirates", "Morocco"],
};

const ascii = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

function makeUsers(count: number): User[] {
  const r = rng(2026);
  const rLoc = rng(77); // separate stream so adding locations didn't reshuffle the other columns
  const pick = <T,>(a: readonly T[]) => a[Math.floor(r() * a.length)];
  const now = Date.now();
  const DAY = 86_400_000;
  return Array.from({ length: count }, (_, i): User => {
    const firstName = pick(FIRST);
    const lastName = pick(LAST);
    const tierRoll = r();
    const tier: Tier = tierRoll < 0.35 ? "N/A" : tierRoll < 0.8 ? "Basic" : "Premium";
    // ~3% legacy accounts have no recorded creation date
    const accountCreated = r() < 0.03 ? null : new Date(now - Math.floor(30 + r() * 1800) * DAY);
    const from = accountCreated?.getTime() ?? now - 1800 * DAY;
    const memberSince = tier === "N/A" ? null : new Date(from + Math.floor(r() * (now - from)));
    const region = pick(REGIONS);
    const places = LOCATIONS[region];
    return {
      id: i + 1,
      region,
      location: places[Math.floor(rLoc() * places.length)],
      firstName,
      lastName,
      email: `${ascii(firstName)}.${ascii(lastName)}${i + 1}@example.com`,
      age: 18 + Math.floor(r() * 58),
      tier,
      accountCreated,
      memberSince,
    };
  });
}

export const USERS = makeUsers(500);
