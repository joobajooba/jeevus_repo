import { useMemo } from "react";
import Icon from "@/components/Icon";
import Sparkline from "@/components/charts/Sparkline";
import StackedBarChart from "@/components/charts/StackedBarChart";
import GeoMap from "@/components/charts/GeoMap";
import { formatNumber, formatPercent } from "@/data/format";
import type { Filters } from "@/data/sample";
import { getSalesDashboard } from "@/data/salesDashboard";

/** Weekly sales target, drawn as a dashed line on the bar chart. */
const WEEKLY_TARGET = 25;

const SERIES = [
  { key: "basic" as const, label: "Basic", color: "var(--cat-1)" },
  { key: "premium" as const, label: "Premium", color: "var(--cat-2)" },
];

const signed = (n: number) => (n > 0 ? `+${formatNumber(n)}` : n < 0 ? `−${formatNumber(-n)}` : "±0");

export default function Dashboard({ filters }: { filters: Filters }) {
  const data = useMemo(() => getSalesDashboard(filters), [filters]);
  const shown = data.weeks.length;

  return (
    <div className="page page--dashboard">
      <section className="glass stats" aria-label="Sales this week vs previous week">
        {data.kpis.map((kpi) => {
          const up = kpi.change > 0;
          const flat = kpi.change === 0;
          const good = flat || up === kpi.upIsGood;
          return (
            <div key={kpi.label} className="stat">
              <h2 className="stat__label">{kpi.label}</h2>
              <p className="stat__value">{formatNumber(kpi.value)}</p>
              <p className={`stat__delta ${flat ? "" : good ? "trend--up" : "trend--down"}`}>
                {flat ? (
                  <span className="sr-only">No change</span>
                ) : (
                  <>
                    <Icon name={up ? "arrowUp" : "arrowDown"} size={14} />
                    <span className="sr-only">{up ? "Up" : "Down"}</span>
                  </>
                )}
                {kpi.delta === null ? signed(kpi.change) : `${formatPercent(Math.abs(kpi.delta))} (${signed(kpi.change)})`}
                <span>vs previous week</span>
              </p>
              <Sparkline data={kpi.spark} trend={good ? "up" : "down"} />
            </div>
          );
        })}
      </section>

      <section className="glass card" aria-labelledby="sales-title">
        <div className="card__header">
          <h2 id="sales-title" className="card__title">
            Total Sales per ISO Week
          </h2>
          <div className="legend" aria-label="Legend">
            {SERIES.map((s) => (
              <span key={s.key} className="legend__item">
                <span className="swatch" style={{ background: s.color }} aria-hidden="true" />
                {s.label}
              </span>
            ))}
            <span className="legend__item">
              <span className="swatch swatch--line" aria-hidden="true" />
              Target ({WEEKLY_TARGET})
            </span>
          </div>
        </div>
        <StackedBarChart
          data={data.weeks}
          series={SERIES}
          label="Sales"
          unit="Week"
          threshold={{ value: WEEKLY_TARGET, label: `Target ${WEEKLY_TARGET}` }}
        />
        <p className="hint">
          {data.missingWeeks > 0
            ? `Last ${shown} of ${filters.range} weeks: the sales table's 500 rows start in week ${data.weeks[0]?.label}.`
            : `Last ${shown} weeks.`}
        </p>
      </section>

      <section className="glass card" aria-labelledby="geo-title">
        <div className="card__header">
          <h2 id="geo-title" className="card__title">
            Sales per Region
          </h2>
          <span className="hint">Last {shown} weeks</span>
        </div>
        <GeoMap data={data.countries} label="Sales" />
        <ul className="region-totals">
          {data.regions.map((r) => (
            <li key={r.region}>
              <span>{r.region}</span>
              <strong>{formatNumber(r.value)}</strong>
            </li>
          ))}
        </ul>
        <div className="legend-ramp" aria-hidden="true">
          Fewer
          <span className="legend-ramp__bar" />
          More
        </div>
      </section>
    </div>
  );
}
