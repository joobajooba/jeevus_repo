/*
 * The front of a package card. The badge layout (compose.ts, verbatim) prints
 * a barcode under the name; here that strip is cleared and the price is
 * printed in its place, big and bold, in foil.
 */
import type { SheetSide } from "@/lib/holo-card/compose";

const FAMILY = '"Helvetica Neue", Arial, sans-serif';
/** Foil type in the maps: R bare foil, G raised (as compose.ts stamps it). */
const FOIL = "rgb(255,187,0)";

/** Where the badge layout puts its barcode, in units of 1% of the width. */
const STRIP = { x: 11, y: 115.5, w: 78, h: 16 };

export function printPrice(side: SheetSide, o: { price: string; per: string; stock: string; ink: string }): SheetSide {
  const w = side.albedo.width;
  const u = w / 100;
  const a = side.albedo.getContext("2d");
  const m = side.maps.getContext("2d");
  if (!a || !m) return side;

  // Clear the barcode strip.
  a.fillStyle = o.stock;
  a.fillRect(STRIP.x * u, STRIP.y * u, STRIP.w * u, STRIP.h * u);
  m.fillStyle = "#000";
  m.fillRect(STRIP.x * u, STRIP.y * u, STRIP.w * u, STRIP.h * u);

  // Big price + small "per month", centred as one line.
  const big = `700 ${11 * u}px ${FAMILY}`;
  const small = `500 ${3.6 * u}px ${FAMILY}`;
  a.font = big;
  const bw = a.measureText(o.price).width;
  a.font = small;
  const sw = a.measureText(` ${o.per}`).width;
  const x0 = w / 2 - (bw + sw) / 2;
  const y = 127.5 * u;
  for (const [ctx, fill] of [
    [a, o.ink],
    [m, FOIL],
  ] as const) {
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.font = big;
    ctx.fillStyle = fill;
    ctx.fillText(o.price, x0, y);
  }
  a.font = small;
  a.globalAlpha = 0.8;
  a.fillStyle = o.ink;
  a.fillText(` ${o.per}`, x0 + bw, y);
  a.globalAlpha = 1;
  return side;
}
