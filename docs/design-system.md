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
- **`--pad` is the one spacing unit for layout**: `clamp(8px, 1vw, 20px)`,
  1% of the screen width.
  - Every container's padding is `--pad` on all four sides. Top/bottom use the
    same width-based value as left/right, so the gap looks the same size both ways
    whatever the screen shape.
  - The gap between widgets (and around the shell) is also `--pad`.
  - Small fixed steps (`--space-1…4`) are only for spacing *inside* a component
    (icon to label, rows in a list).

## No page scrolling

- The page itself never scrolls on tablet and desktop. `.app__main` is `overflow: hidden`.
- Widgets are sized in **percent of the main area**, declared in CSS
  (`layout.css`, `.page--dashboard`): metrics strip 32% of the height, charts 68%;
  bar chart 66% of the width, map 34%. Each track subtracts its share of the gap
  (`calc(66% - var(--pad) / 2)`) so the totals stay at 100%.
- Charts fill whatever box they get (`useSize` measures them), so they redraw for
  any screen size.
- Long content (tables) scrolls **inside its own panel** (`.table-wrap`), with the
  header row pinned.
- Phones (≤720 px) are the one exception: the main area scrolls and widgets take fixed heights.

## Dates and numbers

- Weeks are ISO week-year as **YYWW** (`formatIsoWeek`): week 42 of 2026 is `2642`.
- Dates are short UK format **dd/mm/yyyy** (`formatShortDate`), or `N/A` when missing.
- Deltas compare **this week vs the previous week**.
- All formatting lives in `src/data/format.ts` (uses `Intl`, never hand-built strings).

## Tokens

All values live in `src/styles/tokens.css`. Components use variables, never raw
hex, radii or shadows. Need a new value? Add a token first.

| Group | Tokens |
| --- | --- |
| Background | `--bg-cream`, `--bg-peach`, `--bg-mauve`, `--bg-sky` |
| Alert | `--alert-soft`, `--alert-soft-hover`, `--alert-border` (pastel red `.btn--alert` for must-read notes) |
| Accent / status | `--accent`, `--accent-hover`, `--accent-soft`, `--on-accent`, `--positive`, `--negative` |
| Categories | `--cat-1…11` (mind map branches; always beside a text label) |
| Data | `--data-1` (single series), `--data-seq-low` → `--data-seq-high` (sequential ramp), `--data-none` |
| Text | `--text-1` (values, headings), `--text-2` (labels), `--text-3` (hints, axes) |
| Glass | `--glass-bg(-strong/-subtle/-hover)`, `--glass-border`, `--glass-divider`, `--glass-highlight`, `--glass-blur(-sm)`, `--glass-shadow`, `--scrim` |
| Shape / space | `--radius`, `--pad`, `--space-1…4`, `--control-h`, `--sidebar-w` |
| Motion | `--ease`, `--dur-fast`, `--dur` |

## Layout

- Site navbar (`--nav-h`, 56px), full-bleed: flush to the top and both edges, no
  corners or side borders. On every page: "Jeevus" on the
  left, Home and Options links on the right, then the account square (`.navbar__avatar`).
- Routes (URL hash): `#/home` blank landing page (the default), `#/options` tiles
  (`.tiles` > `.tile`, square glass links), `#/plan/<mindmap|roadmap|process>` Product Plan, `#/packages` Packages (two holo cards; a click opens `#/checkout/<id>`), `#/accounts` sign in, `#/tool`, `#/product`, `#/contact`, `#/discord` placeholders, `#/admin/<page>` Admin Analytics.
- Admin Analytics shell: a glass title bar across the **full width** at the top (`--header-h`, 64px,
  the same height on every page), with the sidebar and the page below it.
  Below 720 px the sidebar becomes a bottom bar.
- Page actions (Filters, plan notes) go on the right of the title bar. Extra text
  (notes, help) opens in a side window (`Sheet`) from a title-bar button, not in the page.
