/**
 * Holo Card — the print shop: lays the art and the type out on the card and
 * returns the sheets the shader reads.
 *
 * Each side is two opaque canvases:
 *   - `albedo` — the print (sRGB);
 *   - `maps` — R: bare foil (frame, stamped type, transparent pixels);
 *              G: height (the embossing);
 *              B: foil coming through the art.
 *
 * They are drawn as separate greyscale layers, then merged channel by channel
 * with blend modes (no pixel readback, so it stays fast enough for typing).
 */

import type { HoloSettings, HoloTemplate, HoloText } from "@/data/holo-card-presets";
import { ART_PAINTERS, type ArtTarget } from "./art";

export interface SheetSide {
  albedo: HTMLCanvasElement;
  maps: HTMLCanvasElement;
}

export interface CardSheets {
  front: SheetSide;
  back: SheetSide;
}

export interface ComposeInput {
  settings: HoloSettings;
  text: HoloText;
  /** The user's image: its alpha channel becomes bare foil. */
  upload: CanvasImageSource | null;
  /** Long edge of the print, px. */
  longEdge?: number;
  /** Skip the back (a thumbnail never turns over). */
  frontOnly?: boolean;
}

type Ctx = CanvasRenderingContext2D;

const DEFAULT_LONG_EDGE = 1400;

const FONT_FALLBACK = '"Helvetica Neue", Arial, sans-serif';
const MONO = 'ui-monospace, "SF Mono", Menlo, Consolas, monospace';

/** The site's display face (General Sans), when the page has it. */
const displayFamily = (): string => {
  if (typeof document === "undefined") return FONT_FALLBACK;
  const v = getComputedStyle(document.body).getPropertyValue("--font-general").trim();
  return v ? `${v}, ${FONT_FALLBACK}` : FONT_FALLBACK;
};

/** Wait for the weights the layouts use (canvas text won't trigger a load). */
export const prepareFonts = async (): Promise<void> => {
  if (typeof document === "undefined" || !document.fonts) return;
  const family = displayFamily();
  await Promise.all(
    [400, 500, 600, 700].map((w) => document.fonts.load(`${w} 40px ${family}`).catch(() => [])),
  );
};

// ── Canvas pool ───────────────────────────────────────────────────────

const pool = new Map<string, HTMLCanvasElement>();
const canvasOf = (key: string, w: number, h: number): HTMLCanvasElement => {
  const id = `${key}:${w}x${h}`;
  let c = pool.get(id);
  if (!c) {
    c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    pool.set(id, c);
  }
  return c;
};
const ctxOf = (c: HTMLCanvasElement): Ctx => {
  const ctx = c.getContext("2d", { alpha: false });
  if (!ctx) throw new Error("Couldn't create a drawing surface.");
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
  return ctx;
};

// ── Layers ────────────────────────────────────────────────────────────

/** Everything one side draws into, in step. */
class Layers {
  readonly w: number;
  readonly h: number;
  /** 1 unit = 1% of the width. */
  readonly u: number;
  readonly color: Ctx;
  readonly bare: Ctx;
  readonly height: Ctx;
  readonly through: Ctx;
  readonly settings: HoloSettings;
  readonly family: string;

