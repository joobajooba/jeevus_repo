import { useMemo } from "react";
import Icon from "@/components/Icon";
import Sparkline from "@/components/charts/Sparkline";
import BarChart from "@/components/charts/BarChart";
import GeoMap from "@/components/charts/GeoMap";
import { formatIsoWeek, formatPercent } from "@/data/format";
import { getDashboardData, type Filters } from "@/data/sample";

export default function Dashboard({ filters }: { filters: Filters }) {
  const data = useMemo(() => getDashboardData(filters), [filters]);
  const bars = data.weekly.map((w) => {
    const label = formatIsoWeek(w.start);
    return { key: label, label, value: w.value };
  });

  return (
    <div className="page page--dashboard">
      <section className="glass stats" aria-label="Key metrics, this week">
        {data.kpis.map((kpi) => {
          const up = kpi.delta >= 0;
          return (
            <div key={kpi.label} className="stat">
              <h2 className="stat__label">{kpi.label}</h2>
              <p className="stat__value">{kpi.value}</p>
              <p className={`stat__delta ${up ? "trend--up" : "trend--down"}`}>
                <Icon name={up ? "arrowUp" : "arrowDown"} size={14} />
                <span className="sr-only">{up ? "Up" : "Down"}</span>
                {formatPercent(Math.abs(kpi.delta))}
                <span>vs previous week</span>
              </p>
              <Sparkline data={kpi.spark} trend={up ? "up" : "down"} />
            </div>
          );
        })}
      </section>

      <section className="glass card" aria-labelledby="sessions-title">
        <div className="card__header">
          <h2 id="sessions-title" className="card__title">
            Sessions per Week
          </h2>
          <span className="hint">Last {filters.range} weeks</span>
        </div>
        <BarChart data={bars} label="Sessions" unit="Week" />
      </section>

      <section className="glass card" aria-labelledby="geo-title">
        <div className="card__header">
          <h2 id="geo-title" className="card__title">
            Sessions by Country
          </h2>
        </div>
        <GeoMap data={data.countries} label="Sessions" />
        <div className="legend-ramp" aria-hidden="true">
          Fewer
          <span className="legend-ramp__bar" />
          More
        </div>
      </section>
    </div>
  );
}
