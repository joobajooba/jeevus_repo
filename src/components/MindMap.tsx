import { useState, type CSSProperties } from "react";
import type { MindNode } from "@/data/plan";

const allIds = (n: MindNode): string[] => [n.id, ...n.children.flatMap(allIds)];

/**
 * Collapsible horizontal mind map. Starts showing only the main branches.
 * Each main branch gets its own category colour (--cat-1 … --cat-11),
 * which its sub-branches inherit.
 */
export default function MindMap({ root }: { root: MindNode }) {
  const [open, setOpen] = useState<Set<string>>(() => new Set([root.id]));
  const toggle = (id: string) =>
    setOpen((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const renderNode = (n: MindNode, depth: number, style?: CSSProperties) => {
    const expanded = open.has(n.id);
    const hasKids = n.children.length > 0;
    return (
      <li key={n.id} className="mm__item" style={style}>
        {hasKids ? (
          <button
            type="button"
            className={`mm__node mm__node--d${Math.min(depth, 2)}`}
            aria-expanded={expanded}
            onClick={() => toggle(n.id)}
          >
            {n.label}
            <span className="mm__count" aria-hidden="true">
              {expanded ? "−" : n.children.length}
            </span>
          </button>
        ) : (
          <span className={`mm__node mm__node--leaf mm__node--d${Math.min(depth, 2)}`}>{n.label}</span>
        )}
        {hasKids && expanded && (
          <ul className="mm__children">
            {n.children.map((c, i) =>
              renderNode(c, depth + 1, depth === 0 ? ({ "--branch": `var(--cat-${(i % 11) + 1})` } as CSSProperties) : undefined),
            )}
          </ul>
        )}
      </li>
    );
  };

  return (
    <>
      <div className="mm__toolbar">
        <button className="btn" type="button" onClick={() => setOpen(new Set(allIds(root)))}>
          Expand All
        </button>
        <button className="btn" type="button" onClick={() => setOpen(new Set([root.id]))}>
          Collapse to Branches
        </button>
      </div>
      <div className="mm" tabIndex={0} role="region" aria-label={`${root.label} mind map`}>
        <ul className="mm__tree">{renderNode(root, 0)}</ul>
      </div>
    </>
  );
}
