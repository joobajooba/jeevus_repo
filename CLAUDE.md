# CLAUDE.md

Jeevus: a data and analytics frontend. React 19 + TypeScript + Vite, plain CSS.

## Before any UI work

Read `docs/design-system.md` and follow it. In short: every container and control
is dark glass (`.glass`, `.btn`, `.field`), text is light, one amber accent,
all values come from `src/styles/tokens.css`.

## Map

- `src/App.tsx`: app shell and the overview page
- `src/components/`: React components (`InkFluidBackground`, `Icon`)
- `src/lib/fluid/`: fluid background engine. **Verbatim third-party code: never edit.**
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
