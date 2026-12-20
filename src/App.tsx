import { useState } from "react";
import InkFluidBackground from "@/components/InkFluidBackground";
import Icon, { type IconName } from "@/components/Icon";

// Sample content so the layout can be judged. Replace with real data later.
const NAV: { label: string; icon: IconName; current?: boolean }[] = [
  { label: "Overview", icon: "grid", current: true },
  { label: "Analytics", icon: "chart" },
  { label: "Audience", icon: "users" },
  { label: "Sources", icon: "layers" },
];

const KPIS = [
  { label: "Revenue", value: "$120.9K", delta: "+12.4%", up: true },
  { label: "Active Users", value: "8,412", delta: "+3.1%", up: true },
  { label: "Conversion", value: "4.2%", delta: "−0.6%", up: false },
  { label: "Avg. Session", value: "6m 41s", delta: "+18s", up: true },
];

const ACTIVITY = [
  { initials: "AB", name: "Aria Bailey", detail: "Exported Q4 report", time: "2m" },
  { initials: "TG", name: "Thomas Garcia", detail: "Added data source", time: "14m" },
  { initials: "EH", name: "Ethan Hernandez", detail: "Shared a dashboard", time: "1h" },
  { initials: "AK", name: "Ariana Baker", detail: "Updated alert rules", time: "3h" },
];

export default function App() {
  const [motionPaused, setMotionPaused] = useState(false);

  return (
    <div className="app">
      <InkFluidBackground paused={motionPaused} />
      <a className="skip-link" href="#main">
        Skip to content
      </a>

      <div className="app__shell">
        <nav className="sidebar glass" aria-label="Main">
          <a className="sidebar__brand" href="/" aria-label="Jeevus home" translate="no">
            J
          </a>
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
          <div className="sidebar__end">
            <button
              className="nav-item"
              type="button"
              aria-pressed={motionPaused}
              aria-label={motionPaused ? "Play Background Animation" : "Pause Background Animation"}
              title={motionPaused ? "Play background" : "Pause background"}
              onClick={() => setMotionPaused((p) => !p)}
            >
              <Icon name={motionPaused ? "play" : "pause"} />
            </button>
            <a className="nav-item" href="#" aria-label="Settings" title="Settings">
              <Icon name="settings" />
            </a>
          </div>
        </nav>

        <div className="app__column">
          <header className="topbar glass">
            <h1 className="topbar__title">Overview</h1>
            <form className="topbar__search" role="search" onSubmit={(e) => e.preventDefault()}>
              <label className="field">
                <Icon name="search" size={18} />
                <span className="sr-only">Search</span>
                <input type="search" name="q" placeholder="Search reports…" autoComplete="off" spellCheck={false} />
              </label>
            </form>
            <div className="topbar__actions">
              <button className="btn btn--icon" type="button" aria-label="Notifications">
                <Icon name="bell" size={18} />
              </button>
              <button className="btn btn--primary" type="button">
                <Icon name="plus" size={18} />
                <span className="btn__label">New Report</span>
              </button>
            </div>
          </header>

          <main id="main" className="app__main" tabIndex={-1}>
            <div className="grid">
              {KPIS.map((kpi) => (
                <section key={kpi.label} className="glass card span-3" aria-label={kpi.label}>
                  <div className="card__header">
                    <h2 className="card__title">{kpi.label}</h2>
                    <Icon name="arrowUpRight" size={18} />
                  </div>
                  <p className="card__value">{kpi.value}</p>
                  <p className={`card__meta tabular ${kpi.up ? "trend--up" : "trend--down"}`}>
                    {kpi.delta} <span className="card__meta">vs last month</span>
                  </p>
                </section>
              ))}

              <section className="glass card span-8" aria-labelledby="trend-title">
                <div className="card__header">
                  <h2 id="trend-title" className="card__title">
                    Revenue Trend
                  </h2>
                  <button className="btn" type="button">
                    This Year
                  </button>
                </div>
                <div className="chart-slot">Chart Goes Here</div>
              </section>

              <section className="glass card span-4" aria-labelledby="activity-title">
                <div className="card__header">
                  <h2 id="activity-title" className="card__title">
                    Recent Activity
                  </h2>
                  <span className="chip">
                    <span className="dot trend--up" aria-hidden="true" />
                    Live
                  </span>
                </div>
                <ul className="list">
                  {ACTIVITY.map((row) => (
                    <li key={row.name} className="list__row glass glass--inset">
                      <span className="avatar" aria-hidden="true">
                        {row.initials}
                      </span>
                      <div className="list__main">
                        <p className="list__title">{row.name}</p>
                        <p className="list__sub">{row.detail}</p>
                      </div>
                      <span className="list__sub tabular">{row.time}</span>
                    </li>
                  ))}
                </ul>
              </section>

              <section className="glass card span-12" aria-labelledby="sources-title">
                <div className="card__header">
                  <h2 id="sources-title" className="card__title">
                    Traffic by Source
                  </h2>
                  <button className="btn btn--outline" type="button">
                    View All
                  </button>
                </div>
                <div className="chart-slot">Chart Goes Here</div>
              </section>
            </div>
          </main>
        </div>
      </div>
    </div>
  );
}
