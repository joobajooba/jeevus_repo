import { useEffect, useRef, useState } from "react";
import Icon from "@/components/Icon";
import { DEFAULT_FILTERS, RANGES, REGIONS, type Filters, type Region } from "@/data/sample";

/**
 * Side sheet with the dashboard filters. Built on <dialog>, so focus is
 * trapped, Esc closes it and the page behind is inert.
 * Changes are drafted and only applied on "Apply Filters".
 */
export default function FiltersPanel({
  open,
  value,
  onApply,
  onClose,
}: {
  open: boolean;
  value: Filters;
  onApply: (f: Filters) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState(value);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      setDraft(value);
      d.showModal();
    } else if (!open && d.open) {
      d.close();
    }
  }, [open, value]);

  const toggleRegion = (r: Region) =>
    setDraft((f) => ({
      ...f,
      regions: f.regions.includes(r) ? f.regions.filter((x) => x !== r) : REGIONS.filter((x) => x === r || f.regions.includes(x)),
    }));

  return (
    <dialog
      ref={ref}
      className="sheet glass glass--strong"
      aria-labelledby="filters-title"
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <form
        className="sheet__form"
        method="dialog"
        onSubmit={() => onApply(draft)}
      >
        <div className="card__header">
          <h2 id="filters-title" className="card__title">
            Filters
          </h2>
          <button className="btn btn--icon" type="button" aria-label="Close Filters" onClick={onClose}>
            <Icon name="close" size={18} />
          </button>
        </div>

        <fieldset className="fieldset">
          <legend>Chart Range</legend>
          <div className="segmented">
            {RANGES.map((r) => (
              <label key={r}>
                <input
                  type="radio"
                  name="range"
                  value={r}
                  checked={draft.range === r}
                  onChange={() => setDraft((f) => ({ ...f, range: r }))}
                />
                <span>{r} Weeks</span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="fieldset">
          <legend>Regions</legend>
          {REGIONS.map((r) => (
            <label key={r} className="check">
              <input type="checkbox" name="regions" value={r} checked={draft.regions.includes(r)} onChange={() => toggleRegion(r)} />
              {r}
            </label>
          ))}
        </fieldset>

        <p className="hint" role="status">
          {draft.regions.length === 0 ? "Pick at least one region to apply." : ""}
        </p>

        <div className="sheet__footer">
          <button className="btn" type="button" onClick={() => setDraft(DEFAULT_FILTERS)}>
            Reset
          </button>
          <button className="btn btn--primary" type="submit" disabled={draft.regions.length === 0}>
            Apply Filters
          </button>
        </div>
      </form>
    </dialog>
  );
}
