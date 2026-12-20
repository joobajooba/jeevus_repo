import { useId } from "react";
import { useSize } from "@/hooks/useSize";

/** Smooth line through points (Catmull-Rom → cubic Bézier). */
export function smoothPath(pts: [number, number][]) {
  if (pts.length < 2) return "";
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] ?? p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${c1[0]},${c1[1]} ${c2[0]},${c2[1]} ${p2[0]},${p2[1]}`;
  }
  return d;
}

/** A small trend line for a stat. Decorative: the stat's number and delta carry the value. */
export default function Sparkline({ data, trend }: { data: number[]; trend: "up" | "down" }) {
  const [ref, { width, height }] = useSize<HTMLDivElement>();
  const min = Math.min(...data);
  const max = Math.max(...data);
  const pts = data.map((v, i): [number, number] => [
    (i / (data.length - 1)) * width,
    2 + (1 - (v - min) / (max - min || 1)) * (height - 4),
  ]);
  const line = smoothPath(pts);
  const color = trend === "up" ? "var(--data-1)" : "var(--negative)";
  const id = useId();

  return (
    <div ref={ref} className="stat__spark" aria-hidden="true">
      {width > 0 && height > 0 && (
        <svg width={width} height={height}>
          <defs>
            <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" style={{ stopColor: color, stopOpacity: 0.18 }} />
              <stop offset="100%" style={{ stopColor: color, stopOpacity: 0 }} />
            </linearGradient>
          </defs>
          <path d={`${line} L${width},${height} L0,${height} Z`} fill={`url(#${id})`} />
          <path d={line} fill="none" style={{ stroke: color }} strokeWidth={2} strokeLinecap="round" />
        </svg>
      )}
    </div>
  );
}
