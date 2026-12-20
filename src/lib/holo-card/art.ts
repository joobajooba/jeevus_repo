/**
 * Holo Card — the built-in artwork, painted in code (original, no assets).
 *
 * A painter draws into two canvases at once: `color` is the print; `foil` is a
 * greyscale mask of how much foil comes through it, so each picture decides
 * where it shimmers (an eclipse's corona, the facets of a low-poly fox). Every
 * painter works in the box it is given, from a fixed seed, so a look always
 * rebuilds the same picture at any size.
 */

export interface ArtTarget {
  color: CanvasRenderingContext2D;
  foil: CanvasRenderingContext2D;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Used by the monogram. */
  letter: string;
  /** Display font family for the monogram. */
  fontFamily: string;
}

const rng = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const grey = (v: number): string => {
  const c = Math.round(Math.min(1, Math.max(0, v)) * 255);
  return `rgb(${c},${c},${c})`;
};

const rect = (ctx: CanvasRenderingContext2D, t: ArtTarget, fill: string | CanvasGradient) => {
  ctx.fillStyle = fill;
  ctx.fillRect(t.x, t.y, t.w, t.h);
};

const vertical = (
  ctx: CanvasRenderingContext2D,
  t: ArtTarget,
  stops: readonly (readonly [number, string])[],
): CanvasGradient => {
  const g = ctx.createLinearGradient(0, t.y, 0, t.y + t.h);
  for (const [at, c] of stops) g.addColorStop(at, c);
  return g;
};

const radial = (
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  stops: readonly (readonly [number, string])[],
): CanvasGradient => {
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
  for (const [at, c] of stops) g.addColorStop(at, c);
  return g;
};

/** The "contain" radius of the box — pictures compose around it. */
const unit = (t: ArtTarget) => Math.min(t.w, t.h);

// ── Eclipse ───────────────────────────────────────────────────────────

const eclipse = (t: ArtTarget) => {
  const { color: c, foil: f } = t;
  const u = unit(t);
  const cx = t.x + t.w / 2;
  const cy = t.y + t.h * 0.42;
  const r = u * 0.26;
  const rand = rng(11);

  rect(c, t, vertical(c, t, [
    [0, "#07051a"],
    [0.42, "#2a0f4a"],
    [0.72, "#a22a5e"],
    [0.88, "#ff7a3d"],
    [1, "#ffc36b"],
  ]));
  rect(f, t, grey(0.42));

  // Stars.
  c.fillStyle = "#fff";
  for (let i = 0; i < 180; i++) {
    const sx = t.x + rand() * t.w;
    const sy = t.y + rand() * t.h * 0.55;
    c.globalAlpha = rand() * 0.8;
    const s = (0.4 + rand()) * u * 0.0024;
    c.fillRect(sx, sy, s, s);
  }
  c.globalAlpha = 1;

  // Corona: a soft bloom, then rays of uneven length.
  c.globalCompositeOperation = "lighter";
  c.fillStyle = radial(c, cx, cy, r * 3.3, [
    [0.25, "rgba(255,190,130,0.85)"],
    [0.42, "rgba(255,92,120,0.34)"],
    [1, "rgba(120,40,200,0)"],
  ]);
  c.fillRect(t.x, t.y, t.w, t.h);
  f.fillStyle = radial(f, cx, cy, r * 2.6, [
    [0.3, grey(1)],
    [1, grey(0.42)],
  ]);
  f.fillRect(t.x, t.y, t.w, t.h);

  const rays = 300;
  for (let i = 0; i < rays; i++) {
    const a = (i / rays) * Math.PI * 2 + rand() * 0.012;
    const wave = 0.5 + 0.5 * Math.sin(a * 7 + 1.3) * Math.sin(a * 3);
    const len = r * (1.06 + 0.5 * wave + rand() * rand() * 1.6);
    c.strokeStyle = `rgba(255,${190 + rand() * 60},${150 + rand() * 90},${0.1 + rand() * 0.42})`;
    c.lineWidth = u * 0.0016;
    c.beginPath();
    c.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    c.lineTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len);
    c.stroke();
  }
  c.globalCompositeOperation = "source-over";

  // Orbits.
  for (let i = 0; i < 3; i++) {
    const rr = r * (1.62 + i * 0.52);
    c.strokeStyle = `rgba(255,230,210,${0.32 - i * 0.08})`;
    c.lineWidth = u * 0.0018;
    c.beginPath();
    c.arc(cx, cy, rr, 0, Math.PI * 2);
    c.stroke();
    f.strokeStyle = grey(1);
    f.lineWidth = u * 0.003;
    f.beginPath();
    f.arc(cx, cy, rr, 0, Math.PI * 2);
    f.stroke();
  }

  // The dead sun, with a hairline of light.
  c.fillStyle = "#020106";
  c.beginPath();
  c.arc(cx, cy, r, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = "rgba(255,240,220,0.95)";
  c.lineWidth = u * 0.004;
  c.stroke();
  f.fillStyle = grey(0);
  f.beginPath();
  f.arc(cx, cy, r, 0, Math.PI * 2);
  f.fill();

  // The ground: two ridges.
  const ridge = (base: number, amp: number, col: string, foilV: number, phase: number) => {
    const path = new Path2D();
    path.moveTo(t.x, t.y + t.h);
    for (let i = 0; i <= 80; i++) {
      const k = i / 80;
      const y =
        t.y +
        t.h * base +
        Math.sin(k * 9 + phase) * amp * t.h +
        Math.sin(k * 23 + phase * 2) * amp * 0.3 * t.h;
      path.lineTo(t.x + k * t.w, y);
    }
    path.lineTo(t.x + t.w, t.y + t.h);
    path.closePath();
    c.fillStyle = col;
    c.fill(path);
    f.fillStyle = grey(foilV);
    f.fill(path);
  };
  ridge(0.84, 0.014, "#3b0d2b", 0.18, 1.2);
  ridge(0.9, 0.012, "#0b0410", 0.05, 3.4);
};

