import { useMemo, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import type { MindNode } from "@/data/plan";
import { useSize } from "@/hooks/useSize";
import DiagramFrame from "@/components/DiagramFrame";

const ROW = 40; // vertical space per visible leaf
const NODE_H = 30;
const COL_GAP = 56; // horizontal gap between depths
const PAD_X = 12;
const BADGE = 26; // room for the child-count badge
const FONT = "13px ui-sans-serif, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
const BRANCH_FONT = `600 ${FONT}`;
const ROOT_FONT = "600 18px ui-sans-serif, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";

let ctx: CanvasRenderingContext2D | null = null;
const textWidth = (text: string, font: string) => {
  ctx ??= document.createElement("canvas").getContext("2d");
  if (!ctx) return text.length * 7;
  ctx.font = font;
  return ctx.measureText(text).width;
};

interface Placed {
  node: MindNode;
  depth: number;
  side: 1 | -1;
  branch: number; // index of the main branch, for its colour
  x: number; // left edge
  y: number; // centre
  w: number;
  parent?: Placed;
}

const allIds = (n: MindNode): string[] => [n.id, ...n.children.flatMap(allIds)];

/**
 * Mind map like a brainstorm diagram: the subject in the centre, main branches
 * fanning out to the left and right. Starts on the main branches only;
 * click (or Enter / Space on) a node to open or close it.
 */
export default function MindMap({ root, actions }: { root: MindNode; actions?: ReactNode }) {
  const [open, setOpen] = useState<Set<string>>(() => new Set([root.id]));
  const toggle = (id: string) =>
    setOpen((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const { nodes, bounds } = useMemo(() => layout(root, open), [root, open]);
  const [boxRef, box] = useSize<HTMLDivElement>();

  const onKey = (e: KeyboardEvent, id: string) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      toggle(id);
    }
  };

  const pad = 24;
  const vbX = bounds.minX - pad;
  const vbY = bounds.minY - pad;
  const vbW = bounds.maxX - bounds.minX + pad * 2;
  const vbH = bounds.maxY - bounds.minY + pad * 2;
  // Shrink to fit the panel, but never below 60% so labels stay readable;
  // past that the panel scrolls.
  const scale = box.width ? Math.max(0.6, Math.min(1, box.width / vbW, box.height / vbH)) : 1;

  return (
    <DiagramFrame
      tools={
        <>
          <button className="btn" type="button" onClick={() => setOpen(new Set(allIds(root)))}>
            Expand All
          </button>
          <button className="btn" type="button" onClick={() => setOpen(new Set([root.id]))}>
            Collapse to Branches
          </button>
          {actions}
        </>
      }
    >
      <div className="mm" tabIndex={-1} ref={boxRef}>
        <svg className="mm__svg" width={vbW * scale} height={vbH * scale} viewBox={`${vbX} ${vbY} ${vbW} ${vbH}`} aria-label={`${root.label} mind map`}>
          <g aria-hidden="true">
            {nodes
              .filter((p) => p.parent)
              .map((p) => {
                const a = p.parent!;
                const x1 = p.side === 1 ? a.x + a.w : a.x;
                const x2 = p.side === 1 ? p.x : p.x + p.w;
                const mx = (x1 + x2) / 2;
                return (
                  <path
                    key={`l-${p.node.id}`}
                    className="mm__link"
                    d={`M${x1},${a.y} C${mx},${a.y} ${mx},${p.y} ${x2},${p.y}`}
                    style={{ "--branch": `var(--cat-${p.branch + 1})` } as CSSProperties}
                  />
                );
              })}
          </g>
          {nodes.map((p) => {
            const kids = p.node.children.length;
            const expanded = open.has(p.node.id);
            const style = p.depth > 0 ? ({ "--branch": `var(--cat-${p.branch + 1})` } as CSSProperties) : undefined;
            const cls = `mm__n mm__n--d${Math.min(p.depth, 2)}${kids ? "" : " mm__n--leaf"}`;
            const h = p.depth === 0 ? NODE_H + 14 : NODE_H;
            const body = (
              <>
                <rect x={p.x} y={p.y - h / 2} width={p.w} height={h} rx={4} />
                <text x={p.x + PAD_X} y={p.y} dominantBaseline="central">
                  {p.node.label}
                </text>
                {kids > 0 && (
                  <g className="mm__badge">
                    <rect x={p.x + p.w - BADGE + 2} y={p.y - 10} width={20} height={20} rx={4} />
                    <text x={p.x + p.w - BADGE + 12} y={p.y} dominantBaseline="central" textAnchor="middle">
                      {expanded ? "−" : kids}
                    </text>
                  </g>
                )}
              </>
            );
            return kids ? (
              <g
                key={p.node.id}
                className={cls}
                style={style}
                role="button"
                tabIndex={0}
                aria-expanded={expanded}
                aria-label={`${p.node.label}, ${kids} items`}
                onClick={() => toggle(p.node.id)}
                onKeyDown={(e) => onKey(e, p.node.id)}
              >
                {body}
              </g>
            ) : (
              <g key={p.node.id} className={cls} style={style}>
                {body}
              </g>
            );
          })}
        </svg>
      </div>
    </DiagramFrame>
  );
}

function layout(root: MindNode, open: Set<string>) {
  const widthOf = (n: MindNode, depth: number) =>
    Math.ceil(textWidth(n.label, depth === 0 ? ROOT_FONT : depth === 1 ? BRANCH_FONT : FONT)) + PAD_X * 2 + (n.children.length ? BADGE : 0);

  const rootW = widthOf(root, 0);
  const rootNode: Placed = { node: root, depth: 0, side: 1, branch: 0, x: -rootW / 2, y: 0, w: rootW };
  const nodes: Placed[] = [rootNode];
  if (!open.has(root.id)) return { nodes, bounds: boundsOf(nodes) };

  const branches = root.children.map((n, i) => ({ n, i }));
  const half = Math.ceil(branches.length / 2);
  const sides: [1 | -1, typeof branches][] = [
    [1, branches.slice(0, half)],
    [-1, branches.slice(half)],
  ];

  for (const [side, list] of sides) {
    // Pass 1: collect visible nodes per depth, y by leaf order.
    const placed: Placed[] = [];
    let row = 0;
    const visit = (n: MindNode, depth: number, branch: number, parent: Placed): Placed => {
      const p: Placed = { node: n, depth, side, branch, x: 0, y: 0, w: widthOf(n, depth), parent };
      placed.push(p);
      const kids = open.has(n.id) ? n.children : [];
      if (kids.length) {
        const ys = kids.map((c) => visit(c, depth + 1, branch, p).y);
        p.y = (ys[0] + ys[ys.length - 1]) / 2;
      } else {
        p.y = row++ * ROW;
      }
      return p;
    };
    for (const { n, i } of list) visit(n, 1, i, rootNode);

    // Centre this side on the root.
    const off = ((row - 1) * ROW) / 2;
    for (const p of placed) p.y -= off;

    // Pass 2: x per depth, from the widest node in the previous column.
    const colW = new Map<number, number>();
    for (const p of placed) colW.set(p.depth, Math.max(colW.get(p.depth) ?? 0, p.w));
    const start = new Map<number, number>([[1, rootW / 2 + COL_GAP]]);
    for (let d = 2; colW.has(d); d++) start.set(d, start.get(d - 1)! + colW.get(d - 1)! + COL_GAP);
    for (const p of placed) {
      const s = start.get(p.depth)!;
      p.x = side === 1 ? s : -s - p.w;
    }
    nodes.push(...placed);
  }
  return { nodes, bounds: boundsOf(nodes) };
}

function boundsOf(nodes: Placed[]) {
  return {
    minX: Math.min(...nodes.map((p) => p.x)),
    maxX: Math.max(...nodes.map((p) => p.x + p.w)),
    minY: Math.min(...nodes.map((p) => p.y)) - NODE_H,
    maxY: Math.max(...nodes.map((p) => p.y)) + NODE_H,
  };
}