- Sidebar order: Analytical Dashboard (chart icon, `#/dashboard`), Product Sales
  (table icon, `#/tables`), Users (people icon, `#/audience`), Settings at the bottom
  (disabled until built). The URL hash picks the page, so links, back and refresh work.
- Topbar: page title on the left, `Filters` button on the right (opens the filters sheet,
  shows a badge with the number of active filters).
- Pages live in `src/pages/`. Each is a `.page` grid filling the main area.
- Analytical Dashboard (all from the Product Sales rows): `.stats` strip of 4 metrics (Total, Basic,
  Premium sales, Cancellations; count + change vs previous week + sparkline), then the stacked
  Basic/Premium sales-per-ISO-week bar chart with a dashed target line at 25, and the sales-per-region map beside it.
- Product Sales and Users: one card with a `DataTable` filling it, no card title or subtitle.
- Product Plan (`#/plan`, outside Admin Analytics): tabs at the top (`.tabs`, role tablist) switch
  the diagram below between High-Level Mindmap, Roadmap and Process Maps. Each diagram sits in a
  `DiagramFrame` with its buttons pinned **inside it at the top left** (`.diagram__tools`; the body
  leaves `--diagram-tools-h` free): Expand All / Collapse (mind map only), then "Limitations for
  legal reasons" and "Open Questions" in pastel red (`.btn--alert`), which open side windows.
- The Filters button shows only on pages it affects (Dashboard, Users).

## Components

| Piece | Where |
| --- | --- |
| `.glass .card`, `.card__header`, `.card__title` | Any panel |
| `.stats` > `.stat` (`__label`, `__value`, `__delta`) + `Sparkline` | Metric strip with dividers |
| `.btn` (`--primary`, `--icon`), `.badge` | Buttons |
| `.segmented`, `.check`, `.fieldset` | Filter controls |
| `Sheet` (`.sheet` on `<dialog>`) | Side windows (Filters, plan notes): focus trap, Esc and backdrop click close it |
| `.nav-item` | Sidebar links; active one has `aria-current="page"` |
| `.tooltip` | Chart hover readout |
| `DataTable` + `.table-wrap`, `.table`, `.num` | Tables: pinned header. Titles and cells left-aligned; number columns (prices, ages; `numeric: true`) right-aligned, title included. Dates, weeks and codes count as text. All table text is `--text-1` (black); column titles and card titles are bold (700) |
| `PackageCard` + `.packages` | Holographic WebGL2 package card (`src/lib/holo-card/`, verbatim third-party code: never edit). Badge layout: big bold price printed where the barcode was (`src/lib/package-card/front.ts`), no small corner number; back (`src/lib/package-card/back.ts`): one boxed row per feature, green tick included, red cross not. Basic is a soft pale gold (chrome foil tinted warm, no rainbow), only Premium gets the rainbow foil. Drawn without the dark stage (`src/lib/package-card/transparent.ts`) so the page gradient shows behind. Flips on drag; a click (not a drag) opens `#/checkout/<id>`. No caption under the cards |
| `DataTable` + `ColumnMenu` | Every header is a button that opens an Excel-style menu: sort A–Z / Z–A (numbers: smallest/largest), search, value checklist, OK/Cancel. Each column needs `sort` and `text` accessors. Row count and "Clear Sort and Filters" sit above the table |
| `.form`, `.field`, `.input`, `Checkout` | Glass inputs with dark text, labels above, errors in `--negative` under the field. Checkout needs sign-in (`src/data/account.ts`, demo only) and accepts Mastercard, Visa and Amex (`src/lib/payment/card.ts`). Demo: card details are checked in the browser and discarded; real payments must use the provider's secure fields (e.g. Stripe Elements) |
| `.tier--none/basic/premium` | Membership tier labels |
| `MindMap` + `.mm*` | SVG mind map: subject in the centre, main branches split left and right, curved links. Starts on main branches only; click to open/close. Each branch takes `--cat-1…11`, its sub-branches inherit it. Shrinks to fit (down to 60%), then scrolls |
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
