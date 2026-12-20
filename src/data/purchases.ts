/*
 * Dummy tier purchases for the Data Tables page, built from the Users table so
 * names and tiers match. Each member pays monthly from their membership
 * sign-up date. Some users without a tier today had one before and
 * cancelled it: their payments end in a "Cancellation" row (£0.00).
 * The table shows the most recent 500 rows; the dashboard is built from them.
 */
import { rng, type Region } from "./sample";
import { USERS, type Tier } from "./users";

export type PaidTier = Exclude<Tier, "N/A">;
export const TIER_PRICE: Record<PaidTier, number> = { Basic: 50, Premium: 120 };

export type TransactionType = "New Subscription" | "Renewal" | "Cancellation";

export interface Purchase {
  id: number;
  invoice: string;
  date: Date;
  firstName: string;
  lastName: string;
  /** The buyer's region and country (from their user record). */
  region: Region;
  location: string;
  tier: PaidTier;
  /** Price paid: the tier price minus any discount, in pounds (0 for a cancellation). */
  price: number;
  type: TransactionType;
  /** Billing period covered: [start, end] inclusive. */
  period: [Date, Date];
  /** Card brand. */
  paymentType: Card;
  /** Masked card number: last 4 digits only, never the full number. */
  paymentDetails: string;
  /** Single word, no spaces, or null when no code was used. */
  discountCode: DiscountCode | null;
}

const CARDS = ["Visa", "Mastercard", "Amex"] as const;
type Card = (typeof CARDS)[number];

/** The three discount codes and their price reduction. */
export const DISCOUNTS = { SAVE5: 0.05, SAVE10: 0.1, SAVE15: 0.15 } as const;
export type DiscountCode = keyof typeof DISCOUNTS;
const CODES = Object.keys(DISCOUNTS) as DiscountCode[];

export const PURCHASES: Purchase[] = (() => {
  const r = rng(314);
  const now = new Date();
  const all: Omit<Purchase, "id" | "invoice">[] = [];
  for (const u of USERS) {
    if (u.tier === "N/A" || !u.memberSince) continue;
    const tier = u.tier;
    const card = CARDS[Math.floor(r() * CARDS.length)];
    const paymentDetails = `•••• ${String(Math.floor(r() * 10000)).padStart(4, "0")}`;
    // One payment per month on the sign-up day, up to today.
    for (let m = 0; ; m++) {
      const start = new Date(u.memberSince.getFullYear(), u.memberSince.getMonth() + m, u.memberSince.getDate());
      if (start > now) break;
      const end = new Date(start.getFullYear(), start.getMonth() + 1, start.getDate() - 1);
      const isNew = m === 0;
      const codeRoll = r();
      const discountCode = codeRoll < (isNew ? 0.4 : 0.08) ? CODES[Math.floor(r() * CODES.length)] : null;
      const list = TIER_PRICE[tier];
      const price = discountCode ? Math.round(list * (1 - DISCOUNTS[discountCode]) * 100) / 100 : list;
      all.push({
        date: start,
        firstName: u.firstName,
        lastName: u.lastName,
        region: u.region,
        location: u.location,
        tier,
        price,
        type: isNew ? "New Subscription" : "Renewal",
        period: [start, end],
        paymentType: card,
        paymentDetails,
        discountCode,
      });
    }
  }
  // Former members: about 4 in 10 users with no tier today cancelled one in
  // the last six months. Separate random stream, so the rows above don't change.
  const rc = rng(4242);
  const DAY = 86_400_000;
  for (const u of USERS) {
    if (u.tier !== "N/A" || !u.accountCreated || rc() > 0.4) continue;
    const tier: PaidTier = rc() < 0.7 ? "Basic" : "Premium";
    const card = CARDS[Math.floor(rc() * CARDS.length)];
    const paymentDetails = `•••• ${String(Math.floor(rc() * 10000)).padStart(4, "0")}`;
    const cancel = new Date(now.getTime() - Math.floor(rc() * 180) * DAY);
    cancel.setHours(0, 0, 0, 0);
    const months = 1 + Math.floor(rc() * 8);
    const first = new Date(cancel.getFullYear(), cancel.getMonth() - months, cancel.getDate());
    const begin = first < u.accountCreated ? u.accountCreated : first;
    const base = { firstName: u.firstName, lastName: u.lastName, region: u.region, location: u.location, tier, paymentType: card, paymentDetails };
    for (let m = 0; ; m++) {
      const start = new Date(begin.getFullYear(), begin.getMonth() + m, begin.getDate());
      if (start >= cancel) break;
      const end = new Date(start.getFullYear(), start.getMonth() + 1, start.getDate() - 1);
      all.push({ ...base, date: start, price: TIER_PRICE[tier], type: m === 0 ? "New Subscription" : "Renewal", period: [start, end], discountCode: null });
    }
    all.push({ ...base, date: cancel, price: 0, type: "Cancellation", period: [cancel, cancel], discountCode: null });
  }

  // Invoice numbers run in date order across all purchases.
  all.sort((a, b) => a.date.getTime() - b.date.getTime());
  const withInvoice = all.map((p, i) => ({
    ...p,
    invoice: `INV-${p.date.getFullYear()}-${String(i + 1).padStart(6, "0")}`,
  }));
  return withInvoice
    .reverse()
    .slice(0, 500)
    .map((p, i) => ({ id: i + 1, ...p }));
})();