  constructor(side: string, w: number, h: number, settings: HoloSettings) {
    this.w = w;
    this.h = h;
    this.u = w / 100;
    this.settings = settings;
    this.family = displayFamily();
    const layer = (n: string) => {
      const ctx = ctxOf(canvasOf(`${side}-${n}`, w, h));
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, w, h);
      return ctx;
    };
    this.color = layer("color");
    this.bare = layer("bare");
    this.height = layer("height");
    this.through = layer("through");
    this.color.fillStyle = settings.stock;
    this.color.fillRect(0, 0, w, h);
  }

  get all(): readonly Ctx[] {
    return [this.color, this.bare, this.height, this.through];
  }

  /** Text with a finish: printed, foil-stamped or blind-embossed. */
  text(
    str: string,
    x: number,
    y: number,
    o: {
      size: number;
      weight?: number;
      align?: CanvasTextAlign;
      baseline?: CanvasTextBaseline;
      tracking?: number;
      mono?: boolean;
      finish?: HoloSettings["finish"];
      color?: string;
      alpha?: number;
      maxWidth?: number;
      rotate?: number;
    },
  ): void {
    if (!str) return;
    const family = o.mono ? MONO : this.family;
    let size = o.size;
    const finish = o.finish ?? this.settings.finish;
    const set = (ctx: Ctx) => {
      ctx.font = `${o.weight ?? 600} ${size}px ${family}`;
      ctx.textAlign = o.align ?? "left";
      ctx.textBaseline = o.baseline ?? "alphabetic";
      if ("letterSpacing" in ctx) {
        (ctx as Ctx & { letterSpacing: string }).letterSpacing = `${(o.tracking ?? 0) * size}px`;
      }
    };
    set(this.color);
    if (o.maxWidth) {
      const width = this.color.measureText(str).width;
      if (width > o.maxWidth) size = (size * o.maxWidth) / width;
    }
    const color = o.color ?? this.settings.ink;
    const draw = (ctx: Ctx, fill: string, alpha = 1) => {
      ctx.save();
      set(ctx);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = fill;
      if (o.rotate) {
        ctx.translate(x, y);
        ctx.rotate(o.rotate);
        ctx.fillText(str, 0, 0);
      } else {
        ctx.fillText(str, x, y);
      }
      ctx.restore();
    };
    if (finish === "foil") {
      draw(this.color, color, o.alpha ?? 1);
      draw(this.bare, "#fff", o.alpha ?? 1);
      draw(this.through, "#000");
      draw(this.height, "#bbb");
    } else if (finish === "emboss") {
      // Blind embossed: raised and caught by the light; the ink stays faint.
      draw(this.color, color, (o.alpha ?? 1) * 0.92);
      draw(this.through, "#000");
      draw(this.height, "#fff");
    } else {
      draw(this.color, color, o.alpha ?? 1);
      draw(this.through, "#000");
      draw(this.bare, "#000");
      draw(this.height, "#333");
    }
  }

  /** A rounded path, stroked in foil and raised. */
  hairline(x: number, y: number, w: number, h: number, r: number, lw: number, alpha = 1): void {
    const path = new Path2D();
    path.roundRect(x, y, w, h, r);
    this.color.strokeStyle = this.settings.ink;
    this.color.globalAlpha = alpha;
    this.color.lineWidth = lw;
    this.color.stroke(path);
    this.color.globalAlpha = 1;
    this.bare.strokeStyle = "#fff";
    this.bare.lineWidth = lw;
    this.bare.stroke(path);
    this.height.strokeStyle = "#999";
    this.height.lineWidth = lw * 1.4;
    this.height.stroke(path);
  }
}

const hexRgb = (hex: string): [number, number, number] => [
  parseInt(hex.slice(1, 3), 16),
  parseInt(hex.slice(3, 5), 16),
  parseInt(hex.slice(5, 7), 16),
];
const rgba = (hex: string, a: number): string => {
  const [r, g, b] = hexRgb(hex);
  return `rgba(${r},${g},${b},${a})`;
};

// ── Art ───────────────────────────────────────────────────────────────

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
  /** A corner radius, if the art sits in a window. */
  r?: number;
}

const clipTo = (ctx: Ctx, box: Box) => {
  ctx.beginPath();
  ctx.roundRect(box.x, box.y, box.w, box.h, box.r ?? 0);
  ctx.clip();
};

const paintArt = (l: Layers, input: ComposeInput, box: Box) => {
  const { settings: s, text, upload } = input;
  // Crop: the art is painted bigger than the box and panned inside it.
  const zoom = s.artZoom;
  const wide = box.w * zoom;
  const tall = box.h * zoom;
  const px = box.x + (box.w - wide) * (0.5 + s.artX * 0.5);
  const py = box.y + (box.h - tall) * (0.5 + s.artY * 0.5);

  for (const ctx of [l.color, l.bare, l.height, l.through]) {
    ctx.save();
    clipTo(ctx, box);
  }

  if (upload) {
    const size = imageSize(upload);
    const k = Math.max(wide / size.w, tall / size.h);
    const dw = size.w * k;
    const dh = size.h * k;
    const dx = px + (wide - dw) / 2;
    const dy = py + (tall - dh) / 2;
    // Transparent pixels are bare foil on the stock. Opaque ones print.
    l.bare.fillStyle = "#fff";
    l.bare.fillRect(box.x, box.y, box.w, box.h);
    // The mask canvases have no alpha, so "cut" with the image's silhouette.
    const silhouette = silhouetteOf(upload, Math.round(dw), Math.round(dh));
    l.bare.globalCompositeOperation = "multiply";
    l.bare.drawImage(silhouette.inverse, dx, dy, dw, dh);
    l.bare.globalCompositeOperation = "source-over";
    // Everything outside the image's rectangle stays bare foil (above).
    l.color.drawImage(upload, dx, dy, dw, dh);
    // Foil through the print follows its light parts.
    l.through.drawImage(silhouette.luma, dx, dy, dw, dh);
  } else {
    const paint = ART_PAINTERS[s.art] ?? ART_PAINTERS.none;
    const target: ArtTarget = {
      color: l.color,
      foil: l.through,
      x: px,
      y: py,
      w: wide,
      h: tall,
      letter: ((text.title || text.eyebrow || "A").trim()[0] ?? "A").toUpperCase(),
      fontFamily: l.family,
    };
    if (s.art !== "none") {
      paint(target);
    } else {
      // Bare foil: no print at all, the stock's colour tints it.
      l.bare.fillStyle = "#fff";
      l.bare.fillRect(box.x, box.y, box.w, box.h);
    }
  }

  for (const ctx of [l.color, l.bare, l.height, l.through]) ctx.restore();
};