// ── Fox ───────────────────────────────────────────────────────────────

/** Half of a low-poly fox head on a 100 × 100 grid (mirrored about x = 50). */
const FOX: readonly { p: readonly number[]; c: string; f: number }[] = [
  { p: [18, 8, 15, 42, 30, 34], c: "#ee7b2c", f: 0.55 },
  { p: [18, 8, 30, 34, 38, 30], c: "#b5461a", f: 0.25 },
  { p: [22, 21, 29, 32, 22, 36], c: "#2c1319", f: 0.0 },
  { p: [38, 30, 50, 34, 42, 48], c: "#f48d3c", f: 0.9 },
  { p: [50, 34, 50, 57, 42, 48], c: "#d9651f", f: 0.35 },
  { p: [30, 34, 38, 30, 42, 48], c: "#e8742a", f: 0.6 },
  { p: [15, 42, 30, 34, 42, 48], c: "#f79a48", f: 1.0 },
  { p: [15, 42, 42, 48, 28, 58], c: "#d45f1e", f: 0.3 },
  { p: [15, 42, 28, 58, 6, 63], c: "#fdeeda", f: 0.85 },
  { p: [6, 63, 28, 58, 30, 73], c: "#f4d6b2", f: 0.55 },
  { p: [28, 58, 42, 48, 40, 66], c: "#b84d1a", f: 0.15 },
  { p: [28, 58, 40, 66, 30, 73], c: "#fff5e8", f: 1.0 },
  { p: [30, 73, 40, 66, 50, 89], c: "#f3d5b0", f: 0.5 },
  { p: [40, 66, 50, 57, 50, 81], c: "#ea7a2c", f: 0.65 },
  { p: [42, 48, 50, 57, 40, 66], c: "#a84316", f: 0.1 },
  { p: [40, 66, 50, 81, 50, 89], c: "#fff5e8", f: 0.9 },
  { p: [30, 73, 50, 89, 50, 97], c: "#d6bb98", f: 0.3 },
];

