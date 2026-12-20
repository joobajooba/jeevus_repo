import type { CSSProperties, ReactNode } from "react";
import DiagramFrame from "@/components/DiagramFrame";
import type { PlanSection } from "@/data/plan";

/** Roadmap: phases left to right on a timeline, deliverables under each. */
export default function Roadmap({ phases, actions }: { phases: PlanSection[]; actions?: ReactNode }) {
  return (
    <DiagramFrame tools={actions}>
      <div className="diagram__body">
        <ol className="roadmap">
          {phases.map((p, i) => {
            const [num, ...name] = p.title.split(":");
            return (
              <li key={p.title} className="roadmap__phase" style={{ "--branch": `var(--cat-${(i % 11) + 1})` } as CSSProperties}>
                <div className="roadmap__marker" aria-hidden="true">
                  {i + 1}
                </div>
                <div className="roadmap__card">
                  <p className="roadmap__num">{name.length ? num : `Phase ${i + 1}`}</p>
                  <h2 className="roadmap__title">{name.length ? name.join(":").trim() : p.title}</h2>
                  {p.status && <span className="roadmap__status">{p.status}</span>}
                  <ul>
                    {p.items.map((it) => (
                      <li key={it}>{it}</li>
                    ))}
                  </ul>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </DiagramFrame>
  );
}
