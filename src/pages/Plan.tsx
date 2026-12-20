import { useState, type KeyboardEvent } from "react";
import MindMap from "@/components/MindMap";
import ProcessMaps from "@/components/ProcessMaps";
import Roadmap from "@/components/Roadmap";
import Sheet from "@/components/Sheet";
import { PLAN, PROCESSES, ROADMAP } from "@/data/plan";

export const PLAN_VIEWS = [
  { id: "mindmap", label: "High-Level Mindmap" },
  { id: "roadmap", label: "Roadmap" },
  { id: "process", label: "Process Maps" },
] as const;
export type PlanView = (typeof PLAN_VIEWS)[number]["id"];

type PlanSheet = "limits" | "questions" | null;

/** Product Plan page: three diagrams read from Plans/, picked with the tabs at the top. */
export default function Plan({ view }: { view: PlanView }) {
  const [sheet, setSheet] = useState<PlanSheet>(null);
  const limits = PLAN.notes.find((n) => /legal/i.test(n.title));

  // Highlighted (pastel red) note buttons, inside each diagram at the top left.
  const actions = (
    <>
      {limits && (
        <button className="btn btn--alert" type="button" aria-haspopup="dialog" onClick={() => setSheet("limits")}>
          {limits.title}
        </button>
      )}
      <button className="btn btn--alert" type="button" aria-haspopup="dialog" onClick={() => setSheet("questions")}>
        Open Questions
      </button>
    </>
  );

  // Arrow keys move between tabs (WAI-ARIA tabs pattern).
  const onTabKey = (e: KeyboardEvent) => {
    const i = PLAN_VIEWS.findIndex((v) => v.id === view);
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = PLAN_VIEWS[(i + step + PLAN_VIEWS.length) % PLAN_VIEWS.length];
    window.location.hash = `#/plan/${next.id}`;
    requestAnimationFrame(() => document.getElementById(`plan-tab-${next.id}`)?.focus());
  };

  return (
    <main id="main" className="glass panel" tabIndex={-1}>
      <h1 className="sr-only">Product Plan</h1>
      <div className="tabs" role="tablist" aria-label="Plan diagrams" onKeyDown={onTabKey}>
        {PLAN_VIEWS.map((v) => (
          <a
            key={v.id}
            id={`plan-tab-${v.id}`}
            className="tabs__tab"
            role="tab"
            href={`#/plan/${v.id}`}
            aria-selected={v.id === view}
            aria-controls="plan-diagram"
            tabIndex={v.id === view ? 0 : -1}
          >
            {v.label}
          </a>
        ))}
      </div>

      <div id="plan-diagram" className="plan-diagram" role="tabpanel" aria-labelledby={`plan-tab-${view}`}>
        {view === "mindmap" && <MindMap root={PLAN.map} actions={actions} />}
        {view === "roadmap" && <Roadmap phases={ROADMAP} actions={actions} />}
        {view === "process" && <ProcessMaps processes={PROCESSES} actions={actions} />}
      </div>

      {limits && (
        <Sheet open={sheet === "limits"} title={limits.title} onClose={() => setSheet(null)}>
          <div className="sheet__text">
            <p>{limits.text}</p>
          </div>
        </Sheet>
      )}
      <Sheet open={sheet === "questions"} title="Open Questions" onClose={() => setSheet(null)}>
        <ul className="sheet__text">
          {PLAN.questions.map((q) => (
            <li key={q}>{q}</li>
          ))}
        </ul>
      </Sheet>
    </main>
  );
}