const imageSize = (img: CanvasImageSource): { w: number; h: number } => {
  if (img instanceof HTMLImageElement) return { w: img.naturalWidth, h: img.naturalHeight };
  if (img instanceof HTMLVideoElement) return { w: img.videoWidth, h: img.videoHeight };
  const sized = img as { width: number | SVGAnimatedLength; height: number | SVGAnimatedLength };
  return { w: Number(sized.width) || 1, h: Number(sized.height) || 1 };
};

/** Two greyscale copies of the upload: its inverted alpha and its luminance. */
const silhouetteOf = (
  img: CanvasImageSource,
  w: number,
  h: number,
): { inverse: HTMLCanvasElement; luma: HTMLCanvasElement } => {
  const cw = Math.max(2, Math.min(w, 1400));
  const ch = Math.max(2, Math.min(h, 1400));
  const scratch = document.createElement("canvas");
  scratch.width = cw;
  scratch.height = ch;
  const sc = scratch.getContext("2d");
  const inverse = canvasOf("upload-inverse", cw, ch);
  const luma = canvasOf("upload-luma", cw, ch);
  const ic = ctxOf(inverse);
  const lc = ctxOf(luma);
  if (!sc) return { inverse, luma };
  // Inverted alpha: white where transparent, black where the image has ink.
  sc.drawImage(img, 0, 0, cw, ch);
  sc.globalCompositeOperation = "source-in";
  sc.fillStyle = "#000";
  sc.fillRect(0, 0, cw, ch);
  ic.fillStyle = "#fff";
  ic.fillRect(0, 0, cw, ch);
  ic.drawImage(scratch, 0, 0);
  // Luminance on black, a touch lifted: dark ink keeps a little shimmer.
  lc.fillStyle = "#000";
  lc.fillRect(0, 0, cw, ch);
  lc.drawImage(img, 0, 0, cw, ch);
  lc.globalCompositeOperation = "saturation";
  lc.fillStyle = "#000";
  lc.fillRect(0, 0, cw, ch);
  lc.globalCompositeOperation = "lighter";
  lc.fillStyle = "#262626";
  lc.fillRect(0, 0, cw, ch);
  return { inverse, luma };
};

/** Fade the print and its foil into the stock with a gradient scrim. */
const scrim = (
  l: Layers,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  strength: number,
  box: Box = { x: 0, y: 0, w: l.w, h: l.h },
) => {
  const make = (ctx: Ctx, col: (a: number) => string) => {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, col(0));
    g.addColorStop(0.5, col(strength * 0.62));
    g.addColorStop(1, col(strength));
    return g;
  };
  l.color.fillStyle = make(l.color, (a) => rgba(l.settings.stock, a));
  l.color.fillRect(box.x, box.y, box.w, box.h);
  l.through.fillStyle = make(l.through, (a) => `rgba(0,0,0,${a})`);
  l.through.fillRect(box.x, box.y, box.w, box.h);
  l.bare.fillStyle = make(l.bare, (a) => `rgba(0,0,0,${a})`);
  l.bare.fillRect(box.x, box.y, box.w, box.h);
};

/** Wrap to lines that fit `width`. */
const wrap = (ctx: Ctx, str: string, width: number): string[] => {
  const lines: string[] = [];
  for (const para of str.split("\n")) {
    let line = "";
    for (const word of para.split(/\s+/)) {
      const next = line ? `${line} ${word}` : word;
      if (ctx.measureText(next).width > width && line) {
        lines.push(line);
        line = word;
      } else {
        line = next;
      }
    }
    if (line) lines.push(line);
  }
  return lines;
};

