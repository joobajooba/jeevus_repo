import { useEffect, useState } from "react";
import Icon, { type IconName } from "@/components/Icon";
import FiltersPanel from "@/components/FiltersPanel";
import Dashboard from "@/pages/Dashboard";
import DataTables from "@/pages/DataTables";
import Audience from "@/pages/Audience";
import Plan, { PlanActions, type PlanSheet } from "@/pages/Plan";
import { DEFAULT_FILTERS, REGIONS, type Filters } from "@/data/sample";

type PageId = "dashboard" | "tables" | "audience" | "plan";

/** Sidebar pages. The URL hash (#/tables) picks the page, so links, back and refresh work. */
const PAGES: { id: PageId; title: string; icon: IconName; filters: boolean }[] = [
  { id: "dashboard", title: "Analytical Dashboard", icon: "chart", filters: true },
  { id: "tables", title: "Product Sales", icon: "table", filters: false },
  { id: "audience", title: "Users", icon: "users", filters: true },
  { id: "plan", title: "Product Plan", icon: "mindmap", filters: false },
];

const pageFromHash = (): PageId => {
  const id = window.location.hash.replace(/^#\/?/, "");
  return PAGES.some((p) => p.id === id) ? (id as PageId) : "dashboard";
};

export default function App() {
  const [pageId, setPageId] = useState<PageId>(pageFromHash);
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [planSheet, setPlanSheet] = useState<PlanSheet>(null);

  useEffect(() => {
    const onHash = () => setPageId(pageFromHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const page = PAGES.find((p) => p.id === pageId)!;
  useEffect(() => {
    document.title = `${page.title} · Jeevus`;
  }, [page.title]);

  const activeFilters =
    (filters.range !== DEFAULT_FILTERS.range ? 1 : 0) + (filters.regions.length !== REGIONS.length ? 1 : 0);

  return (
    <div className="app">
      <a className="skip-link" href="#main" onClick={(e) => (e.preventDefault(), document.getElementById("main")?.focus())}>
        Skip to Content
      </a>

      <div className="app__shell">
        <header className="topbar glass">
          <h1 className="topbar__title">{page.title}</h1>
          <div className="topbar__actions">
            {page.filters && (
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
            )}
            {pageId === "plan" && <PlanActions sheet={planSheet} setSheet={setPlanSheet} />}
          </div>
        </header>

        <nav className="sidebar glass" aria-label="Main">
          <ul className="sidebar__nav">
            {PAGES.map((p) => (
              <li key={p.id}>
                <a
                  className="nav-item"
                  href={`#/${p.id}`}
                  aria-label={p.title}
                  title={p.title}
                  aria-current={p.id === pageId ? "page" : undefined}
                >
                  <Icon name={p.icon} />
                </a>
              </li>
            ))}
          </ul>
          <button className="nav-item sidebar__end" type="button" aria-label="Settings (coming soon)" title="Settings (coming soon)" disabled>
            <Icon name="settings" />
          </button>
        </nav>

        <main id="main" className="app__main" tabIndex={-1}>
          {pageId === "dashboard" && <Dashboard filters={filters} />}
          {pageId === "tables" && <DataTables />}
          {pageId === "audience" && <Audience filters={filters} />}
          {pageId === "plan" && <Plan />}
        </main>
      </div>

      <FiltersPanel open={filtersOpen} value={filters} onApply={setFilters} onClose={() => setFiltersOpen(false)} />
    </div>
  );
}
