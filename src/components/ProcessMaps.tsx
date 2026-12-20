import type { CSSProperties, ReactNode } from "react";
import DiagramFrame from "@/components/DiagramFrame";
import type { PlanSection } from "@/data/plan";

/** Process maps: one row per journey, numbered steps joined by arrows. */
export default function ProcessMaps({ processes, actions }: { processes: PlanSection[]; actions?: ReactNode }) {
  return (
    <DiagramFrame tools={actions}>
      <div className="diagram__body">
        <div className="process-list">
          {processes.map((p, i) => (
            <section
              key={p.title}
              className="process"
              aria-label={p.title}
              style={{ "--branch": `var(--cat-${(i % 11) + 1})` } as CSSProperties}
            >
              <h2 className="process__title">{p.title}</h2>
              <ol className="process__steps">
                {p.items.map((step, j) => (
                  <li key={step} className="process__step">
                    <span className="process__n" aria-hidden="true">
                      {j + 1}
                    </span>
                    {step}
                  </li>
                ))}
              </ol>
            </section>
          ))}
        </div>
      </div>
    </DiagramFrame>
  );
}
