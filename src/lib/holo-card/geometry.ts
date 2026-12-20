/**
 * Holo Card — the card as real geometry.
 *
 * An extruded silhouette: a flat face, a rounded bevel that catches the light,
 * a thin side wall, and the same again mirrored for the back. Corners, ticket
 * notches and a badge's lanyard slot are all part of the outline, so the
 * silhouette is true mesh (multisampled) rather than a discard in the shader.
 *
 * Units: the card's long edge is 1. Pure maths — no GL, no DOM.
 */

export interface CardShape {
  /** Width and height, long edge = 1. */
  width: number;
  height: number;
  /** Corner radius. */
  radius: number;
  /** Total thickness. */
  thickness: number;
  /** Semicircular bites out of the top and bottom edges (a ticket's stub). */
  notch?: { x: number; radius: number };
  /** A pill-shaped hole (a badge's lanyard slot). */
  slot?: { y: number; width: number; height: number };
}

export interface CardMesh {
  /** Interleaved x y z, nx ny nz, u v (8 floats a vertex). */
  vertices: Float32Array;
  indices: Uint32Array;
  /** Index ranges drawn with their own material / textures. */
  ranges: Record<"front" | "back" | "edge", { first: number; count: number }>;
}

export const VERTEX_STRIDE = 8;

interface Point {
  x: number;
  y: number;
  /** Outward unit normal (away from the card's material). */
  nx: number;
  ny: number;
  /** On a notch: its centre and the edge it bites (±1 = top / bottom). */
  bite?: { cx: number; cy: number; r: number; side: number };
}

const CORNER_STEPS = 14;
const EDGE_STEPS = 6;

const line = (
  out: Point[],
  ax: number,
  ay: number,
  bx: number,
  by: number,
  /** Leave out the first vertex (a notch already ends there). */
  skipFirst = false,
) => {
  const steps = EDGE_STEPS;
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.hypot(dx, dy) || 1;
  const nx = dy / len;
  const ny = -dx / len;
  for (let i = skipFirst ? 1 : 0; i < steps; i++) {
    const t = i / steps;
    out.push({ x: ax + dx * t, y: ay + dy * t, nx, ny });
  }
};

/** A convex arc (a corner) — the normal points away from its centre. */
const corner = (out: Point[], cx: number, cy: number, r: number, from: number) => {
  for (let i = 0; i < CORNER_STEPS; i++) {
    const a = from + (i / CORNER_STEPS) * (Math.PI / 2);
    const nx = Math.cos(a);
    const ny = Math.sin(a);
    out.push({ x: cx + nx * r, y: cy + ny * r, nx, ny });
  }
};

/** A concave bite, from `from` turning clockwise by π — normals face its centre. */
const bite = (out: Point[], cx: number, cy: number, r: number, from: number) => {
  const steps = CORNER_STEPS * 2;
  for (let i = 0; i <= steps; i++) {
    const a = from - (i / steps) * Math.PI;
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    out.push({
      x: cx + dx * r,
      y: cy + dy * r,
      nx: -dx,
      ny: -dy,
      bite: { cx, cy, r, side: Math.sign(cy) },
    });
  }
};

/** The silhouette, counter-clockwise from the bottom-left corner's end. */
const outerContour = (s: CardShape): Point[] => {
  const hw = s.width / 2;
  const hh = s.height / 2;
  const r = Math.min(s.radius, hw, hh);
  const out: Point[] = [];
  const n = s.notch;
  // Bottom edge, left to right.
  if (n) {
    line(out, -hw + r, -hh, n.x - n.radius, -hh);
    bite(out, n.x, -hh, n.radius, Math.PI);
    line(out, n.x + n.radius, -hh, hw - r, -hh, true);
  } else {
    line(out, -hw + r, -hh, hw - r, -hh);
  }
  corner(out, hw - r, -hh + r, r, -Math.PI / 2);
  line(out, hw, -hh + r, hw, hh - r);
  corner(out, hw - r, hh - r, r, 0);
  // Top edge, right to left.
  if (n) {
    line(out, hw - r, hh, n.x + n.radius, hh);
    bite(out, n.x, hh, n.radius, 0);
    line(out, n.x - n.radius, hh, -hw + r, hh, true);
  } else {
    line(out, hw - r, hh, -hw + r, hh);
  }
  corner(out, -hw + r, hh - r, r, Math.PI / 2);
  line(out, -hw, hh - r, -hw, -hh + r);
  corner(out, -hw + r, -hh + r, r, Math.PI);
  return out;
};

