import type { ReactNode } from "react";

/**
 * A Product Plan diagram: a glass box that fills the space, with its buttons
 * pinned inside at the top left. The child is the diagram (it may scroll).
 */
export default function DiagramFrame({ tools, children }: { tools?: ReactNode; children: ReactNode }) {
  return (
    <div className="diagram">
      {tools && (
        <div className="diagram__tools" role="toolbar" aria-label="Diagram actions">
          {tools}
        </div>
      )}
      {children}
    </div>
  );
}
