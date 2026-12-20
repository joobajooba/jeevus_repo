# CLAUDE.md

Jeevus: a data and analytics frontend. React 19 + TypeScript + Vite, plain CSS.

## Before any UI work

Read `docs/design-system.md` and follow it. In short: static pastel gradient
background, every container and control is light glass with dark text, 4px corners,
`--pad` (1% of screen width) for container padding and widget gaps, one blue accent,
all values come from `src/styles/tokens.css`. No page scrolling: widgets are sized in % in CSS.

## Map

- `src/App.tsx`: site navbar and hash routing (`#/home`, `#/options`, `#/plan/<mindmap|roadmap|process>`, `#/packages`, `#/checkout/<basic|premium>`, `#/accounts`, `#/admin/<page>`)
- `src/pages/`: `Home`, `Options`, `Placeholder`, `Plan` (Product Plan tabs: mind map, roadmap, process maps), `Packages` (holo cards), `Checkout`, `Accounts`; `Admin` (sidebar shell) with `Dashboard`, `DataTables`, `Audience` (users)
- `src/components/`: React components (`Icon`, `Sheet`, `FiltersPanel`, `DataTable`, `MindMap`, `PackageCard`, `ColumnMenu`, `SignInForm`, `DiagramFrame`, `Roadmap`, `ProcessMaps`)
- `src/components/charts/`: `BarChart`, `StackedBarChart`, `GeoMap`, `Sparkline` (plain SVG)
- `src/data/`: seeded sample data (`sample`, `users`, `purchases` built from users) and `salesDashboard.ts` (dashboard numbers from the sales rows), `packages.ts`, `account.ts` (demo sign-in) and `format.ts` (numbers, dd/mm/yyyy dates, YYWW weeks)
- `src/hooks/`: small hooks (`useSize`)
- `src/lib/holo-card/` + `src/data/holo-card-presets.ts`: holographic card engine. **Verbatim third-party code: never edit.** Customise through `src/lib/package-card/` instead.
- `src/styles/`: `tokens.css` (variables) → `base.css` (reset) → `glass.css` (components) → `layout.css` (shell, grid)
- `docs/`: design system and other docs
- `Plans/`: product plans. The Plan page reads `Mindmap - Initial Plan.md`, `Roadmap.md` and `Process Maps.md` directly (`src/data/plan.ts`), so edit the Markdown to change the diagrams.

## Commands

- `npm install` then `npm run dev`: dev server at http://localhost:5173
- `npm run build`: type check + production build
- `npm run typecheck`: type check only

## Rules

- Imports use the `@/` alias for `src/`.
- New colours, sizes or shadows go into `tokens.css` first.
- Check UI changes with the `web-design-guidelines` skill and run `npm run build` before committing.