/** The slot, clockwise (a hole), its normals facing into the hole. */
const slotContour = (slot: NonNullable<CardShape["slot"]>): Point[] => {
  const hw = slot.width / 2;
  const r = slot.height / 2;
  const out: Point[] = [];
  const steps = CORNER_STEPS;
  const arc = (cx: number, from: number) => {
    for (let i = 0; i <= steps; i++) {
      const a = from - (i / steps) * Math.PI;
      const dx = Math.cos(a);
      const dy = Math.sin(a);
      out.push({ x: cx + dx * r, y: slot.y + dy * r, nx: -dx, ny: -dy });
    }
  };
  // Top side right-to-left is the far side of a clockwise walk from the top.
  arc(hw - r, Math.PI / 2);
  arc(-hw + r, -Math.PI / 2);
  return out;
};

/**
 * A point moved `by` into the material. A notch meets the edge at a sharp
 * corner, so plain offsetting would cross the inset edge: there the offset
 * circle is cut off where it meets that edge (those vertices coincide).
 */
const insetPoint = (p: Point, by: number): { x: number; y: number } => {
  const x = p.x - p.nx * by;
  const y = p.y - p.ny * by;
  if (!p.bite || by <= 0) return { x, y };
  const { cx, cy, r, side } = p.bite;
  const edgeY = cy - side * by;
  if (side > 0 ? y < edgeY : y > edgeY) return { x, y };
  const reach = Math.sqrt(Math.max(0, (r + by) ** 2 - by * by));
  return { x: cx + Math.sign(p.x - cx) * reach, y: edgeY };
};

const inset = (points: Point[], by: number): Point[] =>
  points.map((p) => ({ ...insetPoint(p, by), nx: p.nx, ny: p.ny }));

/** Twice the signed area of the triangle a-b-c (positive = counter-clockwise). */
const cross = (a: Point, b: Point, c: Point): number =>
  (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);

/** Ear clipping over a simple polygon; returns triangles of `poly` indices. */
const triangulate = (poly: Point[]): number[] => {
  const order = poly.map((_, i) => i);
  const out: number[] = [];
  let guard = poly.length * poly.length;
  const eps = 1e-12;
  while (order.length > 3 && guard-- > 0) {
    let clipped = false;
    for (let i = 0; i < order.length; i++) {
      const ia = order[(i + order.length - 1) % order.length];
      const ib = order[i];
      const ic = order[(i + 1) % order.length];
      const a = poly[ia];
      const b = poly[ib];
      const c = poly[ic];
      const turn = cross(a, b, c);
      // A straight-through vertex adds nothing: drop it. (Not one on a bridge,
      // whose two passes run back along the same line.)
      if (Math.abs(turn) <= eps && (b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y) >= 0) {
        order.splice(i, 1);
        clipped = true;
        break;
      }
      if (turn <= eps) continue;
      let blocked = false;
      for (const k of order) {
        if (k === ia || k === ib || k === ic) continue;
        const p = poly[k];
        // A bridge visits its two endpoints twice: same position is no block.
        const samePos = (q: Point) => Math.abs(p.x - q.x) < 1e-7 && Math.abs(p.y - q.y) < 1e-7;
        if (samePos(a) || samePos(b) || samePos(c)) continue;
        // Strictly inside only: a vertex lying on a diagonal must not block it,
        // or a shape with aligned vertices (a ticket's notches) can stall.
        if (cross(a, b, p) > eps && cross(b, c, p) > eps && cross(c, a, p) > eps) {
          blocked = true;
          break;
        }
      }
      if (blocked) continue;
      out.push(ia, ib, ic);
      order.splice(i, 1);
      clipped = true;
      break;
    }
    if (!clipped) break;
  }
  if (order.length === 3) out.push(order[0], order[1], order[2]);
  return out;
};

/** Merge a hole into the outline along a bridge, so it clips as one polygon. */
const keyhole = (outer: Point[], hole: Point[]): Point[] => {
  // The hole's top-most vertex meets the nearest outline vertex above it.
  let top = 0;
  hole.forEach((p, i) => {
    if (p.y > hole[top].y) top = i;
  });
  let near = 0;
  let best = Infinity;
  outer.forEach((p, i) => {
    if (p.y < hole[top].y) return;
    const d = Math.hypot(p.x - hole[top].x, p.y - hole[top].y);
    if (d < best) {
      best = d;
      near = i;
    }
  });
  const rotated = [...hole.slice(top), ...hole.slice(0, top)];
  return [
    ...outer.slice(0, near + 1),
    ...rotated,
    rotated[0],
    outer[near],
    ...outer.slice(near + 1),
  ];
};

/** How far the bevel eats into the face, relative to the thickness. */
const BEVEL = 0.9;
/** The bevel's rings: inset (× bevel) and depth from the face (× bevel), outer normal weight. */
const BEVEL_RINGS = [
  { inset: 1, depth: 0, out: 0 },
  { inset: 0.62, depth: 0.1, out: 0.42 },
  { inset: 0.26, depth: 0.42, out: 0.8 },
  { inset: 0, depth: 1, out: 1 },
] as const;