// ── Small furniture ───────────────────────────────────────────────────

/** A contact chip: foil, with its pads raised. */
const chip = (l: Layers, x: number, y: number, w: number, h: number) => {
  const r = h * 0.16;
  const path = new Path2D();
  path.roundRect(x, y, w, h, r);
  l.color.fillStyle = "#e4c98e";
  l.color.fill(path);
  l.bare.fillStyle = "#fff";
  l.bare.fill(path);
  l.through.fillStyle = "#000";
  l.through.fill(path);
  l.height.fillStyle = "#777";
  l.height.fill(path);
  const lw = Math.max(1, h * 0.03);
  const lines = new Path2D();
  lines.moveTo(x, y + h * 0.34);
  lines.lineTo(x + w * 0.3, y + h * 0.34);
  lines.moveTo(x, y + h * 0.66);
  lines.lineTo(x + w * 0.3, y + h * 0.66);
  lines.moveTo(x + w, y + h * 0.34);
  lines.lineTo(x + w * 0.7, y + h * 0.34);
  lines.moveTo(x + w, y + h * 0.66);
  lines.lineTo(x + w * 0.7, y + h * 0.66);
  lines.moveTo(x + w * 0.5, y);
  lines.lineTo(x + w * 0.5, y + h * 0.26);
  lines.moveTo(x + w * 0.5, y + h);
  lines.lineTo(x + w * 0.5, y + h * 0.74);
  lines.roundRect(x + w * 0.3, y + h * 0.26, w * 0.4, h * 0.48, h * 0.1);
  l.color.strokeStyle = "rgba(60,40,10,0.65)";
  l.color.lineWidth = lw;
  l.color.stroke(lines);
  l.height.strokeStyle = "#222";
  l.height.lineWidth = lw * 1.6;
  l.height.stroke(lines);
};

/** The hologram patch: a small full-foil rosette with raised lines. */
const patch = (l: Layers, x: number, y: number, w: number, h: number) => {
  const path = new Path2D();
  path.roundRect(x, y, w, h, h * 0.14);
  l.color.fillStyle = "#e9edf4";
  l.color.fill(path);
  l.bare.fillStyle = "#fff";
  l.bare.fill(path);
  l.through.fillStyle = "#000";
  l.through.fill(path);
  l.height.save();
  l.height.clip(path);
  l.height.strokeStyle = "#aaa";
  l.height.lineWidth = Math.max(1, h * 0.012);
  const cx = x + w / 2;
  const cy = y + h / 2;
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI;
    l.height.beginPath();
    l.height.ellipse(cx, cy, w * 0.62, h * 0.22, a, 0, Math.PI * 2);
    l.height.stroke();
  }
  l.height.restore();
};

/** A barcode in foil. */
const barcode = (l: Layers, x: number, y: number, w: number, h: number, seedText: string, vertical = false) => {
  let seed = 7;
  for (let i = 0; i < seedText.length; i++) seed = (seed * 31 + seedText.charCodeAt(i)) | 0;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) | 0;
    return ((seed >>> 8) & 0xffff) / 0xffff;
  };
  const length = vertical ? h : w;
  let at = 0;
  while (at < length) {
    const bar = length * (0.006 + rand() * 0.02);
    const gap = length * (0.006 + rand() * 0.014);
    const r = vertical
      ? { x, y: y + at, w, h: Math.min(bar, length - at) }
      : { x: x + at, y, w: Math.min(bar, length - at), h };
    l.color.fillStyle = l.settings.ink;
    l.color.fillRect(r.x, r.y, r.w, r.h);
    l.bare.fillStyle = "#fff";
    l.bare.fillRect(r.x, r.y, r.w, r.h);
    l.through.fillStyle = "#000";
    l.through.fillRect(r.x, r.y, r.w, r.h);
    at += bar + gap;
  }
};

// ── Templates ─────────────────────────────────────────────────────────

const panel = (l: Layers, box: Box, foil: number) => {
  const path = new Path2D();
  path.roundRect(box.x, box.y, box.w, box.h, box.r ?? 0);
  l.color.fillStyle = l.settings.stock;
  l.color.fill(path);
  l.bare.fillStyle = `rgb(${foil * 255},${foil * 255},${foil * 255})`;
  l.bare.fill(path);
  l.through.fillStyle = "#000";
  l.through.fill(path);
};

