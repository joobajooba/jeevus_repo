import { useState } from "react";
import { useSize } from "@/hooks/useSize";
import { formatCompact, formatNumber } from "@/data/format";

export interface BarPoint {
  key: string;
  /** Axis label, e.g. an ISO week "2642". */
  label: string;
  value: number;
}

const M = { top: 8, right: 0, bottom: 28, left: 44 };
const R = 4; // rounded data-end

/** Round up to a "nice" axis maximum (1, 2, 2.5, 5 × 10^n). */
const niceMax = (v: number) => {
  const p = 10 ** Math.floor(Math.log10(v || 1));
  return ([1, 2, 2.5, 5, 10].find((m) => m * p >= v) ?? 10) * p;
};

/** Bar with 4px rounded top corners, anchored to the baseline. */
const barPath = (x: number, y: number, w: number, h: number) => {
  const r = Math.min(R, w / 2, h);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
};

export default function BarChart({ data, label, unit }: { data: BarPoint[]; label: string; unit: string }) {
  const [ref, { width, height }] = useSize<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);

  const w = Math.max(0, width - M.left - M.right);
  const h = Math.max(0, height - M.top - M.bottom);
  const max = niceMax(Math.max(...data.map((d) => d.value)));
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => t * max);
  const band = w / data.length;
  const barW = Math.max(2, Math.min(40, band * 0.6));
  const labelEvery = Math.ceil(data.length / Math.max(1, Math.floor(w / 56)));
  const y = (v: number) => M.top + h - (v / max) * h;
  const hovered = active === null ? null : data[active];

  return (
    <div ref={ref} className="chart">
      {width > 0 && (
        <svg width={width} height={height} role="img" aria-label={`${label}, bar chart by ${unit.toLowerCase()}`}>
          {ticks.map((t) => (
            <g key={t}>
              <line className="chart__grid" x1={M.left} x2={width} y1={y(t)} y2={y(t)} />
              <text className="chart__axis" x={M.left - 8} y={y(t)} dy="0.32em" textAnchor="end">
                {formatCompact(t)}
              </text>
            </g>
          ))}
          {data.map((d, i) => {
            const x = M.left + i * band;
            return (
              <g key={d.key}>
                <rect
                  className="chart__hit"
                  x={x}
                  y={M.top}
                  width={band}
                  height={h}
                  tabIndex={0}
                  aria-label={`${unit} ${d.label}: ${formatNumber(d.value)} ${label.toLowerCase()}`}
                  onPointerEnter={() => setActive(i)}
                  onPointerLeave={() => setActive(null)}
                  onFocus={() => setActive(i)}
                  onBlur={() => setActive(null)}
                />
                <path className="chart__bar" d={barPath(x + (band - barW) / 2, y(d.value), barW, y(0) - y(d.value))} pointerEvents="none" />
                {i % labelEvery === 0 && (
                  <text className="chart__axis" x={x + band / 2} y={height - 8} textAnchor="middle">
                    {d.label}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      )}
      {hovered && active !== null && (
        <div className="tooltip" style={{ left: M.left + (active + 0.5) * band, top: y(hovered.value) }}>
          <strong>{formatNumber(hovered.value)}</strong>
          {unit} {hovered.label}
        </div>
      )}
      <table className="sr-only">
        <caption>
          {label} by {unit.toLowerCase()}
        </caption>
        <thead>
          <tr>
            <th scope="col">{unit}</th>
            <th scope="col">{label}</th>
          </tr>
        </thead>
        <tbody>
          {data.map((d) => (
            <tr key={d.key}>
              <td>{d.label}</td>
              <td>{formatNumber(d.value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
