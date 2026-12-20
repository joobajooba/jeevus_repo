/*
 * Dummy tier purchases for the Data Tables page, built from the Users table so
 * names and tiers match. Each member pays monthly from their membership
 * sign-up date; the table shows the most recent 500 payments.
 */
import { USERS, type Tier } from "./users";

export const TIER_PRICE: Record<Exclude<Tier, "N/A">, number> = { Basic: 50, Premium: 120 };

export interface Purchase {
  id: number;
  date: Date;
  firstName: string;
  lastName: string;
  tier: Exclude<Tier, "N/A">;
  price: number;
}

export const PURCHASES: Purchase[] = (() => {
  const now = new Date();
  const all: Omit<Purchase, "id">[] = [];
  for (const u of USERS) {
    if (u.tier === "N/A" || !u.memberSince) continue;
    const tier = u.tier;
    // One payment per month on the sign-up day, up to today.
    for (let m = 0; ; m++) {
      const d = new Date(u.memberSince.getFullYear(), u.memberSince.getMonth() + m, u.memberSince.getDate());
      if (d > now) break;
      all.push({ date: d, firstName: u.firstName, lastName: u.lastName, tier, price: TIER_PRICE[tier] });
    }
  }
  return all
    .sort((a, b) => b.date.getTime() - a.date.getTime())
    .slice(0, 500)
    .map((p, i) => ({ id: i + 1, ...p }));
})();