const fox = (t: ArtTarget) => {
  const { color: c, foil: f } = t;
  const u = unit(t) * 0.86;
  const ox = t.x + (t.w - u) / 2;
  const oy = t.y + (t.h - u) / 2 + u * 0.01;
  const cx = t.x + t.w / 2;
  const cy = t.y + t.h * 0.52;
  const R = Math.hypot(t.w, t.h) * 0.62;

  rect(c, t, radial(c, cx, cy, R, [
    [0, "#7c3bb5"],
    [0.4, "#35206e"],
    [1, "#0a0a24"],
  ]));
  rect(f, t, grey(0.85));

  // A sunburst behind the head.
  const rays = 24;
  c.save();
  for (let i = 0; i < rays; i++) {
    if (i % 2) continue;
    const a0 = (i / rays) * Math.PI * 2 - 0.1;
    const a1 = ((i + 1) / rays) * Math.PI * 2 - 0.1;
    const p = new Path2D();
    p.moveTo(cx, cy);
    p.lineTo(cx + Math.cos(a0) * R, cy + Math.sin(a0) * R);
    p.lineTo(cx + Math.cos(a1) * R, cy + Math.sin(a1) * R);
    p.closePath();
    c.fillStyle = "rgba(255,160,220,0.08)";
    c.fill(p);
    f.fillStyle = grey(1);
    f.fill(p);
  }
  c.restore();

  c.fillStyle = radial(c, cx, cy, u * 0.5, [
    [0, "rgba(255,170,100,0.55)"],
    [1, "rgba(255,120,120,0)"],
  ]);
  c.fillRect(t.x, t.y, t.w, t.h);

  const tri = (ctx: CanvasRenderingContext2D, fill: string, p: readonly number[], mirror: boolean) => {
    const X = (x: number) => ox + (mirror ? 100 - x : x) * 0.01 * u;
    const Y = (y: number) => oy + y * 0.01 * u;
    ctx.fillStyle = fill;
    ctx.strokeStyle = fill;
    ctx.lineWidth = Math.max(1, u * 0.0014);
    ctx.beginPath();
    ctx.moveTo(X(p[0]), Y(p[1]));
    ctx.lineTo(X(p[2]), Y(p[3]));
    ctx.lineTo(X(p[4]), Y(p[5]));
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  };
  for (const mirror of [false, true]) {
    for (const facet of FOX) {
      tri(c, facet.c, facet.p, mirror);
      tri(f, grey(facet.f * (mirror ? 0.75 : 1)), facet.p, mirror);
    }
    // The eye.
    tri(c, "#110814", [29, 49, 41, 53, 35, 57], mirror);
    tri(f, grey(0), [29, 49, 41, 53, 35, 57], mirror);
    tri(c, "#ffe29a", [31.6, 50.6, 36, 52, 33.6, 53.6], mirror);
    tri(f, grey(1), [31.6, 50.6, 36, 52, 33.6, 53.6], mirror);
  }
  // The nose.
  tri(c, "#160a10", [45, 80, 55, 80, 50, 88], false);
  tri(f, grey(0), [45, 80, 55, 80, 50, 88], false);
};

// ── Orb ───────────────────────────────────────────────────────────────