export const buildCardMesh = (shape: CardShape): CardMesh => {
  const halfT = shape.thickness / 2;
  // Never deeper than the corner, or the inset silhouette folds over itself.
  const bevel = Math.min(shape.thickness * BEVEL, halfT * 0.92, shape.radius * 0.8);
  const outer = outerContour(shape);
  const hole = shape.slot ? slotContour(shape.slot) : null;
  const contours = hole ? [outer, hole] : [outer];

  const vertices: number[] = [];
  const faceIdx: { front: number[]; back: number[]; edge: number[] } = {
    front: [],
    back: [],
    edge: [],
  };
  let count = 0;
  const push = (x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number) => {
    vertices.push(x, y, z, nx, ny, nz, u, v);
    return count++;
  };
  const uFront = (x: number) => x / shape.width + 0.5;
  const uBack = (x: number) => 0.5 - x / shape.width;
  const vOf = (y: number) => y / shape.height + 0.5;

  // ── Faces: the inset silhouette, flat. ──
  const faceOuter = inset(outer, bevel);
  const facePoly = hole ? keyhole(faceOuter, inset(hole, bevel)) : faceOuter;
  const tris = triangulate(facePoly);
  const frontBase = count;
  for (const p of facePoly) push(p.x, p.y, halfT, 0, 0, 1, uFront(p.x), vOf(p.y));
  for (const i of tris) faceIdx.front.push(frontBase + i);
  const backBase = count;
  for (const p of facePoly) push(p.x, p.y, -halfT, 0, 0, -1, uBack(p.x), vOf(p.y));
  for (let i = 0; i < tris.length; i += 3) {
    faceIdx.back.push(backBase + tris[i], backBase + tris[i + 2], backBase + tris[i + 1]);
  }

  // ── Bevels and the side wall, one strip per contour. ──
  const strip = (
    a: number,
    b: number,
    n: number,
    target: number[],
    flip: boolean,
  ) => {
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const q = [a + i, a + j, b + j, b + i];
      if (flip) target.push(q[0], q[2], q[1], q[0], q[3], q[2]);
      else target.push(q[0], q[1], q[2], q[0], q[2], q[3]);
    }
  };

  for (const contour of contours) {
    const n = contour.length;
    const isHole = contour === hole;
    // Front bevel: rings from the face out to the wall.
    const frontRings: number[] = [];
    const backRings: number[] = [];
    for (const ring of BEVEL_RINGS) {
      const base = count;
      frontRings.push(base);
      for (const p of contour) {
        const { x, y } = insetPoint(p, bevel * ring.inset);
        const len = Math.hypot(ring.out, 1 - ring.out) || 1;
        push(
          x,
          y,
          halfT - bevel * ring.depth,
          (p.nx * ring.out) / len,
          (p.ny * ring.out) / len,
          (1 - ring.out) / len,
          uFront(x),
          vOf(y),
        );
      }
    }
    for (const ring of BEVEL_RINGS) {
      const base = count;
      backRings.push(base);
      for (const p of contour) {
        const { x, y } = insetPoint(p, bevel * ring.inset);
        const len = Math.hypot(ring.out, 1 - ring.out) || 1;
        push(
          x,
          y,
          -halfT + bevel * ring.depth,
          (p.nx * ring.out) / len,
          (p.ny * ring.out) / len,
          -(1 - ring.out) / len,
          uBack(x),
          vOf(y),
        );
      }
    }
    for (let r = 0; r < BEVEL_RINGS.length - 1; r++) {
      strip(frontRings[r], frontRings[r + 1], n, faceIdx.front, isHole);
      strip(backRings[r], backRings[r + 1], n, faceIdx.back, !isHole);
    }
    // The side wall: v runs across the thickness (the laminate's stripes).
    const wallTop = count;
    for (const p of contour) push(p.x, p.y, halfT - bevel, p.nx, p.ny, 0, 0, 1);
    const wallBottom = count;
    for (const p of contour) push(p.x, p.y, -halfT + bevel, p.nx, p.ny, 0, 0, 0);
    strip(wallBottom, wallTop, n, faceIdx.edge, isHole);
  }

  const indices = new Uint32Array(faceIdx.front.length + faceIdx.back.length + faceIdx.edge.length);
  indices.set(faceIdx.front, 0);
  indices.set(faceIdx.back, faceIdx.front.length);
  indices.set(faceIdx.edge, faceIdx.front.length + faceIdx.back.length);
  return {
    vertices: new Float32Array(vertices),
    indices,
    ranges: {
      front: { first: 0, count: faceIdx.front.length },
      back: { first: faceIdx.front.length, count: faceIdx.back.length },
      edge: { first: faceIdx.front.length + faceIdx.back.length, count: faceIdx.edge.length },
    },
  };
};