const trading = (l: Layers, input: ComposeInput) => {
  const { text } = input;
  const { w, h, u } = l;
  // A foil frame, an inner panel on top of it.
  l.color.fillStyle = l.settings.ink;
  l.color.fillRect(0, 0, w, h);
  l.bare.fillStyle = "#fff";
  l.bare.fillRect(0, 0, w, h);
  const m = 3.4 * u;
  panel(l, { x: m, y: m, w: w - m * 2, h: h - m * 2, r: 3.2 * u }, 0.035);

  l.text(text.title, 7.5 * u, 14.2 * u, { size: 7.8 * u, weight: 600, maxWidth: 62 * u, tracking: -0.01 });
  l.text(text.number, w - 7.5 * u, 13.8 * u, {
    size: 2.9 * u,
    weight: 500,
    align: "right",
    mono: true,
    finish: "ink",
    alpha: 0.75,
  });

  const art: Box = { x: 7.5 * u, y: 18 * u, w: 85 * u, h: 76 * u, r: 2 * u };
  paintArt(l, input, art);
  l.hairline(art.x, art.y, art.w, art.h, art.r ?? 0, 0.32 * u);

  l.text(text.eyebrow.toUpperCase(), 7.5 * u, 101 * u, {
    size: 2.5 * u,
    weight: 600,
    tracking: 0.14,
    maxWidth: 85 * u,
  });
  l.color.font = `400 ${3.6 * u}px ${l.family}`;
  const lines = wrap(l.color, text.subtitle.replace(/\n/g, " "), 85 * u).slice(0, 4);
  lines.forEach((line, i) => {
    l.text(line, 7.5 * u, (107.2 + i * 5.2) * u, {
      size: 3.6 * u,
      weight: 400,
      finish: "ink",
      alpha: 0.82,
    });
  });
  // Foot rule and a small star mark.
  const y = 129.4 * u;
  l.color.fillStyle = rgba(l.settings.ink, 0.35);
  l.color.fillRect(7.5 * u, y, 85 * u, 0.22 * u);
  l.bare.fillStyle = "#fff";
  l.bare.fillRect(7.5 * u, y, 85 * u, 0.22 * u);
  l.text(`${text.number}`, 7.5 * u, 133.6 * u, {
    size: 2 * u,
    mono: true,
    weight: 500,
    finish: "ink",
    alpha: 0.6,
  });
  l.text("HOLO", w - 7.5 * u, 133.6 * u, {
    size: 2.1 * u,
    weight: 700,
    align: "right",
    tracking: 0.2,
    finish: "foil",
  });
};

const fullart = (l: Layers, input: ComposeInput) => {
  const { text } = input;
  const { w, h, u } = l;
  paintArt(l, input, { x: 0, y: 0, w, h });
  scrim(l, 0, h * 0.5, 0, h, 0.9);
  scrim(l, 0, h * 0.18, 0, 0, 0.5);
  const m = 3 * u;
  l.hairline(m, m, w - m * 2, h - m * 2, 3.4 * u, 0.3 * u);

  l.text(text.eyebrow.toUpperCase(), 8 * u, 10.8 * u, { size: 2.7 * u, weight: 600, tracking: 0.14, maxWidth: 60 * u });
  l.text(text.number, w - 8 * u, 10.8 * u, { size: 2.7 * u, mono: true, weight: 500, align: "right", finish: "ink", alpha: 0.85 });
  l.color.font = `400 ${3.6 * u}px ${l.family}`;
  const lines = wrap(l.color, text.subtitle.replace(/\n/g, " "), 82 * u).slice(0, 2);
  const bottom = h - 8.4 * u;
  lines.forEach((line, i) => {
    l.text(line, 8 * u, bottom - (lines.length - 1 - i) * 5 * u, {
      size: 3.6 * u,
      weight: 400,
      finish: "ink",
      alpha: 0.86,
    });
  });
  l.text(text.title, 8 * u, bottom - lines.length * 5 * u - 1.4 * u, {
    size: 12 * u,
    weight: 600,
    maxWidth: 84 * u,
    tracking: -0.015,
  });
};