const orb = (t: ArtTarget) => {
  const { color: c, foil: f } = t;
  const u = unit(t);
  const cx = t.x + t.w / 2;
  const cy = t.y + t.h * 0.44;
  const r = u * 0.34;

  rect(c, t, vertical(c, t, [
    [0, "#0a0d24"],
    [0.55, "#1b2460"],
    [0.74, "#5a2c86"],
    [0.78, "#090a16"],
    [1, "#020208"],
  ]));
  rect(f, t, grey(0.92));

  c.fillStyle = radial(c, cx, cy, r * 2.3, [
    [0.4, "rgba(120,160,255,0.38)"],
    [1, "rgba(80,60,200,0)"],
  ]);
  c.fillRect(t.x, t.y, t.w, t.h);

  // The floor's reflection.
  c.save();
  c.beginPath();
  c.rect(t.x, t.y + t.h * 0.78, t.w, t.h * 0.22);
  c.clip();
  c.translate(cx, t.y + t.h * 0.78);
  c.scale(1, 0.42);
  c.fillStyle = radial(c, 0, r * 0.75, r * 1.05, [
    [0, "rgba(180,200,255,0.5)"],
    [1, "rgba(60,60,140,0)"],
  ]);
  c.fillRect(-t.w, -t.h, t.w * 2, t.h * 2);
  c.restore();

  // A chrome sphere: dark band across a bright sky, hot rim below.
  c.save();
  const sphere = new Path2D();
  sphere.arc(cx, cy, r, 0, Math.PI * 2);
  c.clip(sphere);
  const body = c.createLinearGradient(0, cy - r, 0, cy + r);
  body.addColorStop(0, "#f7f9ff");
  body.addColorStop(0.3, "#a9bdf0");
  body.addColorStop(0.47, "#3b4b9a");
  body.addColorStop(0.51, "#05060f");
  body.addColorStop(0.62, "#1a163c");
  body.addColorStop(0.82, "#c55bb4");
  body.addColorStop(1, "#ffe0c2");
  c.fillStyle = body;
  c.fillRect(cx - r, cy - r, r * 2, r * 2);
  c.fillStyle = radial(c, cx, cy, r, [
    [0.62, "rgba(0,0,0,0)"],
    [1, "rgba(0,0,10,0.82)"],
  ]);
  c.fillRect(cx - r, cy - r, r * 2, r * 2);
  c.fillStyle = radial(c, cx - r * 0.38, cy - r * 0.48, r * 0.5, [
    [0, "rgba(255,255,255,0.98)"],
    [1, "rgba(255,255,255,0)"],
  ]);
  c.fillRect(cx - r, cy - r, r * 2, r * 2);
  c.restore();

  f.fillStyle = radial(f, cx, cy, r, [
    [0, grey(0.45)],
    [0.8, grey(0.75)],
    [1, grey(0.2)],
  ]);
  f.fill(sphere);

  // A ring in the plane of the floor.
  c.strokeStyle = "rgba(255,255,255,0.75)";
  c.lineWidth = u * 0.003;
  c.beginPath();
  c.ellipse(cx, cy + r * 0.05, r * 1.42, r * 0.34, -0.24, 0.12, Math.PI + 0.1);
  c.stroke();
  f.strokeStyle = grey(1);
  f.lineWidth = u * 0.005;
  f.beginPath();
  f.ellipse(cx, cy + r * 0.05, r * 1.42, r * 0.34, -0.24, 0.12, Math.PI + 0.1);
  f.stroke();
};

// ── Nebula ────────────────────────────────────────────────────────────

const noise2 = (size: number, seed: number) => {
  const rand = rng(seed);
  const grid = new Float32Array(size * size);
  for (let i = 0; i < grid.length; i++) grid[i] = rand();
  return (x: number, y: number) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const fx = x - xi;
    const fy = y - yi;
    const u = fx * fx * (3 - 2 * fx);
    const v = fy * fy * (3 - 2 * fy);
    const at = (a: number, b: number) => grid[((b & (size - 1)) * size + (a & (size - 1))) | 0];
    const top = at(xi, yi) * (1 - u) + at(xi + 1, yi) * u;
    const bot = at(xi, yi + 1) * (1 - u) + at(xi + 1, yi + 1) * u;
    return top * (1 - v) + bot * v;
  };
};

