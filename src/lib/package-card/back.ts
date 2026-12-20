/*
 * The back of a package card: the package's contents, one boxed row each,
 * with a green tick (included) or a red cross (not included).
 *
 * Draws a SheetSide for the holo-card engine without touching its verbatim
 * code: `albedo` is the print; `maps` follows the engine's channels
 * (R bare foil, G height, B foil through the art). Only the frame and the
 * heading are foil; the rows are printed ink, so they stay easy to read.
 */
import type { SheetSide } from "@/lib/holo-card/compose";

export interface PackageFeature {
  label: string;
  included: boolean;
}

const FAMILY = '"Helvetica Neue", Arial, sans-serif';
const TICK = "#3fbf6b";
const CROSS = "#e5484d";

const canvas = (w: number, h: number) => {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d", { alpha: false });
  if (!ctx) throw new Error("Couldn't create a drawing surface.");
  return [c, ctx] as const;
};

export function drawPackageBack(
  w: number,
  h: number,
  o: { title: string; price: string; features: PackageFeature[]; stock: string; ink: string },
): SheetSide {
  const [albedo, a] = canvas(w, h);
  const [maps, m] = canvas(w, h);
  const u = w / 100;
  a.fillStyle = o.stock;
  a.fillRect(0, 0, w, h);
  m.fillStyle = "#000";
  m.fillRect(0, 0, w, h);

  // Foil + raised (R = 1, G ≈ 0.6) for the frame and heading.
  const FOIL = "rgb(255,150,0)";

  // Frame
  const inset = 4 * u;
  const frame = new Path2D();
  frame.roundRect(inset, inset, w - inset * 2, h - inset * 2, 3 * u);
  for (const [ctx, style] of [
    [a, o.ink],
    [m, FOIL],
  ] as const) {
    ctx.strokeStyle = style;
    ctx.lineWidth = Math.max(1, 0.35 * u);
    ctx.stroke(frame);
  }

  // Heading
  const text = (ctx: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, weight: number, fill: string, align: CanvasTextAlign = "left") => {
    ctx.font = `${weight} ${size}px ${FAMILY}`;
    ctx.textAlign = align;
    ctx.textBaseline = "middle";
    ctx.fillStyle = fill;
    ctx.fillText(s, x, y);
  };
  for (const [ctx, fill] of [
    [a, o.ink],
    [m, FOIL],
  ] as const) {
    text(ctx, o.title.toUpperCase(), w / 2, 14 * u, 5.2 * u, 700, fill, "center");
  }
  text(a, `${o.price} · Package Contents`, w / 2, 21 * u, 3.2 * u, 500, o.ink, "center");

  // Rows: one sectioned box per feature.
  const top = 28 * u;
  const bottom = h - 9 * u;
  const gap = 1.6 * u;
  const rowH = Math.min(11 * u, (bottom - top - gap * (o.features.length - 1)) / o.features.length);
  const x = 9 * u;
  const rw = w - 18 * u;
  o.features.forEach((f, i) => {
    const y = top + i * (rowH + gap);
    const box = new Path2D();
    box.roundRect(x, y, rw, rowH, 1.2 * u);
    a.globalAlpha = 0.08;
    a.fillStyle = o.ink;
    a.fill(box);
    a.globalAlpha = 0.35;
    a.strokeStyle = o.ink;
    a.lineWidth = Math.max(1, 0.2 * u);
    a.stroke(box);
    a.globalAlpha = 1;
    // A little height on the box edge so it catches the light.
    m.strokeStyle = "rgb(0,90,0)";
    m.lineWidth = Math.max(1, 0.2 * u);
    m.stroke(box);

    // Icon
    const cy = y + rowH / 2;
    const cx = x + 5 * u;
    const r = Math.min(2.6 * u, rowH * 0.3);
    a.beginPath();
    a.arc(cx, cy, r, 0, Math.PI * 2);
    a.fillStyle = f.included ? TICK : CROSS;
    a.fill();
    a.strokeStyle = "#fff";
    a.lineWidth = Math.max(1.5, r * 0.28);
    a.lineCap = "round";
    a.lineJoin = "round";
    a.beginPath();
    if (f.included) {
      a.moveTo(cx - r * 0.45, cy + r * 0.02);
      a.lineTo(cx - r * 0.1, cy + r * 0.38);
      a.lineTo(cx + r * 0.5, cy - r * 0.35);
    } else {
      a.moveTo(cx - r * 0.38, cy - r * 0.38);
      a.lineTo(cx + r * 0.38, cy + r * 0.38);
      a.moveTo(cx + r * 0.38, cy - r * 0.38);
      a.lineTo(cx - r * 0.38, cy + r * 0.38);
    }
    a.stroke();

    a.globalAlpha = f.included ? 1 : 0.55;
    text(a, f.label, cx + r + 3 * u, cy, 3.6 * u, f.included ? 600 : 500, o.ink);
    a.globalAlpha = 1;
  });

  return { albedo, maps };
}
