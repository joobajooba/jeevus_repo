import { useState } from "react";
import MindMap from "@/components/MindMap";
import Sheet from "@/components/Sheet";
import { PLAN } from "@/data/plan";

type PlanSheet = "limits" | "questions" | null;

/** Product Plan page: the high-level mind map, read from Plans/. */
export default function Plan() {
  const [sheet, setSheet] = useState<PlanSheet>(null);
  const limits = PLAN.notes.find((n) => /legal/i.test(n.title));

  // Highlighted (pastel red) note buttons, beside Expand / Collapse.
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

  return (
    <main id="main" className="glass panel" tabIndex={-1}>
      <h1 className="card__title">High-Level Mindmap</h1>
      <MindMap root={PLAN.map} actions={actions} />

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
