/*
 * Dummy tier purchases for the Data Tables page, built from the Users table so
 * names and tiers match. Each member pays monthly from their membership
 * sign-up date; the table shows the most recent 500 payments.
 */
import { rng } from "./sample";
import { USERS, type Tier } from "./users";

export type PaidTier = Exclude<Tier, "N/A">;
export const TIER_PRICE: Record<PaidTier, number> = { Basic: 50, Premium: 120 };

export type TransactionType = "New Subscription" | "Renewal";

export interface Purchase {
  id: number;
  invoice: string;
  date: Date;
  firstName: string;
  lastName: string;
  tier: PaidTier;
  /** Price paid: the tier price minus any discount, in pounds. */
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