const membership = (l: Layers, input: ComposeInput) => {
  const { text } = input;
  const { w, h, u } = l;
  paintArt(l, input, { x: 0, y: 0, w, h });
  scrim(l, w * 0.55, 0, 0, 0, 0.72);
  scrim(l, 0, h * 0.3, 0, h, 0.92);

  l.text(text.eyebrow.toUpperCase(), 6.5 * u, 9.4 * u, { size: 3.1 * u, weight: 600, tracking: 0.18, maxWidth: 60 * u });
  chip(l, 6.5 * u, 17 * u, 11.2 * u, 8.6 * u);

  // The number is raised, bank-card style — whatever the finish.
  l.text(text.number, 6.5 * u, 39 * u, {
    size: 5.6 * u,
    mono: true,
    weight: 500,
    tracking: 0.04,
    maxWidth: 87 * u,
    finish: "emboss",
  });
  l.text(text.title.toUpperCase(), 6.5 * u, 54.8 * u, { size: 3.3 * u, weight: 600, tracking: 0.12, maxWidth: 58 * u });
  l.text(text.subtitle.split("\n")[0], 6.5 * u, 48.2 * u, { size: 2.4 * u, weight: 500, finish: "ink", alpha: 0.72, maxWidth: 58 * u });

  patch(l, w - 18.5 * u, h - 14 * u, 12 * u, 8.4 * u);
};

const pricing = (l: Layers, input: ComposeInput) => {
  const { text } = input;
  const { w, h, u } = l;
  paintArt(l, input, { x: 0, y: 0, w, h: h * 0.62 });
  scrim(l, 0, h * 0.18, 0, h * 0.62, 1, { x: 0, y: 0, w, h: h * 0.62 + 1 });
  const m = 3 * u;
  l.hairline(m, m, w - m * 2, h - m * 2, 3.4 * u, 0.3 * u);

  // The tier in a stamped pill.
  l.text(text.eyebrow.toUpperCase(), 9 * u, 12 * u, { size: 3 * u, weight: 700, tracking: 0.2, maxWidth: 50 * u });
  l.text(text.number, w - 9 * u, 12 * u, { size: 2.6 * u, weight: 500, align: "right", finish: "ink", alpha: 0.8, maxWidth: 34 * u });

  l.text(text.title, 9 * u, 76 * u, { size: 25 * u, weight: 600, tracking: -0.03, maxWidth: 82 * u });
  const lines = text.subtitle.split("\n").filter(Boolean).slice(0, 5);
  lines.forEach((line, i) => {
    const y = (88 + (i ? 3.4 : 0) + i * 7.8) * u;
    if (i === 0) {
      l.text(line, 9 * u, y, { size: 3.6 * u, weight: 500, finish: "ink", alpha: 0.72, maxWidth: 82 * u });
      return;
    }
    // A stamped tick, then the line.
    const tick = new Path2D();
    const s = 1.3 * u;
    tick.moveTo(9 * u, y - s * 0.7);
    tick.lineTo(9 * u + s * 0.8, y);
    tick.lineTo(9 * u + s * 2.2, y - s * 1.7);
    l.color.strokeStyle = l.settings.ink;
    l.color.lineWidth = 0.42 * u;
    l.color.lineCap = "round";
    l.color.stroke(tick);
    l.bare.strokeStyle = "#fff";
    l.bare.lineWidth = 0.42 * u;
    l.bare.lineCap = "round";
    l.bare.stroke(tick);
    l.text(line, 14 * u, y, { size: 4 * u, weight: 500, finish: "ink", alpha: 0.95, maxWidth: 76 * u });
  });
};

