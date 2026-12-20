import type { ReactNode } from "react";

export interface Column<T> {
  key: string;
  header: string;
  /** Right-align numbers so they line up. */
  numeric?: boolean;
  render: (row: T) => ReactNode;
}

/**
 * Glass table that scrolls inside its own panel (the page never scrolls).
 * The header row stays pinned while the body scrolls.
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
  return (
    <div className="table-wrap" tabIndex={0} role="region" aria-label={caption}>
      <table className="table">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.key} scope="col" className={c.numeric ? "num" : undefined}>
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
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
      {rows.length === 0 && <p className="hint table-empty">No rows match the current filters.</p>}
    </div>
  );
}
