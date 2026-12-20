import { useEffect, useState } from "react";
import Icon, { type IconName } from "@/components/Icon";
import FiltersPanel from "@/components/FiltersPanel";
import Dashboard from "@/pages/Dashboard";
import DataTables from "@/pages/DataTables";
import Audience from "@/pages/Audience";
import Plan from "@/pages/Plan";
import { DEFAULT_FILTERS, REGIONS, type Filters } from "@/data/sample";

export type AdminPageId = "dashboard" | "tables" | "audience" | "plan";
type PageId = AdminPageId;

/** Admin Analytics sidebar pages, at #/admin/<id>. */
export const ADMIN_PAGES: { id: PageId; title: string; icon: IconName; filters: boolean }[] = [
  { id: "dashboard", title: "Analytical Dashboard", icon: "chart", filters: true },
  { id: "tables", title: "Product Sales", icon: "table", filters: false },
  { id: "audience", title: "Users", icon: "users", filters: true },
  { id: "plan", title: "Product Plan", icon: "mindmap", filters: false },
];

export default function Admin({ pageId }: { pageId: PageId }) {
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const page = ADMIN_PAGES.find((p) => p.id === pageId)!;
  useEffect(() => {
    document.title = `${page.title} · Admin Analytics · Jeevus`;
  }, [page.title]);

  const activeFilters =
    (filters.range !== DEFAULT_FILTERS.range ? 1 : 0) + (filters.regions.length !== REGIONS.length ? 1 : 0);

  return (
    <>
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
          </div>
        </header>

        <nav className="sidebar glass" aria-label="Main">
          <ul className="sidebar__nav">
            {ADMIN_PAGES.map((p) => (
              <li key={p.id}>
                <a
                  className="nav-item"
                  href={`#/admin/${p.id}`}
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
    </>
  );
}
