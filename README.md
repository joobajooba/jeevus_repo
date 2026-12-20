# jeevus_repo

A data and analytics frontend with a light glass design over a pastel gradient.

## Run it locally

You need [Node.js](https://nodejs.org) 20 or newer (the LTS installer is fine) and
[Git](https://git-scm.com). Check with `node -v`.

**First time** (Mac Terminal, Windows Command Prompt or PowerShell, same commands):

```sh
git clone https://github.com/joobajooba/jeevus_repo.git
cd jeevus_repo
npm install
npm run dev
```

**After that**, to get the latest version and start the site:

```sh
cd jeevus_repo
git checkout main
git pull
npm install
npm run dev
```

Open http://localhost:5173 in your browser. Edits reload instantly. Stop the site with `Ctrl+C`.

## Project layout

| Path | What's there |
| --- | --- |
| `src/App.tsx` | Navbar and page switching |
| `src/pages/` | Home, Options, Product Plan, Packages and the Admin Analytics pages |
| `src/components/` | React components (charts in `charts/`) |
| `src/data/` | Sample data (replace with real data later) |
| `src/styles/` | Design tokens, glass components and layout CSS |
| `docs/design-system.md` | The design rules: read before building UI |
| `CLAUDE.md` | Notes Claude reads at the start of every session |

## Claude Tools

The Claude Code plugins, MCP servers and agent tools our team uses, and why.

| Name | Type | What it is | How it helps |
| --- | --- | --- | --- |
| **Ponytail** | Plugin | A "lazy senior dev" skill that pushes Claude to write the smallest working solution. | Less code, fewer tokens and lower cost per task, while still adding tests for risky logic. |
| **Obsidian** | Plugin | Connects Claude Code to an Obsidian vault of Markdown notes. | Lets Claude read and write our notes, docs and plans, so project knowledge stays in one place. |
| **Claude-Mem** | Plugin | Persistent memory that captures and compresses what happens in each session. | Claude remembers past decisions and context between sessions, so we spend less time re-explaining. |
| **Code Review** | Plugin | Anthropic's official plugin that reviews a diff or pull request for bugs. | Catches correctness issues before merge and gives every PR a consistent first review. |
| **Superpowers** | Plugin | A skills library and workflow by obra that guides Claude through brainstorming, planning, TDD and debugging. | Claude plans before coding and follows proven practices, so work is more structured and reliable. Enabled for this repo in `.claude/settings.json`. |
| **Taste Skill** | Plugin | A frontend design skill by Leonxlnx for building and reviewing websites, landing pages and dashboards. | Pushes Claude away from generic "AI-looking" UI toward polished, original designs. Enabled for this repo in `.claude/settings.json`. |
| **Web Design Guidelines** | Plugin | Vercel's skill that reviews UI code against their Web Interface Guidelines. | Flags accessibility, forms, performance and UX issues by file and line. Lives in `.claude/skills/web-design-guidelines`. |
| **[GetLayers](https://www.getlayers.ai/tools)** | MCP | Official GetLayers plugin: connects Claude to the GetLayers MCP and its library of AI design effects (3D particles, kinetic type, shaders, dither, cursors). | Lets Claude build design-led sites, 3D scenes and motion from ready-made effects. Enabled in `.claude/settings.json`; sign in with a GetLayers account on first use. |
| **[Strix](https://github.com/usestrix/strix)** | Agent tool | Autonomous AI pentesting agents that run the app, find vulnerabilities and prove them with working exploits. | Catches real security issues early, with fix guidance. Only point it at apps we own. |
| **[Agent Reach](https://github.com/Panniantong/Agent-Reach)** | Agent tool | A CLI that gives agents web access to X, Reddit, YouTube, GitHub and other sites. | Lets Claude search and read sites it can't reach on its own. This is a starting point only: larger-scale scraping will need a more robust solution. |
