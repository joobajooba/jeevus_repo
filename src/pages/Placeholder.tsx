/** Stand-in for option pages that aren't built yet. */
export default function Placeholder({ title }: { title: string }) {
  return (
    <main id="main" className="glass panel panel--center" tabIndex={-1}>
      <h1 className="card__title">{title}</h1>
      <p className="hint">This page is coming soon.</p>
      <a className="btn" href="#/options">
        Back to Options
      </a>
    </main>
  );
}
