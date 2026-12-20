import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Icon from "@/components/Icon";

export type SortDir = "asc" | "desc";

const MENU_W = 280;

/**
 * A table header button that opens an Excel-style column menu: two sort
 * buttons, a search box and a checklist of the column's values.
 * The menu is portalled to <body> so the scrolling table can't clip it.
 */
export default function ColumnMenu({
  header,
  numeric,
  sortDir,
  onSort,
  options,
  selected,
  onFilter,
}: {
  header: string;
  numeric?: boolean;
  sortDir: SortDir | null;
  onSort: (dir: SortDir) => void;
  /** The values to list, already in order. Called when the menu opens. */
  options: () => string[];
  /** The values shown now, or null for all of them. */
  selected: Set<string> | null;
  /** The values to keep, or null to clear this column's filter. */
  onFilter: (keep: Set<string> | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ top: 0, left: 0, maxHeight: 400 });
  const [values, setValues] = useState<string[]>([]);
  const [draft, setDraft] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState("");
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const menuId = useId();

  const show = () => {
    const all = options();
    setValues(all);
    setDraft(new Set(selected ? all.filter((v) => selected.has(v)) : all));
    setQuery("");
    setOpen(true);
  };

  const close = (focusButton = true) => {
    setOpen(false);
    if (focusButton) buttonRef.current?.focus();
  };

  useLayoutEffect(() => {
    if (!open || !buttonRef.current) return;
    const r = buttonRef.current.getBoundingClientRect();
    const left = Math.max(8, Math.min(r.left, window.innerWidth - MENU_W - 8));
    setPos({ top: r.bottom + 4, left, maxHeight: window.innerHeight - r.bottom - 16 });
    searchRef.current?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!menuRef.current?.contains(t) && !buttonRef.current?.contains(t)) close(false);
    };
    const onResize = () => close(false);
    document.addEventListener("pointerdown", onDown);
    window.addEventListener("resize", onResize);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      window.removeEventListener("resize", onResize);
    };
  }, [open]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? values.filter((v) => v.toLowerCase().includes(q)) : values;
  }, [values, query]);

  const allVisibleOn = visible.length > 0 && visible.every((v) => draft.has(v));

  const toggle = (v: string) =>
    setDraft((d) => {
      const n = new Set(d);
      if (n.has(v)) n.delete(v);
      else n.add(v);
      return n;
    });

  const toggleAll = () =>
    setDraft((d) => {
      const n = new Set(d);
      for (const v of visible) {
        if (allVisibleOn) n.delete(v);
        else n.add(v);
      }
      return n;
    });

  const apply = () => {
    // With a search typed, like Excel, keep only the ticked values that match it.
    const keep = query.trim() ? new Set(visible.filter((v) => draft.has(v))) : draft;
    onFilter(keep.size === values.length ? null : keep);
    close();
  };

  const [up, down] = numeric ? ["Smallest to Largest", "Largest to Smallest"] : ["A to Z", "Z to A"];
  const active = selected !== null;

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className={`th-btn${active ? " th-btn--active" : ""}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => (open ? close() : show())}
      >
        <span>{header}</span>
        {sortDir && <Icon name={sortDir === "asc" ? "arrowUp" : "arrowDown"} size={14} />}
        {active ? <Icon name="filter" size={14} /> : <Icon name="chevronDown" size={14} />}
        {active && <span className="sr-only">(filtered)</span>}
      </button>
      {open &&
        createPortal(
          <div
            ref={menuRef}
            id={menuId}
            role="dialog"
            aria-label={`Sort and filter ${header}`}
            className="col-menu glass glass--strong"
            style={{ top: pos.top, left: pos.left, width: MENU_W, maxHeight: pos.maxHeight }}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.stopPropagation();
                close();
              }
            }}
          >
            <div className="col-menu__sort">
              <button
                type="button"
                className="btn"
                aria-pressed={sortDir === "asc"}
                onClick={() => (onSort("asc"), close())}
              >
                <Icon name="arrowUp" size={16} />
                Sort {up}
              </button>
              <button
                type="button"
                className="btn"
                aria-pressed={sortDir === "desc"}
                onClick={() => (onSort("desc"), close())}
              >
                <Icon name="arrowDown" size={16} />
                Sort {down}
              </button>
            </div>
            <input
              ref={searchRef}
              className="input"
              type="search"
              name="column-search"
              autoComplete="off"
              spellCheck={false}
              placeholder="Search…"
              aria-label={`Search ${header} values`}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") apply();
              }}
            />
            <div className="col-menu__list">
              <label className="check">
                <input type="checkbox" checked={allVisibleOn} onChange={toggleAll} />
                <span>{query.trim() ? "(Select All Search Results)" : "(Select All)"}</span>
              </label>
              {visible.map((v) => (
                <label key={v} className="check">
                  <input type="checkbox" checked={draft.has(v)} onChange={() => toggle(v)} />
                  <span>{v || "(Blanks)"}</span>
                </label>
              ))}
              {visible.length === 0 && <p className="hint">No matches.</p>}
            </div>
            <div className="col-menu__actions">
              {active && (
                <button type="button" className="btn" onClick={() => (onFilter(null), close())}>
                  Clear Filter
                </button>
              )}
              <button type="button" className="btn" onClick={() => close()}>
                Cancel
              </button>
              <button type="button" className="btn btn--primary" disabled={draft.size === 0} onClick={apply}>
                OK
              </button>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
