/*
 * Reads the product plan straight from Plans/Mindmap - Initial Plan.md, so the
 * Plan page always matches the file. Edit the Markdown, not this.
 * Roadmap.md and Process Maps.md feed the other two diagrams.
 */
import source from "../../Plans/Mindmap - Initial Plan.md?raw";
import roadmapSource from "../../Plans/Roadmap.md?raw";
import processSource from "../../Plans/Process Maps.md?raw";

export interface MindNode {
  id: string;
  label: string;
  children: MindNode[];
}

/** Parse the ```mermaid mindmap block: indentation gives the depth. */
function parseMindmap(md: string): MindNode {
  const block = md.match(/```mermaid\s*\n\s*mindmap\s*\n([\s\S]*?)```/)?.[1] ?? "";
  const root: MindNode = { id: "root", label: "Plan", children: [] };
  const stack: { indent: number; node: MindNode }[] = [];
  for (const line of block.split("\n")) {
    if (!line.trim()) continue;
    const indent = line.search(/\S/);
    const label = line.trim().replace(/^\w*\(\((.*)\)\)$/, "$1");
    while (stack.length && stack[stack.length - 1].indent >= indent) stack.pop();
    if (!stack.length) {
      root.label = label;
      stack.push({ indent, node: root });
      continue;
    }
    const parent = stack[stack.length - 1].node;
    const node = { id: `${parent.id}.${parent.children.length}`, label, children: [] };
    parent.children.push(node);
    stack.push({ indent, node });
  }
  return root;
}

/** The "> **Heading:** text" callouts above the map. */
function parseNotes(md: string) {
  return [...md.matchAll(/^> \*\*(.+?):\*\*\s*(.+)$/gm)].map(([, title, text]) => ({ title, text }));
}

/** "- item" lines under "## Open questions". */
function parseQuestions(md: string) {
  const section = md.split(/^## Open questions\s*$/m)[1] ?? "";
  return [...section.matchAll(/^- (.+)$/gm)].map(([, q]) => q);
}

export const PLAN = {
  title: source.match(/^# (.+)$/m)?.[1] ?? "Plan",
  intro: (source.split("\n").find((l) => l && !l.startsWith("#") && !l.startsWith(">")) ?? "").replace(/\*\*/g, ""),
  map: parseMindmap(source),
  notes: parseNotes(source),
  questions: parseQuestions(source),
};

/** "## Title | Status" sections with "- item" (Roadmap) or "1. step" (Process Maps) lines. */
function parseSections(md: string, item: RegExp) {
  return md
    .split(/^## /m)
    .slice(1)
    .map((block) => {
      const [head, ...rest] = block.split("\n");
      const [title, status = ""] = head.split("|").map((t) => t.trim());
      const items = rest.flatMap((l) => l.match(item)?.[1] ?? []);
      return { title, status, items };
    });
}

export interface PlanSection {
  title: string;
  status: string;
  items: string[];
}

export const ROADMAP: PlanSection[] = parseSections(roadmapSource, /^- (.+)$/);
export const PROCESSES: PlanSection[] = parseSections(processSource, /^\d+\. (.+)$/);
