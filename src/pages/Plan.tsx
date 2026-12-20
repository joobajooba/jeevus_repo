import MindMap from "@/components/MindMap";
import Sheet from "@/components/Sheet";
import { PLAN } from "@/data/plan";

export type PlanSheet = "limits" | "questions" | null;

export default function Plan() {
  return (
    <div className="page">
      <section className="glass card" aria-label={PLAN.title}>
        <MindMap root={PLAN.map} />
      </section>
    </div>
  );
}

/** Top-bar buttons for the Plan page: each opens its notes in a side window. */
export function PlanActions({ sheet, setSheet }: { sheet: PlanSheet; setSheet: (s: PlanSheet) => void }) {
  const limits = PLAN.notes.find((n) => /legal/i.test(n.title));
  return (
    <>
      {limits && (
        <button className="btn" type="button" aria-haspopup="dialog" onClick={() => setSheet("limits")}>
          {limits.title}
        </button>
      )}
      <button className="btn" type="button" aria-haspopup="dialog" onClick={() => setSheet("questions")}>
        Open Questions
      </button>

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
    </>
  );
}
