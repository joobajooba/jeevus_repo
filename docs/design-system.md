# Jeevus design system

The rules every page and component follows, so the look stays consistent.
Claude reads this file before any UI work (see `CLAUDE.md`).

## The look in one line

Light frosted glass panels with dark text, over a static pastel gradient.

## Background

- A **static** gradient (no animation, no WebGL): cream bottom-left, peach top,
  mauve middle, sky blue bottom-right, with a faint grain. Defined on `.app` in
  `src/styles/layout.css`; colours are the `--bg-*` tokens.
- Don't add animated or video backgrounds.

## Glass rules

1. **Every container and control is glass.** Use `.glass` on any surface
   (card, sidebar, topbar, panel, sheet). Buttons, segmented controls and
   tooltips have glass built in.
2. **Glass is always light, text is always dark** (`--text-1/2/3`).
   Never put light text on glass.
3. **Don't stack blur.** Glass inside glass uses `.glass--inset`
   (lighter tint, no backdrop-filter).
4. **One accent: blue** (`--accent`). For the one primary action in a view,
   the active nav item, focus rings and the data series. Everything else is neutral glass.
5. **Fallbacks stay.** Near-solid white when `backdrop-filter` is unsupported or
   the user sets `prefers-reduced-transparency`.

## Shape and spacing

- **Corner radius is 4px everywhere** (`--radius`): cards, buttons, inputs,
  tooltips, bars. Only dots and status markers are round.
- **`--pad` is the one spacing unit for layout**: `clamp(12px, 2vw, 32px)`,
  about 2% of the screen width.
  - Every container's padding is `--pad` on all four sides. Top/bottom use the
    same width-based value as left/right, so the gap looks the same size both ways
    whatever the screen shape.
  - The gap between widgets (and around the shell) is also `--pad`.
  - Small fixed steps (`--space-1…4`) are only for spacing *inside* a component
    (icon to label, rows in a list).

## Tokens

All values live in `src/styles/tokens.css`. Components use variables, never raw
hex, radii or shadows. Need a new value? Add a token first.

| Group | Tokens |
| --- | --- |
| Background | `--bg-cream`, `--bg-peach`, `--bg-mauve`, `--bg-sky` |
| Accent / status | `--accent`, `--accent-hover`, `--accent-soft`, `--on-accent`, `--positive`, `--negative` |
| Data | `--data-1` (single series), `--data-seq-low` → `--data-seq-high` (sequential ramp), `--data-none` |
| Text | `--text-1` (values, headings), `--text-2` (labels), `--text-3` (hints, axes) |
| Glass | `--glass-bg(-strong/-subtle/-hover)`, `--glass-border`, `--glass-divider`, `--glass-highlight`, `--glass-blur(-sm)`, `--glass-shadow`, `--scrim` |
| Shape / space | `--radius`, `--pad`, `--space-1…4`, `--control-h`, `--sidebar-w` |
| Motion | `--ease`, `--dur-fast`, `--dur` |

## Layout

- Shell: glass sidebar (icon nav) + column of glass topbar and a scrolling `main`.
  Below 720 px the sidebar becomes a bottom bar.
- Sidebar order: Analytical Dashboard (chart icon), Data Tables (table icon),
  Audience (people icon), Settings at the bottom.
- Topbar: page title on the left, `Filters` button on the right (opens the filters sheet,
  shows a badge with the number of active filters).
- Page content uses `.grid` (12 columns) with `.span-4/8/12`; spans collapse below 1100 px.
- Analytical Dashboard: one `.stats` strip of 4 metrics with sparklines (`span-12`),
  then the bar chart (`span-8`) with the geo map beside it (`span-4`).

## Components

| Piece | Where |
| --- | --- |
| `.glass .card`, `.card__header`, `.card__title` | Any panel |
| `.stats` > `.stat` (`__label`, `__value`, `__delta`) + `Sparkline` | Metric strip with dividers |
| `.btn` (`--primary`, `--icon`), `.badge` | Buttons |
| `.segmented`, `.check`, `.fieldset` | Filter controls |
| `.sheet` on `<dialog>` | Side panels (`FiltersPanel.tsx`): focus trap, Esc and backdrop click close it |
| `.nav-item` | Sidebar links; active one has `aria-current="page"` |
| `.tooltip` | Chart hover readout |
| `BarChart`, `GeoMap`, `Sparkline` | `src/components/charts/` (plain SVG, `d3-geo` for the map) |

## Charts

- Use the `dataviz` skill before building or restyling a chart.
- Single series: `--data-1`. Magnitude on a map: the sequential blue ramp; countries
  with no data get the dotted texture. Trend colour always comes with an arrow icon.
- Every chart: hover/focus tooltip, recessive dashed grid, 4px rounded bar ends,
  and a visually hidden `<table>` with the same numbers for screen readers.
- Data comes from `src/data/sample.ts` (seeded sample numbers). Swap
  `getDashboardData()` for an API call later and keep its return shape.

## Type

System font stack (no web-font download). Numbers use `tabular-nums`.
Buttons and headings use Title Case. Use `…` not `...`.

## Accessibility and security checklist (every change)

- Visible focus (`:focus-visible` ring from `--focus-ring`).
- Icon-only controls get `aria-label`; decorative icons `aria-hidden`.
- Semantic HTML first (`button` for actions, `a` for navigation, headings in order).
- Respect `prefers-reduced-motion` and `prefers-reduced-transparency`.
- No `dangerouslySetInnerHTML`, no inline `<script>`, no third-party CDNs.
  Production builds ship a strict Content-Security-Policy (see `vite.config.ts`).
- Review UI changes with the `web-design-guidelines` skill.
