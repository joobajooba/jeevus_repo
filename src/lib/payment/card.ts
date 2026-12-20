/*
 * Card checks for the checkout form: which brand a number is, whether it is
 * well formed, and how to space it. Nothing here stores or sends card data.
 * When payments go live, the card fields are replaced by the payment
 * provider's own secure fields (e.g. Stripe Elements) and this file only
 * drives the accepted-brand badges.
 */
export type Brand = "Visa" | "Mastercard" | "Amex";
export const ACCEPTED: Brand[] = ["Mastercard", "Visa", "Amex"];

export const digits = (s: string) => s.replace(/\D/g, "");

export function brandOf(number: string): Brand | null {
  const n = digits(number);
  if (/^4/.test(n)) return "Visa";
  if (/^3[47]/.test(n)) return "Amex";
  const two = Number(n.slice(0, 2));
  const four = Number(n.slice(0, 4));
  if ((two >= 51 && two <= 55) || (four >= 2221 && four <= 2720)) return "Mastercard";
  return null;
}

export const lengthOf = (b: Brand | null) => (b === "Amex" ? 15 : 16);
export const cvcLengthOf = (b: Brand | null) => (b === "Amex" ? 4 : 3);

/** "4242424242424242" → "4242 4242 4242 4242"; Amex as 4-6-5. */
export function formatNumber(number: string): string {
  const b = brandOf(number);
  const n = digits(number).slice(0, lengthOf(b));
  const groups = b === "Amex" ? [4, 6, 5] : [4, 4, 4, 4];
  const out: string[] = [];
  let i = 0;
  for (const g of groups) {
    if (i >= n.length) break;
    out.push(n.slice(i, i + g));
    i += g;
  }
  return out.join(" ");
}

/** The Luhn checksum every real card number passes. */
export function luhn(number: string): boolean {
  const n = digits(number);
  let sum = 0;
  for (let i = 0; i < n.length; i++) {
    let d = Number(n[n.length - 1 - i]);
    if (i % 2 === 1) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
  }
  return n.length > 0 && sum % 10 === 0;
}

/** "0427" → "04 / 27" while typing. */
export function formatExpiry(s: string): string {
  const n = digits(s).slice(0, 4);
  return n.length > 2 ? `${n.slice(0, 2)} / ${n.slice(2)}` : n;
}

/** True when MM/YY is a real month that hasn't ended. */
export function expiryValid(s: string, now = new Date()): boolean {
  const n = digits(s);
  if (n.length !== 4) return false;
  const m = Number(n.slice(0, 2));
  const y = 2000 + Number(n.slice(2));
  if (m < 1 || m > 12) return false;
  return new Date(y, m, 1) > now; // first day of the month after expiry
}

export interface CardErrors {
  name?: string;
  number?: string;
  expiry?: string;
  cvc?: string;
}

export function validate(card: { name: string; number: string; expiry: string; cvc: string }): CardErrors {
  const e: CardErrors = {};
  const b = brandOf(card.number);
  const n = digits(card.number);
  if (!card.name.trim()) e.name = "Enter the name shown on the card.";
  if (!n) e.number = "Enter your card number.";
  else if (!b) e.number = "We accept Mastercard, Visa and American Express only.";
  else if (n.length !== lengthOf(b) || !luhn(n)) e.number = `Check the card number: a ${b} number has ${lengthOf(b)} digits.`;
  if (!expiryValid(card.expiry)) e.expiry = "Enter a future expiry date as MM / YY.";
  if (digits(card.cvc).length !== cvcLengthOf(b))
    e.cvc = `Enter the ${cvcLengthOf(b)}-digit security code${b === "Amex" ? " on the front of the card" : " on the back of the card"}.`;
  return e;
}
