import { useMemo, useState, type ReactNode } from "react";
import ColumnMenu, { type SortDir } from "@/components/ColumnMenu";
import Icon from "@/components/Icon";
import { formatNumber } from "@/data/format";

export interface Column<T> {
  key: string;
  header: string;
  /** Right-align numbers so they line up. */
  numeric?: boolean;
  render: (row: T) => ReactNode;
  /** What the column sorts by (dates as timestamps). */
  sort: (row: T) => string | number;
  /** The value as text, listed in the column's filter. */
  text: (row: T) => string;
}

const compare = (a: string | number, b: string | number) =>
  typeof a === "number" && typeof b === "number" ? a - b : String(a).localeCompare(String(b), "en-GB", { numeric: true });

/**
 * Glass table that scrolls inside its own panel (the page never scrolls).
 * The header row stays pinned while the body scrolls. Every column header has
 * an Excel-style menu: sort A to Z / Z to A, and a value checklist to filter.
 */
export default function DataTable<T extends { id: number }>({
  caption,
  columns,
  rows,
}: {
  caption: string;
  columns: Column<T>[];
  rows: T[];
}) {
  const [sort, setSort] = useState<{ key: string; dir: SortDir } | null>(null);
  /** Per column, the values that are shown. A missing column shows everything. */
  const [filters, setFilters] = useState<Record<string, Set<string>>>({});

  const shown = useMemo(() => {
    const active = columns.filter((c) => filters[c.key]);
    let out = active.length ? rows.filter((r) => active.every((c) => filters[c.key].has(c.text(r)))) : rows;
    const col = sort && columns.find((c) => c.key === sort.key);
    if (col && sort) {
      const dir = sort.dir === "asc" ? 1 : -1;
      out = [...out].sort((a, b) => dir * compare(col.sort(a), col.sort(b)));
    }
    return out;
  }, [rows, columns, filters, sort]);

  // A column's filter lists the values left by the *other* columns' filters, like Excel.
  const optionsFor = (col: Column<T>) => {
    const others = columns.filter((c) => c.key !== col.key && filters[c.key]);
    const seen = new Map<string, string | number>();
    for (const r of rows) {
      if (!others.every((c) => filters[c.key].has(c.text(r)))) continue;
      const t = col.text(r);
      if (!seen.has(t)) seen.set(t, col.sort(r));
    }
    return [...seen].sort((a, b) => compare(a[1], b[1])).map(([t]) => t);
  };

  const filtered = Object.keys(filters).length > 0;

  return (
    <>
      <div className="table-toolbar">
        <span className="hint" aria-live="polite">
          {shown.length === rows.length
            ? `${formatNumber(rows.length)} rows`
            : `${formatNumber(shown.length)} of ${formatNumber(rows.length)} rows`}
        </span>
        {(filtered || sort) && (
          <button
            className="btn"
            type="button"
            onClick={() => {
              setFilters({});
              setSort(null);
            }}
          >
            <Icon name="close" size={16} />
            Clear Sort and Filters
          </button>
        )}
      </div>
      <div className="table-wrap" tabIndex={0} role="region" aria-label={caption}>
        <table className="table">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr>
              {columns.map((c) => (
                <th
                  key={c.key}
                  scope="col"
                  className={c.numeric ? "num" : undefined}
                  aria-sort={sort?.key === c.key ? (sort.dir === "asc" ? "ascending" : "descending") : undefined}
                >
                  <ColumnMenu
                    header={c.header}
                    numeric={c.numeric}
                    sortDir={sort?.key === c.key ? sort.dir : null}
                    onSort={(dir) => setSort({ key: c.key, dir })}
                    options={() => optionsFor(c)}
                    selected={filters[c.key] ?? null}
                    onFilter={(keep) =>
                      setFilters((f) => {
                        const next = { ...f };
                        if (keep) next[c.key] = keep;
                        else delete next[c.key];
                        return next;
                      })
                    }
                  />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map((row) => (
              <tr key={row.id}>
                {columns.map((c) => (
                  <td key={c.key} className={c.numeric ? "num" : undefined}>
                    {c.render(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {shown.length === 0 && <p className="hint table-empty">No rows match the current filters.</p>}
      </div>
    </>
  );
}
