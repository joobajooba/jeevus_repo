import { useState } from "react";
import { useSize } from "@/hooks/useSize";
import { formatNumber } from "@/data/format";

export interface StackSeries<K extends string> {
  key: K;
  label: string;
  /** CSS colour, from the categorical slots in tokens.css. */
  color: string;
}

const M = { top: 12, right: 0, bottom: 28, left: 40 };
const R = 4; // rounded data-end on the top segment
const GAP = 2; // surface gap between stacked segments

const niceMax = (v: number) => {
  const p = 10 ** Math.floor(Math.log10(v || 1));
  return ([1, 2, 2.5, 5, 10].find((m) => m * p >= v) ?? 10) * p;
};

/** Rect with only its top corners rounded (r = 0 for a flat segment). */
const segPath = (x: number, y: number, w: number, h: number, r: number) => {
  r = Math.min(r, w / 2, h);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
};

/**
 * Stacked bars (one per category), with an optional dashed threshold line.
 * Hover or focus a bar for the breakdown; a hidden table carries the values.
 */
export default function StackedBarChart<K extends string>({
  data,
  series,
  label,
  unit,
  threshold,
}: {
  data: ({ label: string } & Record<K, number>)[];
  series: StackSeries<K>[];
  label: string;
  unit: string;
  threshold?: { value: number; label: string };
}) {
  const [ref, { width, height }] = useSize<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);

  const total = (d: (typeof data)[number]) => series.reduce((s, k) => s + d[k.key], 0);
  const w = Math.max(0, width - M.left - M.right);
  const h = Math.max(0, height - M.top - M.bottom);
  const max = niceMax(Math.max(threshold?.value ?? 0, ...data.map(total)) * 1.05);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => t * max);
  const band = data.length ? w / data.length : 0;
  const barW = Math.max(2, Math.min(48, band * 0.6));
  const y = (v: number) => M.top + h - (v / max) * h;
  const hovered = active === null ? null : data[active];

  return (
    <div ref={ref} className="chart">
      {width > 0 && (
        <svg width={width} height={height} role="img" aria-label={`${label}, stacked bar chart by ${unit.toLowerCase()}`}>
          {ticks.map((t) => (
            <g key={t}>
              <line className="chart__grid" x1={M.left} x2={width} y1={y(t)} y2={y(t)} />
              <text className="chart__axis" x={M.left - 8} y={y(t)} dy="0.32em" textAnchor="end">
                {formatNumber(t)}
              </text>
            </g>
          ))}
          {data.map((d, i) => {
            const x = M.left + i * band + (band - barW) / 2;
            const top = series.reduce((last, s, j) => (d[s.key] > 0 ? j : last), -1);
            let acc = 0;
            return (
              <g key={d.label}>
                <rect
                  className="chart__hit"
                  x={M.left + i * band}
                  y={M.top}
                  width={band}
                  height={h}
                  tabIndex={0}
                  aria-label={`${unit} ${d.label}: ${series.map((s) => `${s.label} ${d[s.key]}`).join(", ")}, total ${total(d)}`}
                  onPointerEnter={() => setActive(i)}
                  onPointerLeave={() => setActive(null)}
                  onFocus={() => setActive(i)}
                  onBlur={() => setActive(null)}
                />
                {series.map((s, j) => {
                  const v = d[s.key];
                  if (v <= 0) return null;
                  const y0 = y(acc);
                  acc += v;
                  const y1 = y(acc);
                  // the gap comes off the top of each lower segment
                  const hh = Math.max(0, y0 - y1 - (j < top ? GAP : 0));
                  return (
                    <path
                      key={s.key}
                      d={segPath(x, y0 - hh, barW, hh, j === top ? R : 0)}
                      style={{ fill: s.color, opacity: active === null || active === i ? 1 : 0.55 }}
                      pointerEvents="none"
                    />
                  );
                })}
                <text className="chart__axis" x={M.left + (i + 0.5) * band} y={height - 8} textAnchor="middle">
                  {d.label}
                </text>
              </g>
            );
          })}
          {threshold && (
            <g className="chart__threshold" pointerEvents="none">
              <line x1={M.left} x2={width} y1={y(threshold.value)} y2={y(threshold.value)} />
              <text x={width} y={y(threshold.value) - 6} textAnchor="end">
                {threshold.label}
              </text>
            </g>
          )}
        </svg>
      )}
      {hovered && active !== null && (
        <div className="tooltip" style={{ left: M.left + (active + 0.5) * band, top: y(total(hovered)) }}>
          <strong>
            {unit} {hovered.label}: {formatNumber(total(hovered))}
          </strong>
          {series.map((s) => (
            <span key={s.key} className="tooltip__row">
              <span className="swatch" style={{ background: s.color }} aria-hidden="true" />
              {s.label} {formatNumber(hovered[s.key])}
            </span>
          ))}
        </div>
      )}
      <table className="sr-only">
        <caption>
          {label} by {unit.toLowerCase()}
        </caption>
        <thead>
          <tr>
            <th scope="col">{unit}</th>
            {series.map((s) => (
              <th key={s.key} scope="col">
                {s.label}
              </th>
            ))}
            <th scope="col">Total</th>
          </tr>
        </thead>
        <tbody>
          {data.map((d) => (
            <tr key={d.label}>
              <td>{d.label}</td>
              {series.map((s) => (
                <td key={s.key}>{formatNumber(d[s.key])}</td>
              ))}
              <td>{formatNumber(total(d))}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
