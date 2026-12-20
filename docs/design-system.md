# Jeevus design system

The rules every page and component follows, so the look stays consistent.
Claude reads this file before any UI work (see `CLAUDE.md`).

## The look in one line

Dark frosted glass panels floating over a live ink-on-paper fluid background.

## Background

- `src/components/InkFluidBackground.tsx` is a WebGL2 fluid simulation ("Ink", Paint · Bursts).
  Navy ink (`#14215c`, `#0b1030`, `#2f3f8f`) on paper (`#f3efe6`).
- `src/lib/fluid/engine.ts` and `shaders.ts` are third-party code copied **verbatim**.
  Never edit, reformat or "clean up" them. Change the look only through
  `InkFluidBackground.settings.ts` or the `settings` prop.
- It fills `.app` (the whole viewport). Content sits on top in `.app__shell`.
- It already handles: off-screen / hidden-tab pause, `prefers-reduced-motion`,
  no-WebGL2 fallback (plain paper colour). The sidebar has a pause button
  (WCAG 2.2.2: moving content over 5 s needs a pause control). Keep it.

## Glass rules

1. **Every container and control is glass.** Use `.glass` on any surface
   (card, sidebar, topbar, modal, popover). Buttons, inputs and chips have
   glass built in (`.btn`, `.field`, `.chip`).
2. **Glass is always dark, text is always light.** The background swings from
   cream to deep navy, so a dark tint (`--glass-bg`, 58% ink) is what keeps
   contrast safe everywhere. Never put dark text on glass.
3. **Don't stack blur.** Glass inside glass uses `.glass--inset`
   (light tint, no backdrop-filter). Nested backdrop-filters cost GPU and look muddy.
4. **One accent.** `--accent` (amber) is for the single primary action in a view,
   active highlights and focus rings. Everything else is neutral glass.
   `.btn--outline` is the secondary accent.
5. **Fallbacks stay.** Solid surfaces when `backdrop-filter` is unsupported or
   the user sets `prefers-reduced-transparency`. Don't remove them.

## Tokens

All values live in `src/styles/tokens.css`. Components use variables, never raw
hex, px radii or shadows. Need a new value? Add a token first.

| Group | Tokens |
| --- | --- |
| Brand | `--ink-950/900/700/400`, `--paper` |
| Accent / status | `--accent`, `--accent-strong`, `--positive`, `--negative`, `--warning` |
| Text | `--text-1` (values, headings), `--text-2` (body, labels), `--text-3` (hints) |
| Glass | `--glass-bg`, `--glass-bg-strong`, `--glass-bg-subtle`, `--glass-bg-hover`, `--glass-border(-strong)`, `--glass-highlight`, `--glass-blur(-sm)`, `--glass-shadow` |
| Shape | `--radius-sm/md/lg/pill` (cards `lg`, rows `md`, controls `pill`) |
| Space | `--space-1…8` (4 px scale), `--gutter` |
| Motion | `--ease`, `--dur-fast`, `--dur` |

## Layout

- Shell: glass sidebar (icon nav) + column of glass topbar and a scrolling `main`.
  Below 720 px the sidebar becomes a bottom bar.
- Page content uses `.grid` (12 columns) with `.span-3/4/6/8/12`.
  KPI tiles `span-3`, main chart `span-8` + side list `span-4`, wide panels `span-12`.
  Spans collapse at 1100 px and 720 px.

## Components (CSS classes)

| Class | Use |
| --- | --- |
| `.glass .card` | Any panel. Children: `.card__header`, `.card__title` (small caps label), `.card__value` (big number), `.card__meta` |
| `.btn` | Glass button. `--primary` (accent fill), `--outline` (accent border), `--icon` (square, needs `aria-label`) |
| `.field` | Glass input wrapper: a `<label>` around an icon + `<input>` |
| `.chip`, `.dot` | Small status pill with a coloured dot |
| `.trend--up/down` | Green / red for deltas |
| `.nav-item` | Sidebar link or toggle. Active: `aria-current="page"`; toggles: `aria-pressed` |
| `.list`, `.list__row` | Rows; give each row `glass glass--inset` |
| `.avatar` | Round initials badge |
| `.chart-slot` | Placeholder until a chart is built |

## Type

System font stack (no web-font download). Numbers use `tabular-nums`.
Card titles: small, uppercase, letter-spaced, `--text-2`. Values: large, bold, `--text-1`.
Buttons and headings use Title Case. Use `…` not `...`.

## Charts (later)

Use the `dataviz` skill before building any chart. Chart colours must read on dark
glass; reuse `--accent`, `--positive`, `--negative`, `--ink-400` before adding new ones.

## Accessibility and security checklist (every change)

- Visible focus (`:focus-visible` ring from `--focus-ring`); never remove outlines without a replacement.
- Icon-only controls get `aria-label`; decorative icons `aria-hidden`.
- Semantic HTML first (`button` for actions, `a` for navigation, headings in order).
- Respect `prefers-reduced-motion` and `prefers-reduced-transparency`.
- No `dangerouslySetInnerHTML`, no inline `<script>`, no third-party CDNs.
  Production builds ship a strict Content-Security-Policy (see `vite.config.ts`);
  a new external host must be added there on purpose.
- Review UI changes with the `web-design-guidelines` skill.
