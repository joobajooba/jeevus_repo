# CLAUDE.md

Jeevus: a data and analytics frontend. React 19 + TypeScript + Vite, plain CSS.

## Before any UI work

Read `docs/design-system.md` and follow it. In short: static pastel gradient
background, every container and control is light glass with dark text, 4px corners,
`--pad` (≈2% of screen width) for container padding and widget gaps, one blue accent,
all values come from `src/styles/tokens.css`.

## Map

- `src/App.tsx`: app shell and the overview page
- `src/components/`: React components (`Icon`, `FiltersPanel`)
- `src/components/charts/`: `BarChart`, `GeoMap`, `Sparkline` (plain SVG)
- `src/data/sample.ts`: seeded sample data and number/date formatters
- `src/hooks/`: small hooks (`useSize`)
- `src/styles/`: `tokens.css` (variables) → `base.css` (reset) → `glass.css` (components) → `layout.css` (shell, grid)
- `docs/`: design system and other docs

## Commands

- `npm install` then `npm run dev`: dev server at http://localhost:5173
- `npm run build`: type check + production build
- `npm run typecheck`: type check only

## Rules

- Imports use the `@/` alias for `src/`.
- New colours, sizes or shadows go into `tokens.css` first.
- Check UI changes with the `web-design-guidelines` skill and run `npm run build` before committing.