const nebula = (t: ArtTarget) => {
  const { color: c, foil: f } = t;
  // Per pixel on a small buffer, scaled up: it is all soft.
  const bw = 260;
  const bh = Math.max(2, Math.round((bw * t.h) / t.w));
  const buf = document.createElement("canvas");
  buf.width = bw;
  buf.height = bh;
  const ctx = buf.getContext("2d");
  if (!ctx) return;
  const mask = document.createElement("canvas");
  mask.width = bw;
  mask.height = bh;
  const mtx = mask.getContext("2d");
  if (!mtx) return;
  const img = ctx.createImageData(bw, bh);
  const mimg = mtx.createImageData(bw, bh);
  const n = noise2(256, 5);
  const fbm = (x: number, y: number) => {
    let s = 0;
    let a = 0.5;
    for (let i = 0; i < 5; i++) {
      s += a * n(x, y);
      const nx = x * 1.75 + y * 1.1 + 13;
      y = y * 1.75 - x * 1.1 + 7;
      x = nx;
      a *= 0.5;
    }
    return s;
  };
  const mix = (a: number, b: number, k: number) => a + (b - a) * k;
  for (let y = 0; y < bh; y++) {
    for (let x = 0; x < bw; x++) {
      const u = (x / bw) * 3.1;
      const v = (y / bw) * 3.1;
      const w = fbm(u + 2, v + 7);
      const d = fbm(u + w * 2.2, v + w * 1.6);
      const e = fbm(u * 1.4 + 30, v * 1.4 - d * 1.6);
      const dust = Math.pow(Math.max(0, d - 0.3) * 2.0, 2);
      const hot = Math.pow(Math.max(0, e - 0.4) * 2.4, 2.4) * dust * 3;
      const r = mix(5, 255, Math.min(1, dust * 0.8 + hot));
      const g = mix(8, 90, dust) + hot * 180;
      const b = mix(30, 220, Math.min(1, dust * 1.2)) + hot * 70;
      const i = (y * bw + x) * 4;
      img.data[i] = Math.min(255, r);
      img.data[i + 1] = Math.min(255, g);
      img.data[i + 2] = Math.min(255, b);
      img.data[i + 3] = 255;
      const m = Math.min(255, 40 + dust * 280 + hot * 240);
      mimg.data[i] = m;
      mimg.data[i + 1] = m;
      mimg.data[i + 2] = m;
      mimg.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  mtx.putImageData(mimg, 0, 0);
  c.imageSmoothingQuality = "high";
  f.imageSmoothingQuality = "high";
  c.drawImage(buf, t.x, t.y, t.w, t.h);
  f.drawImage(mask, t.x, t.y, t.w, t.h);
  // Stars on top, with foil.
  const rand = rng(77);
  const u = unit(t);
  for (let i = 0; i < 240; i++) {
    const sx = t.x + rand() * t.w;
    const sy = t.y + rand() * t.h;
    const s = (0.3 + rand() * rand() * 2.2) * u * 0.0022;
    c.fillStyle = `rgba(255,${230 + rand() * 25},${220 + rand() * 35},${0.4 + rand() * 0.6})`;
    c.beginPath();
    c.arc(sx, sy, s, 0, Math.PI * 2);
    c.fill();
    f.fillStyle = grey(1);
    f.beginPath();
    f.arc(sx, sy, s, 0, Math.PI * 2);
    f.fill();
  }
};

// ── Dunes ─────────────────────────────────────────────────────────────

const dunes = (t: ArtTarget) => {
  const { color: c, foil: f } = t;
  const u = unit(t);
  const cx = t.x + t.w * 0.62;
  const cy = t.y + t.h * 0.42;

  rect(c, t, vertical(c, t, [
    [0, "#231546"],
    [0.3, "#7a2f6b"],
    [0.55, "#f06a4f"],
    [0.72, "#ffc677"],
  ]));
  rect(f, t, grey(0.5));

  c.fillStyle = radial(c, cx, cy, u * 0.72, [
    [0.15, "rgba(255,226,170,0.9)"],
    [1, "rgba(255,150,90,0)"],
  ]);
  c.fillRect(t.x, t.y, t.w, t.h);
  c.fillStyle = "#fff4d2";
  c.beginPath();
  c.arc(cx, cy, u * 0.13, 0, Math.PI * 2);
  c.fill();
  f.fillStyle = grey(1);
  f.beginPath();
  f.arc(cx, cy, u * 0.13, 0, Math.PI * 2);
  f.fill();

  const layers = 6;
  for (let i = 0; i < layers; i++) {
    const k = i / (layers - 1);
    const base = 0.5 + k * 0.42;
    const amp = 0.06 - k * 0.012;
    const phase = 1.7 + i * 2.3;
    const path = new Path2D();
    const crest: [number, number][] = [];
    path.moveTo(t.x, t.y + t.h);
    for (let j = 0; j <= 60; j++) {
      const a = j / 60;
      const y =
        t.y +
        t.h * base +
        Math.sin(a * (2.3 + i * 0.4) * Math.PI + phase) * amp * t.h +
        Math.sin(a * 9 + phase * 1.4) * amp * 0.22 * t.h;
      const x = t.x + a * t.w;
      path.lineTo(x, y);
      crest.push([x, y]);
    }
    path.lineTo(t.x + t.w, t.y + t.h);
    path.closePath();
    const g = c.createLinearGradient(0, t.y + t.h * (base - amp), 0, t.y + t.h * (base + 0.26));
    const warm = Math.round(235 - k * 200);
    const mid = Math.round(100 - k * 84);
    const blue = Math.round(84 - k * 56);
    g.addColorStop(0, `rgb(${warm},${mid},${blue})`);
    g.addColorStop(1, `rgb(${Math.round(warm * 0.26)},${Math.round(mid * 0.22)},${Math.round(blue * 0.5)})`);
    c.fillStyle = g;
    c.fill(path);
    f.fillStyle = grey(0.42 - k * 0.3);
    f.fill(path);
    // The lit crest.
    c.strokeStyle = `rgba(255,226,180,${0.5 - k * 0.3})`;
    c.lineWidth = u * 0.0024;
    f.strokeStyle = grey(1);
    f.lineWidth = u * 0.004;
    for (const ctx of [c, f]) {
      ctx.beginPath();
      crest.forEach(([x, y], j) => (j ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.stroke();
    }
  }
};

// ── Sigil ─────────────────────────────────────────────────────────────

const sigil = (t: ArtTarget) => {
  const { color: c, foil: f } = t;
  const u = unit(t);
  // On a wide card it sits right, clear of the type.
  const cx = t.x + t.w * (t.w > t.h * 1.2 ? 0.7 : 0.5);
  const cy = t.y + t.h / 2;
  const R = u * 0.46;

  rect(c, t, radial(c, cx, cy, Math.hypot(t.w, t.h) * 0.6, [
    [0, "#1a1712"],
    [1, "#050505"],
  ]));
  rect(f, t, grey(0.05));

  const both = (draw: (ctx: CanvasRenderingContext2D) => void, width: number) => {
    c.strokeStyle = "#f4dcae";
    c.lineWidth = width;
    f.strokeStyle = grey(1);
    f.lineWidth = width * 1.2;
    for (const ctx of [c, f]) {
      ctx.beginPath();
      draw(ctx);
      ctx.stroke();
    }
  };
  const circle = (r: number, w: number) =>
    both((x) => x.arc(cx, cy, r, 0, Math.PI * 2), w);
  const poly = (n: number, r: number, rot: number, w: number, step = 1) =>
    both((x) => {
      for (let i = 0; i <= n; i++) {
        const a = rot + (i * step * Math.PI * 2) / n;
        const px = cx + Math.cos(a) * r;
        const py = cy + Math.sin(a) * r;
        if (i) x.lineTo(px, py);
        else x.moveTo(px, py);
      }
    }, w);

  const thin = u * 0.0026;
  const mid = u * 0.0042;
  circle(R, mid);
  circle(R * 0.965, thin);
  circle(R * 0.62, thin);
  circle(R * 0.27, mid);
  poly(12, R * 0.965, -Math.PI / 2, thin, 5);
  poly(6, R * 0.62, -Math.PI / 2, mid);
  poly(6, R * 0.62, -Math.PI / 2, thin, 2);
  poly(3, R * 0.27, -Math.PI / 2, thin);
  poly(3, R * 0.27, Math.PI / 2, thin);

  // Tick marks and petals.
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * Math.PI * 2;
    const long = i % 6 === 0;
    both((x) => {
      x.moveTo(cx + Math.cos(a) * R * (long ? 1.03 : 1.015), cy + Math.sin(a) * R * (long ? 1.03 : 1.015));
      x.lineTo(cx + Math.cos(a) * R * 1.06, cy + Math.sin(a) * R * 1.06);
    }, thin);
  }
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    both((x) => x.arc(cx + Math.cos(a) * R * 0.445, cy + Math.sin(a) * R * 0.445, R * 0.175, 0, Math.PI * 2), thin * 0.8);
  }
  c.fillStyle = "#f4dcae";
  f.fillStyle = grey(1);
  for (const ctx of [c, f]) {
    ctx.beginPath();
    ctx.arc(cx, cy, R * 0.05, 0, Math.PI * 2);
    ctx.fill();
  }
};

// ── Aura ──────────────────────────────────────────────────────────────

const aura = (t: ArtTarget) => {
  const { color: c, foil: f } = t;
  rect(c, t, "#160f3a");
  rect(f, t, grey(0.72));
  const blobs: readonly (readonly [number, number, number, string, number])[] = [
    [0.18, 0.18, 0.9, "rgba(255,70,170,0.95)", 0.95],
    [0.88, 0.12, 0.8, "rgba(255,170,70,0.9)", 1],
    [0.8, 0.72, 0.92, "rgba(50,110,255,0.95)", 0.8],
    [0.12, 0.92, 0.8, "rgba(40,240,210,0.85)", 1],
    [0.52, 0.48, 0.5, "rgba(255,255,255,0.7)", 0.6],
  ];
  const big = Math.max(t.w, t.h);
  for (const [px, py, s, col, m] of blobs) {
    const x = t.x + t.w * px;
    const y = t.y + t.h * py;
    const transparent = col.replace(/[\d.]+\)$/, "0)");
    c.fillStyle = radial(c, x, y, big * s * 0.72, [
      [0, col],
      [1, transparent],
    ]);
    c.fillRect(t.x, t.y, t.w, t.h);
    f.fillStyle = radial(f, x, y, big * s * 0.5, [
      [0, `rgba(255,255,255,${m * 0.4})`],
      [1, "rgba(255,255,255,0)"],
    ]);
    f.fillRect(t.x, t.y, t.w, t.h);
  }
  // Fine concentric contours, like a pressed film.
  const u = unit(t);
  c.strokeStyle = "rgba(255,255,255,0.12)";
  c.lineWidth = u * 0.0018;
  f.strokeStyle = grey(1);
  f.lineWidth = u * 0.003;
  for (let i = 1; i < 14; i++) {
    const r = big * 0.075 * i;
    for (const ctx of [c, f]) {
      ctx.beginPath();
      ctx.ellipse(t.x + t.w * 0.5, t.y + t.h * 0.5, r, r * 0.86, 0.5, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
};

// ── Peaks ─────────────────────────────────────────────────────────────

const peaks = (t: ArtTarget) => {
  const { color: c, foil: f } = t;
  const u = unit(t);
  const rand = rng(23);

  rect(c, t, vertical(c, t, [
    [0, "#050a1e"],
    [0.45, "#123059"],
    [0.68, "#4a9bb0"],
    [0.82, "#b7efd9"],
  ]));
  rect(f, t, grey(0.6));

  // The aurora.
  c.globalCompositeOperation = "lighter";
  for (let i = 0; i < 90; i++) {
    const k = i / 90;
    const x = t.x + k * t.w;
    const y = t.y + t.h * (0.2 + 0.1 * Math.sin(k * 6.4 + 0.6) + 0.04 * Math.sin(k * 21));
    const len = t.h * (0.22 + 0.16 * Math.sin(k * 9 + 2));
    const g = c.createLinearGradient(0, y, 0, y + len);
    g.addColorStop(0, "rgba(160,70,255,0)");
    g.addColorStop(0.5, "rgba(90,255,190,0.17)");
    g.addColorStop(1, "rgba(60,255,180,0)");
    c.fillStyle = g;
    c.fillRect(x, y, t.w / 70, len);
  }
  c.globalCompositeOperation = "source-over";

  for (let i = 0; i < 120; i++) {
    const s = (0.4 + rand() * rand() * 1.6) * u * 0.002;
    c.fillStyle = `rgba(255,255,255,${0.3 + rand() * 0.6})`;
    c.beginPath();
    c.arc(t.x + rand() * t.w, t.y + rand() * t.h * 0.5, s, 0, Math.PI * 2);
    c.fill();
  }

  const range = (base: number, amp: number, teeth: number, dark: string, snow: string, seed: number, foilV: number) => {
    const r = rng(seed);
    const points: [number, number][] = [];
    for (let i = 0; i <= teeth; i++) {
      const jitter = (r() - 0.5) * (t.w / teeth) * 0.55;
      const x = t.x + (i / teeth) * t.w + jitter;
      const y = t.y + t.h * (base - (i % 2 ? amp * (0.55 + r() * 0.75) : amp * r() * 0.12));
      points.push([x, y]);
    }
    const body = new Path2D();
    body.moveTo(t.x, t.y + t.h);
    for (const [x, y] of points) body.lineTo(x, y);
    body.lineTo(t.x + t.w, t.y + t.h);
    body.closePath();
    c.fillStyle = dark;
    c.fill(body);
    f.fillStyle = grey(foilV * 0.35);
    f.fill(body);
    // Lit faces: from each peak down its left flank.
    for (let i = 1; i < points.length - 1; i += 2) {
      const [px, py] = points[i];
      const [lx, ly] = points[i - 1];
      const [rx, ry] = points[i + 1];
      const face = new Path2D();
      face.moveTo(px, py);
      face.lineTo(lx, ly);
      face.lineTo(px - (px - lx) * 0.12, Math.max(ly, ry) + t.h * 0.05);
      face.closePath();
      c.fillStyle = snow;
      c.fill(face);
      f.fillStyle = grey(foilV);
      f.fill(face);
      const tip = new Path2D();
      const d = 0.22;
      tip.moveTo(px, py);
      tip.lineTo(px + (rx - px) * d, py + (ry - py) * d);
      tip.lineTo(px + (rx - px) * d * 0.25, py + (ry - py) * d * 1.25);
      tip.lineTo(px + (lx - px) * d, py + (ly - py) * d);
      tip.closePath();
      c.fillStyle = "rgba(255,255,255,0.86)";
      c.fill(tip);
      f.fillStyle = grey(1);
      f.fill(tip);
    }
  };
  range(0.72, 0.26, 7, "#2b4f76", "rgba(173,220,240,0.65)", 3, 0.75);
  range(0.84, 0.28, 9, "#142a4a", "rgba(120,170,205,0.6)", 8, 0.55);
  range(0.97, 0.26, 7, "#060e20", "rgba(60,96,132,0.65)", 14, 0.3);
};

// ── Monogram ──────────────────────────────────────────────────────────

const monogram = (t: ArtTarget) => {
  const { color: c, foil: f } = t;
  const u = unit(t);
  rect(c, t, vertical(c, t, [
    [0, "#191208"],
    [1, "#050403"],
  ]));
  rect(f, t, grey(0.06));

  // Pinstripes, foil on dark.
  c.strokeStyle = "rgba(220,180,110,0.1)";
  c.lineWidth = u * 0.0018;
  f.strokeStyle = grey(0.5);
  f.lineWidth = u * 0.0018;
  const big = t.w + t.h;
  for (let i = -30; i < 60; i++) {
    const x = t.x + (i / 40) * big;
    for (const ctx of [c, f]) {
      ctx.beginPath();
      ctx.moveTo(x, t.y);
      ctx.lineTo(x - t.h, t.y + t.h);
      ctx.stroke();
    }
  }
  // The letter, huge and off to the right.
  const wide = t.w > t.h * 1.2;
  const size = wide ? t.h * 0.82 : t.h * 0.8;
  const font = `700 ${size}px ${t.fontFamily}`;
  const lx = t.x + t.w * (wide ? 0.86 : 0.56);
  const ly = t.y + t.h * (wide ? 0.34 : 0.42);
  for (const ctx of [c, f]) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(t.x, t.y, t.w, t.h);
    ctx.clip();
    ctx.font = font;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    if (ctx === c) {
      ctx.fillStyle = "#c79c52";
      ctx.fillText(t.letter, lx, ly);
    } else {
      ctx.fillStyle = grey(1);
      ctx.fillText(t.letter, lx, ly);
    }
    ctx.restore();
  }
};

const none = (t: ArtTarget) => {
  rect(t.foil, t, grey(1));
};

export const ART_PAINTERS: Record<string, (t: ArtTarget) => void> = {
  eclipse,
  fox,
  orb,
  nebula,
  dunes,
  sigil,
  aura,
  peaks,
  monogram,
  none,
};

