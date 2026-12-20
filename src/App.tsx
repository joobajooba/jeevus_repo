import { useMemo, useState } from "react";
import Icon, { type IconName } from "@/components/Icon";
import FiltersPanel from "@/components/FiltersPanel";
import Sparkline from "@/components/charts/Sparkline";
import BarChart from "@/components/charts/BarChart";
import GeoMap from "@/components/charts/GeoMap";
import { DEFAULT_FILTERS, REGIONS, formatPercent, getDashboardData, type Filters } from "@/data/sample";

const NAV: { label: string; icon: IconName; current?: boolean }[] = [
  { label: "Analytical Dashboard", icon: "chart", current: true },
  { label: "Data Tables", icon: "table" },
  { label: "Audience", icon: "users" },
];

export default function App() {
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const data = useMemo(() => getDashboardData(filters), [filters]);
  const activeFilters =
    (filters.range !== DEFAULT_FILTERS.range ? 1 : 0) + (filters.regions.length !== REGIONS.length ? 1 : 0);

  return (
    <div className="app">
      <a className="skip-link" href="#main">
        Skip to Content
      </a>

      <div className="app__shell">
        <nav className="sidebar glass" aria-label="Main">
          <ul className="sidebar__nav">
            {NAV.map((item) => (
              <li key={item.label}>
                <a
                  className="nav-item"
                  href="#"
                  aria-label={item.label}
                  title={item.label}
                  aria-current={item.current ? "page" : undefined}
                >
                  <Icon name={item.icon} />
                </a>
              </li>
            ))}
          </ul>
          <a className="nav-item sidebar__end" href="#" aria-label="Settings" title="Settings">
            <Icon name="settings" />
          </a>
        </nav>

        <div className="app__column">
          <header className="topbar glass">
            <h1 className="topbar__title">Analytical Dashboard</h1>
            <button
              className="btn"
              type="button"
              aria-haspopup="dialog"
              aria-expanded={filtersOpen}
              onClick={() => setFiltersOpen(true)}
            >
              <Icon name="filter" size={18} />
              Filters
              {activeFilters > 0 && (
                <span className="badge" aria-label={`${activeFilters} active`}>
                  {activeFilters}
                </span>
              )}
            </button>
          </header>

          <main id="main" className="app__main" tabIndex={-1}>
            <div className="grid">
              <section className="glass stats span-12" aria-label="Key metrics">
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
                        <span>vs previous {filters.range} days</span>
                      </p>
                      <Sparkline data={kpi.spark} trend={up ? "up" : "down"} />
                    </div>
                  );
                })}
              </section>

              <section className="glass card span-8" aria-labelledby="sessions-title">
                <div className="card__header">
                  <h2 id="sessions-title" className="card__title">
                    Sessions per Day
                  </h2>
                  <span className="hint">Last {filters.range} days</span>
                </div>
                <BarChart data={data.daily} label="Sessions" />
              </section>

              <section className="glass card span-4" aria-labelledby="geo-title">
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
          </main>
        </div>
      </div>

      <FiltersPanel
        open={filtersOpen}
        value={filters}
        onApply={setFilters}
        onClose={() => setFiltersOpen(false)}
      />
    </div>
  );
}
