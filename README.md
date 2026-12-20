# jeevus_repo

## Claude Plugins

The Claude Code plugins our team uses, and why.

| Plugin | What it is | How it helps |
| --- | --- | --- |
| **Ponytail** | A "lazy senior dev" skill that pushes Claude to write the smallest working solution. | Less code, fewer tokens and lower cost per task, while still adding tests for risky logic. |
| **Obsidian** | Connects Claude Code to an Obsidian vault of Markdown notes. | Lets Claude read and write our notes, docs and plans, so project knowledge stays in one place. |
| **Claude-Mem** | Persistent memory that captures and compresses what happens in each session. | Claude remembers past decisions and context between sessions, so we spend less time re-explaining. |
| **Code Review** | Anthropic's official plugin that reviews a diff or pull request for bugs. | Catches correctness issues before merge and gives every PR a consistent first review. |
| **Superpowers** | A skills library and workflow by obra that guides Claude through brainstorming, planning, TDD and debugging. | Claude plans before coding and follows proven practices, so work is more structured and reliable. Enabled for this repo in `.claude/settings.json`. |
| **Taste Skill** | A frontend design skill by Leonxlnx for building and reviewing websites, landing pages and dashboards. | Pushes Claude away from generic "AI-looking" UI toward polished, original designs. Enabled for this repo in `.claude/settings.json`. |
| **Web Design Guidelines** | Vercel's skill that reviews UI code against their Web Interface Guidelines. | Flags accessibility, forms, performance and UX issues by file and line. Lives in `.claude/skills/web-design-guidelines`. |
| **[GetLayers](https://www.getlayers.ai/tools)** | Official GetLayers plugin: connects Claude to the GetLayers MCP and its library of AI design effects (3D particles, kinetic type, shaders, dither, cursors). | Lets Claude build design-led sites, 3D scenes and motion from ready-made effects. Enabled in `.claude/settings.json`; sign in with a GetLayers account on first use. |

## Other Tools

Open-source agent tools we use alongside Claude Code.

| Tool | What it is | How it helps |
| --- | --- | --- |
| **[Strix](https://github.com/usestrix/strix)** | Autonomous AI pentesting agents that run the app, find vulnerabilities and prove them with working exploits. | Catches real security issues early, with fix guidance. Only point it at apps we own. |
| **[Agent Reach](https://github.com/Panniantong/Agent-Reach)** | A CLI that gives agents web access to X, Reddit, YouTube, GitHub and other sites. | Lets Claude search and read sites it can't reach on its own. This is a starting point only: larger-scale scraping will need a more robust solution. |
