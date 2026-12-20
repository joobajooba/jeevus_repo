import MindMap from "@/components/MindMap";
import { PLAN } from "@/data/plan";

export default function Plan() {
  return (
    <div className="page page--plan">
      <section className="glass card" aria-labelledby="map-title">
        <div className="card__header">
          <h2 id="map-title" className="card__title">
            {PLAN.title}
          </h2>
        </div>
        <MindMap root={PLAN.map} />
      </section>

      <aside className="glass card plan-notes" aria-label="Plan notes">
        <p className="plan-notes__intro">{PLAN.intro}</p>
        {PLAN.notes.map((n) => (
          <section key={n.title} className="plan-note">
            <h2 className="card__title">{n.title}</h2>
            <p>{n.text}</p>
          </section>
        ))}
        <section>
          <h2 className="card__title">Open Questions</h2>
          <ul className="plan-notes__list">
            {PLAN.questions.map((q) => (
              <li key={q}>{q}</li>
            ))}
          </ul>
        </section>
      </aside>
    </div>
  );
}