const ticket = (l: Layers, input: ComposeInput) => {
  const { text } = input;
  const { w, h, u } = l;
  // Main part: art. Stub: stock with a foil hairline.
  const stubX = 74 * u;
  paintArt(l, input, { x: 0, y: 0, w: stubX, h });
  scrim(l, 0, h * 0.2, 0, h, 0.88, { x: 0, y: 0, w: stubX, h });
  panel(l, { x: stubX, y: 0, w: w - stubX, h }, 0.1);

  // Perforation: dark dots in the print, dents in the height.
  const dots = 15;
  for (let i = 0; i <= dots; i++) {
    const y = (i / dots) * h;
    const r = 0.42 * u;
    for (const ctx of [l.color, l.bare, l.through, l.height]) {
      ctx.fillStyle = "#000";
      ctx.beginPath();
      ctx.arc(stubX, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  l.text(text.eyebrow, 5.5 * u, 8.6 * u, { size: 2.6 * u, weight: 500, tracking: 0.04, finish: "ink", alpha: 0.9, maxWidth: 62 * u });
  l.text(text.title, 5.5 * u, 33.2 * u, { size: 9.6 * u, weight: 600, tracking: -0.02, maxWidth: 64 * u });
  l.text(text.subtitle.split("\n")[0], 5.5 * u, 38.6 * u, { size: 2.7 * u, weight: 500, finish: "ink", alpha: 0.85, maxWidth: 64 * u });

  l.text(text.number, 80 * u, h - 4 * u, {
    size: 3.6 * u,
    weight: 600,
    mono: true,
    rotate: -Math.PI / 2,
    maxWidth: 35 * u,
  });
  barcode(l, 85.5 * u, 4 * u, 9 * u, h - 8 * u, text.number || "holo", true);
};

const badge = (l: Layers, input: ComposeInput) => {
  const { text } = input;
  const { w, u } = l;
  // A foil header band carrying the slot.
  const band = 22 * u;
  l.color.fillStyle = l.settings.ink;
  l.color.fillRect(0, 0, w, band);
  l.bare.fillStyle = "#fff";
  l.bare.fillRect(0, 0, w, band);
  l.height.fillStyle = "#222";
  l.height.fillRect(0, band - 0.2 * u, w, 0.4 * u);

  l.text(text.eyebrow.toUpperCase(), w / 2, band - 4.4 * u, {
    size: 3.4 * u,
    weight: 700,
    align: "center",
    tracking: 0.24,
    finish: "ink",
    color: l.settings.stock,
    maxWidth: 84 * u,
  });

  const art: Box = { x: 12 * u, y: 28 * u, w: 76 * u, h: 62 * u, r: 3 * u };
  paintArt(l, input, art);
  l.hairline(art.x, art.y, art.w, art.h, art.r ?? 0, 0.34 * u);

  l.text(text.title, w / 2, 103 * u, { size: 9.6 * u, weight: 600, align: "center", tracking: -0.01, maxWidth: 86 * u });
  l.text(text.subtitle.split("\n")[0], w / 2, 110 * u, {
    size: 4 * u,
    weight: 500,
    align: "center",
    finish: "ink",
    alpha: 0.82,
    maxWidth: 86 * u,
  });

  barcode(l, 12 * u, 117 * u, 52 * u, 13 * u, text.number || "holo");
  l.text(text.number, w - 12 * u, 130 * u, { size: 2.8 * u, mono: true, weight: 500, align: "right", finish: "ink", alpha: 0.75, maxWidth: 22 * u });
};

const TEMPLATE: Record<HoloTemplate, (l: Layers, input: ComposeInput) => void> = {
  trading,
  fullart,
  membership,
  pricing,
  ticket,
  badge,
};

/** The back: a rosette pressed into full foil, and the card's name small. */
const backSide = (l: Layers, input: ComposeInput) => {
  const { text } = input;
  const { w, h, u } = l;
  const unitBox = Math.min(w, h);
  l.bare.fillStyle = "#cfcfcf";
  l.bare.fillRect(0, 0, w, h);
  const cx = w / 2;
  const cy = h / 2;
  // Pressed rosette.
  const R = unitBox * 0.42;
  const curves = 54;
  l.height.strokeStyle = "#999";
  l.height.lineWidth = Math.max(1, unitBox * 0.0016);
  l.color.strokeStyle = rgba(l.settings.ink, 0.26);
  l.color.lineWidth = Math.max(1, unitBox * 0.0012);
  for (let i = 0; i < curves; i++) {
    const rot = (i / curves) * Math.PI * 2;
    for (const ctx of [l.height, l.color]) {
      ctx.beginPath();
      for (let k = 0; k <= 120; k++) {
        const t = (k / 120) * Math.PI * 2;
        const r = R * (0.6 + 0.4 * Math.sin(5 * t));
        const x = cx + Math.cos(t + rot) * r;
        const y = cy + Math.sin(t + rot) * r;
        if (k) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
      }
      ctx.stroke();
    }
  }
  // Seal.
  const seal = R * 0.34;
  const path = new Path2D();
  path.arc(cx, cy, seal, 0, Math.PI * 2);
  l.color.fillStyle = l.settings.stock;
  l.color.fill(path);
  l.bare.fillStyle = "#222";
  l.bare.fill(path);
  l.height.fillStyle = "#000";
  l.height.fill(path);
  l.hairline(cx - seal, cy - seal, seal * 2, seal * 2, seal, Math.max(1, unitBox * 0.003));
  const letter = ((text.title || text.eyebrow || "A").trim()[0] ?? "A").toUpperCase();
  l.text(letter, cx, cy + seal * 0.03, {
    size: seal * 1.05,
    weight: 600,
    align: "center",
    baseline: "middle",
    finish: "foil",
  });
  const inset = 4 * u;
  l.hairline(inset, inset, w - inset * 2, h - inset * 2, 3 * u, Math.max(1, 0.26 * u));
  l.text(text.eyebrow.toUpperCase(), cx, inset + unitBox * 0.07, {
    size: unitBox * 0.024,
    weight: 600,
    align: "center",
    tracking: 0.22,
    finish: "foil",
    maxWidth: w * 0.8,
  });
  l.text(text.number, cx, h - inset - unitBox * 0.045, {
    size: unitBox * 0.022,
    mono: true,
    weight: 500,
    align: "center",
    finish: "foil",
    maxWidth: w * 0.8,
  });
};

// ── Merge ─────────────────────────────────────────────────────────────

/** Write three greyscale canvases into one RGB canvas, channel by channel. */
const mergeMaps = (
  side: string,
  w: number,
  h: number,
  r: HTMLCanvasElement,
  g: HTMLCanvasElement,
  b: HTMLCanvasElement,
): HTMLCanvasElement => {
  const out = canvasOf(`${side}-maps`, w, h);
  const ctx = ctxOf(out);
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, w, h);
  const scratch = canvasOf(`${side}-scratch`, w, h);
  const sc = ctxOf(scratch);
  const channel = (from: HTMLCanvasElement, tint: string) => {
    sc.globalCompositeOperation = "source-over";
    sc.drawImage(from, 0, 0);
    sc.globalCompositeOperation = "multiply";
    sc.fillStyle = tint;
    sc.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = "lighter";
    ctx.drawImage(scratch, 0, 0);
  };
  channel(r, "#f00");
  channel(g, "#0f0");
  channel(b, "#00f");
  ctx.globalCompositeOperation = "source-over";
  return out;
};

const composeSide = (
  side: string,
  w: number,
  h: number,
  input: ComposeInput,
  draw: (l: Layers, input: ComposeInput) => void,
): SheetSide => {
  const l = new Layers(side, w, h, input.settings);
  draw(l, input);
  return {
    albedo: l.color.canvas,
    maps: mergeMaps(side, w, h, l.bare.canvas, l.height.canvas, l.through.canvas),
  };
};

/** Print both sides of the card for the template in `settings`. */
export const composeCard = (input: ComposeInput, aspect: { width: number; height: number }): CardSheets => {
  const longEdge = input.longEdge ?? DEFAULT_LONG_EDGE;
  const w = Math.max(16, Math.round(aspect.width * longEdge));
  const h = Math.max(16, Math.round(aspect.height * longEdge));
  const front = composeSide("front", w, h, input, TEMPLATE[input.settings.template]);
  return { front, back: input.frontOnly ? front : composeSide("back", w, h, input, backSide) };
};

/**
 * {@link composeCard} in two tasks: the front, a yield, then the back. Each
 * side is ~half of a re-print's main-thread time (two 1400 px sheets of art,
 * type and foil masks), so a preset switch no longer lands as one long task.
 */
export const composeCardAsync = async (
  input: ComposeInput,
  aspect: { width: number; height: number },
): Promise<CardSheets> => {
  const longEdge = input.longEdge ?? DEFAULT_LONG_EDGE;
  const w = Math.max(16, Math.round(aspect.width * longEdge));
  const h = Math.max(16, Math.round(aspect.height * longEdge));
  const front = composeSide("front", w, h, input, TEMPLATE[input.settings.template]);
  if (input.frontOnly) return { front, back: front };
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
  return { front, back: composeSide("back", w, h, input, backSide) };
};

/** A built-in art's little picture, for its tile (a data URL). */
export const artThumbnail = (art: string, letter: string, width: number, height: number): string => {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const mask = document.createElement("canvas");
  mask.width = width;
  mask.height = height;
  const color = canvas.getContext("2d");
  const foil = mask.getContext("2d");
  if (!color || !foil) return "";
  const paint = ART_PAINTERS[art];
  color.fillStyle = "#0b0b12";
  color.fillRect(0, 0, width, height);
  paint?.({ color, foil, x: 0, y: 0, w: width, h: height, letter, fontFamily: displayFamily() });
  return canvas.toDataURL("image/webp", 0.82);
};

