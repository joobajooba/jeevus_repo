import { useEffect, useState } from "react";
import Sheet from "@/components/Sheet";
import { DEFAULT_FILTERS, RANGES, REGIONS, type Filters, type Region } from "@/data/sample";

/** Dashboard and Users filters. Changes are drafted and only applied on "Apply Filters". */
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
  const [draft, setDraft] = useState(value);
  useEffect(() => {
    if (open) setDraft(value);
  }, [open, value]);

  const toggleRegion = (r: Region) =>
    setDraft((f) => ({
      ...f,
      regions: f.regions.includes(r) ? f.regions.filter((x) => x !== r) : REGIONS.filter((x) => x === r || f.regions.includes(x)),
    }));

  return (
    <Sheet open={open} title="Filters" onClose={onClose}>
      <form
        className="sheet__form"
        onSubmit={(e) => {
          e.preventDefault();
          onApply(draft);
          onClose();
        }}
      >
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
    </Sheet>
  );
}
